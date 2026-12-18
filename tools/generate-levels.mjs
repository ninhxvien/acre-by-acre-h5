/**
 * Original 100-Level + 100-Pool Generator & Validator for Acre by Acre.
 * Generates 100 unique, mathematically verified simple polygons across 6 art families
 * (Geometric, Stars/Floral, Sea/Nature, Cute Animals, Objects, Boss/Nightmare Arenas)
 * with balanced sawtooth difficulty and full 18-drifter roster progression.
 */
import fs from 'node:fs';
import { buildShapePolygon, polygonArea, pointInPolygon, segmentsIntersect, interiorPoint } from '../core/polygon.mjs';
import { createAcreSim } from '../core/acre-sim.mjs';

const TAU = Math.PI * 2;

function mulberry32(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6D2B79F5) >>> 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Normalize any raw polygon cleanly into [0.06, 0.94] preserving aspect ratio. */
function normalizePoly(raw) {
  let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
  for (const [x, y] of raw) {
    if (x < minX) minX = x; if (x > maxX) maxX = x;
    if (y < minY) minY = y; if (y > maxY) maxY = y;
  }
  const span = Math.max(1e-4, maxX - minX, maxY - minY);
  const cx = (minX + maxX) * 0.5;
  const cy = (minY + maxY) * 0.5;
  const target = 0.86;
  return raw.map(([x, y]) => [
    Number((0.5 + ((x - cx) / span) * target).toFixed(4)),
    Number((0.5 + ((y - cy) / span) * target).toFixed(4)),
  ]);
}

function regularPoly(n, phase = 0, rx = 1, ry = 1) {
  return Array.from({ length: n }, (_, i) => {
    const a = phase + (TAU * i) / n;
    return [Math.cos(a) * rx, Math.sin(a) * ry];
  });
}

function starPoly(points, rOut, rIn, phase = -Math.PI / 2, wobble = 0) {
  const out = [];
  for (let i = 0; i < points * 2; i++) {
    const a = phase + (TAU * i) / (points * 2);
    const r = (i % 2 === 0 ? rOut : rIn) * (1 + wobble * Math.sin(a * 3));
    out.push([Math.cos(a) * r, Math.sin(a) * r]);
  }
  return out;
}

function radialHarmonic(steps, fn) {
  const out = [];
  for (let i = 0; i < steps; i++) {
    const a = -Math.PI / 2 + (TAU * i) / steps;
    const r = Math.max(0.24, fn(a, i / steps));
    out.push([Math.cos(a) * r, Math.sin(a) * r]);
  }
  return out;
}

function mirrorProfile(rightSide) {
  // rightSide: [[x>=0, y], ...] from top center (x=0) down to bottom center (x=0)
  const left = rightSide.slice(1, -1).reverse().map(([x, y]) => [-x, y]);
  return [...rightSide, ...left];
}

