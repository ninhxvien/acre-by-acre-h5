/**
 * Enemy factory and 120 Hz AI movement/collision logic for all 18 Quarantine Cut APK enemy kinds.
 */
import {
  pointInPolygon,
  sampleBoundary,
  distPointToSegment,
  segmentsIntersect,
  closestPointOnBoundary,
  interiorPoint,
} from './polygon.mjs?v=16';

export function createEnemy(spec, idx, poly) {
  const kind = spec.kind || 'basic';
  let x = Number.isFinite(spec.x) ? spec.x : 0.5;
  let y = Number.isFinite(spec.y) ? spec.y : 0.5;
  if (!pointInPolygon(x, y, poly)) {
    const p = interiorPoint(poly);
    x = p.x;
    y = p.y;
  }
  const angle = Number.isFinite(spec.angle) ? spec.angle : (0.6 + idx * 1.1);
  const speed = Number.isFinite(spec.speedRatio) ? spec.speedRatio : (kind === 'spike' ? 0 : 0.19);
  const radius = kind === 'bigOrbit' ? 0.044 : kind === 'spike' ? 0.025 : (kind === 'baton' || kind === 'linkpair') ? 0.020 : 0.024;
  return {
    id: idx,
    kind,
    x,
    y,
    vx: Math.cos(angle) * speed,
    vy: Math.sin(angle) * speed,
    angle,
    speed,
    radius,
    gravity: Number.isFinite(spec.gravityRatio) ? spec.gravityRatio : 0.28,
    fireInterval: Number.isFinite(spec.fireInterval) ? Math.max(0.75, spec.fireInterval) : 1.7,
    fireTimer: 0.9 + (idx % 3) * 0.35,
    bulletSpeed: Number.isFinite(spec.bulletSpeedRatio) ? spec.bulletSpeedRatio : 0.14,
    sep: Number.isFinite(spec.sep) ? Math.max(0.06, Math.min(0.18, spec.sep)) : 0.11,
    rotAngle: angle,
    rotSpeed: kind === 'baton' ? 1.8 : 1.25,
    orbitCx: x,
    orbitCy: y,
    orbitR: kind === 'bigOrbit' ? 0.075 : 0.06,
    orbitPhase: angle,
    path: Array.isArray(spec.path) && spec.path.length >= 2 ? spec.path.map(([px, py]) => ({ x: px, y: py })) : null,
    closed: Boolean(spec.closed),
    pathSeg: 0,
    pathT: 0,
    pathDir: 1,
    trail: kind === 'snake'
      ? Array.from({ length: 5 }, (_, k) => ({
          x: x - Math.cos(angle) * 0.046 * k,
          y: y - Math.sin(angle) * 0.046 * k,
        }))
      : [{ x, y }, { x, y }, { x, y }, { x, y }],
    trailTimer: 0,
    phaseTime: idx * 0.7,
    visible: true,
    crawlS: idx * 0.35,
    crawlDir: idx % 2 === 0 ? 1 : -1,
  };
}

export function relocateInside(obj, poly) {
  if (pointInPolygon(obj.x, obj.y, poly)) return;
  const p = interiorPoint(poly);
  obj.x = p.x;
  obj.y = p.y;
}

function bounceInPoly(e, dt, poly, bIndex) {
  const nx = e.x + e.vx * dt;
  const ny = e.y + e.vy * dt;
  if (pointInPolygon(nx, ny, poly)) {
    e.x = nx;
    e.y = ny;
    const near = closestPointOnBoundary(bIndex, e.x, e.y);
    if (near && near.dist < e.radius * 0.85) {
      const dot = e.vx * near.nx + e.vy * near.ny;
      if (dot < 0) {
        e.vx -= 2 * dot * near.nx;
        e.vy -= 2 * dot * near.ny;
      }
      e.x = near.x + near.nx * (e.radius * 0.9);
      e.y = near.y + near.ny * (e.radius * 0.9);
    }
  } else {
    const near = closestPointOnBoundary(bIndex, e.x, e.y);
    if (near) {
      const dot = e.vx * near.nx + e.vy * near.ny;
      e.vx -= 2 * dot * near.nx;
      e.vy -= 2 * dot * near.ny;
      e.x = near.x + near.nx * (e.radius + 0.008);
      e.y = near.y + near.ny * (e.radius + 0.008);
      if (!pointInPolygon(e.x, e.y, poly)) relocateInside(e, poly);
    } else {
      e.vx = -e.vx;
      e.vy = -e.vy;
    }
  }
}

