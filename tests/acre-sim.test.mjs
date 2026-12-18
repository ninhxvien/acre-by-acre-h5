import test from 'node:test';
import assert from 'node:assert/strict';
import { createAcreSim, classifyDifficulty, GOAL_PERCENT, REMAIN_AREA_THRESHOLD } from '../core/acre-sim.mjs';
import { loadAcreDataset, getLevelSpec, getDailyFields } from '../core/level-data.mjs';
import { pointInPolygon } from '../core/polygon.mjs';

const SQUARE = { s001: [[0.02, 0.98], [0.98, 0.98], [0.98, 0.02], [0.02, 0.02]] };

test('early release retracts beam without claiming territory', () => {
  const sim = createAcreSim({
    levelNumber: 1,
    shapes: SQUARE,
    levelSpec: { shape: 's001', scale: 0.85, enemies: [{ x: 0.8, y: 0.8, angle: 0.6, speedRatio: 0.01 }] },
  });
  const areaBefore = sim.getSnapshot().remainingArea;
  assert.equal(sim.press(), true);
  for (let i = 0; i < 15; i++) sim.step(1 / 120);
  assert.equal(sim.getSnapshot().phase, 'beam');
  sim.release();
  for (let i = 0; i < 60; i++) sim.step(1 / 120);
  const snap = sim.getSnapshot();
  assert.equal(snap.phase, 'patrol');
  assert.equal(snap.beam, null);
  assert.ok(Math.abs(snap.remainingArea - areaBefore) < 1e-6);
});

test('full beam split increments combo, keeps enemy side and trapped enemies go to ghosts', () => {
  const sim = createAcreSim({
    levelNumber: 1,
    shapes: SQUARE,
    levelSpec: {
      shape: 's001',
      scale: 0.85,
      enemies: [
        { x: 0.3, y: 0.3, angle: 0, speedRatio: 0 },
        { x: 0.7, y: 0.7, angle: 0, speedRatio: 0 },
      ],
    },
    goalPercent: 0.999,
  });
  const areaBefore = sim.getSnapshot().remainingArea;
  sim.press();
  let splitEv = null;
  for (let i = 0; i < 400; i++) {
    sim.step(1 / 120);
    for (const ev of sim.drainEvents()) {
      if (ev.type === 'split') splitEv = ev;
    }
    if (splitEv) break;
  }
  assert.ok(splitEv, 'expected a split event');
  assert.equal(splitEv.combo, 1);
  const snap = sim.getSnapshot();
  assert.ok(snap.remainingArea < areaBefore);
  assert.ok(snap.combo >= 1);
  for (const e of snap.enemies) {
    assert.ok(pointInPolygon(e.x, e.y, snap.poly), 'remaining enemies must stay inside active polygon');
  }
  // Every enemy count is conserved between remaining enemies + trapped ghosts
  assert.equal(snap.enemies.length + splitEv.trapped.length, 2);
});

test('win triggers at high fill, merges final region, clears enemies and shows 100%', () => {
  const sim = createAcreSim({
    levelNumber: 1,
    shapes: SQUARE,
    levelSpec: { shape: 's001', scale: 0.62, enemies: [{ x: 0.5, y: 0.5, angle: 0.4, speedRatio: 0.01 }] },
    goalPercent: 0.5,
  });
  const sim2 = createAcreSim({
    levelNumber: 1,
    shapes: SQUARE,
    levelSpec: { shape: 's001', scale: 0.62, enemies: [{ x: 0.5, y: 0.5, angle: 0.4, speedRatio: 0.01 }] },
    goalPercent: 0.5,
  });
  // Cut repeatedly until win
  let events = [];
  for (let cut = 0; cut < 16 && sim2.getSnapshot().phase !== 'win'; cut++) {
    for (let w = 0; w < 20; w++) sim2.step(1 / 120);
    sim2.press();
    for (let f = 0; f < 260; f++) {
      sim2.step(1 / 120);
      events.push(...sim2.drainEvents());
      if (sim2.getSnapshot().phase !== 'beam') break;
    }
    sim2.release();
    for (let f = 0; f < 90; f++) {
      sim2.step(1 / 120);
      events.push(...sim2.drainEvents());
    }
  }
  const snap = sim2.getSnapshot();
  assert.equal(snap.phase, 'win');
  assert.equal(snap.capturedPercent, 100);
  assert.equal(snap.enemies.length, 0);
  assert.ok(snap.capturedPolys.length >= 2);
  assert.ok(events.some(e => e.type === 'win'));
});

