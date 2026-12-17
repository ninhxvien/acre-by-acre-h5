/**
 * Canvas 2D Soft-Neon & Rich VFX Renderer for Acre by Acre.
 * Includes: Eye-Care Soft Neon border, player motion trail, muzzle flash, beam tip sparks,
 * diagonal territory claim sweep, shockwave rings, damage vignette, slow-mo motes, and floating +XX% callouts.
 */
const TAU = Math.PI * 2;

function tracePolyPath(ctx, poly, toX, toY) {
  if (!poly || poly.length < 3) return;
  ctx.beginPath();
  ctx.moveTo(toX(poly[0].x), toY(poly[0].y));
  for (let i = 1; i < poly.length; i++) ctx.lineTo(toX(poly[i].x), toY(poly[i].y));
  ctx.closePath();
}

function drawNeonBorder(ctx, poly, fieldBox, palette, toX, toY, { eyeCare = true, beamActive = false } = {}) {
  if (!poly || poly.length < 3) return;
  let minX = Infinity, maxX = -Infinity;
  for (const p of poly) {
    const px = toX(p.x);
    if (px < minX) minX = px;
    if (px > maxX) maxX = px;
  }
  const grad = ctx.createLinearGradient(minX, fieldBox.y, Math.max(minX + 1, maxX), fieldBox.y);
  palette.stops.forEach((c, i) => grad.addColorStop(palette.stops.length > 1 ? i / (palette.stops.length - 1) : 0, c));

  const focusDim = beamActive ? 0.84 : 1.0;
  ctx.save();
  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';

  ctx.save();
  ctx.globalAlpha = (eyeCare ? 0.55 : 0.9) * focusDim;
  ctx.shadowColor = palette.glow || palette.stops[0];
  ctx.shadowBlur = eyeCare ? 7 : 14;
  ctx.strokeStyle = grad;
  ctx.lineWidth = eyeCare ? 5.8 : 7.0;
  tracePolyPath(ctx, poly, toX, toY);
  ctx.stroke();
  ctx.restore();

  tracePolyPath(ctx, poly, toX, toY);
  ctx.globalAlpha = (eyeCare ? 0.92 : 1.0) * focusDim;
  ctx.strokeStyle = grad;
  ctx.lineWidth = eyeCare ? 5.6 : 6.6;
  ctx.stroke();

  tracePolyPath(ctx, poly, toX, toY);
  ctx.globalAlpha = (eyeCare ? 0.44 : 0.7) * focusDim;
  ctx.strokeStyle = palette.core || 'rgba(255, 250, 240, 0.55)';
  ctx.lineWidth = eyeCare ? 2.0 : 2.5;
  ctx.stroke();
  ctx.restore();
}

function drawSpiderWeb(ctx, z, fieldBox, toX, toY) {
  const cx = toX(z.x), cy = toY(z.y), R = z.r * fieldBox.size;
  ctx.save();
  ctx.strokeStyle = 'rgba(182, 186, 214, 0.34)';
  ctx.lineWidth = 1.0;
  for (let i = 0; i < 8; i++) {
    const a = (TAU * i) / 8;
    ctx.beginPath(); ctx.moveTo(cx, cy); ctx.lineTo(cx + Math.cos(a) * R, cy + Math.sin(a) * R); ctx.stroke();
  }
  for (let ring = 1; ring <= 4; ring++) {
    const rr = (R * ring) / 4;
    ctx.beginPath();
    for (let i = 0; i <= 8; i++) {
      const a = (TAU * i) / 8;
      if (i === 0) ctx.moveTo(cx + Math.cos(a) * rr, cy + Math.sin(a) * rr);
      else ctx.lineTo(cx + Math.cos(a) * rr, cy + Math.sin(a) * rr);
    }
    ctx.stroke();
  }
  ctx.restore();
}

