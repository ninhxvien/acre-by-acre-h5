/**
 * Pure 2D polygon geometry for Quarantine Cut:
 * - Normalize APK shapes with scale & rotation
 * - Boundary sampling with [0.02, 0.98] edge-parameter clamp
 * - Inward normal raycast to opposite boundary edge
 * - Exact polygon split + area / point-in-polygon / segment distance helpers
 */

const EPS = 1e-6;

export function dist2(ax, ay, bx, by) {
  const dx = bx - ax;
  const dy = by - ay;
  return dx * dx + dy * dy;
}

export function dist(ax, ay, bx, by) {
  return Math.hypot(bx - ax, by - ay);
}

export function signedArea(poly) {
  let sum = 0;
  const n = poly.length;
  for (let i = 0; i < n; i++) {
    const a = poly[i];
    const b = poly[(i + 1) % n];
    sum += a.x * b.y - b.x * a.y;
  }
  return sum * 0.5;
}

export function polygonArea(poly) {
  return Math.abs(signedArea(poly));
}

/** Ensure counter-clockwise orientation in standard math coordinates (y-down screen -> positive signedArea is CW, negative is CCW; we normalize signedArea > 0 so inward normal of (dx, dy) is (-dy, dx)). */
export function ensurePositiveOrientation(poly) {
  const clean = cleanPolygon(poly);
  if (clean.length < 3) return clean;
  return signedArea(clean) < 0 ? clean.slice().reverse() : clean;
}

export function cleanPolygon(poly) {
  const out = [];
  for (const p of poly) {
    if (!p || !Number.isFinite(p.x) || !Number.isFinite(p.y)) continue;
    const prev = out[out.length - 1];
    if (!prev || dist(prev.x, prev.y, p.x, p.y) > 1e-4) {
      out.push({ x: p.x, y: p.y });
    }
  }
  while (out.length > 2 && dist(out[0].x, out[0].y, out[out.length - 1].x, out[out.length - 1].y) <= 1e-4) {
    out.pop();
  }
  // Remove nearly collinear redundant vertices
  if (out.length > 3) {
    const simplified = [];
    for (let i = 0; i < out.length; i++) {
      const a = out[(i - 1 + out.length) % out.length];
      const b = out[i];
      const c = out[(i + 1) % out.length];
      const cross = (b.x - a.x) * (c.y - b.y) - (b.y - a.y) * (c.x - b.x);
      const len = dist(a.x, a.y, c.x, c.y);
      if (Math.abs(cross) > 1e-6 * Math.max(1e-3, len)) simplified.push(b);
    }
    if (simplified.length >= 3) return simplified;
  }
  return out;
}

export function buildShapePolygon(rawPts, { scale = 1, rotation = 0 } = {}) {
  const cos = Math.cos(rotation || 0);
  const sin = Math.sin(rotation || 0);
  const s = Number.isFinite(scale) && scale > 0.1 ? scale : 1;
  const pts = rawPts.map(([rx, ry]) => {
    const dx = (rx - 0.5) * s;
    const dy = (ry - 0.5) * s;
    return {
      x: 0.5 + dx * cos - dy * sin,
      y: 0.5 + dx * sin + dy * cos,
    };
  });
  return ensurePositiveOrientation(pts);
}

export function polygonCentroid(poly) {
  let sx = 0;
  let sy = 0;
  for (const p of poly) { sx += p.x; sy += p.y; }
  const inv = poly.length ? 1 / poly.length : 1;
  return { x: sx * inv, y: sy * inv };
}

export function pointInPolygon(px, py, poly) {
  let inside = false;
  const n = poly.length;
  for (let i = 0, j = n - 1; i < n; j = i++) {
    const xi = poly[i].x, yi = poly[i].y;
    const xj = poly[j].x, yj = poly[j].y;
    const intersect = ((yi > py) !== (yj > py)) &&
      (px < ((xj - xi) * (py - yi)) / ((yj - yi) || EPS) + xi);
    if (intersect) inside = !inside;
  }
  return inside;
}

