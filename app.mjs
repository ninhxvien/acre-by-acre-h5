/**
 * Quarantine Cut — application flow (CrazyGames build):
 * Loading (SDK init + level data) -> straight into gameplay on CrazyGames, or Home on the web build.
 * Home (Level / Daily / Endless locked) -> Settings / Daily calendar -> Daily outbreak splash
 * -> Gameplay (HUD, combo meter, 3 Daily fields) -> SO CLOSE! / REVIVE! / ZONE CLEAR!
 */
import { GAME_CONFIG } from './config.mjs?v=15';
import { buildLevelList, newProgress, nextUncompleted, completeLevel } from './flow-state.mjs?v=15';
import { calendarDayKey, loadPlayer, savePlayer, syncLives, getDailyStatus } from './player.mjs?v=15';
import { createAudio } from './audio.mjs?v=15';
import { createBoardAdapter } from './board-adapter.mjs?v=15';
import { createPopupManager } from './popup-ui.mjs?v=15';
import { renderHome } from './flow-ui.mjs?v=15';
import { loadAcreDataset, getLevelSpec, getDailyFields, getEndlessLevelSpec, formatDailyLabel } from './core/level-data.mjs?v=15';
import { PALETTES } from './core/palettes.mjs?v=15';
import { createPlatform } from './platform.mjs?v=15';

const sleep = ms => new Promise(r => setTimeout(r, ms));

