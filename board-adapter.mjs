/**
 * Quarantine Cut — 60/120 FPS Board Adapter (neon area puzzle, CrazyGames build).
 * Handles: 120 Hz fixed-timestep simulation, Daily 3-field sequence + diagonal field transition,
 * animated progress %, combo praise texts, quarantined virus ghost outlines, hit overlay VFX, win celebration.
 */
import { createAcreSim } from './core/acre-sim.mjs?v=15';
import { getPaletteForLevel, PALETTES } from './core/palettes.mjs?v=15';
import { polygonCentroid } from './core/polygon.mjs?v=15';
import { renderAcreFrame } from './core/neon-render.mjs?v=15';

const FIXED_DT = 1 / 120;

function praiseWord(gainedRatio) {
  // Matched to video: +30% shows "HUGE!", +35/36% shows "ULTRA!", +7% shows no word (COMBO only)
  if (gainedRatio >= 0.33) return 'ULTRA!';
  if (gainedRatio >= 0.20) return 'HUGE!';
  if (gainedRatio >= 0.14) return 'GREAT!';
  if (gainedRatio >= 0.10) return 'NICE!';
  return '';
}

export function createBoardAdapter({
  playEl, stageEl, boardCanvas, overlayCanvas, audio,
  onStateChange, onWinReady, onFull,
}) {
  let w = 390, h = 480, ovW = 390, ovH = 720, ovOffX = 0, ovOffY = 0;
  let bg = null, ov = null;
  let fieldBox = { x: 20, y: 20, size: 350 };

  let entry = { level: 1, label: 'Level 1', modeType: 'levels', spec: null, fields: null };
  let fields = [];
  let fieldIndex = 0;
  let sim = null;
  let palette = PALETTES.blue;
  let mode = 'idle'; // 'idle' | 'live' | 'won' | 'full' | 'transition'
  let paused = false;
  let acc = 0, animTime = 0, lastNow = performance.now();
  let frameStart = null, frameCount = 0, fps = 0, rafId = 0, destroyed = false;
  let activePointerId = null, trailTimer = 0;

  let displayPct = 0;
  let targetPct = 0;
  let pendingTransitionTimer = -1;
  let transition = null;
  let winFx = null;
  let winDoneTimer = -1;
  let winReadyFired = false;

  let comboTexts = [];
  let ghosts = [];
  let cutFlashes = [];
  let hitFx = null;
  let reviveFx = null;
  let playerTrail = [];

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
    ovOffX = stageEl.offsetLeft || 0;
    ovOffY = stageEl.offsetTop || 0;
    const side = Math.max(100, Math.min(w * 0.97, h * 0.98));
    fieldBox = { x: (w - side) * 0.5, y: (h - side) * 0.5, size: side };
    bg = setupCtx(boardCanvas, w, h);
    ov = setupCtx(overlayCanvas, ovW, ovH);
  }

  const toX = nx => fieldBox.x + nx * fieldBox.size;
  const toY = ny => fieldBox.y + ny * fieldBox.size;

  function currentFieldSpec() {
    return fields[fieldIndex] || entry.spec || { shape: 's001', scale: 0.85, enemies: [] };
  }

  function buildSimForField(idx) {
    const spec = fields[idx] || entry.spec;
    const levelSpec = entry.modeType === 'daily'
      ? spec
      : { ...spec, scale: Math.min(1.08, (spec.scale ?? 0.85) * 1.12) };
    return createAcreSim({
      levelNumber: entry.level || idx + 1,
      levelSpec,
      shapes: entry.shapes,
    });
  }

  function emitState() { onStateChange?.(getSnapshot()); }

  function makeLinkLine() {
    if (entry.modeType !== 'daily') return null;
    const bright = mode === 'won' && !winFx;
    if (fieldIndex === 0) return { x1: 1.14, y1: -0.04, x2: 0.624, y2: 0.268, bright };
    if (fieldIndex === 1) return { x1: -0.12, y1: -0.04, x2: 0.19, y2: 0.33, bright };
    return { x1: -0.12, y1: -0.04, x2: 0.14, y2: 0.24, bright };
  }

  function loadLevel(nextEntry) {
    entry = nextEntry;
    fields = entry.modeType === 'daily' && Array.isArray(entry.fields) ? entry.fields : [entry.spec];
    fieldIndex = 0;
    sim = buildSimForField(0);
    palette = PALETTES[fields[0]?.palette] || getPaletteForLevel(entry.level, entry, fields);
    mode = 'live';
    acc = 0; displayPct = 0; targetPct = 0;
    pendingTransitionTimer = -1; transition = null; winFx = null; winDoneTimer = -1; winReadyFired = false;
    comboTexts = []; ghosts = []; cutFlashes = []; hitFx = null; reviveFx = null; playerTrail = [];
    activePointerId = null;
    resize();
    emitState();
  }

  function addGhosts(list) {
    if (!Array.isArray(list)) return;
    for (const g of list) ghosts.push({ ...g, age: 0, life: 1.7 });
  }

  function startFieldTransition() {
    if (!sim || fieldIndex >= fields.length - 1) return;
    const nextIdx = fieldIndex + 1;
    const nextSim = buildSimForField(nextIdx);
    const nextSnap = nextSim.getSnapshot();
    const nextPalette = PALETTES[fields[nextIdx].palette] || palette;
    const oldAnchor = nextIdx === 1 ? { x: 0.624, y: 0.268 } : { x: 0.18, y: 0.74 };
    const newAnchor = nextIdx === 1 ? { x: 0.18, y: 0.74 } : { x: 0.16, y: 0.30 };
    transition = {
      t: 0, dur: 1.35,
      oldSnap: sim.getSnapshot(),
      oldPalette: palette,
      nextSim, nextSnap, nextPalette, nextIdx,
      oldAnchor, newAnchor,
      confetti: [],
    };
    mode = 'transition';
    hitFx = null; comboTexts = []; cutFlashes = [];
    audio?.playSfx('beam');
    emitState();
  }

  function finishFieldTransition() {
    if (!transition) return;
    const tr = transition;
    fieldIndex = tr.nextIdx;
    sim = tr.nextSim;
    palette = tr.nextPalette;
    transition = null;
    mode = 'live';
    displayPct = 0; targetPct = 0;
    playerTrail = []; hitFx = null; reviveFx = null; winFx = null; comboTexts = []; cutFlashes = []; ghosts = [];
    pendingTransitionTimer = -1; winDoneTimer = -1; winReadyFired = false;
    audio?.playSfx('uiClick');
    emitState();
  }

  function triggerWin(isWinFinal) {
    const snap = sim.getSnapshot();
    displayPct = 100; targetPct = 100;
    if (entry.modeType === 'daily' && fieldIndex < fields.length - 1) {
      mode = 'won';
      pendingTransitionTimer = 1.25;
      audio?.playSfx('win');
      emitState();
      return;
    }
    mode = 'won';
    winFx = {
      text: entry.modeType === 'daily' ? 'DAILY CLEAR!' : 'ZONE CLEAR!',
      age: 0, dur: entry.modeType === 'daily' ? 2.0 : 1.7, confetti: [],
    };
    winDoneTimer = winFx.dur + 0.25;
    winReadyFired = false;
    audio?.playSfx('win');
    emitState();
  }

  function handleSimEvents() {
    if (!sim) return;
    const evs = sim.drainEvents();
    let changed = false;
    for (const e of evs) {
      changed = true;
      if (e.type === 'beamLaunch') {
        audio?.playSfx('beam');
      } else if (e.type === 'split') {
        const snapNow = sim.getSnapshot();
        const ctr = polygonCentroid(e.poly);
        cutFlashes.push({ ax: e.cutOrigin.x, ay: e.cutOrigin.y, bx: e.cutEnd.x, by: e.cutEnd.y, age: 0, life: 0.32 });
        const word = praiseWord(e.gainedRatio);
        if (word || e.combo >= 2) {
          comboTexts.push({ x: ctr.x, y: ctr.y, word, combo: e.combo, age: 0, life: 1.45 });
        }
        addGhosts(e.trapped);
        audio?.playSfx('split', { pct: Math.round(e.capturedRatio * 100) });
        targetPct = snapNow.phase === 'win' ? 100 : Math.round(e.capturedRatio * 100);
      } else if (e.type === 'trapped') {
        addGhosts(e.list);
      } else if (e.type === 'hit') {
        const bubbles = Array.from({ length: 7 }, (_, i) => {
          const ang = (Math.PI * 2 * i) / 7 + (i % 2) * 0.35;
          const dist = 0.07 + (i % 3) * 0.05 + (i * 0.017);
          return { ang, dist, r: 4.5 + (i % 3) * 2.2, color: i % 3 === 0 ? '#a8d8ff' : i % 3 === 1 ? '#8a86ff' : '#9ecbff' };
        });
        hitFx = {
          x: e.enemyX ?? e.x, y: e.enemyY ?? e.y, age: 0, bubbles,
          hasBeam: Number.isFinite(e.beamOx) && Number.isFinite(e.beamOy),
          ax: e.beamOx, ay: e.beamOy,
        };
        comboTexts = [];
        audio?.playSfx('hit');
      } else if (e.type === 'revive') {
        const parts = Array.from({ length: 14 }, (_, i) => {
          const ang = (Math.PI * 2 * i) / 14 + (i % 3) * 0.22;
          return {
            kind: i % 2 === 0 ? 'tri' : 'ring',
            ang,
            dist: 0.08 + (i % 4) * 0.065,
            r: 3.2 + (i % 3) * 1.6,
            x: 0.5 + (i % 3 - 1) * 0.08,
            y: 0.5 + (i % 2) * 0.05,
            color: i % 3 === 0 ? '#ff7ad1' : (i % 3 === 1 ? '#5ef2ff' : '#9fe8ff'),
            delay: (i % 5) * 0.035,
          };
        });
        reviveFx = { age: 0, dur: 1.55, parts };
        audio?.playSfx('rescue');
      } else if (e.type === 'win') {
        triggerWin(true);
        continue;
      } else if (e.type === 'lose') {
        mode = 'full';
        audio?.playSfx('fail');
        emitState();
        onFull?.(getSnapshot());
        return;
      }
    }
    if (changed) emitState();
  }

  function onPointerDown(e) {
    if (paused || mode !== 'live' || !sim) return;
    if (e.button !== undefined && e.button !== 0) return;
    if (activePointerId !== null) return; // ignore extra fingers while one is already holding
    if (e.target && typeof e.target.closest === 'function' && e.target.closest('button')) return;
    audio?.unlock();
    activePointerId = e.pointerId;
    try { (playEl || boardCanvas).setPointerCapture(e.pointerId); } catch {}
    if (e.cancelable) e.preventDefault();
    sim.press();
    handleSimEvents();
  }
  function onPointerUp(e) {
    if (activePointerId === null) return;
    if (e && e.pointerId !== undefined && e.pointerId !== activePointerId) return;
    activePointerId = null;
    sim?.release();
  }
  function onWindowBlur() {
    if (activePointerId !== null) { activePointerId = null; sim?.release(); }
  }
  function onContextMenu(e) { e.preventDefault(); }
  function onKeyDown(e) {
    if (e.code === 'Space' && !e.repeat && !paused && mode === 'live' && sim) {
      e.preventDefault();
      audio?.unlock();
      sim.press();
      handleSimEvents();
    }
  }
  function onKeyUp(e) { if (e.code === 'Space' && sim) sim.release(); }

  const pointerTarget = playEl || boardCanvas;
  pointerTarget.addEventListener('pointerdown', onPointerDown);
  pointerTarget.addEventListener('contextmenu', onContextMenu);
  window.addEventListener('pointerup', onPointerUp);
  window.addEventListener('pointercancel', onPointerUp);
  window.addEventListener('blur', onWindowBlur);
  window.addEventListener('keydown', onKeyDown);
  window.addEventListener('keyup', onKeyUp);

  function stepVfx(dt) {
    animTime += dt;
    for (const list of [comboTexts, ghosts, cutFlashes]) {
      for (let i = list.length - 1; i >= 0; i--) {
        list[i].age += dt;
        if (list[i].age >= list[i].life) list.splice(i, 1);
      }
    }
    if (hitFx) {
      hitFx.age += dt;
      if (hitFx.age > 1.55) hitFx = null;
    }
    if (reviveFx) {
      reviveFx.age += dt;
      if (reviveFx.age > reviveFx.dur) reviveFx = null;
    }
  }

  let sizeCheckTick = 0;

  function loop(now) {
    if (destroyed) return;
    rafId = requestAnimationFrame(loop);
    if (paused || document.hidden || mode === 'idle') { lastNow = now; return; }
    // Mobile browsers change the visual viewport (URL bar, rotation) without always firing resize
    if (++sizeCheckTick >= 20) {
      sizeCheckTick = 0;
      if (stageEl.clientWidth > 0 && (stageEl.clientWidth !== w || stageEl.clientHeight !== h || playEl.clientWidth !== ovW || playEl.clientHeight !== ovH)) {
        resize();
      }
    }
    if (frameStart === null) frameStart = now;
    frameCount++;
    if (now - frameStart >= 500) {
      fps = Math.round((frameCount * 1000) / (now - frameStart));
      frameCount = 0; frameStart = now;
      emitState();
    }

    const dt = Math.min(0.05, Math.max(0, (now - lastNow) / 1000));
    lastNow = now;
    stepVfx(dt);

    if (transition) {
      transition.t += dt / transition.dur;
      if (transition.t >= 1) finishFieldTransition();
    } else if (mode === 'live' && sim) {
      acc += dt;
      let steps = 0;
      while (acc >= FIXED_DT && steps++ < 8 && mode === 'live') {
        sim.step(FIXED_DT);
        handleSimEvents();
        acc -= FIXED_DT;
      }
      if (mode === 'live' && sim) {
        const snapNow = sim.getSnapshot();
        // player trail
        trailTimer += dt;
        if (trailTimer >= 0.028) {
          trailTimer = 0;
          playerTrail.push({ x: snapNow.player.x, y: snapNow.player.y });
          if (playerTrail.length > 9) playerTrail.shift();
        }
        // animated progress count-up
        if (Math.abs(targetPct - displayPct) > 0.05) {
          displayPct += (targetPct - displayPct) * Math.min(1, dt * 8.5);
          if (Math.abs(targetPct - displayPct) <= 0.35) displayPct = targetPct;
          emitState();
        }
      }
    } else if (mode === 'won') {
      if (winFx) {
        winFx.age += dt;
        if (winDoneTimer >= 0) {
          winDoneTimer -= dt;
          if (winDoneTimer <= 0 && !winReadyFired) {
            winReadyFired = true;
            onWinReady?.(getSnapshot());
          }
        }
      } else if (pendingTransitionTimer >= 0) {
        pendingTransitionTimer -= dt;
        if (pendingTransitionTimer <= 0) {
          pendingTransitionTimer = -1;
          startFieldTransition();
        }
      }
    }

    if (bg && ov && sim) {
      const viewSnap = transition ? transition.oldSnap : (sim ? sim.getSnapshot() : null);
      renderAcreFrame({
        bg, ov, w, h, ovW, ovH, fieldBox,
        palette: transition ? transition.oldPalette : palette,
        snap: viewSnap, animTime,
        playerTrail, comboTexts, ghosts, cutFlashes,
        hitFx: transition ? null : hitFx,
        reviveFx: transition ? null : reviveFx,
        winFx: transition ? null : winFx,
        transition: transition ? { t: transition.t, oldSnap: transition.oldSnap, nextSnap: transition.nextSnap, nextPalette: transition.nextPalette, oldAnchor: transition.oldAnchor, newAnchor: transition.newAnchor, confetti: transition.confetti } : null,
        dailyLink: transition ? null : makeLinkLine(),
        stageOffX: ovOffX, stageOffY: ovOffY,
      });
    }
  }
  rafId = requestAnimationFrame(loop);

  function getLitNodes(phase) {
    if (entry.modeType !== 'daily') return 1;
    let lit = 1;
    if (fieldIndex >= 1 || (fieldIndex === 0 && mode === 'won')) lit = 2;
    if (fieldIndex >= 2) lit = 3;
    return Math.min(3, lit);
  }

  function getSnapshot() {
    const s = sim ? sim.getSnapshot() : null;
    const phase = mode === 'transition' ? 'transition' : (mode === 'won' ? 'win' : (s?.phase || 'patrol'));
    return {
      level: entry.level,
      label: entry.label || `Level ${entry.level}`,
      modeType: entry.modeType || 'levels',
      fieldIndex,
      totalFields: fields.length,
      phase,
      mode,
      hearts: s?.hearts ?? 3,
      maxHearts: s?.maxHearts ?? 3,
      combo: s?.combo || 0,
      progressPct: Math.round(displayPct),
      targetPct,
      showProgress: mode !== 'transition',
      comboLit: getLitNodes(phase),
      paletteId: (transition ? transition.oldPalette : palette).id,
      difficulty: entry.modeType === 'levels' ? (s?.difficulty || '') : '',
      fps,
    };
  }

  return {
    loadLevel, resize,
    forceWin() { if (!sim || mode !== 'live') return false; const ok = sim.forceWin(); if (ok) handleSimEvents(); return ok; },
    forceLose() { if (!sim || mode !== 'live') return false; const ok = sim.forceLose(); if (ok) handleSimEvents(); return ok; },
    debugPress() { if (!sim || mode !== 'live' || paused) return false; const ok = sim.press(); handleSimEvents(); return ok; },
    debugRelease() { sim?.release(); },
    setPaused(flag) {
      paused = Boolean(flag);
      if (paused) { activePointerId = null; sim?.release(); }
      lastNow = performance.now();
      frameStart = null; frameCount = 0;
    },
    revive() {
      if (!sim || mode !== 'full') return false;
      const ok = sim.revive();
      if (!ok) return false;
      mode = 'live';
      hitFx = null;
      handleSimEvents();
      emitState();
      return true;
    },
    getSnapshot,
    destroy() {
      destroyed = true;
      cancelAnimationFrame(rafId);
      pointerTarget.removeEventListener('pointerdown', onPointerDown);
      pointerTarget.removeEventListener('contextmenu', onContextMenu);
      window.removeEventListener('pointerup', onPointerUp);
      window.removeEventListener('pointercancel', onPointerUp);
      window.removeEventListener('blur', onWindowBlur);
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
    },
  };
}