// Handcrafted iconic silhouette templates (100% original symmetric & asymmetric shapes)
const ICONIC_SHAPES = [
  ['Octa Gate', regularPoly(8, Math.PI / 8)],
  ['Prism Diamond', [[0, -1], [0.82, -0.18], [0.82, 0.18], [0, 1], [-0.82, 0.18], [-0.82, -0.18]]],
  ['T-Bastion', mirrorProfile([[0, -0.9], [0.95, -0.9], [0.95, -0.28], [0.38, -0.28], [0.38, 0.92], [0, 0.92]])],
  ['Arrowhead', mirrorProfile([[0, -1], [0.88, -0.05], [0.42, -0.05], [0.42, 0.95], [0, 0.95]])],
  ['Neon Cross', mirrorProfile([[0, -0.95], [0.34, -0.95], [0.34, -0.34], [0.95, -0.34], [0.95, 0.34], [0.34, 0.34], [0.34, 0.95], [0, 0.95]])],
  ['Royal Shield', mirrorProfile([[0, -0.95], [0.84, -0.78], [0.88, -0.05], [0.64, 0.56], [0, 1.0]])],
  ['Crown Peak', mirrorProfile([[0, -0.62], [0.32, -0.16], [0.55, -0.82], [0.88, -0.18], [0.96, -0.64], [0.84, 0.62], [0, 0.62]])],
  ['Crystal Heart', mirrorProfile([[0, -0.42], [0.32, -0.88], [0.78, -0.82], [0.96, -0.36], [0.82, 0.18], [0.42, 0.62], [0, 0.96]])],
  ['Hourglass', mirrorProfile([[0, -0.95], [0.86, -0.95], [0.86, -0.58], [0.32, 0], [0.86, 0.58], [0.86, 0.95], [0, 0.95]])],
  ['Rocket Ship', mirrorProfile([[0, -1.0], [0.34, -0.56], [0.44, 0.18], [0.82, 0.68], [0.42, 0.68], [0.28, 0.96], [0, 0.82]])],
  ['Lightbulb', mirrorProfile([[0, -0.98], [0.52, -0.9], [0.82, -0.55], [0.82, -0.1], [0.52, 0.32], [0.44, 0.52], [0.5, 0.64], [0.4, 0.76], [0.44, 0.88], [0.26, 0.98], [0, 0.98]])],
  ['Silk Butterfly', mirrorProfile([[0, -0.34], [0.36, -0.86], [0.88, -0.92], [0.98, -0.45], [0.74, -0.04], [0.92, 0.34], [0.74, 0.86], [0.28, 0.72], [0, 0.42]])],
  ['Ocean Crab', mirrorProfile([[0, -0.38], [0.26, -0.34], [0.44, -0.78], [0.78, -0.88], [0.62, -0.56], [0.92, -0.44], [0.72, -0.1], [0.98, 0.14], [0.72, 0.28], [0.96, 0.52], [0.66, 0.54], [0.84, 0.82], [0.44, 0.64], [0, 0.68]])],
  ['Cozy Pig', [[-0.86, -0.08], [-0.72, -0.22], [-0.62, -0.56], [-0.36, -0.42], [0.05, -0.48], [0.48, -0.44], [0.74, -0.22], [0.94, -0.34], [0.96, -0.14], [0.8, -0.04], [0.82, 0.28], [0.68, 0.64], [0.48, 0.64], [0.44, 0.38], [0.16, 0.38], [0.12, 0.64], [-0.1, 0.64], [-0.14, 0.38], [-0.42, 0.36], [-0.48, 0.64], [-0.68, 0.62], [-0.7, 0.24], [-0.94, 0.16], [-0.94, -0.02]]],
  ['Tree Frog', mirrorProfile([[0, -0.48], [0.36, -0.76], [0.68, -0.68], [0.62, -0.28], [0.88, 0.04], [0.94, 0.42], [0.68, 0.68], [0.42, 0.52], [0.28, 0.72], [0, 0.62]])],
  ['Kangaroo', [[-0.12, -0.92], [0.04, -0.58], [0.24, -0.92], [0.36, -0.52], [0.62, -0.36], [0.56, -0.18], [0.36, -0.18], [0.52, 0.12], [0.42, 0.24], [0.54, 0.64], [0.78, 0.76], [0.74, 0.92], [0.18, 0.92], [0.08, 0.68], [-0.24, 0.74], [-0.88, 0.82], [-0.94, 0.64], [-0.42, 0.42], [-0.28, 0.02], [-0.18, -0.36], [-0.36, -0.58]]],
  ['Cute Cat', mirrorProfile([[0, -0.52], [0.32, -0.92], [0.56, -0.48], [0.72, -0.12], [0.66, 0.34], [0.82, 0.78], [0.54, 0.92], [0, 0.92]])],
  ['Wise Owl', mirrorProfile([[0, -0.68], [0.42, -0.94], [0.68, -0.58], [0.84, -0.04], [0.72, 0.54], [0.46, 0.88], [0.22, 0.78], [0, 0.92]])],
  ['Baby Elephant', [[-0.86, 0.04], [-0.74, -0.42], [-0.36, -0.62], [0.12, -0.66], [0.52, -0.46], [0.76, -0.12], [0.94, 0.14], [0.84, 0.32], [0.66, 0.14], [0.58, 0.68], [0.32, 0.68], [0.26, 0.34], [-0.16, 0.34], [-0.22, 0.68], [-0.5, 0.68], [-0.58, 0.26], [-0.82, 0.38]]],
  ['Sea Turtle', mirrorProfile([[0, -0.96], [0.22, -0.82], [0.2, -0.54], [0.86, -0.58], [0.94, -0.3], [0.54, -0.12], [0.64, 0.28], [0.84, 0.68], [0.62, 0.82], [0.34, 0.58], [0, 0.84]])],
  ['Tropical Fish', [[-0.94, 0], [-0.54, -0.46], [-0.04, -0.66], [0.46, -0.34], [0.88, -0.64], [0.72, 0], [0.88, 0.64], [0.46, 0.34], [-0.04, 0.66], [-0.54, 0.46]]],
  ['Grand Trophy', mirrorProfile([[0, -0.86], [0.66, -0.86], [0.92, -0.64], [0.82, -0.22], [0.52, -0.04], [0.22, 0.36], [0.24, 0.64], [0.62, 0.72], [0.68, 0.94], [0, 0.94]])],
  ['Pine Tree', mirrorProfile([[0, -0.98], [0.46, -0.42], [0.24, -0.42], [0.68, 0.08], [0.36, 0.08], [0.86, 0.58], [0.24, 0.58], [0.24, 0.94], [0, 0.94]])],
  ['Maple Leaf', mirrorProfile([[0, -0.98], [0.22, -0.56], [0.52, -0.72], [0.44, -0.28], [0.92, -0.26], [0.66, 0.1], [0.82, 0.36], [0.36, 0.44], [0.16, 0.62], [0.12, 0.96], [0, 0.96]])],
  ['Castle Tower', mirrorProfile([[0, -0.72], [0.24, -0.72], [0.24, -0.92], [0.54, -0.92], [0.54, -0.72], [0.86, -0.72], [0.86, 0.88], [0.32, 0.88], [0.32, 0.46], [0, 0.46]])],
  ['Jet Fighter', mirrorProfile([[0, -0.98], [0.2, -0.52], [0.26, -0.18], [0.94, 0.24], [0.88, 0.44], [0.28, 0.3], [0.22, 0.64], [0.52, 0.86], [0.42, 0.96], [0, 0.84]])],
  ['Twin Wings', mirrorProfile([[0, -0.32], [0.46, -0.78], [0.96, -0.66], [0.84, -0.22], [0.96, 0.06], [0.76, 0.34], [0.86, 0.62], [0.44, 0.72], [0, 0.46]])],
  ['Crescent Moon', [[0.32, -0.94], [-0.28, -0.78], [-0.72, -0.4], [-0.86, 0.06], [-0.68, 0.56], [-0.2, 0.88], [0.42, 0.92], [0.68, 0.72], [0.24, 0.52], [-0.04, 0.22], [-0.08, -0.18], [0.16, -0.54], [0.5, -0.76]]],
  ['Tulip Bloom', mirrorProfile([[0, -0.56], [0.24, -0.94], [0.64, -0.66], [0.76, -0.12], [0.52, 0.38], [0.16, 0.46], [0.16, 0.94], [0, 0.94]])],
  ['Acoustic Guitar', mirrorProfile([[0, -0.98], [0.18, -0.98], [0.18, -0.32], [0.56, -0.26], [0.64, 0.02], [0.46, 0.2], [0.78, 0.44], [0.74, 0.84], [0.36, 0.96], [0, 0.96]])],
];

