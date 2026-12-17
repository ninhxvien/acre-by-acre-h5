import { GAME_CONFIG } from './config.mjs';
import { buildLevelList, newProgress, nextUncompleted, completeLevel } from './flow-state.mjs';
import {
  RESCUE_COIN_COST,
  calendarDayKey,
  loadPlayer,
  savePlayer,
  syncLives,
  computeLifeDisplay,
  spendLife,
  grantCoins,
  spendCoins,
  getDailyStatus,
  claimDaily,
  buyShopItem,
} from './player.mjs';
import { createAudio } from './audio.mjs';
import { createBoardAdapter } from './board-adapter.mjs';
import { createPopupManager } from './popup-ui.mjs';
import { renderHome, renderShop, renderToys, playCurtainTransition } from './flow-ui.mjs';
import { loadAcreDataset, getLevelSpec, getDailyLevelSpec, getEndlessLevelSpec } from './core/level-data.mjs';

async function boot() {
  document.title = GAME_CONFIG.title;
  window.__gameSplash?.setProgress(35, 'Loading 100 neon arenas…');
  const dataset = await loadAcreDataset();
  window.__gameSplash?.setProgress(82, 'Calibrating neon shaders…');

  const levels = buildLevelList(GAME_CONFIG.totalLevels);
  let player = loadPlayer();
  const persist = () => savePlayer(player);

  const audio = createAudio(player.settings);
  const popups = createPopupManager({ audio });
  const screens = {
    home: document.querySelector('#screen-home'),
    shop: document.querySelector('#screen-shop'),
    toys: document.querySelector('#screen-toys'),
    play: document.querySelector('#screen-play'),
  };

  let activeScreen = 'home';
  let toysSubTab = 'levels';
  let activeView = null;
  let activeEntry = null;
  let endlessRound = 1;

  const hudTitle = document.querySelector('#hud-level-title');
  const hudModeTag = document.querySelector('#hud-mode-tag');
  const hudDroplets = Array.from(document.querySelectorAll('#hud-droplets .droplet'));
  const hudDiff = document.querySelector('#hud-diff-badge');
  const hudFill = document.querySelector('#hud-progress-fill');
  const hudPct = document.querySelector('#hud-progress-pct');
  const hudFps = document.querySelector('#hud-fps');
  const hudTip = document.querySelector('#hud-hint-tip');
  const btnSlowMo = document.querySelector('#btn-slowmo');
  const btnShield = document.querySelector('#btn-shield');
  const slowMoSub = document.querySelector('#slowmo-sub');
  const shieldSub = document.querySelector('#shield-sub');

  function syncPlayHud(snap) {
    hudTitle.textContent = snap.modeType === 'levels' ? `Level ${snap.level}` : snap.label;
    hudModeTag.hidden = snap.modeType === 'levels';
    if (!hudModeTag.hidden) hudModeTag.textContent = snap.modeType.toUpperCase();

    hudDroplets.forEach((d, idx) => d.classList.toggle('off', idx >= snap.hearts));
    if (snap.difficulty) {
      hudDiff.hidden = false;
      hudDiff.textContent = snap.difficulty;
      hudDiff.dataset.diff = snap.difficulty;
    } else {
      hudDiff.hidden = true;
    }

    hudFill.style.width = `${Math.min(100, snap.capturedPercent)}%`;
    hudPct.textContent = `${snap.capturedPercent}%`;
    hudTip.classList.toggle('fade', snap.moves > 0);

    btnSlowMo.classList.toggle('active', snap.slowMoLeft > 0);
    btnSlowMo.disabled = snap.slowMoLeft > 0 || player.coins < GAME_CONFIG.slowMoCoinCost;
    slowMoSub.textContent = snap.slowMoLeft > 0 ? `${snap.slowMoLeft.toFixed(1)}s` : `${GAME_CONFIG.slowMoCoinCost} coins`;

    btnShield.classList.toggle('active', snap.shieldActive);
    btnShield.disabled = snap.shieldActive || player.coins < GAME_CONFIG.shieldCoinCost;
    shieldSub.textContent = snap.shieldActive ? 'ACTIVE' : `${GAME_CONFIG.shieldCoinCost} coins`;

    hudFps.hidden = !player.settings.showFps;
    if (player.settings.showFps) hudFps.textContent = snap.fps > 0 ? `${snap.fps} FPS` : '-- FPS';
  }

  const board = createBoardAdapter({
    playEl: screens.play,
    stageEl: document.querySelector('#play-stage'),
    boardCanvas: document.querySelector('#board-canvas'),
    overlayCanvas: document.querySelector('#play-overlay'),
    audio,
    onStateChange: syncPlayHud,
    onWinReady(snap) {
      board.setPaused(true);
      let awarded = GAME_CONFIG.endlessWinCoins;
      let firstCompletion = true;
      let nextLabel = 'Next Arena';

      if (activeEntry.modeType === 'levels') {
        if (activeEntry.level <= levels.length) {
          const entryMeta = levels[activeEntry.level - 1];
          const res = completeLevel(player.progress, activeEntry.level, { unlockIds: entryMeta?.unlockIds || [] });
          awarded = res.awarded;
          firstCompletion = res.firstCompletion;
          player = grantCoins({ ...player, progress: res.progress }, awarded);
        } else {
          awarded = GAME_CONFIG.firstWinCoins;
          player = grantCoins(player, awarded);
        }
        nextLabel = `Next Level ${activeEntry.level + 1}`;
      } else if (activeEntry.modeType === 'daily') {
        awarded = GAME_CONFIG.dailyWinCoins;
        player = grantCoins(player, awarded);
        nextLabel = 'Play Endless';
      } else {
        awarded = GAME_CONFIG.endlessWinCoins;
        player = grantCoins(player, awarded);
        nextLabel = `Endless #${endlessRound + 1}`;
      }
      persist();

      popups.openWinPopup({
        levelLabel: snap.modeType === 'levels' ? `Level ${snap.level}` : snap.label,
        capturedPercent: snap.capturedPercent,
        awarded,
        firstCompletion,
        nextLabel,
        onNext: () => {
          if (activeEntry.modeType === 'levels') startCampaignLevel(Math.min(GAME_CONFIG.maxJumpLevel, activeEntry.level + 1), { bypassLifeCheck: true });
          else if (activeEntry.modeType === 'daily') startEndless(1, { bypassLifeCheck: true });
          else startEndless(endlessRound + 1, { bypassLifeCheck: true });
        },
        onReplay: () => reloadActiveEntry({ bypassLifeCheck: true }),
        onHome: () => playCurtainTransition(() => showScreen('home')),
      });
    },
    onFull(snap) {
      board.setPaused(true);
      popups.openLosePopup({
        levelLabel: snap.modeType === 'levels' ? `Level ${snap.level}` : snap.label,
        freeRescueLeft: snap.freeRescueLeft,
        coins: player.coins,
        onRescueFree: () => { if (board.rescue({ free: true })) board.setPaused(false); },
        onRescueCoins: () => {
          const spent = spendCoins(player, RESCUE_COIN_COST);
          if (!spent.ok) return;
          player = spent.player; persist();
          if (board.rescue({ free: false })) board.setPaused(false);
        },
        onRetry: () => {
          const spent = spendLife(player);
          player = spent.player; persist();
          if (!spent.ok) { openLives(() => reloadActiveEntry({ bypassLifeCheck: false })); return; }
          reloadActiveEntry({ bypassLifeCheck: true });
        },
        onHome: () => {
          const spent = spendLife(player); player = spent.player; persist();
          playCurtainTransition(() => showScreen('home'));
        },
      });
    },
  });

  board.setEyeCare(player.settings.eyeCare !== false);

  function toggleSetting(key) {
    player = { ...player, settings: { ...player.settings, [key]: !player.settings[key] } };
    persist();
    audio.setFlags(player.settings);
    if (key === 'eyeCare') board.setEyeCare(player.settings.eyeCare);
    if (activeScreen === 'play') syncPlayHud(board.getSnapshot());
    return player.settings[key];
  }

  const appFrame = document.querySelector('#app-frame');
  const TAB_LIST = ['shop', 'home', 'toys'];
  const TAB_ORDER = { shop: 0, home: 1, toys: 2 };
  const SLIDE_CLASSES = ['tab-slide-in-right', 'tab-slide-in-left', 'tab-slide-out-left', 'tab-slide-out-right'];
  let slideCleanupTimer = null;

  function showFloatingToast(text, tone = '') {
    if (!appFrame) return;
    const t = document.createElement('div');
    t.className = `ui-toast${tone ? ` is-${tone}` : ''}`;
    t.textContent = text;
    appFrame.append(t);
    setTimeout(() => t.remove(), 1200);
  }

  function pulseResourcePill(kind) {
    const sel = kind === 'lives' ? '.top-pill.is-lives' : '.top-pill.is-coins';
    const pill = screens[activeScreen]?.querySelector(sel);
    if (!pill) return;
    pill.classList.remove('is-bump');
    void pill.offsetWidth;
    pill.classList.add('is-bump');
  }
  let swipeStart = null;

  function clearSlideState() {
    if (slideCleanupTimer) { clearTimeout(slideCleanupTimer); slideCleanupTimer = null; }
    for (const s of Object.values(screens)) {
      s.classList.remove('is-tab-leaving');
      const body = s.querySelector('.home-body, .sub-scroll');
      if (body) body.classList.remove(...SLIDE_CLASSES);
    }
  }

  function showScreen(name, { animate = false } = {}) {
    const prevName = activeScreen;
    const canSlide = animate && prevName !== name && (prevName in TAB_ORDER) && (name in TAB_ORDER) && !screens[prevName].hidden;

    clearSlideState();
    activeScreen = name;

    if (canSlide) {
      const goingRight = TAB_ORDER[name] > TAB_ORDER[prevName];
      const outScreen = screens[prevName];
      const inScreen = screens[name];
      for (const [k, el] of Object.entries(screens)) el.hidden = (k !== name && k !== prevName);
      if (name !== 'play') board.setPaused(true);
      renderMeta();

      outScreen.classList.add('is-tab-leaving');
      const outBody = outScreen.querySelector('.home-body, .sub-scroll');
      const inBody = inScreen.querySelector('.home-body, .sub-scroll');
      if (outBody) outBody.classList.add(goingRight ? 'tab-slide-out-left' : 'tab-slide-out-right');
      if (inBody) inBody.classList.add(goingRight ? 'tab-slide-in-right' : 'tab-slide-in-left');

      slideCleanupTimer = setTimeout(() => {
        if (activeScreen !== name) return;
        outScreen.hidden = true;
        clearSlideState();
      }, 285);
      return;
    }

    for (const [k, el] of Object.entries(screens)) el.hidden = k !== name;
    if (name !== 'play') board.setPaused(true);
    renderMeta();
  }

  function bindMetaSwipe() {
    const frame = document.querySelector('#app-frame');
    if (!frame) return;
    frame.addEventListener('pointerdown', e => {
      if (e.pointerType === 'mouse' && e.button !== 0) return;
      if (!(activeScreen in TAB_ORDER) || popups.isOpen()) { swipeStart = null; return; }
      const tgt = e.target;
      if (tgt && typeof tgt.closest === 'function' && tgt.closest('input, select, textarea')) { swipeStart = null; return; }
      swipeStart = { id: e.pointerId, x: e.clientX, y: e.clientY };
    });
    frame.addEventListener('pointerup', e => {
      if (!swipeStart || swipeStart.id !== e.pointerId) return;
      const dx = e.clientX - swipeStart.x;
      const dy = e.clientY - swipeStart.y;
      swipeStart = null;
      if (Math.abs(dx) < 56 || Math.abs(dx) < Math.abs(dy) * 1.6) return;
      if (!(activeScreen in TAB_ORDER) || popups.isOpen()) return;
      const targetIdx = TAB_ORDER[activeScreen] + (dx < 0 ? 1 : -1);
      const nextName = Object.keys(TAB_ORDER).find(k => TAB_ORDER[k] === targetIdx);
      if (!nextName || nextName === activeScreen) return;
      audio.playSfx('uiClick');
      showScreen(nextName, { animate: true });
    });
    frame.addEventListener('pointercancel', () => { swipeStart = null; });
  }
  bindMetaSwipe();

  function openLives(afterRefill) {
    player = syncLives(player); persist();
    popups.openLivesPopup({
      display: computeLifeDisplay(player),
      coins: player.coins,
      onRefill: () => {
        const res = buyShopItem(player, 'refill_lives');
        if (res.ok) { player = res.player; persist(); audio.playSfx('coin'); renderMeta(); pulseResourcePill('lives'); showFloatingToast('Lives Full!'); afterRefill?.(); }
      },
      onOpenShop: () => showScreen('shop', { animate: true }),
    });
  }

  function renderMeta() {
    player = syncLives(player);
    const disp = computeLifeDisplay(player);
    const common = {
      onProfile: () => popups.openProfilePopup({
        player,
        stats: { completed: player.progress.completed.length, totalLevels: levels.length, unlocked: player.progress.unlockedItems.length, catalogTotal: GAME_CONFIG.catalog.length },
        onSaveName: name => { player = { ...player, name }; persist(); renderMeta(); },
      }),
      onLives: () => openLives(),
      onSettings: () => popups.openSettingsPopup({
        settings: player.settings,
        currentLevel: nextUncompleted(player.progress),
        maxLevel: GAME_CONFIG.maxJumpLevel,
        onToggle: toggleSetting,
        onToggleFps: () => toggleSetting('showFps'),
        onJumpLevel: lvl => startCampaignLevel(lvl, { bypassLifeCheck: true }),
        onResetProgress: () => { player = { ...player, progress: newProgress(levels.length) }; persist(); renderMeta(); },
      }),
      onSwitchTab: tab => { if (tab === activeScreen) return; audio.playSfx('uiClick'); showScreen(tab, { animate: true }); },
    };

    if (activeScreen === 'home') {
      activeView = renderHome({
        root: screens.home, player, dailyStatus: getDailyStatus(player), lifeDisplay: disp,
        actions: {
          ...common,
          onDaily: () => popups.openDailyPopup({
            status: getDailyStatus(player),
            onClaim: () => {
              const r = claimDaily(player);
              if (r.ok) { player = r.player; persist(); audio.playSfx('coin'); renderMeta(); pulseResourcePill('coins'); showFloatingToast(`+${r.reward || 100} Coins`, 'gold'); }
            },
            onPlayDaily: () => startDailyField(),
          }),
          onEndless: () => startEndless(1),
          onOpenLevels: () => { toysSubTab = 'levels'; showScreen('toys', { animate: true }); },
          onPlayLevel: lvl => startCampaignLevel(lvl),
        },
      });
    } else if (activeScreen === 'shop') {
      activeView = renderShop({
        root: screens.shop, player, lifeDisplay: disp,
        actions: {
          ...common,
          onBuy: id => {
            const r = buyShopItem(player, id);
            if (r.ok) {
              player = r.player; persist(); audio.playSfx('coin'); renderMeta();
              const isLife = id === 'refill_lives' || id === 'unlimited_15m';
              pulseResourcePill(isLife ? 'lives' : 'coins');
              const msg = id === 'free_coins' ? `+${GAME_CONFIG.freeCoinAmount} Coins!` : id === 'refill_lives' ? 'Lives Full!' : '15m Unlimited!';
              showFloatingToast(msg, id === 'free_coins' ? 'gold' : '');
            }
          },
        },
      });
    } else if (activeScreen === 'toys') {
      activeView = renderToys({
        root: screens.toys, player, levels, subTab: toysSubTab, lifeDisplay: disp,
        actions: {
          ...common,
          onSwitchSubTab: s => { toysSubTab = s; renderMeta(); },
          onPlayLevel: lvl => startCampaignLevel(lvl),
        },
      });
    } else {
      activeView = null;
    }
  }

  async function launchEntry(entry, { bypassLifeCheck = false } = {}) {
    audio.unlock();
    player = syncLives(player);
    const disp = computeLifeDisplay(player);
    if (!bypassLifeCheck && !disp.unlimited && disp.lives <= 0) {
      openLives(() => launchEntry(entry, { bypassLifeCheck: false }));
      return;
    }
    activeEntry = entry;
    await playCurtainTransition(() => {
      showScreen('play');
      board.loadLevel(entry);
      board.setPaused(false);
    });
  }

  function startCampaignLevel(num, opts = {}) {
    const clamped = Math.max(1, Math.min(GAME_CONFIG.maxJumpLevel, Math.trunc(num)));
    return launchEntry({
      level: clamped,
      label: `Level ${clamped}`,
      modeType: 'levels',
      spec: getLevelSpec(dataset, clamped),
      shapes: dataset.shapes,
    }, opts);
  }

  function startDailyField(opts = {}) {
    const d = getDailyLevelSpec(dataset, calendarDayKey());
    return launchEntry({
      level: d.levelNumber,
      label: d.label,
      modeType: 'daily',
      spec: d.spec,
      shapes: dataset.shapes,
    }, opts);
  }

  function startEndless(round = 1, opts = {}) {
    endlessRound = Math.max(1, round);
    const e = getEndlessLevelSpec(dataset, endlessRound);
    return launchEntry({
      level: e.levelNumber,
      label: e.label,
      modeType: 'endless',
      spec: e.spec,
      shapes: dataset.shapes,
    }, opts);
  }

  function reloadActiveEntry(opts = {}) {
    if (!activeEntry) return startCampaignLevel(1, opts);
    return launchEntry(activeEntry, opts);
  }

  function openPause() {
    if (activeScreen !== 'play' || popups.isOpen()) return;
    const snap = board.getSnapshot();
    if (snap.mode !== 'live') return;
    board.setPaused(true);
    audio.setPaused(true);
    popups.openPausePopup({
      levelLabel: snap.modeType === 'levels' ? `Level ${snap.level}` : snap.label,
      settings: player.settings,
      moves: snap.moves,
      unlimited: computeLifeDisplay(player).unlimited,
      onToggle: toggleSetting,
      onResume: () => { audio.setPaused(false); board.setPaused(false); },
      onRestart: () => {
        audio.setPaused(false);
        if (snap.moves > 0) { player = spendLife(player).player; persist(); }
        reloadActiveEntry({ bypassLifeCheck: true });
      },
      onHome: () => {
        audio.setPaused(false);
        if (snap.moves > 0) { player = spendLife(player).player; persist(); }
        playCurtainTransition(() => showScreen('home'));
      },
    });
  }

  document.querySelector('#hud-pause').addEventListener('click', () => { audio.playSfx('uiClick'); openPause(); });
  document.querySelector('#btn-retry').addEventListener('click', () => {
    audio.playSfx('uiClick');
    reloadActiveEntry({ bypassLifeCheck: true });
  });
  btnSlowMo.addEventListener('click', () => {
    const spent = spendCoins(player, GAME_CONFIG.slowMoCoinCost);
    if (!spent.ok) return;
    if (board.activateSlowMo()) { player = spent.player; persist(); syncPlayHud(board.getSnapshot()); }
  });
  btnShield.addEventListener('click', () => {
    const spent = spendCoins(player, GAME_CONFIG.shieldCoinCost);
    if (!spent.ok) return;
    if (board.activateShield()) { player = spent.player; persist(); syncPlayHud(board.getSnapshot()); }
  });

  window.addEventListener('resize', () => board.resize());
  document.addEventListener('visibilitychange', () => {
    if (document.hidden && activeScreen === 'play' && !popups.isOpen()) openPause();
  });
  window.addEventListener('pointerdown', () => audio.unlock(), { once: true });

  // Horizontal swipe gesture between meta tabs (Shop <-> Home <-> Stages)
  appFrame?.addEventListener('pointerdown', e => {
    if (!(activeScreen in TAB_ORDER) || popups.isOpen()) return;
    if (e.target.closest('button, input, dialog')) return;
    swipeStart = { x: e.clientX, y: e.clientY, t: Date.now() };
  });
  appFrame?.addEventListener('pointerup', e => {
    if (!swipeStart) return;
    const dx = e.clientX - swipeStart.x;
    const dy = e.clientY - swipeStart.y;
    const dt = Date.now() - swipeStart.t;
    swipeStart = null;
    if (dt > 550 || Math.abs(dx) < 56 || Math.abs(dx) < Math.abs(dy) * 1.4) return;
    const idx = TAB_LIST.indexOf(activeScreen);
    const nextIdx = dx < 0 ? idx + 1 : idx - 1;
    if (nextIdx >= 0 && nextIdx < TAB_LIST.length) {
      audio.playSfx('uiClick');
      showScreen(TAB_LIST[nextIdx], { animate: true });
    }
  });

  setInterval(() => {
    const now = Date.now();
    player = syncLives(player, now);
    const disp = computeLifeDisplay(player, now);
    activeView?.updateLife?.(disp, now);
    popups.updateLiveLifeText(disp);
  }, 1000);

  const direct = Number(new URLSearchParams(location.search).get('level'));
  if (Number.isInteger(direct) && direct >= 1 && direct <= GAME_CONFIG.maxJumpLevel) {
    activeEntry = {
      level: direct,
      label: `Level ${direct}`,
      modeType: 'levels',
      spec: getLevelSpec(dataset, direct),
      shapes: dataset.shapes,
    };
    showScreen('play');
    board.loadLevel(activeEntry);
    board.setPaused(false);
  } else {
    showScreen('home');
  }

  window.__acreDebug = {
    getSnapshot: () => board.getSnapshot(),
    jumpLevel: n => startCampaignLevel(n, { bypassLifeCheck: true }),
    startDaily: () => startDailyField({ bypassLifeCheck: true }),
    startEndless: () => startEndless(1, { bypassLifeCheck: true }),
  };

  window.__gameSplash?.finish();
}

boot();
