// Builds the two CrazyGames preview videos (15-20s, silent, cover as opening frame):
//   submission/videos/preview-landscape-1920x1080.mp4
//   submission/videos/preview-portrait-1080x1620.mp4
// Usage: node tools/make-trailer.mjs [landscape|portrait|both] [baseUrl]
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { spawnSync } from 'node:child_process';
import { launchChrome, sleep } from './cdp.mjs';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const outDir = path.join(root, 'submission', 'videos');
fs.mkdirSync(outDir, { recursive: true });
const which = process.argv[2] || 'both';
const base = process.argv[3] || 'http://127.0.0.1:8196';
const V = JSON.parse(fs.readFileSync(path.join(root, 'version.json'), 'utf8')).v;
const FFMPEG = process.env.FFMPEG || 'ffmpeg';
const FFPROBE = process.env.FFPROBE || 'ffprobe';
const FPS = 30;
const FADE = 0.3;

function ff(args, quiet = true) {
  const r = spawnSync(FFMPEG, ['-hide_banner', '-loglevel', quiet ? 'error' : 'info', ...args], { encoding: 'utf8', maxBuffer: 64 * 1024 * 1024 });
  if (r.status !== 0) { console.error(r.stderr?.slice(-3000)); throw new Error('ffmpeg failed: ' + args.slice(-1)[0]); }
  return r;
}
function probeDuration(file) {
  const r = spawnSync(FFPROBE, ['-v', 'error', '-select_streams', 'v:0', '-show_entries', 'stream=width,height,nb_frames,r_frame_rate', '-show_entries', 'format=duration', '-of', 'default=nw=1', file], { encoding: 'utf8' });
  const out = {};
  for (const line of r.stdout.split(/\r?\n/)) { const [k, v] = line.split('='); if (k) out[k] = v; }
  return out;
}

const PLAYER_BASE = {
  version: 1, name: 'Player', coins: 420, lives: 5, regenAt: 0, unlimitedUntil: 0,
  lastDailyKey: '', dailyStreak: 6, lastFreeCoinAt: 0,
  settings: { sound: true, music: true, vibration: true, eyeCare: true, showFps: false },
};

function seedScript(completed) {
  const done = Array.from({ length: completed }, (_, i) => i + 1);
  const player = { ...PLAYER_BASE, progress: { version: 1, levelCount: 100, completed: done, unlockedItems: [] }, updatedAt: Date.now() };
  return `w.localStorage.clear();
    w.localStorage.setItem('quarantinecut-player-v1', ${JSON.stringify(JSON.stringify(player))});
    w.localStorage.setItem('qc_input_hint_seen', '1');
    return true;`;
}

async function evalIn(cdp, ctx, body) {
  const wrapped = ctx.wrap
    ? `(() => { const f = document.querySelector('#f'); const w = f.contentWindow; const d = f.contentDocument; ${body} })()`
    : `(() => { const w = window; const d = document; ${body} })()`;
  return cdp.evaluate(wrapped);
}

async function waitGameReady(cdp, ctx, timeoutMs = 20000) {
  const t0 = Date.now();
  while (Date.now() - t0 < timeoutMs) {
    try {
      const ok = await evalIn(cdp, ctx, `return Boolean(w.__acreDebug) && !d.querySelector('#boot-load');`);
      if (ok) return;
    } catch {}
    await sleep(120);
  }
  throw new Error('game not ready');
}

async function reloadGame(cdp, ctx) {
  if (ctx.wrap) {
    await cdp.evaluate(`(() => { const f = document.querySelector('#f'); f.src = '/?cg=1&v=${V}&t=' + Date.now(); return true; })()`);
  } else {
    await cdp.send('Page.navigate', { url: `${base}/?cg=1&mobile=0&v=${V}&t=${Date.now()}` });
  }
  await sleep(250);
  await waitGameReady(cdp, ctx);
  await sleep(300);
}

async function loadLevel(cdp, ctx, completed) {
  await waitGameReady(cdp, ctx);
  await evalIn(cdp, ctx, seedScript(completed));
  await reloadGame(cdp, ctx);
}

const snapOf = (cdp, ctx) => evalIn(cdp, ctx, 'return w.__acreDebug.getSnapshot();');