function drawEnemy(ctx, e, fieldBox, animTime, toX, toY) {
  const ex = toX(e.x), ey = toY(e.y), r = Math.max(6.5, e.radius * fieldBox.size);
  ctx.save();
  if (e.kind === 'ghost' && !e.visible) ctx.globalAlpha = 0.24;

  if (e.path && e.path.length >= 2) {
    ctx.save();
    ctx.setLineDash([2.5, 5.5]);
    ctx.strokeStyle = 'rgba(180, 190, 224, 0.34)';
    ctx.lineWidth = 1.3;
    ctx.beginPath();
    ctx.moveTo(toX(e.path[0].x), toY(e.path[0].y));
    for (let i = 1; i < e.path.length; i++) ctx.lineTo(toX(e.path[i].x), toY(e.path[i].y));
    if (e.closed) ctx.closePath();
    ctx.stroke();
    ctx.restore();
  }

  if (e.kind === 'baton' || e.kind === 'linkpair') {
    const half = e.sep * 0.65 * fieldBox.size;
    const dx = Math.cos(e.rotAngle) * half, dy = Math.sin(e.rotAngle) * half;
    ctx.lineCap = 'round';
    ctx.strokeStyle = 'rgba(242, 72, 158, 0.18)'; ctx.lineWidth = 7;
    ctx.beginPath(); ctx.moveTo(ex - dx, ey - dy); ctx.lineTo(ex + dx, ey + dy); ctx.stroke();
    ctx.strokeStyle = '#ea4c9c'; ctx.lineWidth = 2.8; ctx.stroke();
    for (const sgn of [-1, 1]) {
      const px = ex + dx * sgn, py = ey + dy * sgn;
      ctx.beginPath(); ctx.arc(px, py, r * 0.88, 0, TAU);
      ctx.fillStyle = '#0c102a'; ctx.fill(); ctx.lineWidth = 2.4; ctx.strokeStyle = '#ea4c9c'; ctx.stroke();
      ctx.beginPath(); ctx.arc(px, py, r * 0.3, 0, TAU); ctx.fillStyle = '#f8c8e2'; ctx.fill();
    }
    ctx.restore();
    return;
  }

  if (e.kind === 'snake' && e.trail?.length) {
    for (let i = e.trail.length - 1; i >= 1; i--) {
      const tp = e.trail[i];
      ctx.beginPath(); ctx.arc(toX(tp.x), toY(tp.y), Math.max(2.8, r * (0.86 - i * 0.13)), 0, TAU);
      ctx.strokeStyle = '#e84d9c'; ctx.lineWidth = 2.1; ctx.stroke();
    }
  }

  if (e.kind === 'chase' || e.kind === 'charger') {
    ctx.translate(ex, ey); ctx.rotate(e.angle || 0);
    ctx.beginPath(); ctx.moveTo(-r * 0.65, -r * 0.34); ctx.lineTo(-r * (1.3 + Math.sin(animTime * 24) * 0.2), 0); ctx.lineTo(-r * 0.65, r * 0.34); ctx.closePath();
    ctx.fillStyle = '#f0c44d'; ctx.fill();
    ctx.beginPath(); ctx.moveTo(r * 1.1, 0); ctx.lineTo(-r * 0.82, -r * 0.78); ctx.lineTo(-r * 0.42, 0); ctx.lineTo(-r * 0.82, r * 0.78); ctx.closePath();
    ctx.fillStyle = '#140c28'; ctx.fill(); ctx.lineWidth = 2.3; ctx.strokeStyle = '#ea4c9c'; ctx.stroke();
    ctx.restore();
    return;
  }

  if (e.kind === 'spike') {
    ctx.translate(ex, ey); ctx.rotate(animTime * 0.45);
    ctx.beginPath();
    for (let i = 0; i < 12; i++) {
      const rr = i % 2 === 0 ? r * 1.12 : r * 0.5;
      const a = (TAU * i) / 12;
      if (i === 0) ctx.moveTo(Math.cos(a) * rr, Math.sin(a) * rr); else ctx.lineTo(Math.cos(a) * rr, Math.sin(a) * rr);
    }
    ctx.closePath(); ctx.fillStyle = 'rgba(234, 76, 156, 0.16)'; ctx.fill(); ctx.lineWidth = 2.0; ctx.strokeStyle = '#ea4c9c'; ctx.stroke();
    ctx.restore();
    return;
  }

  ctx.beginPath(); ctx.arc(ex, ey, r * (1.35 + Math.sin(animTime * 5 + e.id) * 0.08), 0, TAU);
  ctx.fillStyle = 'rgba(234, 76, 156, 0.12)'; ctx.fill();
  ctx.beginPath(); ctx.arc(ex, ey, r, 0, TAU); ctx.fillStyle = '#10122e'; ctx.fill(); ctx.lineWidth = 2.4; ctx.strokeStyle = '#ea4c9c'; ctx.stroke();
  if (e.kind === 'bigOrbit' || e.kind === 'orbit') {
    ctx.beginPath(); ctx.arc(ex, ey, r * 0.54, 0, TAU); ctx.lineWidth = 1.8; ctx.strokeStyle = '#f29bc9'; ctx.stroke();
  } else if (e.kind === 'cannon' || e.kind === 'conveyorCannon') {
    ctx.save(); ctx.translate(ex, ey); ctx.rotate(e.angle || 0);
    ctx.strokeStyle = '#f6b8da'; ctx.lineWidth = 2.6; ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(r * 1.18, 0); ctx.stroke();
    ctx.restore();
  } else {
    ctx.beginPath(); ctx.arc(ex, ey, r * 0.32, 0, TAU); ctx.fillStyle = '#f7cce3'; ctx.fill();
  }
  ctx.restore();
}