function isSimplePolygon(pts) {
  const n = pts.length;
  if (n < 3) return false;
  for (let i = 0; i < n; i++) {
    const a = pts[i], b = pts[(i + 1) % n];
    if (Math.hypot(b.x - a.x, b.y - a.y) < 1e-3) return false;
    for (let j = i + 2; j < n; j++) {
      if (i === 0 && j === n - 1) continue;
      const c = pts[j], d = pts[(j + 1) % n];
      if (segmentsIntersect(a.x, a.y, b.x, b.y, c.x, c.y, d.x, d.y)) return false;
    }
  }
  return true;
}

function generate100Shapes() {
  const shapes = {};
  const shapeMeta = [];
  const add = (id, name, raw) => {
    const norm = normalizePoly(raw);
    const poly = buildShapePolygon(norm, { scale: 0.88, rotation: 0 });
    const area = polygonArea(poly);
    if (!isSimplePolygon(poly) || area < 0.20) {
      throw new Error(`Invalid generated polygon ${id} (${name}): simple=${isSimplePolygon(poly)} area=${area.toFixed(3)}`);
    }
    shapes[id] = norm;
    shapeMeta.push({ id, name, verts: norm.length, area });
  };

  let idx = 1;
  const nextId = () => `n${String(idx++).padStart(3, '0')}`;

  // 1-10: Clean onboarding geometric shapes
  add(nextId(), 'Neon Square', regularPoly(4, Math.PI / 4));
  add(nextId(), 'Wide Arena', regularPoly(4, Math.PI / 4, 1.15, 0.72));
  add(nextId(), 'Prism Triangle', regularPoly(3, -Math.PI / 2));
  // Hex vault: rotate vertex order so edge 0 is the flat TOP edge (left -> right),
  // matching the video's Level 21 where the orb patrols the top edge first.
  const hexPts = regularPoly(6, 0);
  const hexTopFirst = [hexPts[4], hexPts[5], hexPts[0], hexPts[1], hexPts[2], hexPts[3]];
  add(nextId(), 'Hex Vault', hexTopFirst);
  add(nextId(), 'Pentagon Core', regularPoly(5, -Math.PI / 2));
  add(nextId(), 'Diamond Gate', [[0, -1], [0.86, 0], [0, 1], [-0.86, 0]]);
  add(nextId(), 'L-Sector', [[-0.85, -0.88], [-0.08, -0.88], [-0.08, 0.08], [0.88, 0.08], [0.88, 0.88], [-0.85, 0.88]]);
  add(nextId(), 'Chamfer Box', [[-0.62, -0.9], [0.62, -0.9], [0.9, -0.62], [0.9, 0.62], [0.62, 0.9], [-0.62, 0.9], [-0.9, 0.62], [-0.9, -0.62]]);
  add(nextId(), 'Trapezoid Bay', [[-0.58, -0.82], [0.58, -0.82], [0.94, 0.82], [-0.94, 0.82]]);
  add(nextId(), 'Star Emblem', starPoly(5, 1.0, 0.56));

  // 11-40: All 30 handcrafted iconic silhouettes
  for (const [name, pts] of ICONIC_SHAPES) add(nextId(), name, pts);

  // 41-100: 60 richly varied procedural stars, blossoms, crystals, gear rings & organic arenas
  for (let k = 0; k < 60; k++) {
    const mode = k % 6;
    let raw, name;
    if (mode === 0) {
      const p = 5 + (k % 5);
      const rIn = 0.48 + ((k * 7) % 5) * 0.06;
      raw = starPoly(p, 1.0, rIn, -Math.PI / 2 + (k % 3) * 0.22);
      name = `${p}-Point Nova #${k + 1}`;
    } else if (mode === 1) {
      const petals = 4 + (k % 5);
      const amp = 0.18 + (k % 4) * 0.05;
      raw = radialHarmonic(28 + (k % 3) * 8, a => 0.76 + amp * Math.cos(petals * a));
      name = `${petals}-Petal Blossom #${k + 1}`;
    } else if (mode === 2) {
      const teeth = 6 + (k % 5);
      raw = radialHarmonic(teeth * 4, (a, u) => (Math.floor(u * teeth * 2) % 2 === 0 ? 0.94 : 0.72));
      name = `Gear Chamber #${k + 1}`;
    } else if (mode === 3) {
      const lobes = 3 + (k % 4);
      raw = radialHarmonic(24 + (k % 4) * 4, a => 0.75 + 0.18 * Math.sin(lobes * a) + 0.08 * Math.cos((lobes + 2) * a));
      name = `Nebula Reef #${k + 1}`;
    } else if (mode === 4) {
      const sides = 7 + (k % 6);
      const rx = 0.82 + (k % 3) * 0.14;
      const ry = 0.82 + ((k + 1) % 3) * 0.14;
      raw = regularPoly(sides, (k * 0.37) % Math.PI, rx, ry);
      name = `Faceted Crystal #${k + 1}`;
    } else {
      const f1 = 2 + (k % 4);
      const f2 = 4 + (k % 5);
      raw = radialHarmonic(32, a => 0.74 + 0.16 * Math.cos(f1 * a) + 0.12 * Math.sin(f2 * a));
      name = `Wave Sanctuary #${k + 1}`;
    }
    add(nextId(), name, raw);
  }

  // Video-faithful Daily Challenge shapes (d001 Stair Field, d002 Bite Circle, d003 Stadium)
  const dStairs = [
    [55, 342], [220, 342], [220, 468], [378, 468], [378, 592], [540, 592],
    [540, 930], [372, 930], [372, 800], [212, 800], [212, 692], [55, 692],
  ];
  add('d001', 'Stair Field', dStairs);

  const biteCircle = [];
  const bcx = 296, bcy = 636, brx = 252, bry = 302;
  // Elliptical cookie; top-right sector scalloped inward like a bitten cookie
  const biteRadii = { '-60': 0.82, '-45': 0.66, '-30': 0.74, '-15': 0.60, '0': 0.80 };
  for (let deg = -90; deg <= 255; deg += 15) {
    const a = (deg * Math.PI) / 180;
    const rMul = biteRadii[String(deg)] ?? 1.0;
    biteCircle.push([bcx + Math.cos(a) * brx * rMul, bcy + Math.sin(a) * bry * rMul]);
  }
  add('d002', 'Bite Cookie', biteCircle);

  const stadium = [];
  const scx = 296, scy = 660, sw = 410, sh = 350, sr = 118;
  const hw = sw / 2 - sr, hh = sh / 2 - sr;
  const corners = [[scx + hw, scy - hh, -Math.PI / 2], [scx + hw, scy + hh, 0], [scx - hw, scy + hh, Math.PI / 2], [scx - hw, scy - hh, Math.PI]];
  for (const [cx, cy, a0] of corners) {
    for (let k = 0; k <= 5; k++) {
      const a = a0 + (Math.PI / 2) * (k / 5);
      stadium.push([cx + Math.cos(a) * sr, cy + Math.sin(a) * sr]);
    }
  }
  add('d003', 'Twin Stadium', stadium);

  return { shapes, shapeMeta };
}