async function popupIn(cdp, ctx) {
  const r = await evalIn(cdp, ctx, `const p = d.querySelector('#game-panel');
    if (!p || !p.open) return 'alive';
    const b = p.querySelector('.continue-btn'); if (b) { b.click(); return 'revived'; }
    const c = p.querySelector('#panel-close'); if (c && !c.hidden) { c.click(); return 'closed'; }
    return 'locked';`);
  if (r !== 'alive') await sleep(640);
  return r;
}

async function cutOnce(cdp, ctx, { maxHoldMs = 3400, now }) {
  // wait until patrol
  let before = await snapOf(cdp, ctx);
  const tp = Date.now();
  while (Date.now() - tp < 4500 && before.mode === 'live' && before.phase !== 'patrol') { await sleep(75); before = await snapOf(cdp, ctx); }
  if (before.mode !== 'live') return { ok: false, before, after: before };
  const pressT = now();
  const pressed = await evalIn(cdp, ctx, 'return w.__acreDebug.debugPress();');
  if (!pressed) return { ok: false, before, after: before };
  const t0 = Date.now();
  let s = before;
  while (Date.now() - t0 < maxHoldMs) {
    await sleep(70);
    s = await snapOf(cdp, ctx);
    if (s.mode !== 'live' || s.phase !== 'beam') break;
  }
  const endT = now();
  await evalIn(cdp, ctx, 'w.__acreDebug.debugRelease(); return true;');
  await sleep(110);
  const after = await snapOf(cdp, ctx);
  await popupIn(cdp, ctx);
  return {
    ok: true, before, after, pressT, endT,
    split: after.progressPct > before.progressPct + 1,
    hit: after.hearts < before.hearts || after.phase === 'recover' || after.phase === 'lose',
  };
}

// ---------------- screencast recorder ----------------
async function startRec(cdp, dir, w, h) {
  fs.rmSync(dir, { recursive: true, force: true });
  fs.mkdirSync(dir, { recursive: true });
  const frames = []; const writes = []; let n = 0;
  const t0 = Date.now();
  const off = cdp.on('Page.screencastFrame', p => {
    const t = Date.now() - t0;
    const fp = path.join(dir, `f${String(n++).padStart(5, '0')}.jpg`);
    const buf = Buffer.from(p.data, 'base64');
    writes.push(fs.promises.writeFile(fp, buf).then(() => cdp.send('Page.screencastFrameAck', { sessionId: p.sessionId }).catch(() => {})));
    frames.push({ t, file: fp });
  });
  await cdp.send('Page.startScreencast', { format: 'jpeg', quality: 90, maxWidth: w, maxHeight: h, everyNthFrame: 1 });
  return {
    now: () => Date.now() - t0,
    async stop() {
      await cdp.send('Page.stopScreencast').catch(() => {});
      off();
      await sleep(160);
      await Promise.all(writes);
      return frames;
    },
  };
}

function exportClip({ frames, start, end, w, h, out, tmpDir }) {
  const sorted = frames.slice().sort((a, b) => a.t - b.t);
  if (!sorted.length) throw new Error('no frames in clip');
  const dur = Math.max(0.2, end - start);
  const total = Math.round(dur * FPS);
  // For each 30fps slot, pick the latest captured frame at or before that time.
  const picks = [];
  let idx = 0;
  for (let k = 0; k < total; k++) {
    const tMs = (start + k / FPS) * 1000;
    while (idx + 1 < sorted.length && sorted[idx + 1].t <= tMs) idx++;
    let f = sorted[idx];
    if (f.t > tMs + 40 && idx > 0) f = sorted[idx - 1];
    picks.push(f.file);
  }
  // Group consecutive identical frames into concat entries with durations.
  const entries = [];
  for (const f of picks) {
    if (entries.length && entries[entries.length - 1].file === f) entries[entries.length - 1].count++;
    else entries.push({ file: f, count: 1 });
  }
  let list = 'ffconcat version 1.0\n';
  for (const e of entries) list += `file '${e.file.replace(/\\/g, '/')}'\nduration ${(e.count / FPS).toFixed(6)}\n`;
  list += `file '${entries[entries.length - 1].file.replace(/\\/g, '/')}'\n`;
  const listPath = path.join(tmpDir, path.basename(out) + '.txt');
  fs.writeFileSync(listPath, list);
  ff(['-y', '-f', 'concat', '-safe', '0', '-i', listPath,
    '-vf', `fps=${FPS},scale=${w}:${h}:flags=lanczos,format=yuv420p`,
    '-frames:v', String(total), '-c:v', 'libx264', '-preset', 'fast', '-crf', '15', '-r', String(FPS), '-an', out]);
  return total / FPS;
}

