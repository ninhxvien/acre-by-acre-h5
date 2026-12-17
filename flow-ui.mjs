import { GAME_CONFIG } from './config.mjs';
import { nextUncompleted, isLevelUnlocked } from './flow-state.mjs';
import { SHOP_ITEMS, FREE_COIN_COOLDOWN_MS, formatCountdownMMSS } from './player.mjs';
import { svgIcon } from './ui-icons.mjs';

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

function buildTopBar({ player, lifeDisplay, onLives, onShop, onSettings }) {
  const bar = el('header', 'top-bar');

  const lPill = el('button', 'top-pill is-lives');
  lPill.type = 'button';
  const lMain = el('span', 'top-pill-main');
  const lStrong = el('strong', '', lifeDisplay.label);
  const lSmall = el('small', '', lifeDisplay.sub);
  lMain.append(lStrong, lSmall);
  const lBadge = el('span', 'top-pill-plus');
  if (lifeDisplay.isFull) lBadge.append(svgIcon('check', 13));
  else lBadge.textContent = '+';
  lPill.append(img('assets/icon_droplet.png', 'Lives'), lMain, lBadge);
  lPill.addEventListener('click', onLives);

  const cPill = el('button', 'top-pill is-coins');
  cPill.type = 'button';
  const cMain = el('span', 'top-pill-main');
  cMain.append(el('strong', '', Number(player.coins).toLocaleString()), el('small', '', 'Coins'));
  cPill.append(img('assets/icon_coin.png', 'Coins'), cMain, el('span', 'top-pill-plus', '+'));
  cPill.addEventListener('click', onShop);

  const sBtn = el('button', 'top-icon-btn');
  sBtn.type = 'button';
  sBtn.setAttribute('aria-label', 'Settings');
  sBtn.append(img('assets/icon_settings.png', 'Settings'));
  sBtn.addEventListener('click', onSettings);

  bar.append(lPill, cPill, sBtn);
  return { bar, lStrong, lSmall };
}

function buildDock({ activeTab, onSwitchTab }) {
  const nav = el('nav', 'bottom-dock');
  for (const [id, iconSrc, label] of [
    ['shop', 'assets/tab_shop.png', 'Shop'],
    ['home', 'assets/tab_home.png', 'Home'],
    ['toys', 'assets/tab_stages.png', 'Stages'],
  ]) {
    const btn = el('button', `dock-tab${activeTab === id ? ' active' : ''}`);
    btn.type = 'button';
    btn.append(img(iconSrc, label), el('span', '', label));
    btn.addEventListener('click', () => onSwitchTab(id));
    nav.append(btn);
  }
  return nav;
}

function makeDots(activeIdx) {
  const wrap = el('div', 'mode-dots');
  for (let i = 0; i < 3; i++) wrap.append(el('i', i === activeIdx ? 'on' : ''));
  return wrap;
}