function safeInteriorPoints(poly, count, rng) {
  const c = interiorPoint(poly);
  const pts = [c];
  for (let tries = 0; tries < 240 && pts.length < count; tries++) {
    const x = 0.18 + rng() * 0.64;
    const y = 0.18 + rng() * 0.64;
    if (!pointInPolygon(x, y, poly)) continue;
    if (pts.every(p => Math.hypot(p.x - x, p.y - y) > 0.12)) pts.push({ x, y });
  }
  while (pts.length < count) pts.push({ x: c.x, y: c.y });
  return pts;
}

// Matched [totalEnemies, spikeCount] pacing curve across Lv 1..100 (parity with original 10-chapter curve)
const LEVEL_PACING_100 = [
  [1,0],[1,0],[1,0],[1,0],[1,0],[1,1],[2,2],[1,0],[1,0],[2,0], // Lv 1-10
  [1,0],[1,0],[3,2],[1,0],[1,0],[3,3],[3,2],[1,0],[1,0],[3,0], // Lv 11-20
  [5,5],[1,0],[2,2],[1,0],[2,0],[1,0],[3,3],[3,3],[2,2],[2,1], // Lv 21-30
  [1,0],[1,0],[6,6],[1,1],[2,0],[1,0],[1,0],[1,0],[1,0],[3,1], // Lv 31-40
  [1,0],[1,0],[1,0],[1,0],[2,1],[1,0],[1,0],[1,0],[1,0],[2,1], // Lv 41-50
  [3,2],[1,0],[1,0],[1,1],[2,0],[1,0],[1,0],[1,0],[5,5],[3,0], // Lv 51-60
  [1,0],[1,0],[1,0],[1,0],[2,0],[1,0],[1,0],[1,0],[1,0],[2,0], // Lv 61-70
  [1,0],[1,0],[2,0],[1,0],[2,0],[1,0],[1,0],[1,0],[1,0],[3,0], // Lv 71-80
  [1,0],[2,0],[1,0],[1,0],[2,0],[1,0],[1,0],[1,0],[1,0],[2,0], // Lv 81-90
  [1,0],[1,0],[1,0],[1,0],[2,1],[1,0],[1,0],[1,0],[1,0],[4,0], // Lv 91-100
];