function makeCoverClip({ image, w, h, dur, out }) {
  const total = Math.round(dur * FPS);
  ff(['-y', '-loop', '1', '-framerate', String(FPS), '-t', String(dur + 0.2), '-i', image,
    '-vf', `scale=${w}:${h}:flags=lanczos,format=yuv420p`,
    '-frames:v', String(total), '-c:v', 'libx264', '-preset', 'fast', '-crf', '15', '-r', String(FPS), '-an', out]);
  return total / FPS;
}

function assemble({ clips, out, tmpDir }) {
  const inputs = clips.flatMap(c => ['-i', c.file]);
  let fc = ''; let prev = '[0:v]'; let acc = clips[0].dur;
  for (let i = 1; i < clips.length; i++) {
    const offset = (acc - FADE).toFixed(4);
    const label = i === clips.length - 1 ? '[vout]' : `[v${i}]`;
    fc += `${prev}[${i}:v]xfade=transition=fade:duration=${FADE}:offset=${offset}${label};`;
    acc = acc + clips[i].dur - FADE;
    prev = label;
  }
  const outPath = path.join(tmpDir, 'final.mp4');
  ff(['-y', ...inputs, '-filter_complex', fc, '-map', '[vout]',
    '-c:v', 'libx264', '-preset', 'slow', '-crf', '19', '-pix_fmt', 'yuv420p', '-r', String(FPS),
    '-movflags', '+faststart', '-an', outPath]);
  fs.copyFileSync(outPath, out);
  return acc;
}

// ---------------- segment scripts ----------------
// Segment 1: several cuts on Level 33 (tree) until we have a strong consecutive pair; returns clip window.
async function recCutSegment(cdp, ctx, { dir, w, h, level, label }) {
  await loadLevel(cdp, ctx, level - 1);
  const rec = await startRec(cdp, dir, w, h);
  await sleep(480);
  const cuts = [];
  let win = null;
  let chainStart = 0; // index of first cut after the last hit
  for (let i = 0; i < 13 && !win; i++) {
    const res = await cutOnce(cdp, ctx, { maxHoldMs: 3300, now: rec.now });
    if (!res.ok) { await sleep(120); continue; }
    cuts.push(res);
    console.log(`  [${label}] cut${i} pre=${res.before.progressPct}% post=${res.after.progressPct}% combo=${res.after.combo} hearts=${res.after.hearts} split=${res.split} hit=${res.hit} dur=${((res.endT - res.pressT) / 1000).toFixed(2)}s`);
    if (res.hit) chainStart = cuts.length;
    const last = cuts[cuts.length - 1];
    const chain = cuts.slice(chainStart);
    if (last.split && !last.hit && chain.length >= 2) {
      const first = chain[0];
      const start = Math.max(0.3, first.pressT / 1000 - 0.42);
      const end = last.endT / 1000 + 1.35;
      const raw = end - start;
      const goodState = last.after.progressPct >= 24 && last.after.combo >= 2;
      const strong = chain.length >= 7 && last.after.progressPct >= 28;
      if (goodState && (raw >= 5.2 || strong)) {
        let st = start, en = end;
        if (en - st > 6.8) st = en - 6.8;
        win = { start: Math.max(0.3, st), end: en };
      }
    }
    if (!win) await sleep(300);
  }
  if (!win) {
    const lastCut = cuts[cuts.length - 1];
    if (!lastCut) { const frames = await rec.stop(); return { frames, start: 0.4, end: 3.5 }; }
    const chain = cuts.slice(chainStart);
    const first = chain[0] || lastCut;
    const lastSplit = [...chain].reverse().find(c => c.split) || lastCut;
    let st = Math.max(0.3, first.pressT / 1000 - 0.45);
    const en = lastSplit.endT / 1000 + 1.35;
    if (en - st < 4.6) st = Math.max(0.3, en - 4.6);
    if (en - st > 6.8) st = en - 6.8;
    win = { start: st, end: en };
  }
  const waitMs = win.end * 1000 - rec.now();
  if (waitMs > 0) await sleep(waitMs);
  const frames = await rec.stop();
  console.log(`  [${label}] window ${win.start.toFixed(2)}-${win.end.toFixed(2)} (${(win.end - win.start).toFixed(2)}s) frames=${frames.length}`);
  return { frames, start: win.start, end: win.end };
}

