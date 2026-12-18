/**
 * Canvas 2D renderer for Quarantine Cut — matches the reference video:
 * - Active polygon: thick double parallel neon rails (outer + inset inner line) with soft glow
 * - Claimed pieces: palette-tinted translucent fill + thin neon outline; bright double border at 100%
 * - Player orb with glow ring + trail, inward-normal beam with rounded luminous tip
 * - Drifter visuals: spiky urchin, swirl head, snake C-trail, S-rune, pin needle, baton, cannon
 * - Trapped enemy ghost outlines, floating combo praise texts, hit overlay + bubble rings
 * - Daily field-to-field diagonal transition with glowing link path & white ring node
 * - Rainbow "DAILY CLEAR!" / "LEVEL CLEAR!" celebration text
 */
import { insetPoly } from './polygon.mjs?v=19';
import { drawDrifter, drawGhost } from './neon-sprites.mjs?v=19';

const TAU = Math.PI * 2;
const CLEAR_COLORS = ['#ff4d6d', '#ff9a3d', '#ffe14d', '#a7f24d', '#5cd6ff', '#a25bff', '#ff47a3', '#ff8a3d', '#ffe14d', '#5ee86a', '#5cd6ff', '#ff5fa8'];

function tracePoly(ctx, pts, toX, toY) {
  if (!pts || pts.length < 3) return;
  ctx.beginPath();
  ctx.moveTo(toX(pts[0].x), toY(pts[0].y));
  for (let i = 1; i < pts.length; i++) ctx.lineTo(toX(pts[i].x), toY(pts[i].y));
  ctx.closePath();
}

function makeGrad(ctx, poly, palette, toX, toY) {
  let minX = Infinity, maxX = -Infinity;
  for (const p of poly) {
    const px = toX(p.x);
    if (px < minX) minX = px;
    if (px > maxX) maxX = px;
  }
  const g = ctx.createLinearGradient(minX, 0, Math.max(minX + 2, maxX), 0);
  palette.stops.forEach((c, i) => g.addColorStop(i / (palette.stops.length - 1), c));
  return g;
}

function strokeDoubleBorder(ctx, poly, palette, toX, toY, scale = 1) {
  const grad = makeGrad(ctx, poly, palette, toX, toY);
  ctx.save();
  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';

  // Outer rail + glow
  ctx.save();
  ctx.shadowColor = palette.glow;
  ctx.shadowBlur = 18 * scale;
  ctx.strokeStyle = grad;
  ctx.lineWidth = 4.3 * scale;
  tracePoly(ctx, poly, toX, toY);
  ctx.stroke();
  ctx.restore();

  // Crisp outer core
  ctx.strokeStyle = grad;
  ctx.lineWidth = 3.2 * scale;
  tracePoly(ctx, poly, toX, toY);
  ctx.stroke();

  // Inner parallel rail (inset by ~1.9% of field size)
  const inset = insetPoly(poly, 0.019 / Math.max(0.92, scale));
  if (inset && inset.length >= 3) {
    ctx.save();
    ctx.shadowColor = palette.glow;
    ctx.shadowBlur = 7 * scale;
    ctx.strokeStyle = grad;
    ctx.globalAlpha = 0.95;
    ctx.lineWidth = 1.85 * scale;
    tracePoly(ctx, inset, toX, toY);
    ctx.stroke();
    ctx.restore();
  }
  ctx.restore();
}

function strokeThinBorder(ctx, poly, palette, toX, toY, alpha = 1) {
  const grad = makeGrad(ctx, poly, palette, toX, toY);
  ctx.save();
  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';
  ctx.globalAlpha = alpha;
  ctx.shadowColor = palette.glow;
  ctx.shadowBlur = 5;
  ctx.strokeStyle = grad;
  ctx.lineWidth = 1.8;
  tracePoly(ctx, poly, toX, toY);
  ctx.stroke();
  ctx.restore();
}

function fillPoly(ctx, poly, color, toX, toY) {
  tracePoly(ctx, poly, toX, toY);
  ctx.fillStyle = color;
  ctx.fill();
}

