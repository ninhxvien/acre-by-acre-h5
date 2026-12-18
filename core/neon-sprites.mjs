/**
 * Drifter enemy sprites + trapped-enemy ghost outlines for Quarantine Cut (Canvas 2D).
 */
const TAU = Math.PI * 2;

export function drawDrifter(ctx, e, palette, animTime, toX, toY, size, alpha = 1) {
  const x = toX(e.x), y = toY(e.y);
  const r = Math.max(8.5, (e.radius || 0.022) * size * 1.55);
  const PINK = '#ff3b9c', HOT = '#ff8ac8', WHT = '#ffe6f4';
  ctx.save();
  ctx.globalAlpha = alpha;
  ctx.shadowColor = 'rgba(255, 45, 150, 0.85)';
  ctx.shadowBlur = 9;

  const kind = e.kind || 'basic';
  if (kind === 'ghost' && e.visible === false) ctx.globalAlpha = alpha * 0.16;

  if (kind === 'snake' || (kind === 'swirl')) {
    if (kind === 'snake') {
      const dir = Math.atan2(e.vy || Math.sin(e.angle || 0), e.vx || Math.cos(e.angle || 0));
      const perp = dir + Math.PI / 2;
      for (let k = 1; k <= 3; k++) {
        const curveSide = (k % 2 === 0 ? 1 : -1) * r * 0.55;
        const tx = x - Math.cos(dir) * r * 2.15 * k + Math.cos(perp) * curveSide;
        const ty = y - Math.sin(dir) * r * 2.15 * k + Math.sin(perp) * curveSide;
        const rr = Math.max(3.5, r * (0.78 - k * 0.06));
        ctx.globalAlpha = alpha * (0.9 - k * 0.13);
        ctx.beginPath();
        ctx.arc(tx, ty, rr, dir + 0.65, dir + Math.PI * 1.55);
        ctx.strokeStyle = PINK;
        ctx.lineWidth = 2.6;
        ctx.lineCap = 'round';
        ctx.stroke();
      }
      // small speed rays behind head
      ctx.globalAlpha = alpha * 0.45;
      ctx.strokeStyle = HOT;
      ctx.lineWidth = 1.4;
      for (const off of [-0.5, 0.4]) {
        ctx.beginPath();
        ctx.moveTo(x - Math.cos(dir - Math.PI / 2) * r * off + Math.cos(dir + Math.PI) * r * 1.2, y - Math.sin(dir - Math.PI / 2) * r * off + Math.sin(dir + Math.PI) * r * 1.2);
        ctx.lineTo(x + Math.cos(dir + Math.PI) * r * 2.6 - Math.cos(dir - Math.PI / 2) * r * off, y + Math.sin(dir + Math.PI) * r * 2.6 - Math.sin(dir - Math.PI / 2) * r * off);
        ctx.stroke();
      }
      ctx.globalAlpha = alpha;
    }
    // head ring + swirl core
    ctx.beginPath(); ctx.arc(x, y, r, 0, TAU);
    ctx.fillStyle = '#2a0622'; ctx.fill();
    ctx.strokeStyle = PINK; ctx.lineWidth = 2.8; ctx.stroke();
    ctx.shadowBlur = 5;
    ctx.beginPath(); ctx.arc(x, y, r * 0.56, 0.4, Math.PI * 1.7);
    ctx.strokeStyle = HOT; ctx.lineWidth = 1.8; ctx.stroke();
    ctx.beginPath(); ctx.arc(x, y, r * 0.2, 0, TAU);
    ctx.fillStyle = WHT; ctx.fill();
    ctx.restore();
    return;
  }

  if (kind === 's_rune' || kind === 'bounce') {
    const s = r * 1.02;
    const rr = r * 0.42;
    ctx.beginPath();
    ctx.moveTo(x - s + rr, y - s);
    ctx.arcTo(x + s, y - s, x + s, y + s, rr);
    ctx.arcTo(x + s, y + s, x - s, y + s, rr);
    ctx.arcTo(x - s, y + s, x - s, y - s, rr);
    ctx.arcTo(x - s, y - s, x + s, y - s, rr);
    ctx.closePath();
    ctx.fillStyle = '#22051c'; ctx.fill();
    ctx.shadowBlur = 8;
    ctx.strokeStyle = PINK; ctx.lineWidth = 3; ctx.stroke();
    ctx.shadowBlur = 5;
    ctx.fillStyle = WHT;
    ctx.font = `700 ${Math.round(r * 1.85)}px "Titan One", "Fredoka", sans-serif`;
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.fillText('S', x, y + 1.5);
    ctx.restore();
    return;
  }

  if (kind === 'pin') {
    const ang = (e.rotAngle ?? e.angle ?? 0) + animTime * 0.9;
    ctx.beginPath(); ctx.arc(x, y, r * 0.82, 0, TAU);
    ctx.fillStyle = '#2a0622'; ctx.fill();
    ctx.strokeStyle = PINK; ctx.lineWidth = 2.6; ctx.stroke();
    ctx.beginPath(); ctx.arc(x, y, r * 0.3, 0, TAU); ctx.fillStyle = WHT; ctx.fill();
    ctx.beginPath();
    ctx.moveTo(x + Math.cos(ang) * r * 0.82, y + Math.sin(ang) * r * 0.82);
    ctx.lineTo(x + Math.cos(ang) * r * 2.0, y + Math.sin(ang) * r * 2.0);
    ctx.strokeStyle = PINK; ctx.lineWidth = 3.2; ctx.lineCap = 'round'; ctx.stroke();
    ctx.strokeStyle = HOT; ctx.lineWidth = 1.2; ctx.stroke();
    ctx.restore();
    return;
  }

  if (kind === 'baton' || kind === 'linkpair') {
    const half = (e.sep || 0.11) * 0.65 * size;
    const ang = e.rotAngle ?? animTime * 1.6;
    const dx = Math.cos(ang) * half, dy = Math.sin(ang) * half;
    ctx.strokeStyle = 'rgba(255, 59, 156, 0.35)'; ctx.lineWidth = 6;
    ctx.beginPath(); ctx.moveTo(x - dx, y - dy); ctx.lineTo(x + dx, y + dy); ctx.stroke();
    ctx.strokeStyle = PINK; ctx.lineWidth = 2.6; ctx.stroke();
    for (const s of [-1, 1]) {
      ctx.beginPath(); ctx.arc(x + dx * s, y + dy * s, r * 0.72, 0, TAU);
      ctx.fillStyle = '#2a0622'; ctx.fill(); ctx.strokeStyle = PINK; ctx.lineWidth = 2.4; ctx.stroke();
      ctx.beginPath(); ctx.arc(x + dx * s, y + dy * s, r * 0.24, 0, TAU); ctx.fillStyle = WHT; ctx.fill();
    }
    ctx.restore();
    return;
  }

  if (kind === 'cannon' || kind === 'conveyorCannon') {
    const ang = e.angle ?? 0;
    ctx.beginPath(); ctx.arc(x, y, r * 0.9, 0, TAU);
    ctx.fillStyle = '#2a0622'; ctx.fill(); ctx.strokeStyle = PINK; ctx.lineWidth = 2.6; ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(x, y); ctx.lineTo(x + Math.cos(ang) * r * 1.45, y + Math.sin(ang) * r * 1.45);
    ctx.strokeStyle = HOT; ctx.lineWidth = 3; ctx.lineCap = 'round'; ctx.stroke();
    ctx.beginPath(); ctx.arc(x, y, r * 0.3, 0, TAU); ctx.fillStyle = WHT; ctx.fill();
    ctx.restore();
    return;
  }

  if (kind === 'orbit' || kind === 'bigOrbit') {
    ctx.beginPath(); ctx.arc(x, y, r * 1.15, 0, TAU);
    ctx.strokeStyle = 'rgba(255, 59, 156, 0.5)'; ctx.lineWidth = 2; ctx.stroke();
    ctx.beginPath(); ctx.arc(x, y, r * 0.78, 0, TAU);
    ctx.fillStyle = '#2a0622'; ctx.fill(); ctx.strokeStyle = PINK; ctx.lineWidth = 2.6; ctx.stroke();
    ctx.beginPath(); ctx.arc(x, y, r * 0.28, 0, TAU); ctx.fillStyle = WHT; ctx.fill();
    ctx.restore();
    return;
  }

  if (kind === 'chase' || kind === 'charger') {
    ctx.save(); ctx.translate(x, y); ctx.rotate(e.angle || 0);
    ctx.beginPath(); ctx.moveTo(-r * 0.6, -r * 0.3); ctx.lineTo(-r * (1.4 + Math.sin(animTime * 22) * 0.2), 0); ctx.lineTo(-r * 0.6, r * 0.3); ctx.closePath();
    ctx.fillStyle = 'rgba(255, 190, 60, 0.85)'; ctx.fill();
    ctx.beginPath(); ctx.moveTo(r * 1.05, 0); ctx.lineTo(-r * 0.8, -r * 0.7); ctx.lineTo(-r * 0.4, 0); ctx.lineTo(-r * 0.8, r * 0.7); ctx.closePath();
    ctx.fillStyle = '#2a0622'; ctx.fill(); ctx.strokeStyle = PINK; ctx.lineWidth = 2.2; ctx.stroke();
    ctx.restore();
    return;
  }

  if (kind === 'crawler' || kind === 'crawler2') {
    // Multi-segment worm crawling along the active boundary
    const segs = Array.isArray(e.trail) ? e.trail : [];
    for (let k = Math.min(4, segs.length - 1); k >= 1; k--) {
      const tx = toX(segs[k].x), ty = toY(segs[k].y);
      const rr = Math.max(4, r * (0.8 - k * 0.09));
      ctx.globalAlpha = alpha * (0.85 - k * 0.13);
      ctx.beginPath(); ctx.arc(tx, ty, rr, 0, TAU);
      ctx.fillStyle = '#2a0622'; ctx.fill();
      ctx.strokeStyle = PINK; ctx.lineWidth = 2.2; ctx.stroke();
    }
    ctx.globalAlpha = alpha;
    ctx.beginPath(); ctx.arc(x, y, r * 0.92, 0, TAU);
    ctx.fillStyle = '#2a0622'; ctx.fill();
    ctx.strokeStyle = PINK; ctx.lineWidth = 2.8; ctx.stroke();
    ctx.beginPath(); ctx.arc(x, y, r * 0.34, 0, TAU); ctx.fillStyle = WHT; ctx.fill();
    ctx.restore();
    return;
  }

  if (kind === 'webSpawner' || kind === 'spawner') {
    // Web-spinner drifter (its slow zone is drawn separately on the board)
    ctx.beginPath(); ctx.arc(x, y, r * 0.95, 0, TAU);
    ctx.fillStyle = '#200a22'; ctx.fill();
    ctx.strokeStyle = PINK; ctx.lineWidth = 2.4; ctx.stroke();
    ctx.shadowBlur = 0;
    ctx.strokeStyle = HOT; ctx.lineWidth = 1.3;
    for (let i = 0; i < 6; i++) {
      const a = (TAU * i) / 6 + animTime * 0.5;
      ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x + Math.cos(a) * r * 0.88, y + Math.sin(a) * r * 0.88); ctx.stroke();
    }
    ctx.beginPath(); ctx.arc(x, y, r * 0.5, 0, TAU); ctx.stroke();
    ctx.beginPath(); ctx.arc(x, y, r * 0.2, 0, TAU); ctx.fillStyle = WHT; ctx.fill();
    ctx.restore();
    return;
  }

  // Default: spiky urchin — hollow ring with thin glowing spikes (matches video spiky drifters)
  const R = kind === 'spike' ? r * 0.78 : r;
  const spikes = 10;
  const rot = kind === 'spike' ? 0 : animTime * 0.35;
  ctx.save();
  ctx.strokeStyle = PINK; ctx.lineCap = 'round';
  ctx.lineWidth = 2.1;
  for (let i = 0; i < spikes; i++) {
    const a = (TAU * i) / spikes + rot;
    ctx.beginPath();
    ctx.moveTo(x + Math.cos(a) * R * 0.95, y + Math.sin(a) * R * 0.95);
    ctx.lineTo(x + Math.cos(a) * R * 1.5, y + Math.sin(a) * R * 1.5);
    ctx.stroke();
  }
  ctx.restore();
  ctx.beginPath(); ctx.arc(x, y, R * 0.76, 0, TAU);
  ctx.fillStyle = '#1c0418'; ctx.fill();
  ctx.shadowBlur = 6;
  ctx.strokeStyle = PINK; ctx.lineWidth = 3.2; ctx.stroke();
  ctx.shadowBlur = 0;
  ctx.beginPath(); ctx.arc(x, y, R * 0.5, 0, TAU);
  ctx.strokeStyle = 'rgba(255, 138, 200, 0.45)'; ctx.lineWidth = 1.4; ctx.stroke();
  ctx.restore();
}

export function drawGhost(ctx, g, animTime, toX, toY, size) {
  const u = g.age / g.life;
  if (u >= 1) return;
  const x = toX(g.x), y = toY(g.y);
  const r = Math.max(8, (g.radius || 0.022) * size * 1.55);
  ctx.save();
  ctx.globalAlpha = (1 - u) * 0.78;
  ctx.strokeStyle = '#f0eaff';
  ctx.lineWidth = 1.7;
  // spiky outline ghost
  ctx.beginPath();
  for (let i = 0; i < 16; i++) {
    const rr = i % 2 === 0 ? r * 1.38 : r * 0.9;
    const a = (TAU * i) / 16 + animTime * 0.2;
    const px = x + Math.cos(a) * rr, py = y + Math.sin(a) * rr;
    if (i === 0) ctx.moveTo(px, py); else ctx.lineTo(px, py);
  }
  ctx.closePath(); ctx.stroke();
  ctx.beginPath(); ctx.arc(x, y, r * 0.7, 0, TAU); ctx.stroke();
  ctx.restore();
}