// Segment 2: Daily Outbreak splash -> first field cut.
async function recDailySegment(cdp, ctx, { dir, w, h, label }) {
  const rec = await startRec(cdp, dir, w, h);
  await sleep(480);
  await evalIn(cdp, ctx, 'w.__acreDebug.startDaily(); return true;');
  // wait for splash visible
  let tSplash = null;
  for (let i = 0; i < 60; i++) {
    const on = await evalIn(cdp, ctx, `const el = d.querySelector('#daily-splash'); return Boolean(el && !el.hidden && el.classList.contains('show'));`);
    if (on) { tSplash = rec.now(); break; }
    await sleep(60);
  }
  if (tSplash == null) tSplash = rec.now();
  console.log(`  [${label}] daily splash at ${(tSplash / 1000).toFixed(2)}s`);
  // wait for splash to finish hiding
  for (let i = 0; i < 80; i++) {
    const hidden = await evalIn(cdp, ctx, `const el = d.querySelector('#daily-splash'); return Boolean(el && el.hidden);`);
    if (hidden) break;
    await sleep(60);
  }
  await sleep(240);
  let splitT = null;
  let lastAfter = null;
  for (let i = 0; i < 3; i++) {
    const res = await cutOnce(cdp, ctx, { maxHoldMs: 3000, now: rec.now });
    console.log(`  [${label}] daily cut${i} ok=${res.ok} pre=${res.before?.progressPct} post=${res.after?.progressPct} split=${res.split} hit=${res.hit}`);
    if (res.ok) lastAfter = res.after;
    if (res.ok && res.split) {
      splitT = res.endT;
      if (res.after.progressPct >= 14 || i >= 1) break;
    }
    await sleep(190);
  }
  const endT = splitT != null ? splitT + 980 : rec.now() + 200;
  const waitMs = endT - rec.now(); if (waitMs > 0) await sleep(waitMs);
  const frames = await rec.stop();
  const start = Math.max(0.3, tSplash / 1000 - 0.28);
  const end = Math.min(endT / 1000, rec.now() / 1000);
  let clipDur = Math.max(3.0, end - start);
  clipDur = Math.min(clipDur, 6.6);
  console.log(`  [${label}] window ${start.toFixed(2)}-${(start + clipDur).toFixed(2)} (${clipDur.toFixed(2)}s) frames=${frames.length} lastPct=${lastAfter?.progressPct}`);
  return { frames, start, end: start + clipDur };
}

// Segment 3: ZONE CLEAR win FX -> Home screen.
async function recClearSegment(cdp, ctx, { dir, w, h, level, label }) {
  await loadLevel(cdp, ctx, level - 1);
  const rec = await startRec(cdp, dir, w, h);
  await sleep(600);
  const tForce = rec.now();
  await evalIn(cdp, ctx, 'return w.__acreDebug.forceWin();');
  console.log(`  [${label}] forceWin at ${(tForce / 1000).toFixed(2)}s`);
  const waitMs = (tForce / 1000 + 3.45) * 1000 - rec.now();
  if (waitMs > 0) await sleep(waitMs);
  const frames = await rec.stop();
  const start = Math.max(0.3, tForce / 1000 - 0.45);
  const end = tForce / 1000 + 3.05;
  console.log(`  [${label}] window ${start.toFixed(2)}-${end.toFixed(2)} (${(end - start).toFixed(2)}s) frames=${frames.length}`);
  return { frames, start, end };
}