export function buildBoundaryIndex(poly) {
  const n = poly.length;
  const edges = [];
  let total = 0;
  for (let i = 0; i < n; i++) {
    const a = poly[i];
    const b = poly[(i + 1) % n];
    const len = dist(a.x, a.y, b.x, b.y);
    const inv = len > EPS ? 1 / len : 0;
    const tx = (b.x - a.x) * inv;
    const ty = (b.y - a.y) * inv;
    // With signedArea > 0, (-ty, tx) points inward
    const nx = -ty;
    const ny = tx;
    edges.push({ i, a, b, len, startDist: total, tx, ty, nx, ny });
    total += len;
  }
  return { poly, edges, total };
}

/** Sample player position along boundary distance s (wraps around perimeter). */
export function sampleBoundary(bIndex, s) {
  const total = bIndex.total || 1;
  let d = ((s % total) + total) % total;
  let edge = bIndex.edges[bIndex.edges.length - 1];
  for (let i = 0; i < bIndex.edges.length; i++) {
    const e = bIndex.edges[i];
    if (d <= e.startDist + e.len || i === bIndex.edges.length - 1) {
      edge = e;
      break;
    }
  }
  const rawT = edge.len > EPS ? (d - edge.startDist) / edge.len : 0.5;
  const t = Math.max(0, Math.min(1, rawT));
  const clampedT = Math.max(0.02, Math.min(0.98, t));
  return {
    edgeIdx: edge.i,
    t,
    clampedT,
    x: edge.a.x + (edge.b.x - edge.a.x) * t,
    y: edge.a.y + (edge.b.y - edge.a.y) * t,
    launchX: edge.a.x + (edge.b.x - edge.a.x) * clampedT,
    launchY: edge.a.y + (edge.b.y - edge.a.y) * clampedT,
    nx: edge.nx,
    ny: edge.ny,
    tx: edge.tx,
    ty: edge.ty,
  };
}

/** Raycast from boundary launch point strictly inward to first opposite edge intersection. */
export function raycastInward(bIndex, startEdgeIdx, ox, oy, dx, dy) {
  let bestHit = null;
  for (const e of bIndex.edges) {
    if (e.i === startEdgeIdx) continue;
    const ex = e.b.x - e.a.x;
    const ey = e.b.y - e.a.y;
    const denom = dx * ey - dy * ex;
    if (Math.abs(denom) < 1e-9) continue;
    const qx = e.a.x - ox;
    const qy = e.a.y - oy;
    const rayT = (qx * ey - qy * ex) / denom;
    const segU = (qx * dy - qy * dx) / denom;
    if (rayT > 1e-4 && segU >= -1e-5 && segU <= 1 + 1e-5) {
      if (!bestHit || rayT < bestHit.dist) {
        const clampedU = Math.max(0, Math.min(1, segU));
        bestHit = {
          edgeIdx: e.i,
          t: clampedU,
          dist: rayT,
          x: ox + dx * rayT,
          y: oy + dy * rayT,
        };
      }
    }
  }
  return bestHit;
}

/**
 * Split polygon along chord from (edgeA, ptA) to (edgeB, ptB).
 * Returns { polyA, polyB, areaA, areaB } or null if degenerate.
 */
export function splitPolygon(poly, edgeA, ptA, edgeB, ptB) {
  const n = poly.length;
  if (n < 3 || edgeA === edgeB) return null;

  const loopA = [{ x: ptA.x, y: ptA.y }];
  let idx = (edgeA + 1) % n;
  let guard = 0;
  while (guard++ <= n + 2) {
    loopA.push({ x: poly[idx].x, y: poly[idx].y });
    if (idx === edgeB) break;
    idx = (idx + 1) % n;
  }
  loopA.push({ x: ptB.x, y: ptB.y });

  const loopB = [{ x: ptB.x, y: ptB.y }];
  idx = (edgeB + 1) % n;
  guard = 0;
  while (guard++ <= n + 2) {
    loopB.push({ x: poly[idx].x, y: poly[idx].y });
    if (idx === edgeA) break;
    idx = (idx + 1) % n;
  }
  loopB.push({ x: ptA.x, y: ptA.y });

  const polyA = ensurePositiveOrientation(loopA);
  const polyB = ensurePositiveOrientation(loopB);
  const areaA = polygonArea(polyA);
  const areaB = polygonArea(polyB);
  if (polyA.length < 3 || polyB.length < 3 || areaA < 1e-5 || areaB < 1e-5) return null;
  return { polyA, polyB, areaA, areaB };
}

