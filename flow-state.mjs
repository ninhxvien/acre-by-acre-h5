import { GAME_CONFIG } from './config.mjs?v=17';

export const CAMPAIGN_LENGTH = GAME_CONFIG.totalLevels;
export const FIRST_WIN_COINS = GAME_CONFIG.firstWinCoins;
export const REPLAY_WIN_COINS = GAME_CONFIG.replayWinCoins;

const intInRange = (n, min, max) => Number.isSafeInteger(n) && n >= min && n <= max;

export function buildLevelList(total = CAMPAIGN_LENGTH) {
  const list = [];
  for (let i = 1; i <= total; i++) {
    const unlockedHere = GAME_CONFIG.catalog
      .filter(item => item.firstLevel === i)
      .map(item => item.id);
    list.push({
      level: i,
      label: `Stage ${i}`,
      unlockIds: unlockedHere,
    });
  }
  return list;
}

export function newProgress(levelCount = CAMPAIGN_LENGTH) {
  const count = intInRange(levelCount, 1, 10000) ? levelCount : CAMPAIGN_LENGTH;
  return {
    version: 1,
    levelCount: count,
    completed: [],
    unlockedItems: [],
  };
}

export function sanitizeProgress(input, levelCount = CAMPAIGN_LENGTH) {
  const out = newProgress(levelCount);
  let raw = input;
  if (typeof raw === 'string') {
    if (raw.length > 500000) return out;
    try { raw = JSON.parse(raw); } catch { return out; }
  }
  if (!raw || typeof raw !== 'object' || Array.isArray(raw) || raw.version !== 1) return out;
  if (Array.isArray(raw.completed)) {
    out.completed = [...new Set(raw.completed.filter(n => intInRange(n, 1, out.levelCount)))].sort((a, b) => a - b);
  }
  if (Array.isArray(raw.unlockedItems)) {
    out.unlockedItems = [...new Set(raw.unlockedItems.filter(v => typeof v === 'string' && v.trim() && v.length <= 40))];
  }
  return out;
}

export function nextUncompleted(state) {
  const clean = sanitizeProgress(state, state?.levelCount);
  const done = new Set(clean.completed);
  for (let n = 1; n <= clean.levelCount; n++) {
    if (!done.has(n)) return n;
  }
  return clean.levelCount;
}

export function isLevelUnlocked(state, levelId) {
  const clean = sanitizeProgress(state, state?.levelCount);
  if (!intInRange(levelId, 1, clean.levelCount)) return false;
  return levelId <= nextUncompleted(clean) || clean.completed.includes(levelId);
}

export function completeLevel(state, levelId, { unlockIds = [] } = {}) {
  const clean = sanitizeProgress(state, state?.levelCount);
  if (!intInRange(levelId, 1, clean.levelCount)) throw new RangeError(`Invalid levelId: ${levelId}`);
  const firstCompletion = !clean.completed.includes(levelId);
  if (firstCompletion) {
    clean.completed.push(levelId);
    clean.completed.sort((a, b) => a - b);
  }
  const existing = new Set(clean.unlockedItems);
  const newlyUnlocked = [];
  for (const id of unlockIds) {
    if (!id || existing.has(id)) continue;
    existing.add(id);
    clean.unlockedItems.push(id);
    newlyUnlocked.push(id);
  }
  return {
    progress: clean,
    awarded: firstCompletion ? FIRST_WIN_COINS : REPLAY_WIN_COINS,
    firstCompletion,
    nextLevel: nextUncompleted(clean),
    newlyUnlocked,
  };
}