// ---------------- build one video ----------------
async function buildVideo(kind) {
  const landscape = kind === 'landscape';
  const W = landscape ? 1920 : 1080;
  const H = landscape ? 1080 : 1620;
  const cover = landscape
    ? path.join(root, 'submission', 'covers', 'cover-landscape-1920x1080.png')
    : path.join(root, 'submission', 'covers', 'cover-portrait-800x1200.png');
  const out = path.join(outDir, landscape ? 'preview-landscape-1920x1080.mp4' : 'preview-portrait-1080x1620.mp4');
  const tmpDir = path.join(os.tmpdir(), 'qc-trailer-' + kind);
  fs.rmSync(tmpDir, { recursive: true, force: true });
  fs.mkdirSync(tmpDir, { recursive: true });
  console.log(`\n=== BUILD ${kind.toUpperCase()} ${W}x${H} ===`);

  const { cdp, close } = await launchChrome({ port: landscape ? 9350 : 9351 });
  const errs = [];
  try {
    await cdp.send('Page.enable');
    await cdp.send('Runtime.enable');
    cdp.on('Runtime.exceptionThrown', e => errs.push(e.exceptionDetails?.exception?.description || e.exceptionDetails?.text));
    const ctx = { wrap: !landscape };
    if (landscape) {
      await cdp.setViewport({ width: W, height: H, dpr: 1, mobile: false });
      await cdp.goto(`${base}/?cg=1&mobile=0&v=${V}`);
    } else {
      await cdp.setViewport({ width: W, height: H, dpr: 2.5, mobile: false });
      await cdp.send('Page.navigate', { url: `${base}/tools/portrait-wrap.html?v=${V}` });
      await sleep(500);
      const readyWrap = `(() => { const f = document.querySelector('#f'); try { return Boolean(f && f.contentWindow.__acreDebug && !f.contentDocument.querySelector('#boot-load')); } catch { return false; } })()`;
      await cdp.goto(`${base}/tools/portrait-wrap.html?v=${V}`, { readyExpr: readyWrap });
      await sleep(300);
    }
    const segs = [];
    // 1) cuts (Level 33 tree)
    console.log('recording segment 1: cuts');
    const s1 = await recCutSegment(cdp, ctx, { dir: path.join(tmpDir, 'seg1'), w: W, h: H, level: 60, label: 'cut' });
    segs.push(s1);
    // 2) daily
    console.log('recording segment 2: daily');
    const s2 = await recDailySegment(cdp, ctx, { dir: path.join(tmpDir, 'seg2'), w: W, h: H, label: 'daily' });
    segs.push(s2);
    // 3) clear
    console.log('recording segment 3: zone clear');
    const s3 = await recClearSegment(cdp, ctx, { dir: path.join(tmpDir, 'seg3'), w: W, h: H, level: 33, label: 'clear' });
    segs.push(s3);
    console.log('console errors:', errs);

    // Crisp 1080x1620 render of the portrait cover for the opening/outro frame
    let coverImage = cover;
    if (!landscape) {
      console.log('rendering 1080x1620 portrait cover frame');
      await cdp.setViewport({ width: W, height: H, dpr: 1, mobile: false });
      await cdp.send('Page.navigate', { url: `${base}/tools/cover.html?layout=portrait&scale=1.35` });
      await sleep(1400);
      await cdp.evaluate('document.fonts.ready.then(() => true)');
      await sleep(350);
      coverImage = path.join(tmpDir, 'cover-portrait-1080x1620.png');
      fs.writeFileSync(coverImage, await cdp.screenshot({ format: 'png' }));
      console.log('  cover frame', fs.statSync(coverImage).size, 'bytes');
    }

    // export segment clips
    const segClips = segs.map((s, i) => {
      const file = path.join(tmpDir, `seg${i + 1}.mp4`);
      const dur = exportClip({ frames: s.frames, start: s.start, end: s.end, w: W, h: H, out: file, tmpDir });
      console.log(`  exported seg${i + 1}: ${dur.toFixed(2)}s`, probeDuration(file));
      return { file, dur };
    });
    const coverDur = 1.0;
    const coverClip = path.join(tmpDir, 'cover-intro.mp4');
    const coverDurReal = makeCoverClip({ image: coverImage, w: W, h: H, dur: coverDur, out: coverClip });
    // outro cover length chosen so total is ~17.0s (clamped 1.1-2.4s)
    const sumNoOutro = coverDurReal + segClips.reduce((a, c) => a + c.dur, 0) - FADE * segClips.length;
    const target = landscape ? 17.4 : 16.4;
    const outroDur = Math.max(1.15, Math.min(2.6, target - sumNoOutro + FADE));
    const outroClip = path.join(tmpDir, 'cover-outro.mp4');
    const outroDurReal = makeCoverClip({ image: coverImage, w: W, h: H, dur: outroDur, out: outroClip });
    const clips = [{ file: coverClip, dur: coverDurReal }, ...segClips, { file: outroClip, dur: outroDurReal }];
    const total = assemble({ clips, out, tmpDir });
    console.log(`DONE ${path.relative(root, out)} total~${total.toFixed(2)}s`, probeDuration(out), fs.statSync(out).size, 'bytes');
  } finally {
    await close();
  }
}

if (which === 'landscape' || which === 'both') await buildVideo('landscape');
if (which === 'portrait' || which === 'both') await buildVideo('portrait');