export function renderHome({ root, player, dailyStatus, lifeDisplay, actions }) {
  const { bar, lStrong, lSmall } = buildTopBar({
    player, lifeDisplay,
    onLives: actions.onLives,
    onShop: () => actions.onSwitchTab('shop'),
    onSettings: actions.onSettings,
  });

  const body = el('div', 'home-body');

  const halo = el('div', 'home-hero-halo');
  halo.append(img('assets/hero_crab.png', 'Acre by Acre'));
  halo.addEventListener('click', actions.onProfile);

  const logo = el('div', 'neon-logo');
  logo.append(el('span', 'neon-logo-main', GAME_CONFIG.logoLine1), el('span', 'neon-logo-sub', GAME_CONFIG.logoLine2));

  const nextLvl = nextUncompleted(player.progress);
  const cards = el('div', 'mode-cards');

  const cLevels = el('button', 'mode-card');
  cLevels.type = 'button';
  const icoL = el('span', 'mode-card-ico'); icoL.append(img('assets/tab_stages.png', 'Levels'));
  cLevels.append(icoL, el('strong', '', 'Levels'), el('small', '', `${player.progress.completed.length}/${GAME_CONFIG.totalLevels} Clear`), makeDots(0));
  cLevels.addEventListener('click', actions.onOpenLevels);

  const cDaily = el('button', 'mode-card is-daily');
  cDaily.type = 'button';
  const icoD = el('span', 'mode-card-ico'); icoD.append(img('assets/card_daily.png', 'Daily'));
  cDaily.append(icoD, el('strong', '', 'Daily'), el('small', '', dailyStatus.canClaim ? 'Bonus Ready' : 'Daily Arena'), makeDots(1));
  if (dailyStatus.canClaim) cDaily.append(el('span', 'badge-dot'));
  cDaily.addEventListener('click', actions.onDaily);

  const cEndless = el('button', 'mode-card is-endless');
  cEndless.type = 'button';
  const icoE = el('span', 'mode-card-ico'); icoE.append(img('assets/card_endless.png', 'Endless'));
  cEndless.append(icoE, el('strong', '', 'Endless'), el('small', '', 'Infinite Run'), makeDots(2));
  cEndless.addEventListener('click', actions.onEndless);

  cards.append(cLevels, cDaily, cEndless);

  const playBtn = el('button', 'play-cta');
  playBtn.type = 'button';
  playBtn.append(svgIcon('play', 20), el('span', '', `PLAY · LV ${nextLvl}`));
  playBtn.addEventListener('click', () => actions.onPlayLevel(nextLvl));

  body.append(halo, logo, cards, playBtn);
  root.replaceChildren(bar, body, buildDock({ activeTab: 'home', onSwitchTab: actions.onSwitchTab }));
  return { updateLife(d) { lStrong.textContent = d.label; lSmall.textContent = d.sub; } };
}

export function renderShop({ root, player, lifeDisplay, now = Date.now(), actions }) {
  const { bar, lStrong, lSmall } = buildTopBar({
    player, lifeDisplay,
    onLives: actions.onLives, onShop: () => {}, onSettings: actions.onSettings,
  });
  const scroll = el('div', 'sub-scroll');
  scroll.append(el('h2', 'sub-title', 'Neon Shop'));
  const list = el('div', 'shop-list');
  let freeBtn = null;

  const iconMap = {
    refill_lives: 'assets/icon_droplet.png',
    unlimited_15m: 'assets/icon_shield.png',
    free_coins: 'assets/icon_coin.png',
  };
  const tagMap = {
    unlimited_15m: { text: 'BEST VALUE', cls: 'gold' },
    free_coins: { text: 'FREE GIFT', cls: '' },
  };

  for (const item of Object.values(SHOP_ITEMS)) {
    const card = el('div', 'shop-card');
    if (tagMap[item.id]) card.append(el('span', `shop-card-tag ${tagMap[item.id].cls}`, tagMap[item.id].text));
    const info = el('div');
    info.append(el('h3', '', item.title), el('p', '', item.desc));
    const btn = el('button', `shop-buy-btn${item.cost > 0 ? ' is-coin' : ''}`);
    btn.type = 'button';
    if (item.id === 'free_coins') {
      freeBtn = btn;
      const elapsed = now - (player.lastFreeCoinAt || 0);
      const cd = player.lastFreeCoinAt > 0 && elapsed >= 0 && elapsed < FREE_COIN_COOLDOWN_MS;
      btn.disabled = cd;
      btn.textContent = cd ? formatCountdownMMSS(FREE_COIN_COOLDOWN_MS - elapsed) : `FREE +${GAME_CONFIG.freeCoinAmount}`;
    } else if (item.id === 'refill_lives') {
      btn.textContent = lifeDisplay.isFull ? 'Full' : `${item.cost} Coins`;
      btn.disabled = lifeDisplay.isFull || player.coins < item.cost;
    } else {
      btn.textContent = `${item.cost} Coins`;
      btn.disabled = player.coins < item.cost;
    }
    btn.addEventListener('click', () => actions.onBuy(item.id));
    card.append(img(iconMap[item.id] || 'assets/icon_coin.png', item.title), info, btn);
    list.append(card);
  }
  scroll.append(list);
  root.replaceChildren(bar, scroll, buildDock({ activeTab: 'shop', onSwitchTab: actions.onSwitchTab }));
  return {
    updateLife(d, t = Date.now()) {
      lStrong.textContent = d.label;
      lSmall.textContent = d.sub;
      if (freeBtn) {
        const elapsed = t - (player.lastFreeCoinAt || 0);
        const cd = player.lastFreeCoinAt > 0 && elapsed >= 0 && elapsed < FREE_COIN_COOLDOWN_MS;
        freeBtn.disabled = cd;
        freeBtn.textContent = cd ? formatCountdownMMSS(FREE_COIN_COOLDOWN_MS - elapsed) : `FREE +${GAME_CONFIG.freeCoinAmount}`;
      }
    },
  };
}