function drawSpiderWeb(ctx, z, toX, toY, animTime) {
  const cx = toX(z.x), cy = toY(z.y);
  const R = z.r * (toX(1) - toX(0));
  ctx.save();
  ctx.translate(cx, cy);
  ctx.rotate(Math.sin(animTime * 0.6) * 0.05);
  ctx.fillStyle = 'rgba(150, 110, 255, 0.09)';
  ctx.beginPath(); ctx.arc(0, 0, R, 0, TAU); ctx.fill();
  ctx.strokeStyle = 'rgba(204, 186, 255, 0.5)';
  ctx.lineWidth = 1.0;
  for (let i = 0; i < 8; i++) {
    const a = (TAU * i) / 8;
    ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(Math.cos(a) * R, Math.sin(a) * R); ctx.stroke();
  }
  for (let ring = 1; ring <= 4; ring++) {
    const rr = (R * ring) / 4;
    ctx.beginPath();
    for (let i = 0; i <= 8; i++) {
      const a = (TAU * i) / 8;
      const rad = rr * (i % 2 === 0 ? 1 : 0.92);
      if (i === 0) ctx.moveTo(Math.cos(a) * rad, Math.sin(a) * rad);
      else ctx.lineTo(Math.cos(a) * rad, Math.sin(a) * rad);
    }
    ctx.stroke();
  }
  ctx.restore();
}