function buildEnemyList(levelNum, poly, rng) {
  const pos = ((levelNum - 1) % 10) + 1;
  const chapter = Math.floor((levelNum - 1) / 10); // 0..9

  // Unlock roster smoothly across all 100 levels so players experience ALL 16 kinds!
  const roster = ['basic'];
  if (levelNum >= 6) roster.push('spike');
  if (levelNum >= 14) roster.push('baton');
  if (levelNum >= 20) roster.push('crawler');
  if (levelNum >= 26) roster.push('conveyor');
  if (levelNum >= 30) roster.push('webSpawner');
  if (levelNum >= 36) roster.push('bounce');
  if (levelNum >= 42) roster.push('snake');
  if (levelNum >= 48) roster.push('chase');
  if (levelNum >= 55) roster.push('orbit');
  if (levelNum >= 60) roster.push('cannon');
  if (levelNum >= 66) roster.push('ghost');
  if (levelNum >= 72) roster.push('linkpair');
  if (levelNum >= 78) roster.push('bigOrbit');
  if (levelNum >= 84) roster.push('conveyorCannon');
  if (levelNum >= 90) roster.push('charger');

  const activeRoster = roster.filter(k => k !== 'spike');
  const [count, spikeCount] = LEVEL_PACING_100[(levelNum - 1) % LEVEL_PACING_100.length];
  const moverCount = Math.max(0, count - spikeCount);

  const spots = safeInteriorPoints(poly, count + 1, rng);
  const baseSpeed = Math.min(0.245, 0.165 + chapter * 0.0065 + (pos === 10 ? 0.018 : pos === 5 ? 0.01 : 0));

  // Signature introduction level guarantees the newly unlocked mechanic appears front-and-center
  const introMap = {
    6: 'spike', 14: 'baton', 20: 'crawler', 26: 'conveyor', 30: 'webSpawner',
    36: 'bounce', 42: 'snake', 48: 'chase', 55: 'orbit', 60: 'cannon',
    66: 'ghost', 72: 'linkpair', 78: 'bigOrbit', 84: 'conveyorCannon', 90: 'charger',
  };

  const enemies = [];
  for (let i = 0; i < count; i++) {
    let kind;
    if (i >= moverCount) {
      kind = 'spike';
    } else if (i === 0 && introMap[levelNum] && introMap[levelNum] !== 'spike') {
      kind = introMap[levelNum];
    } else if (i === 0 && pos === 10) {
      // Boss signature enemy from latest unlocked tier
      kind = activeRoster[activeRoster.length - 1];
    } else {
      const pool = activeRoster.slice(Math.max(0, activeRoster.length - 6));
      kind = pool[Math.floor(rng() * pool.length)];
    }

    const pt = spots[i];
    const ang = Number((rng() * TAU).toFixed(3));
    const spd = Number((baseSpeed * (0.86 + rng() * 0.24)).toFixed(3));

    const enemy = { x: Number(pt.x.toFixed(4)), y: Number(pt.y.toFixed(4)), angle: ang, speedRatio: spd };
    if (kind !== 'basic') enemy.kind = kind;
    if (kind === 'spike') { delete enemy.angle; delete enemy.speedRatio; }
    if (kind === 'bounce') enemy.gravityRatio = 0.26;
    if (kind === 'linkpair') enemy.sep = 0.12;
    if (kind === 'cannon') { enemy.speedRatio = 0.09; enemy.fireInterval = 1.85; enemy.bulletSpeedRatio = 0.12; }
    if (kind === 'conveyor' || kind === 'conveyorCannon' || kind === 'cannon') {
      const c = interiorPoint(poly);
      const r = kind === 'cannon' ? 0.10 : 0.13;
      const hex = Array.from({ length: 6 }, (_, k) => {
        const a = (TAU * k) / 6;
        const px = c.x + Math.cos(a) * r;
        const py = c.y + Math.sin(a) * r;
        return pointInPolygon(px, py, poly) ? [Number(px.toFixed(4)), Number(py.toFixed(4))] : [Number(c.x.toFixed(4)), Number(c.y.toFixed(4))];
      });
      enemy.path = hex;
      enemy.closed = true;
      if (kind === 'conveyorCannon') { enemy.fireInterval = 1.65; enemy.bulletSpeedRatio = 0.12; }
    }
    enemies.push(enemy);
  }
  return enemies;
}