export function renderToys({ root, player, levels, subTab = 'levels', lifeDisplay, actions }) {
  const { bar, lStrong, lSmall } = buildTopBar({
    player, lifeDisplay,
    onLives: actions.onLives, onShop: () => actions.onSwitchTab('shop'), onSettings: actions.onSettings,
  });
  const scroll = el('div', 'sub-scroll');
  const seg = el('div', 'seg-tabs');
  const lBtn = el('button', subTab === 'levels' ? 'active' : '', `Levels (${player.progress.completed.length}/${levels.length})`);
  lBtn.type = 'button';
  lBtn.addEventListener('click', () => actions.onSwitchSubTab('levels'));
  const cBtn = el('button', subTab === 'collection' ? 'active' : '', `Arenas (${player.progress.unlockedItems.length}/${GAME_CONFIG.catalog.length})`);
  cBtn.type = 'button';
  cBtn.addEventListener('click', () => actions.onSwitchSubTab('collection'));
  seg.append(lBtn, cBtn);
  scroll.append(seg);

  if (subTab === 'collection') {
    const unlocked = new Set(player.progress.unlockedItems);
    const grid = el('div', 'toy-catalog-grid');
    for (const item of GAME_CONFIG.catalog) {
      const ok = unlocked.has(item.id);
      const card = el('div', `toy-card${ok ? '' : ' locked'}`);
      const ico = el('div', 'toy-card-ico');
      if (ok) ico.textContent = item.icon;
      else ico.append(svgIcon('lock', 22));
      card.append(ico, el('strong', '', ok ? item.label : 'Locked Arena'), el('small', '', `Unlocks Lv.${item.firstLevel}`));
      grid.append(card);
    }
    scroll.append(grid);
  } else {
    const done = new Set(player.progress.completed);
    const nextLvl = nextUncompleted(player.progress);
    const grid = el('div', 'levels-grid');
    for (const entry of levels) {
      const ok = isLevelUnlocked(player.progress, entry.level);
      const isDone = done.has(entry.level);
      const cls = isDone ? 'done' : entry.level === nextLvl ? 'current' : ok ? '' : 'locked';
      const btn = el('button', `lvl-btn ${cls}`);
      btn.type = 'button';
      btn.disabled = !ok;
      if (ok) {
        btn.append(el('span', '', String(entry.level)));
        if (isDone) btn.append(svgIcon('star', 11, 'ui-svg lvl-star'));
      } else {
        btn.append(svgIcon('lock', 15));
      }
      btn.addEventListener('click', () => actions.onPlayLevel(entry.level));
      grid.append(btn);
    }
    scroll.append(grid);
  }
  root.replaceChildren(bar, scroll, buildDock({ activeTab: 'toys', onSwitchTab: actions.onSwitchTab }));
  return { updateLife(d) { lStrong.textContent = d.label; lSmall.textContent = d.sub; } };
}

export async function playCurtainTransition(taskFn) {
  const curtain = document.querySelector('#curtain');
  if (!curtain) { await taskFn(); return; }
  curtain.classList.add('active');
  await new Promise(r => setTimeout(r, 150));
  await taskFn();
  await new Promise(r => requestAnimationFrame(() => setTimeout(r, 25)));
  curtain.classList.remove('active');
}