export function renderAcreFrame({
  bg, ov, w, h, ovW, ovH, fieldBox, palette, snap,
  sparks, sweeps, rings, callouts, playerTrail, confetti,
  shakeMag, damageFlash, animTime, eyeCare = true,
}) {
  const toX = nx => fieldBox.x + nx * fieldBox.size;
  const toY = ny => fieldBox.y + ny * fieldBox.size;

  bg.clearRect(0, 0, w, h);
  bg.save();
  if (shakeMag > 0.2) bg.translate((Math.random() - 0.5) * shakeMag, (Math.random() - 0.5) * shakeMag);

  if (snap.slowMoLeft > 0) {
    const glow = bg.createRadialGradient(w * 0.5, h * 0.5, 10, w * 0.5, h * 0.5, fieldBox.size * 0.65);
    glow.addColorStop(0, 'rgba(72, 201, 235, 0.11)');
    glow.addColorStop(1, 'rgba(12, 17, 38, 0)');
    bg.fillStyle = glow;
    bg.fillRect(0, 0, w, h);
    // Floating slow-mo time motes
    bg.save();
    bg.fillStyle = 'rgba(110, 230, 255, 0.38)';
    for (let i = 0; i < 12; i++) {
      const mx = fieldBox.x + ((i * 73 + animTime * 14) % fieldBox.size);
      const my = fieldBox.y + ((i * 109 + Math.sin(animTime * 2 + i) * 18 + fieldBox.size) % fieldBox.size);
      bg.beginPath(); bg.arc(mx, my, 1.8 + (i % 2), 0, TAU); bg.fill();
    }
    bg.restore();
  }

  for (const c of snap.capturedPolys) {
    tracePolyPath(bg, c.poly, toX, toY);
    bg.fillStyle = palette.fill; bg.fill();
    bg.strokeStyle = 'rgba(255,255,255,0.06)'; bg.lineWidth = 1; bg.stroke();
  }

  // Diagonal luminous sweep across freshly claimed territory
  for (const sw of sweeps) {
    const u = sw.age / sw.life;
    if (u >= 1) continue;
    bg.save();
    tracePolyPath(bg, sw.poly, toX, toY);
    bg.clip();
    bg.fillStyle = `rgba(140, 230, 255, ${(1 - u) * 0.22})`;
    bg.fill();
    const scanX = fieldBox.x - fieldBox.size * 0.3 + u * fieldBox.size * 1.6;
    const lg = bg.createLinearGradient(scanX - 36, fieldBox.y, scanX + 36, fieldBox.y + 40);
    lg.addColorStop(0, 'rgba(255,255,255,0)');
    lg.addColorStop(0.5, `rgba(210, 248, 255, ${(1 - u) * 0.42})`);
    lg.addColorStop(1, 'rgba(255,255,255,0)');
    bg.fillStyle = lg;
    bg.fillRect(fieldBox.x, fieldBox.y, fieldBox.size, fieldBox.size);
    bg.restore();
  }

  tracePolyPath(bg, snap.poly, toX, toY);
  bg.fillStyle = eyeCare ? '#101733' : '#050822';
  bg.fill();

  if (snap.slowZones.length) {
    bg.save();
    tracePolyPath(bg, snap.poly, toX, toY);
    bg.clip();
    for (const z of snap.slowZones) drawSpiderWeb(bg, z, fieldBox, toX, toY);
    bg.restore();
  }

  drawNeonBorder(bg, snap.poly, fieldBox, palette, toX, toY, { eyeCare, beamActive: Boolean(snap.beam) });

  // Player motion trail along perimeter
  if (playerTrail.length > 1) {
    bg.save();
    bg.lineCap = 'round';
    for (let i = 1; i < playerTrail.length; i++) {
      const p0 = playerTrail[i - 1], p1 = playerTrail[i];
      const frac = i / playerTrail.length;
      bg.strokeStyle = palette.player;
      bg.globalAlpha = frac * 0.32;
      bg.lineWidth = 2 + frac * 4;
      bg.beginPath(); bg.moveTo(toX(p0.x), toY(p0.y)); bg.lineTo(toX(p1.x), toY(p1.y)); bg.stroke();
    }
    bg.restore();
  }

  if (snap.beam?.seg) {
    const { ax, ay, bx, by } = snap.beam.seg;
    const sx = toX(ax), sy = toY(ay), ex = toX(bx), ey = toY(by);
    const recalling = snap.beam.state === 'recall';
    bg.save();
    bg.lineCap = 'round';
    bg.strokeStyle = recalling ? 'rgba(234, 76, 156, 0.22)' : 'rgba(92, 220, 246, 0.22)';
    bg.lineWidth = 8.5; bg.beginPath(); bg.moveTo(sx, sy); bg.lineTo(ex, ey); bg.stroke();
    bg.strokeStyle = recalling ? '#ea5c9f' : '#64dbf2'; bg.lineWidth = 3.0; bg.stroke();
    bg.strokeStyle = 'rgba(255, 255, 255, 0.78)'; bg.lineWidth = 1.1; bg.stroke();
    bg.beginPath(); bg.arc(ex, ey, 5.2, 0, TAU); bg.fillStyle = recalling ? '#ffd2ea' : '#eafaff'; bg.fill();
    bg.restore();
  }

  for (const e of snap.enemies) drawEnemy(bg, e, fieldBox, animTime, toX, toY);
  for (const p of snap.projectiles) {
    const px = toX(p.x), py = toY(p.y), pr = Math.max(3.6, p.r * fieldBox.size);
    bg.save();
    bg.beginPath(); bg.arc(px, py, pr * 1.6, 0, TAU); bg.fillStyle = 'rgba(234, 76, 156, 0.16)'; bg.fill();
    bg.beginPath(); bg.arc(px, py, pr, 0, TAU); bg.fillStyle = '#f278ba'; bg.fill();
    bg.restore();
  }

  const pl = snap.player;
  const plx = toX(pl.x), ply = toY(pl.y);
  bg.save();
  if (snap.phase === 'recover' && Math.floor(animTime * 18) % 2 === 0) bg.globalAlpha = 0.38;
  if (snap.phase === 'patrol') {
    bg.strokeStyle = 'rgba(255, 255, 255, 0.24)'; bg.lineWidth = 1.6; bg.setLineDash([3.5, 4.5]);
    bg.beginPath(); bg.moveTo(plx, ply); bg.lineTo(plx + pl.nx * 20, ply + pl.ny * 20); bg.stroke();
    bg.setLineDash([]);
  }
  if (snap.shieldActive) {
    bg.beginPath(); bg.arc(plx, ply, 15.5 + Math.sin(animTime * 8) * 1.4, 0, TAU);
    bg.strokeStyle = 'rgba(182, 128, 245, 0.9)'; bg.lineWidth = 2.2; bg.stroke();
  }
  bg.beginPath(); bg.arc(plx, ply, 13, 0, TAU); bg.fillStyle = 'rgba(255, 232, 120, 0.15)'; bg.fill();
  bg.beginPath(); bg.arc(plx, ply, 8.2, 0, TAU); bg.fillStyle = '#080c28'; bg.fill(); bg.lineWidth = 2.6; bg.strokeStyle = palette.player; bg.stroke();
  bg.beginPath(); bg.arc(plx, ply, 3.2, 0, TAU); bg.fillStyle = '#f4f7ff'; bg.fill();
  bg.restore();

  // Shockwave rings (muzzle flash, hit pulse, shield deflect, win wave)
  for (const rg of rings) {
    const u = rg.age / rg.life;
    if (u >= 1) continue;
    const ease = 1 - (1 - u) * (1 - u);
    bg.save();
    bg.globalAlpha = (1 - u) * rg.alpha;
    bg.strokeStyle = rg.color;
    bg.lineWidth = Math.max(1, rg.lw * (1 - u * 0.6));
    bg.beginPath();
    bg.arc(rg.x, rg.y, rg.r0 + (rg.r1 - rg.r0) * ease, 0, TAU);
    bg.stroke();
    bg.restore();
  }

  // Sparks & shards
  for (const s of sparks) {
    const u = s.age / s.life;
    if (u >= 1) continue;
    bg.save();
    bg.globalAlpha = (1 - u) * 0.9;
    bg.fillStyle = s.color;
    bg.beginPath();
    bg.arc(s.x, s.y, s.r * (1 - u * 0.45), 0, TAU);
    bg.fill();
    bg.restore();
  }

  // Floating +XX% / NICE CUT! callouts
  for (const c of callouts) {
    const u = c.age / c.life;
    if (u >= 1) continue;
    const pop = u < 0.18 ? 0.7 + (u / 0.18) * 0.42 : 1.12 - Math.min(0.12, (u - 0.18) * 0.25);
    bg.save();
    bg.translate(c.x, c.y - u * 34);
    bg.scale(pop, pop);
    bg.globalAlpha = Math.min(1, (1 - u) * 1.9);
    bg.font = '900 16px "Outfit", system-ui, sans-serif';
    bg.textAlign = 'center';
    bg.strokeStyle = 'rgba(8, 12, 34, 0.9)';
    bg.lineWidth = 4;
    bg.strokeText(c.text, 0, 0);
    bg.fillStyle = c.color;
    bg.fillText(c.text, 0, 0);
    bg.restore();
  }

  // Soft crimson damage edge vignette on hit
  if (damageFlash > 0.01) {
    const vg = bg.createRadialGradient(w * 0.5, h * 0.5, fieldBox.size * 0.32, w * 0.5, h * 0.5, Math.max(w, h) * 0.65);
    vg.addColorStop(0, 'rgba(244, 63, 94, 0)');
    vg.addColorStop(1, `rgba(244, 63, 94, ${damageFlash * 0.34})`);
    bg.fillStyle = vg;
    bg.fillRect(0, 0, w, h);
  }
  bg.restore();

  ov.clearRect(0, 0, ovW, ovH);
  for (const f of confetti) {
    const u = (animTime - f.at) / f.life;
    if (u < 0 || u >= 1) continue;
    const age = animTime - f.at;
    const drag = (1 - Math.exp(-2.2 * age)) / 2.2;
    const tilt = Math.cos(f.a + age * f.spin * 0.55);
    ov.save();
    ov.translate(f.x + f.dx * drag + age * 18 * Math.sin(f.a + age * 7), f.y + f.dy * drag + 420 * age * age);
    ov.globalAlpha = Math.max(0, Math.min(1, (1 - u) * 3.8));
    ov.rotate(f.a + age * f.spin);
    ov.scale(0.24 + 0.76 * Math.abs(tilt), 1);
    ov.fillStyle = tilt >= 0 ? f.c : f.fold;
    ov.fillRect(-f.r, -f.r * 0.56, 2 * f.r, 1.12 * f.r);
    ov.restore();
  }
}
