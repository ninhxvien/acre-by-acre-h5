/**
 * Home screen renderer for Acre by Acre — rebuilt to match the reference video:
 * big neon outlined "Acre by Acre" logo (SVG), ADS badge, top-right gear,
 * and 3 large pill buttons: Level X >, Daily Challenge >, Endless Mode (lock until Lv 51).
 */
import { svgIcon, svgMarkup } from './ui-icons.mjs?v=13';

const el = (tag, cls, text) => {
  const n = document.createElement(tag);
  if (cls) n.className = cls;
  if (text !== undefined) n.textContent = text;
  return n;
};

function logoSvgMarkup() {
  return `
<svg class="home-logo-svg" viewBox="0 0 540 380" aria-label="Acre by Acre">
  <defs>
    <linearGradient id="acreTopGrad" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0%" stop-color="#fff58a"/><stop offset="42%" stop-color="#ffd13a"/><stop offset="100%" stop-color="#ff911f"/>
    </linearGradient>
    <linearGradient id="acreBotGrad" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0%" stop-color="#8ef6ff"/><stop offset="46%" stop-color="#45c6ff"/><stop offset="100%" stop-color="#2c7bff"/>
    </linearGradient>
    <linearGradient id="byGrad" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0%" stop-color="#f3dcff"/><stop offset="55%" stop-color="#c49cff"/><stop offset="100%" stop-color="#8757ff"/>
    </linearGradient>
    <linearGradient id="orbitGrad" x1="0" y1="0" x2="1" y2="0">
      <stop offset="0%" stop-color="#3fe4ff"/><stop offset="35%" stop-color="#b46bff"/><stop offset="70%" stop-color="#ff53c8"/><stop offset="100%" stop-color="#ffb347"/>
    </linearGradient>
    <filter id="logoGlow" x="-25%" y="-25%" width="150%" height="150%">
      <feGaussianBlur stdDeviation="9" result="b"/>
      <feMerge><feMergeNode in="b"/><feMergeNode in="SourceGraphic"/></feMerge>
    </filter>
  </defs>

  <!-- orbit rings behind letters -->
  <g transform="rotate(-8 270 190)">
    <ellipse cx="270" cy="190" rx="246" ry="56" fill="none" stroke="url(#orbitGrad)" stroke-width="9" stroke-linecap="round" opacity="0.95"/>
    <ellipse cx="270" cy="190" rx="246" ry="56" fill="none" stroke="#ffe9ff" stroke-width="2" opacity="0.55"/>
  </g>

  <!-- top Acre -->
  <g transform="rotate(-6 270 118)" font-family="Titan One, Fredoka, sans-serif" font-weight="900" text-anchor="middle">
    <text x="270" y="152" font-size="128" fill="#a51dff" stroke="#a51dff" stroke-width="34" stroke-linejoin="round" opacity="0.55" filter="url(#logoGlow)">Acre</text>
    <text x="270" y="152" font-size="128" fill="#6d16cf" stroke="#6d16cf" stroke-width="22" stroke-linejoin="round">Acre</text>
    <text x="270" y="152" font-size="128" fill="#e57bff" stroke="#e57bff" stroke-width="9" stroke-linejoin="round" opacity="0.85">Acre</text>
    <text x="270" y="152" font-size="128" fill="url(#acreTopGrad)">Acre</text>
  </g>

  <!-- by -->
  <g font-family="Titan One, Fredoka, sans-serif" text-anchor="middle">
    <text x="270" y="206" font-size="58" fill="#6d16cf" stroke="#6d16cf" stroke-width="16" stroke-linejoin="round">by</text>
    <text x="270" y="206" font-size="58" fill="#e57bff" stroke="#e57bff" stroke-width="6" stroke-linejoin="round" opacity="0.8">by</text>
    <text x="270" y="206" font-size="58" fill="url(#byGrad)">by</text>
  </g>

  <!-- bottom Acre -->
  <g transform="rotate(3 270 292)" font-family="Titan One, Fredoka, sans-serif" text-anchor="middle">
    <text x="270" y="328" font-size="140" fill="#a51dff" stroke="#a51dff" stroke-width="36" stroke-linejoin="round" opacity="0.55" filter="url(#logoGlow)">Acre</text>
    <text x="270" y="328" font-size="140" fill="#6d16cf" stroke="#6d16cf" stroke-width="24" stroke-linejoin="round">Acre</text>
    <text x="270" y="328" font-size="140" fill="#e57bff" stroke="#e57bff" stroke-width="9" stroke-linejoin="round" opacity="0.85">Acre</text>
    <text x="270" y="328" font-size="140" fill="url(#acreBotGrad)">Acre</text>
  </g>

  <!-- planet dots + sparkles -->
  <circle cx="64" cy="222" r="23" fill="#1d5bff" stroke="#8cf2ff" stroke-width="7"/>
  <circle cx="64" cy="222" r="7" fill="#d9fbff"/>
  <circle cx="478" cy="166" r="21" fill="#ff2d9b" stroke="#ffc7ee" stroke-width="6"/>
  <circle cx="478" cy="166" r="6" fill="#fff0fa"/>
  <path d="M128 262 l5 12 12 5 -12 5 -5 12 -5-12 -12-5 12-5Z" fill="#ffd95a"/>
  <path d="M406 106 l4 9 9 4 -9 4 -4 9 -4-9 -9-4 9-4Z" fill="#ff8ae0"/>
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
  const ads = el('button', 'logo-ads-badge', 'ADS');
  ads.type = 'button';
  ads.setAttribute('aria-label', 'Remove ads');
  ads.addEventListener('click', actions.onNoAds);
  logoWrap.append(ads);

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
