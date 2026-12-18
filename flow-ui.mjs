/**
 * Home screen renderer for Quarantine Cut:
 * big neon outlined "Quarantine Cut" logo (SVG) with virus + laser slash motif,
 * top-right gear, and 3 large pill buttons: Level X >, Daily Challenge >,
 * Endless Mode (locked until Level 51).
 */
import { svgIcon, svgMarkup } from './ui-icons.mjs?v=15';

const el = (tag, cls, text) => {
  const n = document.createElement(tag);
  if (cls) n.className = cls;
  if (text !== undefined) n.textContent = text;
  return n;
};

function logoSvgMarkup() {
  return `
<svg class="home-logo-svg" viewBox="0 0 540 380" aria-label="Quarantine Cut">
  <defs>
    <linearGradient id="qcTopGrad" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0%" stop-color="#c9fbff"/><stop offset="45%" stop-color="#4fe6ff"/><stop offset="100%" stop-color="#2a7dff"/>
    </linearGradient>
    <linearGradient id="qcCutGrad" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0%" stop-color="#fff58a"/><stop offset="42%" stop-color="#ffd13a"/><stop offset="100%" stop-color="#ff8a1f"/>
    </linearGradient>
    <linearGradient id="qcSlashGrad" x1="0" y1="0" x2="1" y2="0">
      <stop offset="0%" stop-color="#5ef2ff"/><stop offset="50%" stop-color="#ffffff"/><stop offset="100%" stop-color="#ff5bc8"/>
    </linearGradient>
    <linearGradient id="orbitGrad" x1="0" y1="0" x2="1" y2="0">
      <stop offset="0%" stop-color="#3fe4ff"/><stop offset="35%" stop-color="#b46bff"/><stop offset="70%" stop-color="#ff53c8"/><stop offset="100%" stop-color="#ffb347"/>
    </linearGradient>
    <filter id="logoGlow" x="-25%" y="-25%" width="150%" height="150%">
      <feGaussianBlur stdDeviation="9" result="b"/>
      <feMerge><feMergeNode in="b"/><feMergeNode in="SourceGraphic"/></feMerge>
    </filter>
  </defs>

  <!-- orbit ring behind the wordmark -->
  <g transform="rotate(-6 270 190)">
    <ellipse cx="270" cy="192" rx="250" ry="58" fill="none" stroke="url(#orbitGrad)" stroke-width="9" stroke-linecap="round" opacity="0.95"/>
    <ellipse cx="270" cy="192" rx="250" ry="58" fill="none" stroke="#ffe9ff" stroke-width="2" opacity="0.55"/>
  </g>

  <!-- Quarantine -->
  <g transform="rotate(-4 270 128)" font-family="Titan One, Fredoka, sans-serif" font-weight="900" text-anchor="middle">
    <text x="270" y="156" font-size="96" fill="#a51dff" stroke="#a51dff" stroke-width="28" stroke-linejoin="round" opacity="0.55" filter="url(#logoGlow)">Quarantine</text>
    <text x="270" y="156" font-size="96" fill="#6d16cf" stroke="#6d16cf" stroke-width="19" stroke-linejoin="round">Quarantine</text>
    <text x="270" y="156" font-size="96" fill="#e57bff" stroke="#e57bff" stroke-width="8" stroke-linejoin="round" opacity="0.85">Quarantine</text>
    <text x="270" y="156" font-size="96" fill="url(#qcTopGrad)">Quarantine</text>
  </g>

  <!-- CUT -->
  <g transform="rotate(2 270 282)" font-family="Titan One, Fredoka, sans-serif" text-anchor="middle">
    <text x="270" y="328" font-size="148" fill="#a51dff" stroke="#a51dff" stroke-width="38" stroke-linejoin="round" opacity="0.55" filter="url(#logoGlow)">CUT</text>
    <text x="270" y="328" font-size="148" fill="#6d16cf" stroke="#6d16cf" stroke-width="26" stroke-linejoin="round">CUT</text>
    <text x="270" y="328" font-size="148" fill="#e57bff" stroke="#e57bff" stroke-width="10" stroke-linejoin="round" opacity="0.85">CUT</text>
    <text x="270" y="328" font-size="148" fill="url(#qcCutGrad)">CUT</text>
  </g>

  <!-- laser slash under CUT -->
  <g filter="url(#logoGlow)">
    <path d="M96 346 L444 300" stroke="url(#qcSlashGrad)" stroke-width="8" stroke-linecap="round"/>
    <path d="M96 346 L444 300" stroke="#ffffff" stroke-width="2.4" stroke-linecap="round" opacity="0.9"/>
  </g>

  <!-- virus particle + clean orb -->
  <g transform="translate(62 214)">
    <circle r="24" fill="#3a0a2a" stroke="#ff3b9c" stroke-width="6"/>
    ${Array.from({ length: 10 }, (_, i) => {
      const a = (Math.PI * 2 * i) / 10;
      const x1 = Math.cos(a) * 25, y1 = Math.sin(a) * 25;
      const x2 = Math.cos(a) * 34, y2 = Math.sin(a) * 34;
      return `<line x1="${x1.toFixed(1)}" y1="${y1.toFixed(1)}" x2="${x2.toFixed(1)}" y2="${y2.toFixed(1)}" stroke="#ff3b9c" stroke-width="5" stroke-linecap="round"/>`;
    }).join('')}
    <circle r="8" fill="#ffd9ef"/>
  </g>
  <circle cx="480" cy="176" r="22" fill="#1d5bff" stroke="#8cf2ff" stroke-width="7"/>
  <circle cx="480" cy="176" r="7" fill="#d9fbff"/>
  <path d="M448 232 l5 12 12 5 -12 5 -5 12 -5-12 -12-5 12-5Z" fill="#ffd95a"/>
  <path d="M118 96 l4 9 9 4 -9 4 -4 9 -4-9 -9-4 9-4Z" fill="#5ef2ff"/>
</svg>`;
}

