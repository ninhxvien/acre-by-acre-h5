/**
 * Acre by Acre — 60/120 FPS Board Adapter (120 Hz fixed-timestep sim + input + loop).
 */
import { GAME_CONFIG } from './config.mjs';
import { createAcreSim } from './core/acre-sim.mjs';
import { renderAcreFrame } from './core/neon-render.mjs';

const TAU = Math.PI * 2;
const FIXED_DT = 1 / 120;
const CONFETTI_INKS = [
  ['#38ff6e', '#17b848'], ['#3bf5ff', '#1698d4'], ['#ffe436', '#d99e08'],
  ['#ff2d9b', '#b8146b'], ['#c678ff', '#7b30d9'], ['#ff6b2b', '#c73614'], ['#ffffff', '#d8e8ff'],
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
  let acc = 0, finishAge = 0, winNotified = false, shakeMag = 0, animTime = 0;
  let lastNow = performance.now(), frameStart = null, frameCount = 0, fps = 0, rafId = 0;
  let destroyed = false, activePointerId = null;

  const sparks = [], sweeps = [], confetti = [];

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

  function spawnSparks(nx, ny, color, count = 18) {
    const sx = fieldBox.x + nx * fieldBox.size;
    const sy = fieldBox.y + ny * fieldBox.size;
    for (let i = 0; i < count; i++) {
      const ang = (TAU * i) / count + Math.random() * 0.4;
      const spd = 70 + Math.random() * 190;
      sparks.push({ x: sx, y: sy, vx: Math.cos(ang) * spd, vy: Math.sin(ang) * spd, life: 0.28 + Math.random() * 0.25, age: 0, r: 2.2 + Math.random() * 2.8, color });
    }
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
    mode = 'live'; acc = 0; finishAge = 0; winNotified = false; shakeMag = 0; activePointerId = null;
    sparks.length = 0; sweeps.length = 0; confetti.length = 0;
    resize();
    emitState();
  }

  function handleSimEvents() {
    if (!sim) return;
    const evs = sim.drainEvents();
    let changed = false;
    for (const e of evs) {
      changed = true;
      if (e.type === 'beamLaunch') audio?.playSfx('beam');
      else if (e.type === 'split') { sweeps.push({ poly: e.poly, age: 0, life: 0.55 }); audio?.playSfx('split', { pct: Math.round(e.capturedRatio * 100) }); }
      else if (e.type === 'hit') { shakeMag = 9; spawnSparks(e.x, e.y, '#ff3366', 24); audio?.playSfx('hit'); }
      else if (e.type === 'shieldBlock') { shakeMag = 4; spawnSparks(e.x, e.y, '#c678ff', 20); audio?.playSfx('shield'); }
      else if (e.type === 'booster') audio?.playSfx('booster');
      else if (e.type === 'win') { mode = 'won'; finishAge = 0; winNotified = false; spawnWinConfetti(); audio?.playSfx('win'); }
      else if (e.type === 'lose') { mode = 'full'; audio?.playSfx('fail'); emitState(); onFull?.(getSnapshot()); return; }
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

    for (let i = sparks.length - 1; i >= 0; i--) {
      const s = sparks[i]; s.age += dt; s.x += s.vx * dt; s.y += s.vy * dt; s.vx *= 0.94; s.vy *= 0.94;
      if (s.age >= s.life) sparks.splice(i, 1);
    }
    for (let i = sweeps.length - 1; i >= 0; i--) {
      sweeps[i].age += dt;
      if (sweeps[i].age >= sweeps[i].life) sweeps.splice(i, 1);
    }

    if (mode === 'live' && sim) {
      acc += dt;
      let steps = 0;
      while (acc >= FIXED_DT && steps++ < 8 && mode === 'live') {
        sim.step(FIXED_DT); handleSimEvents(); acc -= FIXED_DT;
      }
    } else if (mode === 'won') {
      finishAge += dt;
      if (!winNotified && finishAge >= GAME_CONFIG.celebrationWaitSec) {
        winNotified = true; onWinReady?.(getSnapshot());
      }
    }
    if (bg && ov && sim) {
      renderAcreFrame({ bg, ov, w, h, ovW, ovH, fieldBox, palette, snap: sim.getSnapshot(), sparks, sweeps, confetti, shakeMag, animTime, eyeCare });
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
