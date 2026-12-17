/**
 * Pure headless simulation for Acre by Acre (120 Hz deterministic physics).
 * Implements Android 1.0 verified rules:
 * - Perimeter patrol + 1-finger hold inward normal beam + 0.06s release delay recall
 * - Extend speed 0.40 * 1.50 * slowFactorAt, recall speed 1.0 * slowFactorAt
 * - Beam collision checked during extend, at boundary arrival frame, and during recall
 * - Dual independent win conditions: capturedRatio >= 0.90 OR remainingArea <= 0.022
 */
import {
  buildShapePolygon,
  buildBoundaryIndex,
  polygonArea,
  pointInPolygon,
  sampleBoundary,
  raycastInward,
  splitPolygon,
  closestPointOnBoundary,
} from './polygon.mjs';
import { createEnemy, relocateInside, stepEnemiesAndProjectiles, findBeamCollision } from './enemies.mjs';

export const GOAL_PERCENT = 0.90;
export const REMAIN_AREA_THRESHOLD = 0.022;
export const BEAM_EXTEND_SPEED = 0.40 * 1.50;
export const BEAM_RECALL_SPEED = 1.0;
export const BEAM_RELEASE_DELAY = 0.06;
export const PATROL_SPEED = 0.52;
export const START_HEARTS = 3;
export const RECOVER_SEC = 0.72;
export const SLOWMO_DURATION = 5.0;

export function classifyDifficulty(levelIndex1Based, levelSpec) {
  const enemies = levelSpec?.enemies || [];
  const complexKinds = new Set(['baton', 'linkpair', 'cannon', 'conveyorCannon', 'webSpawner', 'chase', 'charger', 'bigOrbit', 'snake']);
  let score = enemies.length;
  for (const e of enemies) {
    if (complexKinds.has(e.kind)) score += 1.6;
    if ((e.speedRatio || 0) >= 0.22) score += 0.5;
  }
  if (levelIndex1Based === 843 || score >= 5.2 || (levelIndex1Based >= 30 && levelIndex1Based % 15 === 0)) return 'NIGHTMARE';
  if (levelIndex1Based === 786 || score >= 3.8 || (levelIndex1Based >= 18 && levelIndex1Based % 10 === 0)) return 'VERY HARD';
  if (levelIndex1Based === 933 || score >= 2.4 || (levelIndex1Based >= 7 && levelIndex1Based % 5 === 0)) return 'HARD';
  return '';
}