export function renderHome({ root, nextLevel, dailyStatus, endlessUnlocked, actions }) {
  const frag = document.createDocumentFragment();

  const top = el('header', 'home-top');
  const gear = el('button', 'gear-btn');
  gear.type = 'button';
  gear.setAttribute('aria-label', 'Settings');
  const gearImg = document.createElement('img');
  gearImg.src = 'assets/icon_settings.png';
  gearImg.alt = 'Settings';
  gear.append(gearImg);
  gear.addEventListener('click', actions.onSettings);
  top.append(gear);

  const logoWrap = el('div', 'home-logo-wrap');
  logoWrap.innerHTML = logoSvgMarkup();
  if (typeof actions.onLogo === 'function') logoWrap.addEventListener('click', actions.onLogo);

  const actionsWrap = el('div', 'home-actions');

  const lvlBtn = el('button', 'home-pill gold');
  lvlBtn.type = 'button';
  lvlBtn.append(el('span', 'pill-text', `Level ${nextLevel}`), svgIcon('chevron', 28, 'ui-svg pill-arrow'));
  lvlBtn.addEventListener('click', () => actions.onPlayLevel(nextLevel));
  actionsWrap.append(lvlBtn);

  const dailyBtn = el('button', 'home-pill pink');
  dailyBtn.type = 'button';
  const calIco = el('span', 'pill-icon');
  calIco.innerHTML = svgMarkup('calendar', 34);
  dailyBtn.append(calIco, el('span', 'pill-text', 'Daily Challenge'), svgIcon('chevron', 28, 'ui-svg pill-arrow'));
  if (dailyStatus?.canClaim) dailyBtn.append(el('span', 'notif-dot'));
  dailyBtn.addEventListener('click', actions.onDaily);
  actionsWrap.append(dailyBtn);

  const endBtn = el('button', `home-pill ${endlessUnlocked ? 'blue' : 'teal locked'}`);
  endBtn.type = 'button';
  const infIco = el('span', 'pill-icon');
  infIco.innerHTML = svgMarkup('infinityBox', 34);
  const copy = el('span', 'pill-copy');
  copy.append(el('strong', '', 'Endless Mode'));
  if (!endlessUnlocked) copy.append(el('small', '', 'UNLOCKS AT LEVEL 51'));
  endBtn.append(infIco, copy);
  if (endlessUnlocked) endBtn.append(svgIcon('chevron', 28, 'ui-svg pill-arrow'));
  else {
    const lockWrap = el('span', 'pill-lock');
    lockWrap.innerHTML = svgMarkup('lock', 32);
    endBtn.append(lockWrap);
  }
  endBtn.addEventListener('click', actions.onEndless);
  actionsWrap.append(endBtn);

  frag.append(top, logoWrap, actionsWrap);
  root.replaceChildren(frag);
}