test('beam hit costs 1 droplet, resets combo; 3 hits lose; revive restores 3 droplets', () => {
  const makeSim = () => createAcreSim({
    levelNumber: 2,
    shapes: SQUARE,
    levelSpec: {
      shape: 's001',
      scale: 0.85,
      enemies: [
        { x: 0.172, y: 0.32, angle: 0, speedRatio: 0 },
        { x: 0.172, y: 0.5, angle: 0, speedRatio: 0 },
        { x: 0.172, y: 0.68, angle: 0, speedRatio: 0 },
      ],
    },
  });
  const sim = makeSim();
  let hits = 0;
  for (let attempt = 0; attempt < 30 && sim.getSnapshot().phase !== 'lose'; attempt++) {
    for (let f = 0; f < 40; f++) {
      if (sim.getSnapshot().phase === 'patrol') sim.press();
      sim.step(1 / 120);
      const evs = sim.drainEvents();
      for (const ev of evs) if (ev.type === 'hit') {
        hits++;
        assert.equal(ev.combo, 0);
      }
      if (sim.getSnapshot().phase === 'lose') break;
    }
  }
  assert.ok(hits >= 1, 'should hit at least once');
  assert.equal(sim.getSnapshot().phase, 'lose');
  assert.equal(sim.getSnapshot().hearts, 0);
  assert.equal(sim.revive(), true);
  assert.equal(sim.getSnapshot().hearts, 3);
  assert.equal(sim.getSnapshot().phase, 'recover');
  for (let f = 0; f < 80; f++) sim.step(1 / 120);
  assert.equal(sim.getSnapshot().phase, 'patrol');
});

test('120 Hz physics smoke test across all 100 original campaign arenas', async () => {
  const dataset = await loadAcreDataset();
  assert.equal(dataset.levels.length, 100);
  assert.ok(Object.keys(dataset.shapes).length >= 103);
  for (let lv = 1; lv <= 100; lv++) {
    const spec = getLevelSpec(dataset, lv);
    const sim = createAcreSim({ levelNumber: lv, levelSpec: spec, shapes: dataset.shapes });
    for (let f = 0; f < 90; f++) {
      if (f === 18) sim.press();
      if (f === 44) sim.release();
      sim.step(1 / 120);
    }
    const snap = sim.getSnapshot();
    assert.ok(Number.isFinite(snap.remainingArea) && snap.remainingArea > 0, `Lv ${lv} area valid`);
    assert.ok(Number.isFinite(snap.player.x) && Number.isFinite(snap.player.y), `Lv ${lv} player valid`);
    for (const e of snap.enemies) assert.ok(Number.isFinite(e.x) && Number.isFinite(e.y), `Lv ${lv} enemy finite`);
  }
});

test('Daily Challenge has 3 video-faithful fields, all simulate cleanly', async () => {
  const dataset = await loadAcreDataset();
  const fields = getDailyFields(dataset);
  assert.equal(fields.length, 3);
  assert.deepEqual(fields.map(f => f.palette), ['stairs', 'circle', 'stadium']);
  assert.deepEqual(fields.map(f => f.shape), ['d001', 'd002', 'd003']);
  for (const field of fields) {
    const sim = createAcreSim({ levelNumber: 1, levelSpec: field, shapes: dataset.shapes });
    for (let f = 0; f < 120; f++) {
      if (f === 20) sim.press();
      if (f === 45) sim.release();
      sim.step(1 / 120);
    }
    const snap = sim.getSnapshot();
    assert.ok(Number.isFinite(snap.remainingArea) && snap.remainingArea > 0);
    assert.ok(snap.enemies.length === field.enemies.length || snap.enemies.length < field.enemies.length);
  }
});

// ---------- Original-rule regression tests (split rules, dual win, recall collision, slow zones, AI) ----------

function splitOnce(sim, maxFrames = 400) {
  sim.press();
  let splitEv = null;
  const all = [];
  for (let i = 0; i < maxFrames; i++) {
    sim.step(1 / 120);
    for (const ev of sim.drainEvents()) {
      all.push(ev);
      if (ev.type === 'split') splitEv = ev;
    }
    if (splitEv || sim.getSnapshot().phase !== 'beam') break;
  }
  return { splitEv, all };
}