function main() {
  const rng = mulberry32(20261217);
  const { shapes, shapeMeta } = generate100Shapes();

  const levels = [];
  for (let i = 0; i < 100; i++) {
    const levelNum = i + 1;
    const meta = shapeMeta[i];
    const scale = Number((i < 5 ? 0.86 : 0.80 + (rng() * 0.10)).toFixed(3));
    const rotation = i < 10 ? 0 : Number((((i % 4) === 0 ? (rng() - 0.5) * 0.4 : 0)).toFixed(4));
    const poly = buildShapePolygon(shapes[meta.id], { scale, rotation });
    const enemies = buildEnemyList(levelNum, poly, rng);
    const spec = { shape: meta.id, name: meta.name, scale, enemies };
    if (rotation !== 0) spec.rotation = rotation;
    levels.push(spec);
  }

  // Level 21 (video reference): regular hexagon with 5 slow spiky drifters + gold palette
  levels[20] = {
    shape: 'n004',
    name: 'Hex Vault',
    scale: 0.84,
    startS: 0.115,
    enemies: [
      { kind: 'spiky', x: 0.5, y: 0.5, angle: 0.2, speedRatio: 0.045 },
      { kind: 'spiky', x: 0.32, y: 0.35, angle: 1.57, speedRatio: 0.045 },
      { kind: 'spiky', x: 0.68, y: 0.35, angle: 1.57, speedRatio: 0.045 },
      { kind: 'spiky', x: 0.32, y: 0.65, angle: 1.57, speedRatio: 0.045 },
      { kind: 'spiky', x: 0.68, y: 0.65, angle: 1.57, speedRatio: 0.045 },
    ],
  };

  // Generate 100 extra Daily/Endless pool configurations using varied rotations & harder combos
  const pool = [];
  for (let i = 0; i < 100; i++) {
    const meta = shapeMeta[(i * 7 + 13) % shapeMeta.length];
    const scale = Number((0.78 + rng() * 0.12).toFixed(3));
    const rotation = Number(((rng() - 0.5) * 0.8).toFixed(4));
    const poly = buildShapePolygon(shapes[meta.id], { scale, rotation });
    const enemies = buildEnemyList(35 + (i % 66), poly, rng);
    pool.push({ shape: meta.id, name: meta.name, scale, rotation, enemies });
  }

  // Verify 100/100 campaign levels + 100/100 pool levels in 120 Hz headless physics simulation
  for (const [label, list] of [['levels', levels], ['pool', pool]]) {
    list.forEach((spec, idx) => {
      const sim = createAcreSim({ levelNumber: idx + 1, levelSpec: spec, shapes });
      for (let f = 0; f < 120; f++) {
        if (f === 20) sim.press();
        if (f === 50) sim.release();
        sim.step(1 / 120);
      }
      const s = sim.getSnapshot();
      if (!Number.isFinite(s.remainingArea) || s.remainingArea <= 0) {
        throw new Error(`Physics verification failed at ${label}[${idx}]`);
      }
      for (const e of s.enemies) {
        if (!Number.isFinite(e.x) || !Number.isFinite(e.y)) {
          throw new Error(`NaN enemy in ${label}[${idx}]`);
        }
      }
    });
  }

  const out = { schemaVersion: 2, generator: 'acre-original-v1', shapes, levels, pool };
  const outPath = new URL('../core/levels-100.json', import.meta.url);
  fs.writeFileSync(outPath, JSON.stringify(out));
  const kb = (fs.statSync(outPath).size / 1024).toFixed(1);
  console.log(`Generated acre-by-acre/core/levels-100.json (${kb} KB)`);
  console.log(`  Shapes: ${Object.keys(shapes).length} unique | Levels: ${levels.length} | Pool: ${pool.length}`);
  const kinds = new Set(levels.flatMap(l => l.enemies.map(e => e.kind || 'basic')));
  console.log(`  Enemy kinds in Lv 1-100 (${kinds.size}):`, [...kinds].join(', '));
}

main();