export function stepEnemiesAndProjectiles({ enemies, projectiles, poly, bIndex, beamSeg, playerPos, dt }) {
  for (const e of enemies) {
    e.phaseTime += dt;
    if (e.kind === 'spike') continue;

    if (e.kind === 'baton' || e.kind === 'linkpair') {
      e.rotAngle += e.rotSpeed * dt;
      bounceInPoly(e, dt, poly, bIndex);
    } else if (e.kind === 'crawler' || e.kind === 'crawler2') {
      const spd = (e.speed > 0 ? e.speed : 0.28) * (e.kind === 'crawler2' ? 1.25 : 1.0);
      e.crawlS += e.crawlDir * spd * dt;
      const s = sampleBoundary(bIndex, e.crawlS);
      e.x = s.x + s.nx * (e.radius * 1.15);
      e.y = s.y + s.ny * (e.radius * 1.15);
      e.trailTimer += dt;
      if (e.trailTimer >= 0.06) {
        e.trailTimer = 0;
        e.trail.unshift({ x: e.x, y: e.y });
        if (e.trail.length > 6) e.trail.pop();
      }
    } else if ((e.kind === 'conveyor' || e.kind === 'conveyorCannon' || e.kind === 'cannon') && e.path) {
      const a = e.path[e.pathSeg];
      const b = e.path[(e.pathSeg + 1) % e.path.length];
      const segLen = Math.max(0.01, Math.hypot(b.x - a.x, b.y - a.y));
      e.pathT += ((e.speed || 0.2) * dt) / segLen;
      if (e.pathT >= 1) {
        e.pathT = 0;
        if (e.closed) {
          e.pathSeg = (e.pathSeg + 1) % e.path.length;
        } else {
          e.pathSeg += e.pathDir;
          if (e.pathSeg >= e.path.length - 1 || e.pathSeg < 0) {
            e.pathDir = -e.pathDir;
            e.pathSeg = Math.max(0, Math.min(e.path.length - 2, e.pathSeg));
          }
        }
      }
      const pa = e.path[e.pathSeg];
      const pb = e.path[(e.pathSeg + 1) % e.path.length];
      const tx = pa.x + (pb.x - pa.x) * e.pathT;
      const ty = pa.y + (pb.y - pa.y) * e.pathT;
      if (pointInPolygon(tx, ty, poly)) { e.x = tx; e.y = ty; }
      else relocateInside(e, poly);
    } else if (e.kind === 'bounce') {
      e.vy += e.gravity * dt;
      const maxSpd = Math.max(0.32, e.speed * 2.1);
      const cur = Math.hypot(e.vx, e.vy);
      if (cur > maxSpd) { e.vx *= maxSpd / cur; e.vy *= maxSpd / cur; }
      bounceInPoly(e, dt, poly, bIndex);
    } else if (e.kind === 'chase' || e.kind === 'charger') {
      const targetX = beamSeg ? beamSeg.bx : playerPos.x;
      const targetY = beamSeg ? beamSeg.by : playerPos.y;
      const toX = targetX - e.x;
      const toY = targetY - e.y;
      const len = Math.hypot(toX, toY) || 1;
      const turnRate = e.kind === 'charger' ? 2.4 : 1.35;
      const spd = e.speed > 0 ? e.speed : 0.16;
      e.vx += ((toX / len) * spd - e.vx) * Math.min(1, turnRate * dt);
      e.vy += ((toY / len) * spd - e.vy) * Math.min(1, turnRate * dt);
      e.angle = Math.atan2(e.vy, e.vx);
      bounceInPoly(e, dt, poly, bIndex);
    } else if (e.kind === 'orbit' || e.kind === 'bigOrbit') {
      e.orbitPhase += (e.kind === 'bigOrbit' ? 1.45 : 2.1) * dt;
      const tx = e.orbitCx + Math.cos(e.orbitPhase) * e.orbitR;
      const ty = e.orbitCy + Math.sin(e.orbitPhase) * e.orbitR;
      if (pointInPolygon(tx, ty, poly)) { e.x = tx; e.y = ty; }
      else { e.orbitR *= 0.92; relocateInside(e, poly); }
    } else if (e.kind === 'ghost') {
      e.visible = Math.sin(e.phaseTime * 2.2) > -0.25;
      bounceInPoly(e, dt, poly, bIndex);
    } else if (e.kind === 'snake') {
      bounceInPoly(e, dt, poly, bIndex);
      e.trailTimer += dt;
      const trailSpacing = e.trailTimer >= 0.095;
      if (trailSpacing) {
        e.trailTimer = 0;
        e.trail.unshift({ x: e.x, y: e.y });
        if (e.trail.length > 5) e.trail.pop();
      }
    } else if (e.kind !== 'cannon') {
      bounceInPoly(e, dt, poly, bIndex);
    }

    if (e.kind === 'cannon' || e.kind === 'conveyorCannon' || e.kind === 'spawner') {
      e.fireTimer -= dt;
      if (e.fireTimer <= 0) {
        e.fireTimer = e.fireInterval;
        const aimX = (beamSeg ? beamSeg.bx : playerPos.x) - e.x;
        const aimY = (beamSeg ? beamSeg.by : playerPos.y) - e.y;
        const ang = Math.atan2(aimY, aimX);
        e.angle = ang;
        const bSpd = Math.max(0.11, e.bulletSpeed);
        projectiles.push({ x: e.x, y: e.y, vx: Math.cos(ang) * bSpd, vy: Math.sin(ang) * bSpd, r: 0.014, life: 4.5 });
      }
    }
  }

  for (let i = projectiles.length - 1; i >= 0; i--) {
    const p = projectiles[i];
    p.life -= dt;
    p.x += p.vx * dt;
    p.y += p.vy * dt;
    if (p.life <= 0 || !pointInPolygon(p.x, p.y, poly)) projectiles.splice(i, 1);
  }
}