test('Polygon.Split rule: keep enemy side when only one side has drifters; else claim the smaller piece', () => {
  const mk = enemies => createAcreSim({
    levelNumber: 1, shapes: SQUARE,
    levelSpec: { shape: 's001', scale: 0.85, startS: 0.10, enemies },
    goalPercent: 0.999,
  });
  // Beam at x = 0.192 splits square [0.092..0.908] into left (12.25%) and right (87.75%)
  // 1) only right side has a drifter -> claim empty LEFT strip
  const a = mk([{ x: 0.7, y: 0.5, angle: 0, speedRatio: 0 }]);
  const aRes = splitOnce(a);
  assert.ok(aRes.splitEv, 'expected split');
  assert.ok(Math.abs(aRes.splitEv.gainedRatio - 0.1225) < 0.02, `claimed left strip, got ${aRes.splitEv.gainedRatio}`);
  assert.equal(a.getSnapshot().enemies.length, 1);
  // 2) only left side has a drifter -> keep LEFT (enemy side), claim the big RIGHT piece
  const b = mk([{ x: 0.13, y: 0.5, angle: 0, speedRatio: 0 }]);
  const bRes = splitOnce(b);
  assert.ok(bRes.splitEv, 'expected split');
  assert.ok(Math.abs(bRes.splitEv.gainedRatio - 0.8775) < 0.02, `claimed right piece, got ${bRes.splitEv.gainedRatio}`);
  // 3) both sides have drifters -> claim SMALLER piece (left strip)
  const c = mk([
    { x: 0.13, y: 0.5, angle: 0, speedRatio: 0 },
    { x: 0.7, y: 0.5, angle: 0, speedRatio: 0 },
  ]);
  const cRes = splitOnce(c);
  assert.ok(cRes.splitEv, 'expected split');
  assert.ok(Math.abs(cRes.splitEv.gainedRatio - 0.1225) < 0.02, `claimed smaller left, got ${cRes.splitEv.gainedRatio}`);
  assert.equal(cRes.splitEv.trapped.length, 1, 'drifter inside claimed strip becomes a ghost');
  assert.equal(c.getSnapshot().enemies.length, 1, 'drifter on kept side survives');
  // 4) no drifters at all -> claim SMALLER piece (left strip)
  const d = mk([]);
  const dRes = splitOnce(d);
  assert.ok(dRes.splitEv, 'expected split');
  assert.ok(Math.abs(dRes.splitEv.gainedRatio - 0.1225) < 0.02, `claimed smaller left, got ${dRes.splitEv.gainedRatio}`);
});

test('Dual win conditions: remaining-area threshold can win below goalPercent; either condition triggers win', () => {
  // Square area 0.666; a cut at x = 0.192 claims 12.25% and leaves 87.75% (area 0.584)
  const mk = opts => createAcreSim({
    levelNumber: 1, shapes: SQUARE,
    levelSpec: { shape: 's001', scale: 0.85, startS: 0.10, enemies: [{ x: 0.7, y: 0.5, angle: 0, speedRatio: 0 }] },
    ...opts,
  });
  // Only remaining-area condition is satisfied (goal 99.9% not reached, remaining 0.584 <= 0.60) -> win via remain_area
  const areaSim = mk({ goalPercent: 0.999, remainAreaThreshold: 0.60 });
  const aRes = splitOnce(areaSim);
  assert.ok(aRes.splitEv, 'expected split');
  assert.ok(aRes.splitEv.capturedRatio < 0.2, 'captured stays far below goal');
  assert.equal(areaSim.getSnapshot().phase, 'win');
  assert.equal(areaSim.getSnapshot().winReason, 'remain_area');
  assert.equal(areaSim.getSnapshot().capturedPercent, 100);
  // Same cut with threshold just below remaining area -> keep playing
  const nearSim = mk({ goalPercent: 0.999, remainAreaThreshold: 0.50 });
  const nRes = splitOnce(nearSim);
  assert.ok(nRes.splitEv, 'expected split');
  assert.equal(nearSim.getSnapshot().phase, 'patrol');
  // Only goal-percent condition satisfied (goal 10%, remaining area threshold 0) -> win via goal_percent
  const goalSim = mk({ goalPercent: 0.10, remainAreaThreshold: 0 });
  const gRes = splitOnce(goalSim);
  assert.ok(gRes.splitEv, 'expected split');
  assert.equal(goalSim.getSnapshot().phase, 'win');
  assert.equal(goalSim.getSnapshot().winReason, 'goal_percent');
  // Both satisfied -> goal_percent takes precedence; default rules = original APK v1.0 (90% or area <= 0.022)
  assert.ok(Math.abs(GOAL_PERCENT - 0.90) < 1e-9 && Math.abs(REMAIN_AREA_THRESHOLD - 0.022) < 1e-9);
  const bothSim = mk({ goalPercent: 0.10, remainAreaThreshold: 0.99 });
  splitOnce(bothSim);
  assert.equal(bothSim.getSnapshot().winReason, 'goal_percent');
});