export function renderAcreFrame({
  bg, ov, w, h, ovW, ovH, fieldBox, palette, snap, animTime,
  playerTrail = [], comboTexts = [], ghosts = [], cutFlashes = [],
  hitFx = null, reviveFx = null, winFx = null, transition = null, dailyLink = null,
  stageOffX = 0, stageOffY = 0,
}) {
  const toX = nx => fieldBox.x + nx * fieldBox.size;
  const toY = ny => fieldBox.y + ny * fieldBox.size;
  const size = fieldBox.size;
  const winMode = snap?.phase === 'win';

  bg.clearRect(0, 0, w, h);
  bg.save();

  if (transition) {
    // === Daily field transition: old field slides bottom-left, next field enters from top-right ===
    const t = Math.min(1, Math.max(0, transition.t));
    const e = t * t * (3 - 2 * t);
    const oldSnap = transition.oldSnap, nextSnap = transition.nextSnap, nextPal = transition.nextPalette;
    const offOldX = -0.42 * size * e, offOldY = 0.34 * size * e;
    const offNewX = 0.66 * size * (1 - e), offNewY = -0.58 * size * (1 - e);

    // Old completed field (translated)
    bg.save();
    bg.translate(offOldX, offOldY);
    if (oldSnap) {
      for (const c of oldSnap.capturedPolys) {
        fillPoly(bg, c.poly, palette.fill, toX, toY);
        strokeDoubleBorder(bg, c.poly, palette, toX, toY, 0.9);
      }
    }
    bg.restore();

    // Next field (translated)
    bg.save();
    bg.translate(offNewX, offNewY);
    bg.globalAlpha = Math.min(1, 0.28 + e * 0.9);
    if (nextSnap) {
      fillPoly(bg, nextSnap.poly, '#070625', toX, toY);
      strokeDoubleBorder(bg, nextSnap.poly, nextPal, toX, toY, 0.95);
      for (const en of nextSnap.enemies) drawDrifter(bg, en, nextPal, animTime, toX, toY, size, 1);
    }
    bg.restore();

    // Bright blue diagonal link line + white ring node between old corner and next edge
    const oa = transition.oldAnchor || { x: 0.624, y: 0.268 };
    const na = transition.newAnchor || { x: 0.18, y: 0.74 };
    const ax = toX(oa.x) + offOldX, ay = toY(oa.y) + offOldY;
    const bx = toX(na.x) + offNewX, by = toY(na.y) + offNewY;
    bg.save();
    bg.lineCap = 'round';
    bg.shadowColor = 'rgba(90, 160, 255, 0.9)';
    bg.shadowBlur = 10;
    bg.strokeStyle = '#5a9cff';
    bg.lineWidth = 2.2;
    bg.beginPath(); bg.moveTo(ax, ay); bg.lineTo(bx, by); bg.stroke();
    bg.shadowBlur = 0;
    bg.strokeStyle = 'rgba(220, 240, 255, 0.7)';
    bg.lineWidth = 0.9;
    bg.stroke();
    const nx = ax + (bx - ax) * 0.52, ny = ay + (by - ay) * 0.52;
    bg.beginPath(); bg.arc(nx, ny, 6.2, 0, TAU);
    bg.fillStyle = '#0a1240'; bg.fill();
    bg.strokeStyle = '#f2f6ff'; bg.lineWidth = 2; bg.stroke();
    bg.restore();

    renderOverlayEffects(ov, ovW, ovH, { confetti: transition.confetti || [], animTime });
    return;
  }

  // === Daily faint grey link line (turns bright at 100%) ===
  if (dailyLink) {
    bg.save();
    bg.lineCap = 'round';
    if (dailyLink.bright) {
      bg.shadowColor = 'rgba(90, 160, 255, 0.9)';
      bg.shadowBlur = 10;
      bg.strokeStyle = '#5a9cff';
      bg.lineWidth = 2.4;
    } else {
      bg.strokeStyle = 'rgba(200, 205, 225, 0.22)';
      bg.lineWidth = 1.5;
    }
    bg.beginPath();
    bg.moveTo(toX(dailyLink.x1), toY(dailyLink.y1));
    bg.lineTo(toX(dailyLink.x2), toY(dailyLink.y2));
    bg.stroke();
    bg.restore();
  }

  // === Claimed pieces ===
  for (const c of snap.capturedPolys) {
    fillPoly(bg, c.poly, palette.fill, toX, toY);
    if (winMode) strokeDoubleBorder(bg, c.poly, palette, toX, toY, 1.0);
    else strokeThinBorder(bg, c.poly, palette, toX, toY, 0.95);
  }

  // === Active polygon (skipped when win: remaining region already merged into capturedPolys) ===
  if (!winMode) {
    fillPoly(bg, snap.poly, '#070625', toX, toY);
    // Spider-web slow zones inside the active region (webSpawner drifters)
    if (Array.isArray(snap.slowZones) && snap.slowZones.length) {
      bg.save();
      tracePoly(bg, snap.poly, toX, toY);
      bg.clip();
      for (const z of snap.slowZones) drawSpiderWeb(bg, z, toX, toY, animTime);
      bg.restore();
    }
    strokeDoubleBorder(bg, snap.poly, palette, toX, toY, 1.0);
  }

  // === Enemy rail paths (conveyor / cannon dotted rails) ===
  for (const e of snap.enemies) {
    if (!Array.isArray(e.path) || e.path.length < 2) continue;
    bg.save();
    bg.setLineDash([2.6, 5.4]);
    bg.strokeStyle = 'rgba(170, 185, 235, 0.42)';
    bg.lineWidth = 1.4;
    bg.beginPath();
    bg.moveTo(toX(e.path[0].x), toY(e.path[0].y));
    for (let i = 1; i < e.path.length; i++) bg.lineTo(toX(e.path[i].x), toY(e.path[i].y));
    if (e.closed) bg.closePath();
    bg.stroke();
    bg.restore();
  }

  // === Ghost outlines of trapped enemies ===
  for (const g of ghosts) drawGhost(bg, g, animTime, toX, toY, size);

  // === Player trail ===
  if (playerTrail.length > 1) {
    bg.save();
    bg.lineCap = 'round';
    for (let i = 1; i < playerTrail.length; i++) {
      const p0 = playerTrail[i - 1], p1 = playerTrail[i];
      const f = i / playerTrail.length;
      bg.strokeStyle = palette.orb;
      bg.globalAlpha = f * 0.30;
      bg.lineWidth = 1.5 + f * 3.2;
      bg.beginPath(); bg.moveTo(toX(p0.x), toY(p0.y)); bg.lineTo(toX(p1.x), toY(p1.y)); bg.stroke();
    }
    bg.restore();
  }

  // === Beam ===
  if (snap.beam?.seg) {
    const { ax, ay, bx, by } = snap.beam.seg;
    const sx = toX(ax), sy = toY(ay), ex = toX(bx), ey = toY(by);
    bg.save();
    bg.lineCap = 'round';
    bg.shadowColor = palette.glow;
    bg.shadowBlur = 10;
    bg.strokeStyle = palette.beam;
    bg.lineWidth = 5.2;
    bg.beginPath(); bg.moveTo(sx, sy); bg.lineTo(ex, ey); bg.stroke();
    bg.shadowBlur = 3;
    bg.strokeStyle = palette.beamCore;
    bg.lineWidth = 2.2;
    bg.beginPath(); bg.moveTo(sx, sy); bg.lineTo(ex, ey); bg.stroke();
    bg.shadowBlur = 0;
    bg.beginPath(); bg.arc(ex, ey, 4.4, 0, TAU);
    bg.fillStyle = palette.beamCore; bg.fill();
    bg.beginPath(); bg.arc(sx, sy, 5.2, 0, TAU);
    bg.strokeStyle = palette.beamCore; bg.lineWidth = 1.2; bg.stroke();
    bg.restore();
  }

  // === Cut flash lines ===
  for (const cf of cutFlashes) {
    const u = cf.age / cf.life;
    if (u >= 1) continue;
    bg.save();
    bg.globalAlpha = (1 - u) * 0.85;
    bg.strokeStyle = '#ffffff';
    bg.shadowColor = palette.glow;
    bg.shadowBlur = 10;
    bg.lineWidth = 2.4 * (1 - u * 0.5);
    bg.beginPath();
    bg.moveTo(toX(cf.ax), toY(cf.ay));
    bg.lineTo(toX(cf.bx), toY(cf.by));
    bg.stroke();
    bg.restore();
  }

  // === Enemies (glow) ===
  for (const e of snap.enemies) drawDrifter(bg, e, palette, animTime, toX, toY, size, 1);

  // === Player orb ===
  const pl = snap.player;
  const px = toX(pl.x), py = toY(pl.y);
  bg.save();
  const hidden = snap.phase === 'recover' && Math.floor(animTime * 16) % 2 === 0;
  if (!hidden) {
    bg.shadowColor = palette.orbGlow;
    bg.shadowBlur = 12;
    bg.beginPath(); bg.arc(px, py, 11, 0, TAU);
    bg.fillStyle = palette.glow; bg.globalAlpha = 0.35; bg.fill();
    bg.globalAlpha = 1;
    bg.beginPath(); bg.arc(px, py, 7.6, 0, TAU);
    bg.fillStyle = '#0a1240'; bg.fill();
    bg.strokeStyle = palette.orb; bg.lineWidth = 2.6; bg.stroke();
    bg.shadowBlur = 5;
    bg.beginPath(); bg.arc(px, py, 3.0, 0, TAU);
    bg.fillStyle = '#f4f8ff'; bg.fill();
  }
  bg.restore();

  // === Floating combo praise text ===
  for (const ct of comboTexts) {
    const u = ct.age / ct.life;
    if (u >= 1) continue;
    const pop = u < 0.14 ? 0.7 + (u / 0.14) * 0.42 : u < 0.24 ? 1.12 - ((u - 0.14) / 0.1) * 0.12 : 1.0;
    const fade = u > 0.68 ? Math.max(0, 1 - (u - 0.68) / 0.32) : 1;
    const cx = toX(ct.x), cy = toY(ct.y) - u * 10;
    bg.save();
    bg.translate(cx, cy);
    bg.scale(pop, pop);
    bg.globalAlpha = fade;
    bg.textAlign = 'center';
    bg.lineJoin = 'round';
    const hasWord = Boolean(ct.word);
    if (hasWord) {
      bg.font = '700 19px "Titan One", "Fredoka", sans-serif';
      bg.strokeStyle = 'rgba(24, 12, 46, 0.9)';
      bg.lineWidth = 4.5;
      bg.strokeText(ct.word, 0, -8);
      bg.fillStyle = '#ffe45c';
      bg.fillText(ct.word, 0, -8);
    }
    if (ct.combo >= 2) {
      const y2 = hasWord ? 11 : 0;
      bg.font = '700 14px "Titan One", "Fredoka", sans-serif';
      bg.strokeStyle = 'rgba(8, 20, 44, 0.9)';
      bg.lineWidth = 4;
      const txt = `COMBO x${ct.combo}`;
      bg.strokeText(txt, 0, y2);
      bg.fillStyle = '#5ef0ff';
      bg.fillText(txt, 0, y2);
    }
    bg.restore();
  }

  // === REVIVE! celebration text + cyan particles ===
  if (reviveFx) {
    const age = reviveFx.age;
    const inU = Math.min(1, age / 0.2);
    const outU = age > 1.05 ? Math.max(0, 1 - (age - 1.05) / 0.45) : 1;
    const sc = inU < 0.7 ? 0.7 + (inU / 0.7) * 0.42 : 1.12 - ((inU - 0.7) / 0.3) * 0.12;
    bg.save();
    bg.translate(w * 0.5, Math.max(40, fieldBox.y - 6) + (1 - outU) * -14);
    bg.scale(sc, sc);
    bg.globalAlpha = outU;
    bg.textAlign = 'center'; bg.textBaseline = 'middle';
    bg.font = '700 34px "Titan One", "Fredoka", sans-serif';
    bg.shadowColor = 'rgba(60, 235, 255, 0.95)'; bg.shadowBlur = 14;
    bg.fillStyle = '#62f2ff';
    bg.fillText('REVIVE!', 0, 0);
    bg.restore();
    // cyan C-rings + triangles bursting around center
    for (const p of reviveFx.parts) {
      const t = age - p.delay;
      if (t < 0 || t > 1.0) continue;
      const e = 1 - (1 - t) * (1 - t);
      const px = toX(p.x) + Math.cos(p.ang) * p.dist * size * e;
      const py = toY(p.y) + Math.sin(p.ang) * p.dist * size * e;
      bg.save();
      bg.globalAlpha = Math.max(0, 1 - t) * 0.85;
      bg.strokeStyle = p.color; bg.fillStyle = p.color;
      if (p.kind === 'tri') {
        bg.translate(px, py); bg.rotate(p.ang + t * 2.4);
        bg.beginPath(); bg.moveTo(0, -p.r); bg.lineTo(p.r * 0.9, p.r * 0.75); bg.lineTo(-p.r * 0.9, p.r * 0.75); bg.closePath(); bg.fill();
      } else {
        bg.lineWidth = 2.2; bg.lineCap = 'round';
        bg.beginPath(); bg.arc(px, py, p.r * (0.7 + e * 0.4), 0.5, Math.PI * 1.65); bg.stroke();
      }
      bg.restore();
    }
  }

  // === Hit VFX: broken pink beam, impact flare, red rings (maroon overlay + bubbles on overlay canvas) ===
  if (hitFx) {
    const age = hitFx.age;
    if (age < 0.55) {
      const hx = toX(hitFx.x), hy = toY(hitFx.y);
      const u = Math.min(1, age / 0.55);
      if (hitFx.hasBeam) {
        const ox = toX(hitFx.ax), oy = toY(hitFx.ay);
        bg.save();
        bg.globalAlpha = Math.max(0, 1 - u * u) * 0.95;
        bg.lineCap = 'round';
        bg.shadowColor = 'rgba(255, 50, 150, 0.95)'; bg.shadowBlur = 12;
        bg.strokeStyle = '#ff3d9a'; bg.lineWidth = 4.4;
        bg.beginPath(); bg.moveTo(ox, oy); bg.lineTo(hx, hy); bg.stroke();
        bg.strokeStyle = '#ffd0e8'; bg.lineWidth = 1.6;
        bg.beginPath(); bg.moveTo(ox, oy); bg.lineTo(hx, hy); bg.stroke();
        bg.strokeStyle = '#ff5aa8'; bg.lineWidth = 2.8 * (1 - u * 0.4);
        bg.beginPath(); bg.arc(hx, hy, 9 + u * 14, 0, TAU); bg.stroke();
        bg.beginPath(); bg.arc(ox, oy, 8.5, 0, TAU); bg.stroke();
        bg.restore();
      }
      // White flare at impact
      const fu = Math.min(1, age / 0.32);
      if (fu < 1) {
        bg.save();
        bg.globalAlpha = (1 - fu) * 0.95;
        bg.shadowColor = '#ffffff'; bg.shadowBlur = 16;
        bg.strokeStyle = '#ffffff'; bg.lineWidth = 2.6 * (1 - fu * 0.5);
        bg.beginPath(); bg.arc(hx, hy, 8 + fu * 26, 0, TAU); bg.stroke();
        bg.fillStyle = 'rgba(255,255,255,0.6)';
        bg.beginPath(); bg.arc(hx, hy, 10 * (1 - fu), 0, TAU); bg.fill();
        bg.restore();
      }
    }
  }

  // === Win celebration text ===
  if (winFx) {
    const age = winFx.age;
    if (age > 0.08) {
      const u = Math.min(1, (age - 0.08) / 0.18);
      const pop = u < 0.65 ? 0.66 + u * 0.62 : 1.09 - ((u - 0.65) / 0.35) * 0.09;
      const fade = age > winFx.dur - 0.38 ? Math.max(0, (winFx.dur - age) / 0.38) : 1;
      const chars = [...winFx.text];
      const fs = Math.round(size * 0.115);
      bg.save();
      bg.translate(w * 0.5, fieldBox.y + size * 0.5);
      bg.scale(pop, pop);
      bg.globalAlpha = fade;
      bg.font = `700 ${fs}px "Titan One", "Fredoka", sans-serif`;
      bg.textAlign = 'center';
      bg.textBaseline = 'middle';
      const widths = chars.map(ch => bg.measureText(ch).width);
      let total = 0;
      for (const wd of widths) total += wd;
      let cx = -total / 2;
      for (let i = 0; i < chars.length; i++) {
        const ch = chars[i];
        const ccx = cx + widths[i] / 2;
        const bob = Math.sin(animTime * 3.6 + i * 0.8) * 1.2;
        bg.save();
        bg.shadowColor = 'rgba(0,0,0,0.5)'; bg.shadowBlur = 6;
        bg.fillStyle = CLEAR_COLORS[i % CLEAR_COLORS.length];
        bg.fillText(ch, ccx, bob);
        bg.restore();
        cx += widths[i];
      }
      bg.restore();
    }
  }

  bg.restore();
  renderOverlayEffects(ov, ovW, ovH, {
    confetti: winFx?.confetti || [],
    animTime, hitFx,
    hitX: hitFx ? toX(hitFx.x) + (stageOffX || 0) : 0,
    hitY: hitFx ? toY(hitFx.y) + (stageOffY || 0) : 0,
    size,
  });
}