export function createAcreSim({
  levelNumber = 1,
  levelSpec,
  shapes,
  goalPercent = GOAL_PERCENT,
  remainAreaThreshold = REMAIN_AREA_THRESHOLD,
} = {}) {
  const rawPts = shapes?.[levelSpec?.shape] || [[0.08, 0.92], [0.92, 0.92], [0.92, 0.08], [0.08, 0.08]];
  let poly = buildShapePolygon(rawPts, { scale: levelSpec?.scale ?? 0.85, rotation: levelSpec?.rotation ?? 0 });
  let bIndex = buildBoundaryIndex(poly);
  const initialArea = Math.max(1e-5, polygonArea(poly));
  let remainingArea = initialArea;
  const capturedPolys = [];
  const slowZones = [];
  const projectiles = [];

  const enemies = (levelSpec?.enemies || [{ x: 0.5, y: 0.5, angle: 0.6, speedRatio: 0.213 }])
    .map((e, idx) => createEnemy(e, idx, poly));

  for (const e of enemies) {
    if (e.kind === 'webSpawner') slowZones.push({ x: e.x, y: e.y, r: 0.13, factor: 0.48 });
  }

  let playerS = 0.08;
  let hearts = START_HEARTS;
  let moves = 0;
  let phase = 'patrol'; // 'patrol' | 'beam' | 'recover' | 'win' | 'lose'
  let recoverTimer = 0;
  let holding = false;
  let beam = null;
  let slowMoLeft = 0;
  let shieldActive = false;
  let time = 0;
  let winReason = '';
  let loseReason = '';
  let freeReviveUsed = false;
  const difficulty = classifyDifficulty(levelNumber, levelSpec);
  const events = [];

  const pushEvent = (type, data = {}) => events.push({ type, time, ...data });

  function slowFactorAt(px, py) {
    let f = 1.0;
    for (const z of slowZones) {
      if (Math.hypot(px - z.x, py - z.y) <= z.r) f = Math.min(f, z.factor);
    }
    return f;
  }

  function getBeamEndpoints() {
    if (!beam) return null;
    const len = beam.dist * beam.progress;
    return { ax: beam.ox, ay: beam.oy, bx: beam.ox + beam.dx * len, by: beam.oy + beam.dy * len };
  }

  function launchBeam() {
    if (phase !== 'patrol' || beam) return false;
    const sample = sampleBoundary(bIndex, playerS);
    const hit = raycastInward(bIndex, sample.edgeIdx, sample.launchX, sample.launchY, sample.nx, sample.ny);
    if (!hit || hit.dist < 0.025) return false;
    beam = {
      state: 'extend',
      ox: sample.launchX, oy: sample.launchY,
      tx: hit.x, ty: hit.y,
      dx: sample.nx, dy: sample.ny,
      dist: hit.dist, progress: 0,
      startEdge: sample.edgeIdx, endEdge: hit.edgeIdx,
      delayLeft: 0,
    };
    phase = 'beam';
    moves++;
    pushEvent('beamLaunch', { x: sample.launchX, y: sample.launchY });
    return true;
  }

  function applyHit(hit) {
    beam = null;
    holding = false;
    if (shieldActive) {
      shieldActive = false;
      phase = 'patrol';
      pushEvent('shieldBlock', { x: hit.x, y: hit.y });
      return;
    }
    hearts = Math.max(0, hearts - 1);
    pushEvent('hit', { x: hit.x, y: hit.y, hearts });
    if (hearts <= 0) {
      phase = 'lose';
      loseReason = 'A drifter hit your active beam!';
      pushEvent('lose', { reason: loseReason });
    } else {
      phase = 'recover';
      recoverTimer = RECOVER_SEC;
    }
  }

  function performSplit() {
    if (!beam) return;
    const split = splitPolygon(poly, beam.startEdge, { x: beam.ox, y: beam.oy }, beam.endEdge, { x: beam.tx, y: beam.ty });
    const hitPt = { x: beam.tx, y: beam.ty };
    beam = null;
    if (!split) { phase = 'patrol'; return; }

    let enemiesInA = 0;
    let enemiesInB = 0;
    for (const e of enemies) {
      if (e.kind === 'spike') continue;
      if (pointInPolygon(e.x, e.y, split.polyA)) enemiesInA++;
      else if (pointInPolygon(e.x, e.y, split.polyB)) enemiesInB++;
    }

    let keepA;
    if (enemiesInA > 0 && enemiesInB === 0) keepA = true;
    else if (enemiesInB > 0 && enemiesInA === 0) keepA = false;
    else keepA = split.areaA >= split.areaB;

    poly = keepA ? split.polyA : split.polyB;
    const claimedPoly = keepA ? split.polyB : split.polyA;
    const claimedArea = keepA ? split.areaB : split.areaA;

    bIndex = buildBoundaryIndex(poly);
    remainingArea = polygonArea(poly);
    capturedPolys.push({ poly: claimedPoly, at: time, area: claimedArea });

    for (let i = enemies.length - 1; i >= 0; i--) {
      const e = enemies[i];
      if (!pointInPolygon(e.x, e.y, poly)) {
        if (e.kind === 'spike') enemies.splice(i, 1);
        else relocateInside(e, poly);
      }
    }
    for (let i = projectiles.length - 1; i >= 0; i--) {
      if (!pointInPolygon(projectiles[i].x, projectiles[i].y, poly)) projectiles.splice(i, 1);
    }

    const snap = closestPointOnBoundary(bIndex, hitPt.x, hitPt.y);
    if (snap) playerS = snap.s;

    const capturedRatio = Math.max(0, Math.min(1, 1 - remainingArea / initialArea));
    pushEvent('split', { claimedArea, capturedRatio, remainingArea, poly: claimedPoly });

    if (capturedRatio >= goalPercent || remainingArea <= remainAreaThreshold) {
      phase = 'win';
      winReason = capturedRatio >= goalPercent ? 'goal_percent' : 'remain_area';
      pushEvent('win', { capturedRatio, remainingArea, reason: winReason });
    } else {
      phase = 'patrol';
    }
  }

  function step(dt) {
    if (phase === 'win' || phase === 'lose') return;
    time += dt;
    if (slowMoLeft > 0) slowMoLeft = Math.max(0, slowMoLeft - dt);

    stepEnemiesAndProjectiles({
      enemies, projectiles, poly, bIndex,
      beamSeg: getBeamEndpoints(),
      playerPos: sampleBoundary(bIndex, playerS),
      dt: slowMoLeft > 0 ? dt * 0.42 : dt,
    });

    if (phase === 'recover') {
      recoverTimer -= dt;
      if (recoverTimer <= 0) { recoverTimer = 0; phase = 'patrol'; }
      return;
    }
    if (phase === 'patrol') {
      playerS += PATROL_SPEED * dt;
      if (holding) launchBeam();
      return;
    }
    if (phase === 'beam' && beam) {
      const seg = getBeamEndpoints();
      const slow = seg ? slowFactorAt(seg.bx, seg.by) : 1;

      if (beam.state === 'extend') {
        if (!holding) {
          beam.state = 'delay';
          beam.delayLeft = BEAM_RELEASE_DELAY;
        } else {
          beam.progress += (BEAM_EXTEND_SPEED * slow * dt) / Math.max(0.02, beam.dist);
          if (beam.progress >= 1) {
            beam.progress = 1;
            const hitAtEdge = findBeamCollision(getBeamEndpoints(), enemies, projectiles);
            if (hitAtEdge) { applyHit(hitAtEdge); return; }
            performSplit();
            return;
          }
        }
      } else if (beam.state === 'delay') {
        beam.delayLeft -= dt;
        if (holding) beam.state = 'extend';
        else if (beam.delayLeft <= 0) beam.state = 'recall';
      } else if (beam.state === 'recall') {
        beam.progress -= (BEAM_RECALL_SPEED * slow * dt) / Math.max(0.02, beam.dist);
        if (beam.progress <= 0) {
          beam = null;
          phase = 'patrol';
          pushEvent('beamRecallDone');
          return;
        }
      }

      const hit = findBeamCollision(getBeamEndpoints(), enemies, projectiles);
      if (hit) applyHit(hit);
    }
  }

  function getSnapshot() {
    const capturedRatio = Math.max(0, Math.min(1, 1 - remainingArea / initialArea));
    return {
      levelNumber, difficulty, phase, hearts, maxHearts: START_HEARTS, moves,
      initialArea, remainingArea, capturedRatio,
      capturedPercent: Math.round(capturedRatio * 100),
      goalPercent, remainAreaThreshold, poly, capturedPolys,
      player: sampleBoundary(bIndex, playerS),
      beam: beam ? { ...beam, seg: getBeamEndpoints() } : null,
      enemies, projectiles, slowZones, slowMoLeft, shieldActive,
      winReason, loseReason, freeReviveLeft: !freeReviveUsed, time,
    };
  }

  return {
    press() {
      if (phase === 'win' || phase === 'lose') return false;
      holding = true;
      if (phase === 'patrol') return launchBeam();
      return true;
    },
    release() {
      holding = false;
      if (beam && beam.state === 'extend') { beam.state = 'delay'; beam.delayLeft = BEAM_RELEASE_DELAY; }
    },
    step,
    activateSlowMo() {
      if (phase === 'win' || phase === 'lose' || slowMoLeft > 0) return false;
      slowMoLeft = SLOWMO_DURATION;
      pushEvent('booster', { kind: 'slowmo' });
      return true;
    },
    activateShield() {
      if (phase === 'win' || phase === 'lose' || shieldActive) return false;
      shieldActive = true;
      pushEvent('booster', { kind: 'shield' });
      return true;
    },
    revive({ free = true } = {}) {
      if (phase !== 'lose') return false;
      if (free) { if (freeReviveUsed) return false; freeReviveUsed = true; }
      hearts = 1; phase = 'patrol'; beam = null; holding = false; shieldActive = true;
      pushEvent('revive', { free });
      return true;
    },
    drainEvents() { const out = events.slice(); events.length = 0; return out; },
    getSnapshot,
  };
}
