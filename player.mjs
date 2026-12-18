import { GAME_CONFIG } from './config.mjs?v=18';
import { newProgress, sanitizeProgress } from './flow-state.mjs?v=18';

export const STORAGE_KEY = GAME_CONFIG.storageKey;
export const MAX_LIVES = GAME_CONFIG.maxLives;
export const LIFE_REGEN_MS = GAME_CONFIG.lifeRegenMs;
export const RESCUE_COIN_COST = GAME_CONFIG.rescueCoinCost;
export const FREE_COIN_COOLDOWN_MS = GAME_CONFIG.freeCoinCooldownMs;
export const FREE_COIN_AMOUNT = GAME_CONFIG.freeCoinAmount;
export const DAILY_REWARDS = GAME_CONFIG.dailyRewards;

export const SHOP_ITEMS = Object.freeze({
  refill_lives: Object.freeze({
    id: 'refill_lives',
    title: 'Refill Full Lives',
    desc: 'Restore all hearts immediately.',
    cost: 150,
    emoji: '❤️',
  }),
  unlimited_15m: Object.freeze({
    id: 'unlimited_15m',
    title: 'Unlimited 15 Min',
    desc: 'Play freely without losing hearts.',
    cost: 300,
    emoji: '♾️',
  }),
  free_coins: Object.freeze({
    id: 'free_coins',
    title: 'Bonus Coins',
    desc: `Claim +${FREE_COIN_AMOUNT} free coins every 5 min.`,
    cost: 0,
    emoji: '🪙',
  }),
});

const safeInt = (v, fallback, min = 0, max = 1e9) =>
  Number.isFinite(v) ? Math.max(min, Math.min(max, Math.trunc(v))) : fallback;