test('Default win rule (original 90%): 88% keeps playing, 90% wins, remaining region merges to 100%', () => {
  // Square 0.092..0.908 (edge 0.816). Enemy parked in the left strip -> its side is kept, right side claimed.
  // startS 0.0816 -> cut x = 0.1736 -> claimed (0.908-0.1736)/0.816 = 90.0% -> win via goal_percent
  const mk = startS => createAcreSim({
    levelNumber: 1, shapes: SQUARE,
    levelSpec: { shape: 's001', scale: 0.85, startS, enemies: [{ x: 0.12, y: 0.5, angle: 0, speedRatio: 0 }] },
  });
  const winSim = mk(0.0816);
  const wRes = splitOnce(winSim);
  assert.ok(wRes.splitEv, 'expected split');
  assert.ok(wRes.splitEv.capturedRatio >= 0.90, `captured ${wRes.splitEv.capturedRatio}`);
  const wSnap = winSim.getSnapshot();
  assert.equal(wSnap.phase, 'win');
  assert.equal(wSnap.winReason, 'goal_percent');
  assert.equal(wSnap.capturedPercent, 100);
  assert.equal(wSnap.remainingArea > 0 || wSnap.capturedPolys.length >= 2, true);
  // startS 0.098 -> cut x = 0.19 -> claimed 88.0% (remaining area 0.0816 > 0.022) -> keep playing
  const playSim = mk(0.098);
  const pRes = splitOnce(playSim);
  assert.ok(pRes.splitEv, 'expected split');
  assert.ok(pRes.splitEv.capturedRatio < 0.90 && pRes.splitEv.capturedRatio > 0.87);
  assert.equal(playSim.getSnapshot().phase, 'patrol');
});

test('Beam still hits drifters while retracting (release delay / recall)', () => {
  const sim = createAcreSim({
    levelNumber: 2, shapes: SQUARE,
    levelSpec: { shape: 's001', scale: 0.85, startS: 0.30, enemies: [{ x: 0.9, y: 0.9, angle: 0, speedRatio: 0 }] },
  });
  sim.press();
  for (let i = 0; i < 40; i++) sim.step(1 / 120); // extend partway up
  const bs = sim.getSnapshot().beam.seg;
  assert.ok(bs, 'beam should exist');
  const enemy = sim.getSnapshot().enemies[0];
  enemy.x = bs.ax + (bs.bx - bs.ax) * 0.5;
  enemy.y = bs.ay + (bs.by - bs.ay) * 0.5;
  enemy.vx = 0; enemy.vy = 0;
  sim.release();
  let evs = [];
  for (let i = 0; i < 60; i++) { sim.step(1 / 120); evs.push(...sim.drainEvents()); }
  assert.ok(evs.some(e => e.type === 'hit'), 'retracting beam should hit drifter on its path');
  assert.equal(sim.getSnapshot().hearts, 2);
  assert.equal(sim.getSnapshot().phase, 'recover');
});

test('Spider-web (webSpawner) slow zone slows the beam and is removed with its owner', () => {
  const spec = kind => ({
    shape: 's001', scale: 0.85, startS: 0.10,
    enemies: kind ? [{ kind, x: 0.25, y: 0.5, angle: 0, speedRatio: 0 }] : [],
  });
  const fast = createAcreSim({ levelNumber: 1, shapes: SQUARE, levelSpec: spec(null) });
  const slow = createAcreSim({ levelNumber: 30, shapes: SQUARE, levelSpec: spec('webSpawner') });
  assert.equal(fast.getSnapshot().slowZones.length, 0);
  assert.equal(slow.getSnapshot().slowZones.length, 1);
  fast.press(); slow.press();
  for (let i = 0; i < 150; i++) { fast.step(1 / 120); slow.step(1 / 120); }
  const fp = fast.getSnapshot().beam?.progress ?? 1;
  const sp = slow.getSnapshot().beam?.progress ?? 1;
  assert.ok(fp > 0.2, 'fast beam extending');
  assert.ok(sp < fp * 0.92, `slow beam progress ${sp} should trail fast ${fp}`);
  // Cutting the webSpawner away removes its slow zone: webSpawner left + basic right -> both sides have drifters -> smaller left claimed
  const sim2 = createAcreSim({
    levelNumber: 30, shapes: SQUARE,
    levelSpec: {
      shape: 's001', scale: 0.85, startS: 0.30,
      enemies: [
        { kind: 'webSpawner', x: 0.2, y: 0.5, angle: 0, speedRatio: 0 },
        { kind: 'basic', x: 0.8, y: 0.5, angle: 0, speedRatio: 0 },
      ],
    },
  });
  const res = splitOnce(sim2, 600);
  assert.ok(res.splitEv, 'expected split');
  assert.equal(res.splitEv.trapped.length, 1, 'webSpawner captured as ghost');
  assert.equal(sim2.getSnapshot().slowZones.length, 0, 'zone removed when owner is trapped');
  assert.equal(sim2.getSnapshot().enemies.length, 1, 'right drifter survives');
});