export function distPointToSegment(px, py, ax, ay, bx, by) {
  const abx = bx - ax;
  const aby = by - ay;
  const len2 = abx * abx + aby * aby;
  if (len2 <= 1e-12) return { dist: Math.hypot(px - ax, py - ay), x: ax, y: ay, t: 0 };
  const t = Math.max(0, Math.min(1, ((px - ax) * abx + (py - ay) * aby) / len2));
  const cx = ax + abx * t;
  const cy = ay + aby * t;
  return { dist: Math.hypot(px - cx, py - cy), x: cx, y: cy, t };
}

export function segmentsIntersect(ax, ay, bx, by, cx, cy, dx, dy) {
  const r1x = bx - ax, r1y = by - ay;
  const r2x = dx - cx, r2y = dy - cy;
  const denom = r1x * r2y - r1y * r2x;
  if (Math.abs(denom) < 1e-9) return false;
  const qpx = cx - ax, qpy = cy - ay;
  const t = (qpx * r2y - qpy * r2x) / denom;
  const u = (qpx * r1y - qpy * r1x) / denom;
  return t >= 0 && t <= 1 && u >= 0 && u <= 1;
}

export function closestPointOnBoundary(bIndex, px, py) {
  let best = null;
  for (const e of bIndex.edges) {
    const r = distPointToSegment(px, py, e.a.x, e.a.y, e.b.x, e.b.y);
    if (!best || r.dist < best.dist) {
      best = {
        dist: r.dist,
        x: r.x,
        y: r.y,
        nx: e.nx,
        ny: e.ny,
        edgeIdx: e.i,
        s: e.startDist + r.t * e.len,
      };
    }
  }
  return best;
}

/** Offset polygon edges inward by normalized distance d (assumes positive orientation). */
export function insetPoly(poly, d) {
  const n = poly.length;
  if (n < 3) return poly;
  const lines = [];
  for (let i = 0; i < n; i++) {
    const a = poly[i], b = poly[(i + 1) % n];
    const dx = b.x - a.x, dy = b.y - a.y;
    const len = Math.hypot(dx, dy) || 1;
    const nx = -dy / len, ny = dx / len;
    lines.push({ px: a.x + nx * d, py: a.y + ny * d, dx: dx / len, dy: dy / len });
  }
  const out = [];
  for (let i = 0; i < n; i++) {
    const l1 = lines[(i - 1 + n) % n], l2 = lines[i];
    const det = l1.dx * l2.dy - l1.dy * l2.dx;
    if (Math.abs(det) < 1e-5) { out.push({ x: l2.px, y: l2.py }); continue; }
    const t = ((l2.px - l1.px) * l2.dy - (l2.py - l1.py) * l2.dx) / det;
    out.push({ x: l1.px + l1.dx * t, y: l1.py + l1.dy * t });
  }
  return out;
}

/** Find a safe interior point inside poly (centroid if inside, else midpoint of a valid inward ray). */
export function interiorPoint(poly) {
  const c = polygonCentroid(poly);
  if (pointInPolygon(c.x, c.y, poly)) return c;
  const bIdx = buildBoundaryIndex(poly);
  for (const e of bIdx.edges) {
    const mx = (e.a.x + e.b.x) * 0.5;
    const my = (e.a.y + e.b.y) * 0.5;
    const hit = raycastInward(bIdx, e.i, mx, my, e.nx, e.ny);
    if (hit && hit.dist > 0.01) {
      const mid = { x: mx + e.nx * hit.dist * 0.5, y: my + e.ny * hit.dist * 0.5 };
      if (pointInPolygon(mid.x, mid.y, poly)) return mid;
    }
  }
  return c;
}
