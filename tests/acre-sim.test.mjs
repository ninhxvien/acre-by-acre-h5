import test from 'node:test';
import assert from 'node:assert/strict';
import { createAcreSim } from '../core/acre-sim.mjs';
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
    if (sim.getSnapshot().phase === 'patrol') sim.press();
    for (let f = 0; f < 40; f++) {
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
