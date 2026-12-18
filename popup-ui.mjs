/**
 * Popup manager for Quarantine Cut:
 * Daily calendar, Settings, SO CLOSE! (lose), How to Play, Support, Restore.
 */
import { svgMarkup } from './ui-icons.mjs?v=18';

const el = (tag, cls, text) => {
  const n = document.createElement(tag);
  if (cls) n.className = cls;
  if (text !== undefined) n.textContent = text;
  return n;
};
const html = (tag, cls, markup) => {
  const n = el(tag, cls);
  n.innerHTML = markup;
  return n;
};

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const WEEKDAYS = ['Su', 'Mo', 'Tu', 'We', 'Th', 'Fr', 'Sa'];

export function createPopupManager({ audio } = {}) {
  const panel = document.querySelector('#game-panel');
  const card = panel.querySelector('#panel-card');
  const content = panel.querySelector('#panel-content');
  const closeBtn = panel.querySelector('#panel-close');
  let state = { onDismiss: null, locked: false };
  let activeCleanup = null;

  const sfx = name => audio?.playSfx?.(name);

  function runCleanup() {
    const fn = activeCleanup;
    activeCleanup = null;
    if (fn) { try { fn(); } catch {} }
  }

  function closePopup(reason = 'close') {
    if (!panel.open) return;
    panel.close(reason);
    const cb = state.onDismiss;
    state = { onDismiss: null, locked: false };
    cb?.();
  }

  function openPanel({ kind = 'default', node, locked = false, onDismiss = null }) {
    runCleanup();
    state = { onDismiss, locked };
    panel.dataset.kind = kind;
    card.dataset.kind = kind;
    closeBtn.hidden = locked;
    content.replaceChildren(node);
    if (!panel.open) {
      sfx('popupOpen');
      panel.showModal();
    }
  }

  closeBtn.addEventListener('click', () => {
    if (state.locked) return;
    sfx('uiClick');
    closePopup('x');
  });
  panel.addEventListener('cancel', e => {
    e.preventDefault();
    if (state.locked) return;
    closePopup('cancel');
  });

  function openDaily({ now = Date.now(), onPlay }) {
    const d = new Date(now);
    const year = d.getFullYear();
    const month = d.getMonth();
    const today = d.getDate();
    const firstDow = new Date(year, month, 1).getDay();
    const daysInMonth = new Date(year, month + 1, 0).getDate();

    const box = el('div', 'v-daily');
    box.append(el('h2', 'v-title', 'DAILY CHALLENGE'));
    box.append(el('div', 'cal-month', `${MONTHS[month]} ${year}`));

    const weekRow = el('div', 'cal-weekdays');
    WEEKDAYS.forEach((w, i) => {
      const s = el('span', `cal-weekday${i === 0 ? ' sun' : i === 6 ? ' sat' : ''}`, w);
      weekRow.append(s);
    });
    box.append(weekRow);

    const grid = el('div', 'cal-grid');
    for (let i = 0; i < firstDow; i++) grid.append(el('div', 'cal-cell empty'));
    for (let day = 1; day <= daysInMonth; day++) {
      const col = (firstDow + day - 1) % 7;
      const weekend = col === 0 || col === 6;
      const isToday = day === today;
      const isPast = day < today;
      const isFuture = day > today;
      const cell = el('div', 'cal-cell' + (weekend ? ' weekend' : '') + (isToday ? ' today' : isPast ? ' past' : '') + (isFuture ? ' future' : ''));
      cell.append(el('span', 'cal-num', String(day)));
      if (weekend) cell.append(html('span', 'cal-skull', svgMarkup('skull', 15)));
      grid.append(cell);
    }
    box.append(grid);

    const playBtn = el('button', 'v-btn gold cal-play', 'PLAY');
    playBtn.type = 'button';
    playBtn.addEventListener('click', () => {
      sfx('uiClick');
      closePopup('play');
      onPlay();
    });
    box.append(playBtn);
    openPanel({ kind: 'daily', node: box });
  }

  function buildToggleRow(label, pressed, onTap) {
    const row = el('div', 'set-row');
    row.append(el('span', 'set-label', label));
    const btn = el('button', 'v-toggle');
    btn.type = 'button';
    btn.setAttribute('aria-label', label);
    btn.setAttribute('aria-pressed', String(Boolean(pressed)));
    btn.addEventListener('click', () => onTap(btn));
    row.append(btn);
    return row;
  }

  function openSettings({ settings, muted = false, subscribeMute = null, onToggle, onHome, onHowTo, onSupport, onRestore, onClose }) {
    const box = el('div', 'v-settings');
    box.classList.toggle('cg-muted', Boolean(muted));
    box.append(el('h2', 'v-title', 'SETTINGS'));
    const rows = el('div', 'set-rows');
    for (const [key, label] of [['music', 'MUSIC'], ['sound', 'AUDIO'], ['vibration', 'VIBRATE']]) {
      rows.append(buildToggleRow(label, settings[key], btn => {
        const on = onToggle(key);
        btn.setAttribute('aria-pressed', String(Boolean(on)));
      }));
    }
    box.append(rows);

    // Shown while CrazyGames' own mute setting silences audio (SDK.game.settings.muteAudio)
    const muteHint = el('div', 'cg-mute-hint', 'MUTED BY CRAZYGAMES');
    muteHint.setAttribute('role', 'status');
    muteHint.hidden = !muted;
    box.append(muteHint);

    const pair = el('div', 'set-pair');
    const howBtn = el('button', 'v-btn dark', 'HOW TO PLAY');
    howBtn.type = 'button'; howBtn.addEventListener('click', () => { sfx('uiClick'); onHowTo(); });
    const supBtn = el('button', 'v-btn dark', 'SUPPORT');
    supBtn.type = 'button'; supBtn.addEventListener('click', () => { sfx('uiClick'); onSupport(); });
    pair.append(howBtn, supBtn);
    box.append(pair);

    box.append(el('div', 'v-divider'));

    const homeBtn = el('button', 'v-btn outline-gold', 'HOME');
    homeBtn.type = 'button'; homeBtn.addEventListener('click', () => { sfx('uiClick'); onHome(); });
    box.append(homeBtn);

    const restoreBtn = el('button', 'v-btn dark restore-btn', 'RESTORE PURCHASES');
    restoreBtn.type = 'button'; restoreBtn.addEventListener('click', () => { sfx('uiClick'); onRestore(); });
    box.append(restoreBtn);

    box.append(el('div', 'v-version', 'QUARANTINE CUT v1.0'));
    let unsubscribe = null;
    const cleanup = () => { const fn = unsubscribe; unsubscribe = null; try { fn?.(); } catch {} };
    openPanel({ kind: 'settings', node: box, onDismiss: () => { cleanup(); onClose?.(); } });
    activeCleanup = cleanup;
    if (typeof subscribeMute === 'function') {
      unsubscribe = subscribeMute(isMuted => {
        muteHint.hidden = !isMuted;
        box.classList.toggle('cg-muted', Boolean(isMuted));
      });
    }
  }

  function openLose({ filledPct, leftPct, onContinue, onNoThanks }) {
    const box = el('div', 'v-lose');
    box.append(el('h2', 'v-title lose-title', 'SO CLOSE!'));
    box.append(el('p', 'lose-line', `FILLED ${filledPct}%`));
    const leftLine = el('p', 'lose-line lose-left');
    leftLine.append(el('span', 'pink', `${leftPct}%`), el('span', '', ' LEFT!'));
    box.append(leftLine);

    const contBtn = el('button', 'v-btn gold continue-btn');
    contBtn.type = 'button';
    contBtn.append(el('span', '', 'CONTINUE'), html('span', 'clapper-ico', svgMarkup('clapper', 28)));
    contBtn.addEventListener('click', () => {
      sfx('uiClick');
      closePopup('continue');
      onContinue();
    });
    box.append(contBtn);

    const noBtn = el('button', 'v-btn-link no-thanks', 'NO THANKS');
    noBtn.type = 'button';
    noBtn.addEventListener('click', () => {
      sfx('uiClick');
      closePopup('nothanks');
      onNoThanks();
    });
    box.append(noBtn);
    setTimeout(() => { if (panel.open && box.isConnected) noBtn.classList.add('show'); }, 900);

    openPanel({ kind: 'lose', node: box, locked: true });
  }

  function openInfo({ title, lines, button = 'OK', onClose, kind = 'info' }) {
    const box = el('div', 'v-info');
    box.append(el('h2', 'v-title', title));
    for (const line of lines) box.append(el('p', 'info-line', line));
    const okBtn = el('button', 'v-btn gold', button);
    okBtn.type = 'button';
    okBtn.addEventListener('click', () => { sfx('uiClick'); closePopup('ok'); onClose?.(); });
    box.append(okBtn);
    openPanel({ kind, node: box, onDismiss: onClose });
  }

  return {
    openDaily,
    openSettings,
    openLose,
    openHowTo: ({ onClose }) => openInfo({
      title: 'HOW TO PLAY',
      kind: 'howto',
      lines: [
        'Hold anywhere to fire your laser line inward — the antibody orb stops while it cuts.',
        'Release early to retract the line.',
        'When the line reaches the opposite border, the clean side joins your territory.',
        'Viruses touching your line cost 1 antibody. Isolate them in a claimed zone to purge them, and sterilize 90% of the arena to clear the level!',
      ],
      button: 'GOT IT',
      onClose,
    }),
    openSupport: ({ onClose }) => openInfo({
      title: 'SUPPORT',
      kind: 'support',
      lines: ['Need help with Quarantine Cut?', 'Email: support@quarantinecut.game', 'We usually reply within 24 hours.'],
      button: 'CLOSE',
      onClose,
    }),
    openRestore: ({ onClose }) => openInfo({
      title: 'RESTORE',
      kind: 'restore',
      lines: ['No previous purchases were found on this device.'],
      button: 'OK',
      onClose,
    }),
    openNotice: ({ title, message, button = 'OK', onClose }) => openInfo({ title, lines: [message], button, onClose }),
    isOpen: () => panel.open,
    closePopup,
  };
}