async function boot() {
  document.title = GAME_CONFIG.title;
  const platform = createPlatform();
  platform.loadingStart();
  const bootLoad = document.querySelector('#boot-load');
  const params = new URLSearchParams(location.search);

  let player = loadPlayer();
  const persist = () => savePlayer(player);
  const audio = createAudio({
    sound: player.settings.sound,
    music: player.settings.music,
    vibration: player.settings.vibration,
  });
  audio.setMuted(platform.isMuted());
  platform.onMuteChange(muted => audio.setMuted(muted));

  // CrazyGames SDK v3 must be initialized before use (no-op on non-CG hosts)
  await platform.init();
  audio.setMuted(platform.isMuted());
  const touchDevice = platform.isMobile();
  document.body.classList.toggle('touch-device', touchDevice);

  const dataset = await loadAcreDataset();
  const levels = buildLevelList(GAME_CONFIG.totalLevels);
  const popups = createPopupManager({ audio });

  const screens = {
    home: document.querySelector('#screen-home'),
    play: document.querySelector('#screen-play'),
  };
  const hudTitle = document.querySelector('#hud-title');
  const hudHearts = Array.from(document.querySelectorAll('#hud-hearts .droplet'));
  const hudDiff = document.querySelector('#hud-diff');
  const hudProgressWrap = document.querySelector('#hud-progress-wrap');
  const hudFill = document.querySelector('#hud-progress-fill');
  const hudPct = document.querySelector('#hud-progress-pct');
  const comboMeter = document.querySelector('#combo-meter');
  const hudGear = document.querySelector('#hud-gear');
  const dailySplash = document.querySelector('#daily-splash');
  const dailySplashDate = document.querySelector('#daily-splash-date');
  const fadeVeil = document.querySelector('#fade-veil');

  let activeScreen = 'home';
  let activeEntry = null;
  let endlessRound = 1;
  let gameplayOn = false;
  let pendingGameplay = false;

  // ---- CrazyGames gameplayStart/gameplayStop signal (only real gameplay transitions, never tab focus) ----
  function setGameplay(on) {
    const next = Boolean(on);
    if (next === gameplayOn) return;
    gameplayOn = next;
    if (next) platform.gameplayStart();
    else platform.gameplayStop();
  }

  function nextLevelNumber() {
    return Math.max(1, Math.min(GAME_CONFIG.totalLevels, nextUncompleted(player.progress)));
  }

  function isEndlessUnlocked() {
    return nextLevelNumber() >= 51 || player.progress.completed.length >= 51;
  }

  function syncPlayHud(snap) {
    hudTitle.textContent = snap.modeType === 'levels' ? `Level ${snap.level}` : snap.label;
    hudHearts.forEach((d, i) => d.classList.toggle('off', i >= snap.hearts));
    if (snap.difficulty) {
      hudDiff.hidden = false;
      hudDiff.textContent = snap.difficulty;
      hudDiff.dataset.diff = snap.difficulty;
    } else {
      hudDiff.hidden = true;
    }

    hudProgressWrap.classList.toggle('is-hidden', !snap.showProgress);
    if (snap.showProgress) {
      const pal = PALETTES[snap.paletteId] || PALETTES.blue;
      hudProgressWrap.style.setProperty('--bar-fill-a', pal.barFill[0]);
      hudProgressWrap.style.setProperty('--bar-fill-b', pal.barFill[pal.barFill.length - 1]);
      hudProgressWrap.style.setProperty('--bar-border-a', pal.barBorder[0]);
      hudProgressWrap.style.setProperty('--bar-border-b', pal.barBorder[pal.barBorder.length - 1]);
      hudFill.style.width = `${Math.max(0, Math.min(100, snap.progressPct))}%`;
      hudPct.textContent = `${snap.progressPct}%`;
    }

    const lit = Math.max(1, Math.min(3, snap.comboLit || 1));
    comboMeter.classList.toggle('on1', lit >= 1);
    comboMeter.classList.toggle('on2', lit >= 2);
    comboMeter.classList.toggle('on3', lit >= 3);
    hudGear.disabled = false;
  }

  const board = createBoardAdapter({
    playEl: screens.play,
    stageEl: document.querySelector('#play-stage'),
    boardCanvas: document.querySelector('#board-canvas'),
    overlayCanvas: document.querySelector('#play-overlay'),
    audio,
    onStateChange: syncPlayHud,
    onWinReady(snap) { handleWin(snap); },
    onFull(snap) { handleLose(snap); },
  });

  function setScreenImmediate(name) {
    activeScreen = name;
    for (const [k, el] of Object.entries(screens)) el.hidden = k !== name;
    if (name === 'home') {
      board.setPaused(true);
      setGameplay(false);
      renderHomeScreen();
    }
  }

  async function fadeSwitch(taskFn) {
    if (!fadeVeil) { taskFn(); return; }
    fadeVeil.classList.add('on');
    await sleep(180);
    taskFn();
    await sleep(50);
    requestAnimationFrame(() => fadeVeil.classList.remove('on'));
  }

  function renderHomeScreen() {
    const todayKey = calendarDayKey();
    const dailyStatus = { canClaim: player.lastDailyKey !== todayKey };
    renderHome({
      root: screens.home,
      nextLevel: nextLevelNumber(),
      dailyStatus,
      endlessUnlocked: isEndlessUnlocked(),
      actions: {
        onSettings: () => openSettings('home'),
        onPlayLevel: lvl => startCampaignLevel(lvl),
        onDaily: () => popups.openDaily({ now: Date.now(), onPlay: () => startDailyChallenge() }),
        onEndless: () => {
          audio.playSfx('uiClick');
          if (!isEndlessUnlocked()) {
            popups.openNotice({
              title: 'ENDLESS MODE',
              message: 'Reach Level 51 to unlock Endless Mode.',
            });
            return;
          }
          startEndless(1);
        },
      },
    });
  }

  // ---- Mobile lifecycle: pause when tab hidden or a touch phone is rotated to landscape, auto-resume when back ----
  let pausedByLifecycle = false;
  const landscapeMq = window.matchMedia('(orientation: landscape) and (max-height: 560px)');
  const rotateBlocked = () => touchDevice && landscapeMq.matches;

  function tryResumePlay() {
    if (activeScreen !== 'play' || !activeEntry) return false;
    if (rotateBlocked() || document.hidden) { pausedByLifecycle = true; return false; }
    board.setPaused(false);
    return true;
  }
  function resumeOrDefer() {
    if (rotateBlocked() || document.hidden) { board.setPaused(true); pausedByLifecycle = true; pendingGameplay = true; return false; }
    board.setPaused(false);
    return true;
  }
  function syncLifecyclePause() {
    const blocked = document.hidden || rotateBlocked();
    document.body.classList.toggle('rotate-blocked', rotateBlocked());
    if (blocked) {
      if (activeScreen === 'play' && activeEntry && !popups.isOpen()) {
        board.setPaused(true);
        pausedByLifecycle = true;
      }
    } else if (pausedByLifecycle) {
      pausedByLifecycle = false;
      if (activeScreen === 'play' && activeEntry && !popups.isOpen() && (!dailySplash || dailySplash.hidden)) {
        board.setPaused(false);
        if (pendingGameplay) { pendingGameplay = false; setGameplay(true); }
      }
    }
    setTimeout(() => board.resize(), 80);
  }
  document.addEventListener('visibilitychange', syncLifecyclePause);
  if (landscapeMq.addEventListener) landscapeMq.addEventListener('change', syncLifecyclePause);
  else if (landscapeMq.addListener) landscapeMq.addListener(syncLifecyclePause);

  window.addEventListener('resize', () => board.resize());
  window.addEventListener('orientationchange', () => setTimeout(() => board.resize(), 250));
  if (window.visualViewport) window.visualViewport.addEventListener('resize', () => board.resize());

  function resumeAfterSettings() {
    if (activeScreen === 'play' && activeEntry) {
      audio.setPaused(false);
      if (tryResumePlay()) setGameplay(true);
      else pendingGameplay = true;
    }
  }

  function showSettingsPanel() {
    popups.openSettings({
      settings: player.settings,
      onToggle: key => {
        player = { ...player, settings: { ...player.settings, [key]: !player.settings[key] } };
        persist();
        audio.setFlags(player.settings);
        return player.settings[key];
      },
      onHome: () => {
        popups.closePopup();
        if (activeScreen === 'play') { board.setPaused(true); audio.setPaused(false); }
        fadeSwitch(() => setScreenImmediate('home'));
      },
      onHowTo: () => popups.openHowTo({ onClose: resumeAfterSettings }),
      onSupport: () => popups.openSupport({ onClose: resumeAfterSettings }),
      onRestore: () => popups.openRestore({ onClose: resumeAfterSettings }),
      onClose: () => resumeAfterSettings(),
    });
  }

  function openSettings(from) {
    if (from === 'play') { board.setPaused(true); audio.setPaused(true); setGameplay(false); }
    showSettingsPanel();
  }

  function finishBoot() {
    if (bootLoad && !bootLoad.classList.contains('boot-done')) {
      bootLoad.classList.add('boot-done');
      setTimeout(() => { try { bootLoad.remove(); } catch {} }, 280);
    }
    platform.loadingStop();
  }

  async function startCampaignLevel(n, { bypassFade = false } = {}) {
    const clamped = Math.max(1, Math.min(GAME_CONFIG.totalLevels, Math.trunc(n)));
    const spec = getLevelSpec(dataset, clamped);
    const entry = { level: clamped, label: `Level ${clamped}`, modeType: 'levels', spec, shapes: dataset.shapes };
    activeEntry = entry;
    pendingGameplay = false;
    audio.unlock();
    const launch = () => {
      setScreenImmediate('play');
      board.loadLevel(entry);
      if (resumeOrDefer()) setGameplay(true);
    };
    if (bypassFade) launch(); else await fadeSwitch(launch);
  }

  async function startEndless(round = 1) {
    endlessRound = Math.max(1, round);
    const e = getEndlessLevelSpec(dataset, endlessRound);
    const entry = { level: endlessRound, label: e.label, modeType: 'endless', spec: e.spec, shapes: dataset.shapes };
    activeEntry = entry;
    pendingGameplay = false;
    audio.unlock();
    await fadeSwitch(() => {
      setScreenImmediate('play');
      board.loadLevel(entry);
      if (resumeOrDefer()) setGameplay(true);
    });
  }

  async function startDailyChallenge() {
    const dateKey = calendarDayKey();
    const label = `DAILY ${formatDailyLabel(dateKey)}`;
    const fields = getDailyFields(dataset);
    const entry = { level: 0, label, modeType: 'daily', fields, shapes: dataset.shapes };
    activeEntry = entry;
    pendingGameplay = false;
    audio.unlock();
    if (dailySplashDate) dailySplashDate.textContent = formatDailyLabel(dateKey);
    await fadeSwitch(() => {
      setScreenImmediate('play');
      board.loadLevel(entry);
      board.setPaused(true);
    });
    if (!dailySplash) { if (resumeOrDefer()) setGameplay(true); return; }
    dailySplash.hidden = false;
    requestAnimationFrame(() => dailySplash.classList.add('show'));
    await sleep(1500);
    dailySplash.classList.remove('show');
    await sleep(260);
    dailySplash.hidden = true;
    if (activeEntry === entry && activeScreen === 'play' && !popups.isOpen()) {
      if (tryResumePlay()) setGameplay(true);
      else pendingGameplay = true;
    }
  }

  function handleWin(snap) {
    board.setPaused(true);
    setGameplay(false);
    if (activeEntry?.modeType === 'levels') {
      const lv = activeEntry.level;
      if (lv >= 1 && lv <= levels.length) {
        const res = completeLevel(player.progress, lv, { unlockIds: levels[lv - 1]?.unlockIds || [] });
        player = { ...player, progress: res.progress };
        persist();
      }
      audio.playSfx('coin');
      fadeSwitch(() => setScreenImmediate('home'));
    } else if (activeEntry?.modeType === 'daily') {
      const today = calendarDayKey();
      const firstToday = player.lastDailyKey !== today;
      player = {
        ...player,
        lastDailyKey: today,
        dailyStreak: firstToday ? (player.dailyStreak || 0) + 1 : (player.dailyStreak || 0),
      };
      persist();
      audio.playSfx('coin');
      platform.happytime();
      fadeSwitch(() => {
        setScreenImmediate('home');
        popups.openDaily({ now: Date.now(), onPlay: () => startDailyChallenge() });
      });
    } else if (activeEntry?.modeType === 'endless') {
      startEndless(endlessRound + 1);
    }
  }

  function handleLose(snap) {
    board.setPaused(true);
    setGameplay(false);
    popups.openLose({
      filledPct: snap.progressPct,
      leftPct: Math.max(0, 100 - snap.progressPct),
      onContinue: () => {
        if (board.revive()) {
          audio.setPaused(false);
          if (tryResumePlay()) setGameplay(true);
          else pendingGameplay = true;
        }
      },
      onNoThanks: () => {
        board.setPaused(true);
        fadeSwitch(() => setScreenImmediate('home'));
      },
    });
  }

  hudGear.addEventListener('click', () => { audio.playSfx('uiClick'); openSettings('play'); });

  window.addEventListener('pointerdown', () => audio.unlock(), { once: true });

  setInterval(() => {
    player = syncLives(player);
  }, 5000);

  window.__acreDebug = {
    getSnapshot: () => board.getSnapshot(),
    getPlayer: () => player,
    platformInfo: () => ({ cg: platform.isCG(), mock: platform.forcedMock, mobile: touchDevice, muted: platform.isMuted(), gameplayOn }),
    jumpLevel: n => startCampaignLevel(n),
    startDaily: () => startDailyChallenge(),
    startEndless: () => startEndless(1),
    openDailyPopup: () => popups.openDaily({ now: Date.now(), onPlay: () => startDailyChallenge() }),
    openSettings: () => openSettings(activeScreen),
    home: () => setScreenImmediate('home'),
    forceWin: () => board.forceWin(),
    forceLose: () => board.forceLose(),
    debugPress: () => board.debugPress(),
    debugRelease: () => board.debugRelease(),
    previewLose: () => handleLose({ progressPct: 87 }),
  };

  const direct = Number(params.get('level'));
  if (Number.isInteger(direct) && direct >= 1 && direct <= GAME_CONFIG.totalLevels) {
    finishBoot();
    startCampaignLevel(direct, { bypassFade: true });
  } else if (platform.isCG() && params.get('home') !== '1') {
    // CrazyGames Full Launch requirement: land new players straight into gameplay (0 clicks)
    finishBoot();
    startCampaignLevel(nextLevelNumber(), { bypassFade: true });
  } else {
    setScreenImmediate('home');
    finishBoot();
  }
}

boot();
