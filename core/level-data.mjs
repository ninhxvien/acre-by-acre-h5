/**
 * Level dataset loader & Daily Challenge field definitions for Quarantine Cut.
 * Video-faithful Daily Challenge = 3 consecutive fields:
 *   1) Stair Field (blue-violet palette, swirl + pin drifters)
 *   2) Bite Cookie (orange-pink-purple palette, S-rune + pin drifters)
 *   3) Twin Stadium (green-yellow-cyan palette, S-rune + pin + swirl)
 */
let cachedDataset = null;

export async function loadAcreDataset() {
  if (cachedDataset) return cachedDataset;
  if (typeof window !== 'undefined' && typeof fetch === 'function') {
    const res = await fetch('./core/levels-100.json?v=19');
    if (!res.ok) throw new Error(`Failed to load Quarantine Cut levels (${res.status})`);
    cachedDataset = await res.json();
    return cachedDataset;
  }
  const { readFileSync } = await import('node:fs');
  const fileUrl = new URL('./levels-100.json', import.meta.url);
  cachedDataset = JSON.parse(readFileSync(fileUrl, 'utf8'));
  return cachedDataset;
}

export function getLevelSpec(dataset, levelNumber) {
  const arr = dataset?.levels || [];
  if (!arr.length) {
    return { shape: 's001', scale: 0.85, enemies: [{ x: 0.5, y: 0.5, angle: 0.6, speedRatio: 0.213 }] };
  }
  const idx = (Math.max(1, Math.trunc(levelNumber)) - 1) % arr.length;
  return arr[idx];
}

export function formatDailyLabel(dateKey) {
  const parts = String(dateKey || '').split('-');
  if (parts.length === 3) return `${parts[1]}-${parts[2]}`;
  return '12-18';
}

/** Three original Daily fields faithfully matching the reference video sequence. */
export function getDailyFields(dataset) {
  const shapes = dataset?.shapes || {};
  const a = shapes.d001 ? { shape: 'd001', name: 'Stair Field', scale: 1.30 } : { shape: 's001', scale: 0.95, name: 'Field' };
  const b = shapes.d002 ? { shape: 'd002', name: 'Bite Cookie', scale: 1.28 } : a;
  const c = shapes.d003 ? { shape: 'd003', name: 'Twin Stadium', scale: 1.06 } : a;

  return [
    {
      ...a,
      palette: 'stairs',
      enemies: [
        { kind: 'swirl', x: 0.45, y: 0.55, angle: 1.1, speedRatio: 0.085 },
        { kind: 'pin', x: 0.55, y: 0.61, angle: 2.0, speedRatio: 0.08 },
      ],
    },
    {
      ...b,
      palette: 'circle',
      enemies: [
        { kind: 's_rune', x: 0.40, y: 0.67, angle: 0.6, speedRatio: 0.075 },
        { kind: 'pin', x: 0.56, y: 0.57, angle: 0.9, speedRatio: 0.085 },
      ],
    },
    {
      ...c,
      palette: 'stadium',
      enemies: [
        { kind: 's_rune', x: 0.66, y: 0.44, angle: 1.2, speedRatio: 0.075 },
        { kind: 'pin', x: 0.36, y: 0.46, angle: 2.4, speedRatio: 0.075 },
        { kind: 'swirl', x: 0.50, y: 0.65, angle: 0.2, speedRatio: 0.065 },
      ],
    },
  ];
}

export function getEndlessLevelSpec(dataset, roundNumber) {
  const pool = dataset?.pool?.length ? dataset.pool : (dataset?.levels || []);
  const idx = (roundNumber * 37 + 19) % Math.max(1, pool.length);
  const spec = pool[idx];
  return {
    levelNumber: roundNumber,
    label: `Endless ${roundNumber}`,
    spec,
    modeType: 'endless',
  };
}