export function calendarDayKey(now = Date.now()) {
  const d = new Date(Number.isFinite(now) ? now : Date.now());
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

export function formatCountdownMMSS(ms) {
  const sec = Math.max(0, Math.ceil(ms / 1000));
  return `${String(Math.floor(sec / 60)).padStart(2, '0')}:${String(sec % 60).padStart(2, '0')}`;
}

export function validateProfileName(raw) {
  const value = String(raw ?? '').trim().replace(/\s+/g, ' ');
  return value.length >= 2 && value.length <= 24
    ? { valid: true, value, error: '' }
    : { valid: false, value, error: 'Name must be 2–24 characters.' };
}

export function newPlayer(now = Date.now()) {
  return {
    version: 1,
    name: 'Player',
    coins: GAME_CONFIG.startingCoins,
    lives: MAX_LIVES,
    regenAt: 0,
    unlimitedUntil: 0,
    lastDailyKey: '',
    dailyStreak: 0,
    lastFreeCoinAt: 0,
    settings: { sound: true, music: true, vibration: true, eyeCare: true, showFps: false },
    progress: newProgress(),
    updatedAt: Number.isFinite(now) ? now : Date.now(),
  };
}

export function sanitizePlayer(input, now = Date.now()) {
  const out = newPlayer(now);
  let raw = input;
  if (typeof raw === 'string') {
    if (raw.length > 800000) return out;
    try { raw = JSON.parse(raw); } catch { return out; }
  }
  if (!raw || typeof raw !== 'object' || Array.isArray(raw) || raw.version !== 1) return out;
  const check = validateProfileName(raw.name);
  if (check.valid) out.name = check.value;
  out.coins = safeInt(raw.coins, out.coins, 0, 1e9);
  out.lives = safeInt(raw.lives, out.lives, 0, MAX_LIVES);
  out.regenAt = Number.isFinite(raw.regenAt) && raw.regenAt > 0 ? raw.regenAt : 0;
  out.unlimitedUntil = Number.isFinite(raw.unlimitedUntil) && raw.unlimitedUntil > 0 ? raw.unlimitedUntil : 0;
  if (out.lives >= MAX_LIVES) out.regenAt = 0;
  if (typeof raw.lastDailyKey === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(raw.lastDailyKey)) {
    out.lastDailyKey = raw.lastDailyKey;
  }
  out.dailyStreak = safeInt(raw.dailyStreak, 0, 0, 36500);
  out.lastFreeCoinAt = Number.isFinite(raw.lastFreeCoinAt) && raw.lastFreeCoinAt > 0 ? raw.lastFreeCoinAt : 0;
  if (raw.settings && typeof raw.settings === 'object' && !Array.isArray(raw.settings)) {
    out.settings = {
      sound: typeof raw.settings.sound === 'boolean' ? raw.settings.sound : true,
      music: typeof raw.settings.music === 'boolean' ? raw.settings.music : true,
      vibration: typeof raw.settings.vibration === 'boolean' ? raw.settings.vibration : true,
      eyeCare: typeof raw.settings.eyeCare === 'boolean' ? raw.settings.eyeCare : true,
      showFps: typeof raw.settings.showFps === 'boolean' ? raw.settings.showFps : false,
    };
  }
  out.progress = sanitizeProgress(raw.progress);
  if (Number.isFinite(raw.updatedAt) && raw.updatedAt > 0) out.updatedAt = Math.trunc(raw.updatedAt);
  return syncLives(out, now);
}

export function syncLives(player, now = Date.now()) {
  const next = { ...player, settings: { ...player.settings }, progress: sanitizeProgress(player.progress) };
  const t = Number.isFinite(now) ? now : Date.now();
  if (next.unlimitedUntil > 0 && t >= next.unlimitedUntil) next.unlimitedUntil = 0;
  if (next.lives >= MAX_LIVES) {
    next.lives = MAX_LIVES;
    next.regenAt = 0;
    return next;
  }
  if (next.regenAt > 0 && t >= next.regenAt) {
    const gained = 1 + Math.floor((t - next.regenAt) / LIFE_REGEN_MS);
    next.lives = Math.min(MAX_LIVES, next.lives + gained);
    next.regenAt = next.lives >= MAX_LIVES ? 0 : next.regenAt + gained * LIFE_REGEN_MS;
  } else if (next.lives < MAX_LIVES && next.regenAt <= 0) {
    next.regenAt = t + LIFE_REGEN_MS;
  }
  return next;
}

export function computeLifeDisplay(player, now = Date.now()) {
  const synced = syncLives(player, now);
  const t = Number.isFinite(now) ? now : Date.now();
  if (synced.unlimitedUntil > t) {
    const rem = synced.unlimitedUntil - t;
    return { unlimited: true, lives: MAX_LIVES, label: '∞', sub: formatCountdownMMSS(rem), isFull: true, nextInMs: rem };
  }
  const full = synced.lives >= MAX_LIVES;
  const nextInMs = !full && synced.regenAt > t ? synced.regenAt - t : 0;
  return { unlimited: false, lives: synced.lives, label: String(synced.lives), sub: full ? 'Full' : formatCountdownMMSS(nextInMs), isFull: full, nextInMs };
}

export function spendLife(player, now = Date.now()) {
  const synced = syncLives(player, now);
  const t = Number.isFinite(now) ? now : Date.now();
  if (synced.unlimitedUntil > t) return { ok: true, player: synced };
  if (synced.lives <= 0) return { ok: false, player: synced };
  const lives = synced.lives - 1;
  const regenAt = synced.regenAt > t ? synced.regenAt : t + LIFE_REGEN_MS;
  return { ok: true, player: { ...synced, lives, regenAt, updatedAt: t } };
}

export function grantCoins(player, amount) {
  const next = sanitizePlayer(player);
  next.coins = Math.min(1e9, next.coins + safeInt(amount, 0, 0, 1e6));
  return next;
}

export function spendCoins(player, amount) {
  const cost = safeInt(amount, 0, 0, 1e6);
  const next = sanitizePlayer(player);
  if (next.coins < cost) return { ok: false, player: next };
  next.coins -= cost;
  return { ok: true, player: next };
}

export function getDailyStatus(player, now = Date.now()) {
  const todayKey = calendarDayKey(now);
  return {
    canClaim: player.lastDailyKey !== todayKey,
    dayIndex: player.dailyStreak % DAILY_REWARDS.length,
    streak: player.dailyStreak,
    rewards: DAILY_REWARDS,
    todayKey,
  };
}

export function claimDaily(player, now = Date.now()) {
  const clean = syncLives(player, now);
  const status = getDailyStatus(clean, now);
  if (!status.canClaim) return { ok: false, amount: 0, dayIndex: status.dayIndex, player: clean };
  const amount = DAILY_REWARDS[status.dayIndex];
  return {
    ok: true,
    amount,
    dayIndex: status.dayIndex,
    player: { ...clean, coins: clean.coins + amount, lastDailyKey: status.todayKey, dailyStreak: clean.dailyStreak + 1, updatedAt: now },
  };
}

export function buyShopItem(player, itemId, now = Date.now()) {
  const synced = syncLives(player, now);
  const t = Number.isFinite(now) ? now : Date.now();
  const item = SHOP_ITEMS[itemId];
  if (!item) return { ok: false, reason: 'unknown_item', player: synced };

  if (itemId === 'free_coins') {
    const elapsed = t - (synced.lastFreeCoinAt || 0);
    if (synced.lastFreeCoinAt > 0 && elapsed >= 0 && elapsed < FREE_COIN_COOLDOWN_MS) {
      return { ok: false, reason: 'cooldown', remainingMs: FREE_COIN_COOLDOWN_MS - elapsed, player: synced };
    }
    return { ok: true, reason: 'claimed', player: { ...synced, coins: synced.coins + FREE_COIN_AMOUNT, lastFreeCoinAt: t, updatedAt: t } };
  }
  if (itemId === 'refill_lives') {
    if (synced.lives >= MAX_LIVES) return { ok: false, reason: 'already_full', player: synced };
    if (synced.coins < item.cost) return { ok: false, reason: 'insufficient_coins', player: synced };
    return { ok: true, reason: 'purchased', player: { ...synced, coins: synced.coins - item.cost, lives: MAX_LIVES, regenAt: 0, updatedAt: t } };
  }
  if (itemId === 'unlimited_15m') {
    if (synced.coins < item.cost) return { ok: false, reason: 'insufficient_coins', player: synced };
    const base = synced.unlimitedUntil > t ? synced.unlimitedUntil : t;
    return { ok: true, reason: 'purchased', player: { ...synced, coins: synced.coins - item.cost, lives: MAX_LIVES, regenAt: 0, unlimitedUntil: base + 15 * 60 * 1000, updatedAt: t } };
  }
  return { ok: false, reason: 'unknown_item', player: synced };
}

export function loadPlayer(storage = globalThis.localStorage, now = Date.now()) {
  try { return sanitizePlayer(storage?.getItem?.(STORAGE_KEY), now); }
  catch { return newPlayer(now); }
}

export function savePlayer(player, storage = globalThis.localStorage) {
  try { storage?.setItem?.(STORAGE_KEY, JSON.stringify(player)); return true; }
  catch { return false; }
}
