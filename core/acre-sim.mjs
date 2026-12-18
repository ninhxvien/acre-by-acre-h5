/**
 * Pure headless simulation for Quarantine Cut — tuned to the reference video.
 * - Perimeter patrol + hold to fire inward-normal beam + release to retract
 * - Cut splits active polygon (keep enemy side if only one side has enemies, else smaller piece)
 * - Enemies trapped inside the claimed side are removed (renderer plays ghost outline VFX)
 * - Consecutive cuts build combo (x2, x3, ...), hit resets combo and costs 1 of 3 droplets
 * - Win when >=90% captured OR remaining area <= 0.022 (original APK v1.0 rules, verified against
 *   100 APK replay records whose final claim lands at 0.9002..0.9885 right on the 90% cut);
 *   the remaining region is merged into captured and the HUD shows 100%
 * - Revive (CONTINUE) restores all 3 droplets and resumes without resetting territory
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
} from './polygon.mjs?v=18';
import { createEnemy, stepEnemiesAndProjectiles, findBeamCollision } from './enemies.mjs?v=18';

export const GOAL_PERCENT = 0.90;
export const REMAIN_AREA_THRESHOLD = 0.022;
// Video-measured relative speeds (beam crosses a 0.70-unit arena in ~1.5s; orb patrols ~0.75 edge/s)
export const BEAM_EXTEND_SPEED = 0.48;
export const BEAM_RECALL_SPEED = 0.82;
export const BEAM_RELEASE_DELAY = 0.06;
export const PATROL_SPEED = 0.31;
export const START_HEARTS = 3;
export const RECOVER_SEC = 0.68;
export const WEB_RADIUS = 0.13;
export const WEB_FACTOR = 0.48;

/** HARD / VERY HARD / NIGHTMARE badge for special campaign levels (original game HUD). */
export function classifyDifficulty(levelNumber, levelSpec) {
  const enemies = levelSpec?.enemies || [];
  const complexKinds = new Set(['baton', 'linkpair', 'cannon', 'conveyorCannon', 'webSpawner', 'chase', 'charger', 'bigOrbit', 'snake']);
  // Video-only drifter kinds (Level 21 / Daily) do not contribute to campaign difficulty badges
  const videoKinds = new Set(['spiky', 'swirl', 'pin', 's_rune']);
  let score = 0;
  for (const e of enemies) {
    if (videoKinds.has(e.kind)) continue;
    score += 1;
    if (complexKinds.has(e.kind)) score += 1.6;
    if ((e.speedRatio || 0) >= 0.22) score += 0.5;
  }
  if (levelNumber === 100 || score >= 7.0 || (levelNumber >= 45 && levelNumber % 15 === 0)) return 'NIGHTMARE';
  if (score >= 5.0 || (levelNumber >= 30 && levelNumber % 10 === 0)) return 'VERY HARD';
  if (score >= 3.0 || (levelNumber >= 25 && levelNumber % 5 === 0)) return 'HARD';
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
  const projectiles = [];

  const enemies = (levelSpec?.enemies || [{ x: 0.5, y: 0.5, angle: 0.6, speedRatio: 0.08 }])
    .map((e, idx) => createEnemy(e, idx, poly));
  // Spider-web slow zones spawned by webSpawner drifters (SlowFactorAt < 1, slows the beam tip)
  const slowZones = [];
  for (const e of enemies) {
    if (e.kind === 'webSpawner') slowZones.push({ x: e.x, y: e.y, r: WEB_RADIUS, factor: WEB_FACTOR, ownerId: e.id });
  }
  const difficulty = levelNumber > 0 ? classifyDifficulty(levelNumber, levelSpec) : '';

  function slowFactorAt(px, py) {
    let f = 1.0;
    for (const z of slowZones) {
      if (Math.hypot(px - z.x, py - z.y) <= z.r) f = Math.min(f, z.factor);
    }
    return f;
  }

  let playerS = Number.isFinite(levelSpec?.startS) ? levelSpec.startS : 0.08;
  let hearts = START_HEARTS;
  let moves = 0;
  let combo = 0;
  let phase = 'patrol'; // 'patrol' | 'beam' | 'recover' | 'win' | 'lose'
  let recoverTimer = 0;
  let holding = false;
  let beam = null;
  let time = 0;
  let winReason = '';
  let loseReason = '';
  const events = [];

  const pushEvent = (type, data = {}) => events.push({ type, time, ...data });

  const cloneEnemy = e => ({
    kind: e.kind, x: e.x, y: e.y, radius: e.radius,
    angle: e.angle, rotAngle: e.rotAngle, sep: e.sep,
    trail: e.trail ? e.trail.map(p => ({ x: p.x, y: p.y })) : [],
  });

  function getBeamEndpoints() {
    if (!beam) return null;
    const len = beam.dist * beam.progress;
    return { ax: beam.ox, ay: beam.oy, bx: beam.ox + beam.dx * len, by: beam.oy + beam.dy * len };
  }

  function launchBeam() {
    if (phase !== 'patrol' || beam) return false;
    const sample = sampleBoundary(bIndex, playerS);
    const hit = raycastInward(bIndex, sample.edgeIdx, sample.launchX, sample.launchY, sample.nx, sample.ny);
    if (!hit || hit.dist < 0.02) return false;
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
    const hitEnemy = hit.enemy || null;
    const beamOrigin = beam ? { x: beam.ox, y: beam.oy } : null;
    beam = null;
    holding = false;
    combo = 0;
    hearts = Math.max(0, hearts - 1);
    pushEvent('hit', {
      x: hit.x, y: hit.y, hearts, combo,
      beamOx: beamOrigin?.x ?? null, beamOy: beamOrigin?.y ?? null,
      enemyKind: hitEnemy?.kind || null,
      enemyX: hitEnemy?.x ?? hit.x,
      enemyY: hitEnemy?.y ?? hit.y,
    });
    if (hearts <= 0) {
      phase = 'lose';
      loseReason = 'Out of droplets';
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
    const beamOrigin = { x: beam.ox, y: beam.oy };
    beam = null;
    holding = false;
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

    // Enemies/projectiles trapped inside the claimed piece disappear (ghost VFX)
    const trapped = [];
    for (let i = enemies.length - 1; i >= 0; i--) {
      const e = enemies[i];
      if (!pointInPolygon(e.x, e.y, poly)) {
        trapped.push(cloneEnemy(e));
        enemies.splice(i, 1);
        for (let z = slowZones.length - 1; z >= 0; z--) {
          if (slowZones[z].ownerId === e.id) slowZones.splice(z, 1);
        }
      }
    }
    for (let i = projectiles.length - 1; i >= 0; i--) {
      if (!pointInPolygon(projectiles[i].x, projectiles[i].y, poly)) projectiles.splice(i, 1);
    }

    const snap = closestPointOnBoundary(bIndex, hitPt.x, hitPt.y);
    if (snap) playerS = snap.s;

    combo += 1;
    const capturedRatio = Math.max(0, Math.min(1, 1 - remainingArea / initialArea));
    pushEvent('split', {
      claimedArea,
      gainedRatio: claimedArea / initialArea,
      capturedRatio,
      remainingArea,
      poly: claimedPoly,
      combo,
      cutOrigin: beamOrigin,
      cutEnd: hitPt,
      trapped,
    });

    const isWin = capturedRatio >= goalPercent || remainingArea <= remainAreaThreshold;
    if (isWin) { finishWin('goal'); }
    else { phase = 'patrol'; }
  }

  function finishWin(reason = 'goal') {
    capturedPolys.push({ poly, at: time, area: remainingArea });
    const finalTrapped = [];
    for (const e of enemies) finalTrapped.push(cloneEnemy(e));
    enemies.length = 0;
    slowZones.length = 0;
    projectiles.length = 0;
    if (finalTrapped.length) pushEvent('trapped', { list: finalTrapped });
    phase = 'win';
    winReason = reason === 'force' ? 'goal_percent' : (capturedRatioNow() >= goalPercent ? 'goal_percent' : 'remain_area');
    pushEvent('win', { capturedRatio: 1, remainingArea, reason: winReason, combo });
  }

  function capturedRatioNow() {
    return Math.max(0, Math.min(1, 1 - remainingArea / initialArea));
  }

  function step(dt) {
    if (phase === 'win' || phase === 'lose') return;
    time += dt;

    stepEnemiesAndProjectiles({
      enemies, projectiles, poly, bIndex,
      beamSeg: getBeamEndpoints(),
      playerPos: sampleBoundary(bIndex, playerS),
      dt,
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
      const tipSeg = getBeamEndpoints();
      const slow = tipSeg ? slowFactorAt(tipSeg.bx, tipSeg.by) : 1;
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
    const capturedRatio = phase === 'win' ? 1 : Math.max(0, Math.min(1, 1 - remainingArea / initialArea));
    return {
      levelNumber, phase, hearts, maxHearts: START_HEARTS, moves, combo,
      initialArea, remainingArea, capturedRatio,
      capturedPercent: phase === 'win' ? 100 : Math.round(capturedRatio * 100),
      goalPercent, remainAreaThreshold, poly, capturedPolys,
      player: sampleBoundary(bIndex, playerS),
      beam: beam ? { ...beam, seg: getBeamEndpoints() } : null,
      enemies, projectiles, slowZones, difficulty,
      winReason, loseReason, time,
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
    forceWin() {
      if (phase === 'win' || phase === 'lose') return false;
      beam = null; holding = false;
      finishWin('force');
      return true;
    },
    forceLose() {
      if (phase === 'win' || phase === 'lose') return false;
      beam = null; holding = false; hearts = 0; combo = 0;
      phase = 'lose';
      loseReason = 'Out of droplets';
      pushEvent('lose', { reason: loseReason });
      return true;
    },
    step,
    revive() {
      if (phase !== 'lose') return false;
      hearts = START_HEARTS;
      phase = 'recover';
      recoverTimer = RECOVER_SEC * 0.7;
      beam = null; holding = false; combo = 0;
      pushEvent('revive', { hearts });
      return true;
    },
    drainEvents() { const out = events.slice(); events.length = 0; return out; },
    getSnapshot,
  };
}