test('Cannon patrols its rail and fires projectiles; crawler hugs the boundary and leaves a trail', () => {
  const rail = [[0.4, 0.5], [0.6, 0.5], [0.6, 0.3], [0.4, 0.3]];
  const sim = createAcreSim({
    levelNumber: 60, shapes: SQUARE,
    levelSpec: {
      shape: 's001', scale: 0.85,
      enemies: [
        { kind: 'cannon', x: 0.4, y: 0.5, angle: 0, speedRatio: 0.2, path: rail, closed: true, fireInterval: 0.75, bulletSpeedRatio: 0.12 },
        { kind: 'crawler', x: 0.5, y: 0.5, angle: 0, speedRatio: 0.3 },
      ],
    },
  });
  const startX = sim.getSnapshot().enemies[0].x;
  for (let i = 0; i < 300; i++) sim.step(1 / 120);
  const snap = sim.getSnapshot();
  assert.ok(Math.abs(snap.enemies[0].x - startX) > 0.02, 'cannon should move along its path');
  assert.ok(snap.projectiles.length >= 1, 'cannon should have fired projectiles');
  const crawler = snap.enemies[1];
  assert.ok(pointInPolygon(crawler.x, crawler.y, snap.poly), 'crawler stays inside polygon');
  const bd = Math.min(...snap.poly.map((a, i) => {
    const b = snap.poly[(i + 1) % snap.poly.length];
    const abx = b.x - a.x, aby = b.y - a.y;
    const t = Math.max(0, Math.min(1, ((crawler.x - a.x) * abx + (crawler.y - a.y) * aby) / (abx * abx + aby * aby)));
    return Math.hypot(crawler.x - (a.x + abx * t), crawler.y - (a.y + aby * t));
  }));
  assert.ok(bd < 0.06, `crawler hugs boundary (dist ${bd.toFixed(3)})`);
  assert.ok(crawler.trail.length >= 3, 'crawler leaves trail segments');
});

test('Level 21 video regression: immediate cut claims ~36% and traps the two left spiky drifters', async () => {
  const dataset = await loadAcreDataset();
  const base = getLevelSpec(dataset, 21);
  const spec = { ...base, scale: Math.min(1.08, (base.scale ?? 0.85) * 1.12) };
  const sim = createAcreSim({ levelNumber: 21, levelSpec: spec, shapes: dataset.shapes });
  for (let i = 0; i < 6; i++) sim.step(1 / 120);
  const res = splitOnce(sim, 500);
  assert.ok(res.splitEv, 'expected split');
  assert.equal(res.splitEv.trapped.length, 2);
  assert.equal(res.all.filter(e => e.type === 'hit').length, 0, 'vertical cut passes between drifters');
  assert.ok(res.splitEv.gainedRatio >= 0.33 && res.splitEv.gainedRatio <= 0.40, `gain ${res.splitEv.gainedRatio}`);
  assert.equal(sim.getSnapshot().enemies.length, 3);
  assert.equal(sim.getSnapshot().hearts, 3);
  assert.equal(sim.getSnapshot().combo, 1);
});

test('Difficulty badges: Level 21 stays clean (video), milestone/hard levels get HARD/VERY HARD/NIGHTMARE', async () => {
  const dataset = await loadAcreDataset();
  assert.equal(classifyDifficulty(21, getLevelSpec(dataset, 21)), '');
  assert.equal(classifyDifficulty(1, getLevelSpec(dataset, 1)), '');
  assert.equal(classifyDifficulty(100, getLevelSpec(dataset, 100)), 'NIGHTMARE');
  assert.equal(classifyDifficulty(30, getLevelSpec(dataset, 30)), 'VERY HARD');
  assert.equal(classifyDifficulty(25, getLevelSpec(dataset, 25)), 'HARD');
  assert.equal(classifyDifficulty(60, getLevelSpec(dataset, 60)), 'NIGHTMARE');
});
