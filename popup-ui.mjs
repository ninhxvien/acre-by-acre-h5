import { validateProfileName, RESCUE_COIN_COST } from './player.mjs';

const el = (tag, cls, text) => {
  const n = document.createElement(tag);
  if (cls) n.className = cls;
  if (text !== undefined) n.textContent = text;
  return n;
};

const img = (src, alt = '', cls = '') => {
  const i = document.createElement('img');
  i.src = src;
  i.alt = alt;
  if (cls) i.className = cls;
  return i;
};

export function createPopupManager({ audio } = {}) {
  const panel = document.querySelector('#game-panel');
  let generation = 0;
  let dismissHandler = null;
  let liveLifeEls = null;

  const sfx = name => audio?.playSfx?.(name);

  function closePopup(after, reason = 'dismiss') {
    if (!panel?.open || panel.dataset.closing) return;
    const token = ++generation;
    panel.dataset.closing = String(token);
    sfx('popupClose');
    liveLifeEls = null;
    const finish = () => {
      if (panel.dataset.closing !== String(token)) return;
      delete panel.dataset.closing;
      panel.classList.remove('is-closing');
      panel.close(reason);
      after?.();
    };
    panel.classList.add('is-closing');
    setTimeout(finish, 245);
  }

  panel.addEventListener('cancel', e => {
    e.preventDefault();
    if (panel.dataset.locked === '1') return;
    const cb = dismissHandler; dismissHandler = null;
    closePopup(cb, 'cancel');
  });

  panel.querySelector('.popup-close').addEventListener('click', () => {
    if (panel.dataset.locked === '1') return;
    const cb = dismissHandler; dismissHandler = null;
    closePopup(cb, 'close');
  });

  function openPanel({ title, kind = 'notice', content, actions = [], locked = false, onDismiss }) {
    const wasOpen = Boolean(panel.open && !panel.dataset.closing);
    generation++;
    delete panel.dataset.closing;
    panel.classList.remove('is-closing');
    panel.dataset.kind = kind;
    panel.dataset.locked = locked ? '1' : '0';
    dismissHandler = onDismiss || null;
    liveLifeEls = null;

    panel.querySelector('.popup-close-form').hidden = locked;
    panel.querySelector('#panel-title').textContent = title;

    const body = panel.querySelector('.panel-body');
    body.replaceChildren(typeof content === 'string' ? el('p', 'popup-note', content) : content);

    const bar = panel.querySelector('.panel-actions');
    bar.replaceChildren();
    for (const a of actions) {
      const btn = el('button', `plush-action ${a.tone || 'green'}`, a.label);
      btn.type = 'button';
      btn.disabled = Boolean(a.disabled);
      btn.addEventListener('click', () => {
        sfx('uiClick');
        if (a.keepOpen) a.act?.();
        else { dismissHandler = null; closePopup(() => a.act?.(), 'action'); }
      });
      bar.append(btn);
    }

    if (!wasOpen) {
      sfx('popupOpen');
      panel.showModal();
    }
  }

  function buildToggles(settings, onToggle) {
    const row = el('div', 'settings-orbs');
    for (const [key, label, iconOn, iconOff] of [
      ['sound', 'Sound', '🔊', '🔇'],
      ['music', 'Music', '🎵', '🔕'],
      ['vibration', 'Vibrate', '📳', '📴'],
      ['eyeCare', 'Eye Care', '👁', '✨'],
    ]) {
      const col = el('div', 'settings-orb-col');
      const btn = el('button', 'settings-orb');
      btn.type = 'button';
      const sync = on => { btn.setAttribute('aria-pressed', String(on)); btn.textContent = on ? iconOn : iconOff; };
      sync(Boolean(settings[key]));
      btn.addEventListener('click', () => { sync(onToggle(key)); sfx('uiClick'); });
      col.append(btn, el('span', '', label));
      row.append(col);
    }
    return row;
  }

  function confirmLifeLoss(actionLabel, onConfirm, onCancel) {
    const box = el('div', 'popup-story');
    box.append(img('assets/icon_droplet_cracked.png', 'Lose Energy', 'popup-art'), el('p', 'popup-note', 'Leaving mid-field costs 1 energy droplet.'));
    openPanel({
      title: 'Leave Arena?',
      kind: 'confirm-life',
      content: box,
      onDismiss: onCancel,
      actions: [
        { label: `Yes, ${actionLabel}`, tone: 'red', act: onConfirm },
        { label: 'Keep Cutting', tone: 'green', act: onCancel },
      ],
    });
  }

  return {
    openPanel,
    closePopup,
    isOpen: () => Boolean(panel?.open && !panel.dataset.closing),
    updateLiveLifeText(disp) {
      if (!liveLifeEls || !panel?.open || panel.dataset.kind !== 'lives') return;
      liveLifeEls.main.textContent = disp.unlimited ? `Unlimited (${disp.sub})` : `${disp.lives} / 5 Droplets`;
      liveLifeEls.sub.textContent = disp.isFull ? 'Energy is full!' : `Next droplet in ${disp.sub}`;
    },
    openPausePopup({ levelLabel, settings, moves, unlimited, onToggle, onResume, onRestart, onHome }) {
      const frag = document.createDocumentFragment();
      frag.append(el('p', 'popup-sub', levelLabel), buildToggles(settings, onToggle));
      const pair = el('div', 'pause-pair');
      const rBtn = el('button', 'plush-action blue', '↻ Restart');
      rBtn.type = 'button';
      rBtn.addEventListener('click', () => {
        sfx('uiClick');
        if (moves > 0 && !unlimited) confirmLifeLoss('Restart', onRestart, () => this.openPausePopup({ levelLabel, settings, moves, unlimited, onToggle, onResume, onRestart, onHome }));
        else { dismissHandler = null; closePopup(onRestart); }
      });
      const hBtn = el('button', 'plush-action blue', '⌂ Home');
      hBtn.type = 'button';
      hBtn.addEventListener('click', () => {
        sfx('uiClick');
        if (moves > 0 && !unlimited) confirmLifeLoss('Go Home', onHome, () => this.openPausePopup({ levelLabel, settings, moves, unlimited, onToggle, onResume, onRestart, onHome }));
        else { dismissHandler = null; closePopup(onHome); }
      });
      pair.append(rBtn, hBtn);
      frag.append(pair);
      openPanel({ title: 'Paused', kind: 'pause', content: frag, onDismiss: onResume, actions: [{ label: '▶ Resume', tone: 'green', act: onResume }] });
    },
    openSettingsPopup({ settings, currentLevel, maxLevel, onToggle, onToggleFps, onJumpLevel, onResetProgress }) {
      const frag = document.createDocumentFragment();
      frag.append(buildToggles(settings, onToggle));
      const extra = el('div', 'settings-extra');
      const row1 = el('div', 'settings-row');
      const fpsBtn = el('button', 'mini-btn', settings.showFps ? 'FPS: ON' : 'FPS: OFF');
      fpsBtn.type = 'button';
      fpsBtn.addEventListener('click', () => { fpsBtn.textContent = onToggleFps() ? 'FPS: ON' : 'FPS: OFF'; sfx('uiClick'); });

      const input = document.createElement('input');
      input.type = 'number';
      input.min = '1';
      input.max = String(maxLevel);
      input.value = String(currentLevel);
      input.className = 'popup-input';
      input.setAttribute('aria-label', 'Jump to level number');

      const goBtn = el('button', 'mini-btn', 'Play Lv');
      goBtn.type = 'button';
      goBtn.addEventListener('click', () => {
        const target = Math.max(1, Math.min(maxLevel, Math.trunc(Number(input.value) || 1)));
        dismissHandler = null;
        closePopup(() => onJumpLevel(target));
      });
      row1.append(fpsBtn, input, goBtn);

      const row2 = el('div', 'settings-row');
      for (const preset of [653, 786, 843, 874, 933]) {
        const b = el('button', 'mini-btn', `Lv.${preset}`);
        b.type = 'button';
        b.addEventListener('click', () => { dismissHandler = null; closePopup(() => onJumpLevel(preset)); });
        row2.append(b);
      }

      let armed = false;
      const resetBtn = el('button', 'mini-btn warn', 'Reset Progress');
      resetBtn.type = 'button';
      resetBtn.addEventListener('click', () => {
        if (!armed) { armed = true; resetBtn.textContent = 'Tap Again to Confirm'; return; }
        dismissHandler = null; closePopup(onResetProgress);
      });
      extra.append(row1, el('p', 'popup-sub', 'Featured Store Arenas:'), row2, resetBtn);
      frag.append(extra);
      openPanel({ title: 'Settings', kind: 'settings', content: frag, actions: [{ label: 'Done', tone: 'green' }] });
    },
    openWinPopup({ levelLabel, capturedPercent, awarded, firstCompletion, nextLabel, onNext, onReplay, onHome }) {
      const box = el('div', 'popup-story');
      const stat = el('div', 'popup-stat-box');
      stat.append(
        el('div', 'popup-ring', `${capturedPercent}%`),
        el('div', '', `${levelLabel} Secured!`)
      );
      const pill = el('div', 'popup-coin-pill');
      pill.append(img('assets/icon_coin.png', 'Coins'), el('span', '', `+${awarded} COINS`));
      box.append(
        img('assets/icon_crown.png', 'Victory', 'popup-art'),
        stat,
        pill,
        el('p', 'popup-sub', firstCompletion ? 'First clear territory bonus!' : 'Arena replay bonus')
      );
      openPanel({
        title: 'Level Complete',
        kind: 'win',
        locked: true,
        content: box,
        actions: [
          { label: `» ${nextLabel}`, tone: 'green', act: onNext },
          { label: '↻ Replay', tone: 'blue', act: onReplay },
          { label: '⌂ Home', tone: 'blue', act: onHome },
        ],
      });
    },
    openLosePopup({ levelLabel, freeRescueLeft, coins, onRescueFree, onRescueCoins, onRetry, onHome }) {
      const box = el('div', 'popup-story');
      box.append(
        img('assets/icon_droplet_cracked.png', 'Revive', 'popup-art'),
        el('p', 'popup-note', 'Don\'t give up! Continue right where you left off.'),
        el('p', 'popup-sub', `${levelLabel} · ${coins.toLocaleString()} Coins`)
      );
      openPanel({
        title: 'Revive',
        kind: 'lose',
        locked: true,
        content: box,
        actions: [
          freeRescueLeft
            ? { label: '▶ Revive · FREE (+1 Shield)', tone: 'amber', act: onRescueFree }
            : { label: `▶ Revive · ${RESCUE_COIN_COST} Coins`, tone: 'amber', disabled: coins < RESCUE_COIN_COST, act: onRescueCoins },
          { label: '↻ Retry (-1 Droplet)', tone: 'blue', act: onRetry },
          { label: '⌂ Home', tone: 'red', act: onHome },
        ],
      });
    },
    openDailyPopup({ status, onClaim, onPlayDaily }) {
      const box = el('div', 'popup-story');
      const grid = el('div', 'daily-grid');
      status.rewards.forEach((amt, idx) => {
        const cell = el('div', 'daily-cell');
        if (idx === status.dayIndex && status.canClaim) cell.classList.add('current');
        else if (idx < (status.streak % 7)) cell.classList.add('claimed');
        cell.append(el('span', '', `Day ${idx + 1}`), img('assets/icon_coin.png', ''), el('b', '', `+${amt}`));
        grid.append(cell);
      });
      box.append(grid, el('p', 'popup-sub', status.canClaim ? `Claim +${status.rewards[status.dayIndex]} Coins & challenge today's field!` : 'Daily bonus claimed · Challenge today\'s special field!'));
      const actions = [];
      if (status.canClaim) actions.push({ label: `Claim +${status.rewards[status.dayIndex]} Coins`, tone: 'amber', act: onClaim });
      actions.push({ label: '▶ Play Daily Field', tone: 'green', act: onPlayDaily });
      openPanel({ title: 'Daily Challenge', kind: 'daily', content: box, actions });
    },
    openLivesPopup({ display, coins, onRefill, onOpenShop }) {
      const box = el('div', 'popup-story');
      const main = el('p', 'popup-note', display.unlimited ? `Unlimited (${display.sub})` : `${display.lives} / 5 Droplets`);
      const sub = el('p', 'popup-sub', display.isFull ? 'Energy is full!' : `Next droplet in ${display.sub}`);
      liveLifeEls = { main, sub };
      box.append(img('assets/icon_droplet.png', 'Energy', 'popup-art'), main, sub);
      const actions = !display.isFull && !display.unlimited
        ? [{ label: 'Refill Full · 150 Coins', tone: 'green', disabled: coins < 150, act: onRefill }, { label: 'Open Shop', tone: 'amber', act: onOpenShop }]
        : [{ label: 'Ready!', tone: 'green' }];
      openPanel({ title: 'Energy Droplets', kind: 'lives', content: box, actions });
    },
    openProfilePopup({ player, stats, onSaveName }) {
      const box = el('div', 'popup-story');
      const input = document.createElement('input');
      input.className = 'popup-input'; input.value = player.name; input.maxLength = 24;
      const err = el('p', 'popup-sub', ''); err.style.color = '#fb7185';
      box.append(img('assets/hero_crab.png', 'Profile', 'popup-art'), input, err, el('p', 'popup-sub', `Cleared: ${stats.completed}/${stats.totalLevels} · Arenas: ${stats.unlocked}/${stats.catalogTotal}`));
      openPanel({
        title: 'Pilot Profile',
        kind: 'profile',
        content: box,
        actions: [{
          label: 'Save Name',
          tone: 'green',
          keepOpen: true,
          act: () => {
            const c = validateProfileName(input.value);
            if (!c.valid) { err.textContent = c.error; return; }
            onSaveName(c.value); closePopup();
          },
        }],
      });
    },
  };
}
