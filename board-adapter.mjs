/**
 * Acre by Acre — 60/120 FPS Board Adapter (120 Hz fixed-timestep sim + rich VFX triggers).
 */
import { GAME_CONFIG } from './config.mjs';
import { createAcreSim } from './core/acre-sim.mjs';
import { polygonCentroid } from './core/polygon.mjs';
import { renderAcreFrame } from './core/neon-render.mjs';

const TAU = Math.PI * 2;
const FIXED_DT = 1 / 120;
const CONFETTI_INKS = [
  ['#58d96e', '#22a644'], ['#48d2f0', '#188ec2'], ['#ebd14c', '#c99312'],
  ['#ea4c9c', '#a81d66'], ['#b67ef2', '#7032c4'], ['#eb8442', '#bd4716'], ['#ffffff', '#d8e8ff'],
];

export function createBoardAdapter({
  playEl, stageEl, boardCanvas, overlayCanvas, audio, onStateChange, onWinReady, onFull,
}) {
  let w = 390, h = 480, ovW = 390, ovH = 740;
  let bg = null, ov = null;
  let fieldBox = { x: 20, y: 20, size: 350 };
  let sim = null;
  let currentEntry = { level: 1, label: 'Level 1', modeType: 'levels' };
  let palette = GAME_CONFIG.neonPalettes[0];
  let mode = 'idle';
  let paused = false;
  let eyeCare = true;
  let acc = 0, finishAge = 0, winNotified = false, shakeMag = 0, damageFlash = 0, animTime = 0;
  let lastNow = performance.now(), frameStart = null, frameCount = 0, fps = 0, rafId = 0;
  let destroyed = false, activePointerId = null, trailTimer = 0, tipSparkTimer = 0;

  const sparks = [], sweeps = [], rings = [], callouts = [], playerTrail = [], confetti = [];

  function setupCtx(canvas, cw, ch) {
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    canvas.width = Math.round(cw * dpr);
    canvas.height = Math.round(ch * dpr);
    const ctx = canvas.getContext('2d');
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    return ctx;
  }

  function resize() {
    if (!stageEl || !playEl) return;
    w = Math.max(120, stageEl.clientWidth);
    h = Math.max(120, stageEl.clientHeight);
    ovW = Math.max(120, playEl.clientWidth);
    ovH = Math.max(120, playEl.clientHeight);
    const pad = Math.max(14, Math.min(w, h) * 0.055);
    const size = Math.max(100, Math.min(w - pad * 2, h - pad * 2));
    fieldBox = { x: (w - size) * 0.5, y: (h - size) * 0.5, size };
    bg = setupCtx(boardCanvas, w, h);
    ov = setupCtx(overlayCanvas, ovW, ovH);
  }

  const toX = nx => fieldBox.x + nx * fieldBox.size;
  const toY = ny => fieldBox.y + ny * fieldBox.size;

  function spawnSparks(nx, ny, color, count = 18, maxSpd = 190) {
    const sx = toX(nx), sy = toY(ny);
    for (let i = 0; i < count; i++) {
      const ang = (TAU * i) / count + Math.random() * 0.45;
      const spd = 45 + Math.random() * maxSpd;
      sparks.push({ x: sx, y: sy, vx: Math.cos(ang) * spd, vy: Math.sin(ang) * spd, life: 0.28 + Math.random() * 0.25, age: 0, r: 2.0 + Math.random() * 2.6, color });
    }
  }

  function spawnRing(nx, ny, color, { r0 = 6, r1 = 56, lw = 3.5, life = 0.42, alpha = 0.85 } = {}) {
    rings.push({ x: toX(nx), y: toY(ny), color, r0, r1, lw, life, age: 0, alpha });
  }

  function spawnWinConfetti() {
    confetti.length = 0;
    for (let i = 0; i < 130; i++) {
      const fromLeft = i % 2 === 0;
      const pair = CONFETTI_INKS[i % CONFETTI_INKS.length];
      confetti.push({
        x: i < 82 ? ovW * (0.28 + Math.random() * 0.44) : (fromLeft ? 16 : ovW - 16),
        y: i < 82 ? ovH * 0.62 : ovH * (0.42 + Math.random() * 0.25),
        at: animTime + Math.random() * 0.16,
        life: 1.4 + Math.random() * 0.65,
        dx: i < 82 ? (Math.random() - 0.5) * 480 : (fromLeft ? 1 : -1) * (220 + Math.random() * 340),
        dy: -(480 + Math.random() * 620),
        c: pair[0], fold: pair[1], r: 4.5 + Math.random() * 4.5, spin: 8 + Math.random() * 13, a: Math.random() * TAU,
      });
    }
  }

  const emitState = () => onStateChange?.(getSnapshot());

  function loadLevel(entry) {
    currentEntry = entry;
    sim = createAcreSim({ levelNumber: entry.level, levelSpec: entry.spec, shapes: entry.shapes });
    const snap = sim.getSnapshot();
    const palList = GAME_CONFIG.neonPalettes;
    palette = snap.difficulty === 'NIGHTMARE'
      ? palList[palList.length - 1]
      : palList[(Math.max(1, entry.level) - 1) % palList.length];
    mode = 'live'; acc = 0; finishAge = 0; winNotified = false; shakeMag = 0; damageFlash = 0; activePointerId = null;
    sparks.length = 0; sweeps.length = 0; rings.length = 0; callouts.length = 0; playerTrail.length = 0; confetti.length = 0;
    resize();
    emitState();
  }

  function handleSimEvents() {
    if (!sim) return;
    const evs = sim.drainEvents();
    let changed = false;
    for (const e of evs) {
      changed = true;
      if (e.type === 'beamLaunch') {
        spawnRing(e.x, e.y, '#64dbf2', { r0: 4, r1: 28, lw: 2.6, life: 0.26, alpha: 0.75 });
        audio?.playSfx('beam');
      } else if (e.type === 'split') {
        sweeps.push({ poly: e.poly, age: 0, life: 0.62 });
        const snap = sim.getSnapshot();
        const gainedPct = Math.max(1, Math.round((e.claimedArea / Math.max(1e-5, snap.initialArea)) * 100));
        const ctr = polygonCentroid(e.poly);
        spawnSparks(ctr.x, ctr.y, palette.stops[0], 14, 130);
        spawnRing(ctr.x, ctr.y, palette.stops[0], { r0: 10, r1: 68, lw: 2.8, life: 0.44, alpha: 0.72 });
        callouts.push({
          x: toX(ctr.x), y: toY(ctr.y),
          text: gainedPct >= 25 ? `BIG CUT +${gainedPct}%` : `+${gainedPct}%`,
          color: gainedPct >= 25 ? '#ffe36e' : '#8ef2ff',
          age: 0, life: 0.85,
        });
        audio?.playSfx('split', { pct: Math.round(e.capturedRatio * 100) });
      } else if (e.type === 'hit') {
        shakeMag = 10; damageFlash = 1.0;
        spawnSparks(e.x, e.y, '#ff4d7d', 28, 220);
        spawnRing(e.x, e.y, '#ff4d7d', { r0: 6, r1: 76, lw: 4, life: 0.45, alpha: 0.9 });
        audio?.playSfx('hit');
      } else if (e.type === 'shieldBlock') {
        shakeMag = 4;
        spawnSparks(e.x, e.y, '#c678ff', 22, 180);
        spawnRing(e.x, e.y, '#c678ff', { r0: 8, r1: 64, lw: 3.5, life: 0.4, alpha: 0.88 });
        callouts.push({ x: toX(e.x), y: toY(e.y), text: 'SHIELDED!', color: '#dfc0ff', age: 0, life: 0.8 });
        audio?.playSfx('shield');
      } else if (e.type === 'booster') {
        const p = sim.getSnapshot().player;
        spawnRing(p.x, p.y, e.kind === 'slowmo' ? '#48d2f0' : '#c678ff', { r0: 10, r1: 84, lw: 3, life: 0.48, alpha: 0.8 });
        audio?.playSfx('booster');
      } else if (e.type === 'win') {
        mode = 'won'; finishAge = 0; winNotified = false;
        spawnRing(0.5, 0.5, palette.stops[0], { r0: 14, r1: fieldBox.size * 0.62, lw: 4.5, life: 0.65, alpha: 0.85 });
        spawnWinConfetti();
        audio?.playSfx('win');
      } else if (e.type === 'lose') {
        mode = 'full'; audio?.playSfx('fail'); emitState(); onFull?.(getSnapshot()); return;
      }
    }
    if (changed) emitState();
  }

  function onPointerDown(e) {
    if (paused || mode !== 'live' || !sim) return;
    if (e.button !== undefined && e.button !== 0) return;
    audio?.unlock();
    activePointerId = e.pointerId;
    try { boardCanvas.setPointerCapture(e.pointerId); } catch {}
    sim.press();
    handleSimEvents();
  }
  function onPointerUp(e) {
    if (activePointerId !== null && e.pointerId !== activePointerId) return;
    activePointerId = null;
    sim?.release();
  }
  function onKeyDown(e) {
    if (e.code === 'Space' && !e.repeat && !paused && mode === 'live' && sim) {
      e.preventDefault(); audio?.unlock(); sim.press(); handleSimEvents();
    }
  }
  function onKeyUp(e) { if (e.code === 'Space' && sim) sim.release(); }

  boardCanvas.addEventListener('pointerdown', onPointerDown);
  window.addEventListener('pointerup', onPointerUp);
  window.addEventListener('pointercancel', onPointerUp);
  window.addEventListener('keydown', onKeyDown);
  window.addEventListener('keyup', onKeyUp);

  function loop(now) {
    if (destroyed) return;
    rafId = requestAnimationFrame(loop);
    if (paused || document.hidden || mode === 'idle') { lastNow = now; return; }
    if (frameStart === null) frameStart = now;
    frameCount++;
    if (now - frameStart >= 500) {
      fps = Math.round((frameCount * 1000) / (now - frameStart));
      frameCount = 0; frameStart = now; emitState();
    }

    const dt = Math.min(0.05, Math.max(0, (now - lastNow) / 1000));
    lastNow = now; animTime += dt;
    if (shakeMag > 0) shakeMag = Math.max(0, shakeMag - dt * 28);
    if (damageFlash > 0) damageFlash = Math.max(0, damageFlash - dt * 2.4);

    for (let i = sparks.length - 1; i >= 0; i--) {
      const s = sparks[i]; s.age += dt; s.x += s.vx * dt; s.y += s.vy * dt; s.vx *= 0.93; s.vy *= 0.93;
      if (s.age >= s.life) sparks.splice(i, 1);
    }
    for (const list of [sweeps, rings, callouts]) {
      for (let i = list.length - 1; i >= 0; i--) {
        list[i].age += dt;
        if (list[i].age >= list[i].life) list.splice(i, 1);
      }
    }

    if (mode === 'live' && sim) {
      acc += dt;
      let steps = 0;
      while (acc >= FIXED_DT && steps++ < 8 && mode === 'live') {
        sim.step(FIXED_DT); handleSimEvents(); acc -= FIXED_DT;
      }
      const snapNow = sim.getSnapshot();
      trailTimer += dt;
      if (trailTimer >= 0.025) {
        trailTimer = 0;
        playerTrail.push({ x: snapNow.player.x, y: snapNow.player.y });
        if (playerTrail.length > 10) playerTrail.shift();
      }
      if (snapNow.beam?.seg && snapNow.beam.state === 'extend') {
        tipSparkTimer += dt;
        if (tipSparkTimer >= 0.045) {
          tipSparkTimer = 0;
          spawnSparks(snapNow.beam.seg.bx, snapNow.beam.seg.by, '#7ce8ff', 2, 55);
        }
      }
    } else if (mode === 'won') {
      finishAge += dt;
      if (!winNotified && finishAge >= GAME_CONFIG.celebrationWaitSec) {
        winNotified = true; onWinReady?.(getSnapshot());
      }
    }
    if (bg && ov && sim) {
      renderAcreFrame({
        bg, ov, w, h, ovW, ovH, fieldBox, palette, snap: sim.getSnapshot(),
        sparks, sweeps, rings, callouts, playerTrail, confetti,
        shakeMag, damageFlash, animTime, eyeCare,
      });
    }
  }
  rafId = requestAnimationFrame(loop);

  function getSnapshot() {
    const s = sim ? sim.getSnapshot() : null;
    return {
      level: currentEntry.level, label: currentEntry.label || `Level ${currentEntry.level}`,
      modeType: currentEntry.modeType || 'levels', mode,
      moves: s?.moves || 0, hearts: s?.hearts ?? 3, maxHearts: s?.maxHearts ?? 3,
      capturedPercent: s?.capturedPercent ?? 0, remainingArea: s?.remainingArea ?? 1,
      difficulty: s?.difficulty || '', slowMoLeft: s?.slowMoLeft || 0,
      shieldActive: Boolean(s?.shieldActive), freeRescueLeft: s?.freeReviveLeft ?? true,
      winReason: s?.winReason || '', fps,
    };
  }

  return {
    loadLevel, resize,
    setEyeCare(flag) { eyeCare = Boolean(flag); },
    setPaused(flag) {
      paused = Boolean(flag);
      if (paused) { activePointerId = null; sim?.release(); }
      lastNow = performance.now(); frameStart = null; frameCount = 0;
    },
    activateSlowMo() { if (!sim || mode !== 'live') return false; const ok = sim.activateSlowMo(); if (ok) handleSimEvents(); return ok; },
    activateShield() { if (!sim || mode !== 'live') return false; const ok = sim.activateShield(); if (ok) handleSimEvents(); return ok; },
    rescue({ free = true } = {}) {
      if (!sim || mode !== 'full') return false;
      const ok = sim.revive({ free }); if (!ok) return false;
      mode = 'live'; audio?.playSfx('rescue'); emitState(); return true;
    },
    getSnapshot,
    destroy() {
      destroyed = true; cancelAnimationFrame(rafId);
      boardCanvas.removeEventListener('pointerdown', onPointerDown);
      window.removeEventListener('pointerup', onPointerUp);
      window.removeEventListener('pointercancel', onPointerUp);
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
    },
  };
}
