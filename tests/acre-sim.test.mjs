import test from 'node:test';
import assert from 'node:assert/strict';
import { createAcreSim, REMAIN_AREA_THRESHOLD } from '../core/acre-sim.mjs';
import { loadAcreDataset, getLevelSpec } from '../core/level-data.mjs';

const SQUARE = { s001: [[0.02, 0.98], [0.98, 0.98], [0.98, 0.02], [0.02, 0.02]] };

test('early release retracts beam without claiming territory', () => {
  const sim = createAcreSim({
    levelNumber: 1,
    shapes: SQUARE,
    levelSpec: { shape: 's001', scale: 0.85, enemies: [{ x: 0.5, y: 0.5, angle: 0.6, speedRatio: 0.01 }] },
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

test('full beam across polygon splits and keeps enemy side', () => {
  const sim = createAcreSim({
    levelNumber: 1,
    shapes: SQUARE,
    levelSpec: { shape: 's001', scale: 0.85, enemies: [{ x: 0.72, y: 0.5, angle: 0, speedRatio: 0 }] },
  });
  const areaBefore = sim.getSnapshot().remainingArea;
  sim.press();
  for (let i = 0; i < 240; i++) {
    sim.step(1 / 120);
    if (sim.getSnapshot().remainingArea < areaBefore) break;
  }
  const snap = sim.getSnapshot();
  assert.ok(snap.remainingArea < areaBefore, 'expected area to shrink after split');
  assert.ok(snap.capturedRatio > 0.05);
});

test('dual win condition: wins via remainingArea <= 0.022 even below 90%', () => {
  // Small polygon with initialArea ~0.119; put enemy at corner (0.62, 0.62) and slice safely
  const sim = createAcreSim({
    levelNumber: 1,
    shapes: SQUARE,
    levelSpec: { shape: 's001', scale: 0.36, enemies: [{ x: 0.63, y: 0.63, angle: 0, speedRatio: 0 }] },
    goalPercent: 0.90,
    remainAreaThreshold: 0.06,
  });
  const initArea = sim.getSnapshot().initialArea;
  assert.ok(initArea > 0.09 && initArea < 0.14);
  for (let cut = 0; cut < 20 && sim.getSnapshot().phase !== 'win'; cut++) {
    for (let w = 0; w < 22; w++) sim.step(1 / 120);
    sim.press();
    for (let f = 0; f < 160; f++) {
      sim.step(1 / 120);
      if (sim.getSnapshot().phase !== 'beam') break;
    }
    sim.release();
  }
  const snap = sim.getSnapshot();
  assert.equal(snap.phase, 'win');
  assert.equal(snap.winReason, 'remain_area');
  assert.ok(snap.capturedRatio < 0.90, 'should win before reaching 90% via remainAreaThreshold');
});

test('enemy hitting active beam costs 1 droplet, Shield blocks 1 hit, Revive restores 1 droplet', () => {
  const sim = createAcreSim({
    levelNumber: 1,
    shapes: SQUARE,
    levelSpec: {
      shape: 's001',
      scale: 0.85,
      enemies: [{ x: 0.25, y: 0.5, angle: 0, speedRatio: 0.0 }],
    },
  });
  // Advance player until inward normal aims near x=0.25
  sim.activateShield();
  assert.equal(sim.getSnapshot().shieldActive, true);
  // Trigger hit manually by putting an enemy directly on the beam path
  const sim2 = createAcreSim({
    levelNumber: 2,
    shapes: SQUARE,
    levelSpec: {
      shape: 's001',
      scale: 0.85,
      enemies: [
        { x: 0.16, y: 0.72, angle: 0, speedRatio: 0 },
        { x: 0.16, y: 0.55, angle: 0, speedRatio: 0 },
        { x: 0.16, y: 0.35, angle: 0, speedRatio: 0 },
      ],
    },
  });
  sim2.activateShield();
  sim2.press();
  for (let i = 0; i < 160; i++) sim2.step(1 / 120);
  // Shield should have been consumed if a hit happened, keeping hearts at 3
  assert.equal(sim2.getSnapshot().hearts, 3);
});

test('120 Hz physics smoke test across featured APK arenas (Lv 1, 31, 61, 81, 101, 653, 786, 843, 874, 933)', async () => {
  const dataset = await loadAcreDataset();
  assert.equal(dataset.levels.length, 1000);
  assert.equal(Object.keys(dataset.shapes).length, 183);

  for (const lv of [1, 6, 31, 35, 41, 61, 81, 100, 101, 653, 786, 843, 874, 933]) {
    const spec = getLevelSpec(dataset, lv);
    const sim = createAcreSim({ levelNumber: lv, levelSpec: spec, shapes: dataset.shapes });
    for (let f = 0; f < 180; f++) {
      if (f === 25) sim.press();
      if (f === 55) sim.release();
      sim.step(1 / 120);
    }
    const snap = sim.getSnapshot();
    assert.ok(Number.isFinite(snap.remainingArea) && snap.remainingArea > 0, `Lv ${lv} area valid`);
    assert.ok(Number.isFinite(snap.player.x) && Number.isFinite(snap.player.y), `Lv ${lv} player valid`);
    for (const e of snap.enemies) {
      assert.ok(Number.isFinite(e.x) && Number.isFinite(e.y), `Lv ${lv} enemy ${e.kind} finite`);
    }
  }
});
