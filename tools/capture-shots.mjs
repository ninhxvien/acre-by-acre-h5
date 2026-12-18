// Captures real gameplay screenshots for the CrazyGames submission package.
// Usage: node tools/capture-shots.mjs [baseUrl]
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { launchChrome, sleep } from './cdp.mjs';
import { playCuts, handlePopup, snap } from './play-script.mjs';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const outDir = path.join(root, 'submission', 'screenshots');
fs.mkdirSync(outDir, { recursive: true });
const base = process.argv[2] || 'http://127.0.0.1:8196';
const V = JSON.parse(fs.readFileSync(path.join(root, 'version.json'), 'utf8')).v;

function seedExpr({ completed, dailyStreak = 6, coins = 420 }) {
  const done = Array.from({ length: completed }, (_, i) => i + 1);
  return `(() => {
    localStorage.clear();
    localStorage.setItem('quarantinecut-player-v1', JSON.stringify({
      version: 1, name: 'Player', coins: ${coins}, lives: 5, regenAt: 0, unlimitedUntil: 0,
      lastDailyKey: '', dailyStreak: ${dailyStreak}, lastFreeCoinAt: 0,
      settings: { sound: true, music: true, vibration: true, eyeCare: true, showFps: false },
      progress: { version: 1, levelCount: 100, completed: ${JSON.stringify(done)}, unlockedItems: [] },
      updatedAt: Date.now(),
    }));
    localStorage.setItem('qc_input_hint_seen', '1');
    return true;
  })()`;
}

async function shot(cdp, file) {
  const buf = await cdp.screenshot({ format: 'png' });
  fs.writeFileSync(path.join(outDir, file), buf);
  console.log('  saved', file, (buf.length / 1024).toFixed(0) + 'KB');
}
async function sleepShot(cdp, file, ms) { await sleep(ms); await shot(cdp, file); }

const { cdp, close } = await launchChrome({ port: 9337 });
const errs = [];
try {
  await cdp.send('Page.enable');
  await cdp.send('Runtime.enable');
  cdp.on('Runtime.exceptionThrown', e => errs.push(e.exceptionDetails?.exception?.description || e.exceptionDetails?.text));

  async function loadLevel(level, viewport) {
    await cdp.setViewport(viewport);
    await cdp.goto(`${base}/?v=${V}`);
    await cdp.evaluate(seedExpr({ completed: level - 1 }));
    await cdp.goto(`${base}/?cg=1${viewport.mobile ? '' : '&mobile=0'}&v=${V}`);
    await sleep(450);
  }

  // Play until an action mid-beam shot and a combo post-cut shot are collected (or cuts run out).
  async function collectActionShots(prefix, level, { wantCombo = true } = {}) {
    const got = { action: false, combo: false, maxPct: 0, maxCombo: 0 };
    await playCuts(cdp, {
      maxCuts: 14,
      onMid: async (i, s, b) => {
        if (!got.action && s.progressPct >= 15 && s.hearts >= 2 && s.combo >= 1) {
          got.action = true;
          console.log(`${prefix} action @cut${i} pct=${s.progressPct} combo=${s.combo} hearts=${s.hearts}`);
          await shot(cdp, `${prefix}-action.png`);
        }
      },
      onCut: async (i, r) => {
        got.maxPct = Math.max(got.maxPct, r.after.progressPct);
        got.maxCombo = Math.max(got.maxCombo, r.after.combo);
        if (wantCombo && !got.combo && r.after.combo >= 3 && r.after.progressPct >= 35 && r.after.hearts >= 2) {
          got.combo = true;
          console.log(`${prefix} combo @cut${i} pct=${r.after.progressPct} combo=${r.after.combo}`);
          await shot(cdp, `${prefix}-combo.png`);
        }
        if (got.maxPct >= 72) throw Object.assign(new Error('enough'), { stop: true });
      },
      until: (a, b, i) => (got.action && (!wantCombo || got.combo) && i >= 3 && a.progressPct >= 45) || i >= 13,
    }).catch(e => { if (!e.stop) throw e; });
    // if no mid action shot was captured (e.g. short beams), force one mid-beam screenshot from current state
    if (!got.action) {
      const before = await snap(cdp);
      if (before.mode === 'live') {
        await cdp.evaluate('window.__acreDebug.debugPress()');
        await sleep(520);
        console.log(`${prefix} action (late) pct=${(await snap(cdp)).progressPct}`);
        await shot(cdp, `${prefix}-action.png`);
        await cdp.evaluate('window.__acreDebug.debugRelease()');
        await sleep(150);
        await handlePopup(cdp);
      }
    }
    return got;
  }

  // ================= LANDSCAPE 1920 x 1080 =================
  console.log('LANDSCAPE');
  const landscape = { width: 1920, height: 1080, dpr: 1, mobile: false };
  await loadLevel(33, landscape);
  const g1 = await collectActionShots('landscape-01', 33);
  console.log('  L33 result', g1);
  await cdp.evaluate('window.__acreDebug.forceWin()');
  await sleepShot(cdp, 'landscape-05-clear.png', 620);
  await sleep(2600);

  // Daily: calendar -> splash -> field gameplay
  await cdp.evaluate(`document.querySelector('#ws-daily').click()`);
  await sleepShot(cdp, 'landscape-03-daily-calendar.png', 520);
  await cdp.evaluate(`document.querySelector('#panel-content .cal-play').click()`);
  await sleep(900);
  await shot(cdp, 'landscape-04-daily-splash.png');
  await sleep(1900);
  let dailyGot = false;
  await playCuts(cdp, {
    maxCuts: 12,
    onMid: async (i, s) => {
      if (!dailyGot && s.progressPct >= 15 && s.hearts >= 2) {
        dailyGot = true;
        console.log(`  daily action @cut${i} pct=${s.progressPct} combo=${s.combo}`);
        await shot(cdp, 'landscape-04-daily-play.png');
      }
    },
    onCut: async (i, r) => {
      if (dailyGot && r.after.progressPct >= 50) throw Object.assign(new Error('enough'), { stop: true });
    },
  }).catch(e => { if (!e.stop) throw e; });

  // Home (wide) for reference
  await cdp.evaluate('window.__acreDebug.home()');
  await sleepShot(cdp, 'landscape-06-home.png', 700);

  // ================= PORTRAIT 1080 x 1620 =================
  console.log('PORTRAIT');
  const portrait = { width: 432, height: 648, dpr: 2.5, mobile: true };
  await loadLevel(33, portrait);
  const g2 = await collectActionShots('portrait-01', 33);
  console.log('  P33 result', g2);
  await cdp.evaluate('window.__acreDebug.forceWin()');
  await sleepShot(cdp, 'portrait-03-clear.png', 620);
  await sleep(2600);
  await cdp.evaluate('window.__acreDebug.startDaily()');
  await sleep(1200);
  await shot(cdp, 'portrait-04-daily-splash.png');
  await sleep(1700);
  let pDaily = false;
  await playCuts(cdp, {
    maxCuts: 12,
    onMid: async (i, s) => {
      if (!pDaily && s.progressPct >= 15 && s.hearts >= 2) {
        pDaily = true;
        console.log(`  portrait daily action @cut${i} pct=${s.progressPct} combo=${s.combo}`);
        await shot(cdp, 'portrait-02-daily-play.png');
      }
    },
    onCut: async (i, r) => {
      if (pDaily && r.after.progressPct >= 45) throw Object.assign(new Error('enough'), { stop: true });
    },
  }).catch(e => { if (!e.stop) throw e; });

  console.log('errors:', errs);
} finally {
  await close();
}