export function findBeamCollision(seg, enemies, projectiles) {
  if (!seg) return null;
  const { ax, ay, bx, by } = seg;

  for (const e of enemies) {
    if (e.kind === 'ghost' && !e.visible) continue;
    if (e.kind === 'baton' || e.kind === 'linkpair') {
      const half = e.sep * 0.65;
      const p1x = e.x - Math.cos(e.rotAngle) * half;
      const p1y = e.y - Math.sin(e.rotAngle) * half;
      const p2x = e.x + Math.cos(e.rotAngle) * half;
      const p2y = e.y + Math.sin(e.rotAngle) * half;
      if (
        segmentsIntersect(ax, ay, bx, by, p1x, p1y, p2x, p2y) ||
        distPointToSegment(p1x, p1y, ax, ay, bx, by).dist <= e.radius + 0.006 ||
        distPointToSegment(p2x, p2y, ax, ay, bx, by).dist <= e.radius + 0.006
      ) {
        return { x: e.x, y: e.y, enemy: e };
      }
      continue;
    }
    const d = distPointToSegment(e.x, e.y, ax, ay, bx, by);
    if (d.dist <= e.radius + 0.006) return { x: d.x, y: d.y, enemy: e };
    if (e.kind === 'snake' || e.kind === 'crawler' || e.kind === 'crawler2') {
      for (let k = 1; k < e.trail.length; k++) {
        const tp = e.trail[k];
        const td = distPointToSegment(tp.x, tp.y, ax, ay, bx, by);
        if (td.dist <= e.radius * 0.72 + 0.004) return { x: td.x, y: td.y, enemy: e };
      }
    }
  }
  for (const p of projectiles) {
    const d = distPointToSegment(p.x, p.y, ax, ay, bx, by);
    if (d.dist <= p.r + 0.006) return { x: d.x, y: d.y, projectile: p };
  }
  return null;
}
