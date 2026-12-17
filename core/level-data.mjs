/**
 * Level dataset loader for Acre by Acre (supports Browser fetch & Node tests).
 * Provides all 1,000 APK levels + 183 shapes + Daily Challenge seed + Endless stream.
 */
import { classifyDifficulty } from './acre-sim.mjs';

let cachedDataset = null;

export async function loadAcreDataset() {
  if (cachedDataset) return cachedDataset;
  if (typeof window !== 'undefined' && typeof fetch === 'function') {
    const res = await fetch('./core/levels-apk-1000.json');
    if (!res.ok) throw new Error(`Failed to load Acre levels (${res.status})`);
    cachedDataset = await res.json();
    return cachedDataset;
  }
  const { readFileSync } = await import('node:fs');
  const fileUrl = new URL('./levels-apk-1000.json', import.meta.url);
  cachedDataset = JSON.parse(readFileSync(fileUrl, 'utf8'));
  return cachedDataset;
}

export function getLevelSpec(dataset, levelNumber) {
  const arr = dataset?.levels || [];
  if (!arr.length) {
    return { shape: 's001', scale: 0.85, enemies: [{ x: 0.5, y: 0.5, angle: 0.6, speedRatio: 0.213 }] };
  }
  const idx = ((Math.max(1, Math.trunc(levelNumber)) - 1) % arr.length);
  return arr[idx];
}

export function getDailyLevelSpec(dataset, dateKey) {
  const pool = dataset?.pool?.length ? dataset.pool : (dataset?.levels || []);
  let hash = 2166136261;
  for (let i = 0; i < dateKey.length; i++) {
    hash ^= dateKey.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  const idx = Math.abs(hash) % Math.max(1, pool.length);
  const spec = pool[idx];
  return {
    levelNumber: 500 + (idx % 500),
    label: `Daily · ${dateKey}`,
    spec,
    difficulty: classifyDifficulty(843, spec) || 'HARD',
    modeType: 'daily',
  };
}

export function getEndlessLevelSpec(dataset, roundNumber) {
  const pool = dataset?.pool?.length ? dataset.pool : (dataset?.levels || []);
  const idx = ((roundNumber * 37 + 19) % Math.max(1, pool.length));
  const spec = pool[idx];
  return {
    levelNumber: roundNumber,
    label: `Endless #${roundNumber}`,
    spec,
    difficulty: roundNumber >= 10 ? 'NIGHTMARE' : roundNumber >= 5 ? 'VERY HARD' : roundNumber >= 2 ? 'HARD' : '',
    modeType: 'endless',
  };
}