function renderOverlayEffects(ov, ovW, ovH, { confetti, animTime, hitFx, hitX, hitY, size }) {
  if (!ov) return;
  const hasHit = Boolean(hitFx && hitFx.age >= 0.42 && hitFx.age < 1.45);
  const hasConfetti = Boolean(confetti && confetti.length);
  // Mobile perf: skip the full-screen clear on frames where the overlay has nothing to draw
  if (!hasHit && !hasConfetti) {
    if (ov.__dirty) { ov.clearRect(0, 0, ovW, ovH); ov.__dirty = false; }
    return;
  }
  ov.clearRect(0, 0, ovW, ovH);
  ov.__dirty = true;
  // Full-screen maroon tint + expanding bubble rings ~0.45s after a hit (matches video 0:35-0:38)
  if (hasHit) {
    const age = hitFx.age;
    const v = (age - 0.42) / 1.03;
    const strength = v < 0.2 ? v / 0.2 : 1 - (v - 0.2) / 0.8;
    ov.save();
    ov.fillStyle = `rgba(92, 12, 60, ${Math.max(0, strength) * 0.5})`;
    ov.fillRect(0, 0, ovW, ovH);
    const t = age - 0.42;
    for (const b of hitFx.bubbles) {
      const d = b.dist * size * Math.min(1, t * 1.7);
      const ox = hitX + Math.cos(b.ang) * d;
      const oy = hitY + Math.sin(b.ang) * d;
      const rr = b.r * (1 + t * 0.45);
      ov.globalAlpha = Math.max(0, Math.min(1, 1 - t / 1.0)) * 0.78;
      ov.strokeStyle = b.color;
      ov.lineWidth = 1.8;
      ov.beginPath(); ov.arc(ox, oy, rr, 0, TAU); ov.stroke();
    }
    ov.restore();
  }
  if (!confetti || !confetti.length) return;
  for (const f of confetti) {
    const u = (animTime - f.at) / f.life;
    if (u < 0 || u >= 1) continue;
    const age = animTime - f.at;
    const drag = (1 - Math.exp(-2.2 * age)) / 2.2;
    const tilt = Math.cos(f.a + age * f.spin * 0.55);
    ov.save();
    ov.translate(f.x + f.dx * drag + age * 16 * Math.sin(f.a + age * 7), f.y + f.dy * drag + 410 * age * age);
    ov.globalAlpha = Math.max(0, Math.min(1, (1 - u) * 3.8));
    ov.rotate(f.a + age * f.spin);
    ov.scale(0.24 + 0.76 * Math.abs(tilt), 1);
    ov.fillStyle = tilt >= 0 ? f.c : f.fold;
    ov.fillRect(-f.r, -f.r * 0.56, 2 * f.r, 1.12 * f.r);
    ov.restore();
  }
}
