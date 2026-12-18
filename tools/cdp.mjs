// Minimal Chrome DevTools Protocol helper (no npm deps; uses Node 22+ global WebSocket).
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

const CANDIDATES = [
  process.env.CHROME_PATH,
  'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe',
  'C:\\Program Files (x86)\\Google\\Chrome\\Application\\chrome.exe',
  'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe',
  '/usr/bin/google-chrome', '/usr/bin/chromium', '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
].filter(Boolean);

export function findChrome() {
  for (const p of CANDIDATES) { try { if (fs.existsSync(p)) return p; } catch {} }
  throw new Error('Chrome/Edge not found; set CHROME_PATH');
}

const sleep = ms => new Promise(r => setTimeout(r, ms));

export async function launchChrome({ port = 9333, width = 1280, height = 720, extraArgs = [] } = {}) {
  const profile = fs.mkdtempSync(path.join(os.tmpdir(), 'qc-cdp-'));
  const proc = spawn(findChrome(), [
    '--headless=new', `--remote-debugging-port=${port}`, `--user-data-dir=${profile}`,
    '--no-first-run', '--no-default-browser-check', '--mute-audio', '--hide-scrollbars',
    '--disable-extensions', '--disable-background-timer-throttling', '--disable-renderer-backgrounding',
    '--disable-backgrounding-occluded-windows', `--window-size=${width},${height}`,
    '--autoplay-policy=no-user-gesture-required', ...extraArgs, 'about:blank',
  ], { stdio: 'ignore' });

  let version = null;
  for (let i = 0; i < 60; i++) {
    try {
      const r = await fetch(`http://127.0.0.1:${port}/json/version`);
      if (r.ok) { version = await r.json(); break; }
    } catch {}
    await sleep(150);
  }
  if (!version) { proc.kill(); throw new Error('Chrome DevTools endpoint did not start'); }
  let list = [];
  for (let i = 0; i < 30; i++) {
    list = await (await fetch(`http://127.0.0.1:${port}/json/list`)).json();
    if (list.some(t => t.type === 'page')) break;
    await sleep(100);
  }
  const page = list.find(t => t.type === 'page');
  const cdp = new CDP(page.webSocketDebuggerUrl);
  await cdp.connect();
  const close = async () => {
    try { cdp.ws.close(); } catch {}
    try { proc.kill(); } catch {}
    await sleep(300);
    try { fs.rmSync(profile, { recursive: true, force: true }); } catch {}
  };
  return { cdp, proc, close, port };
}

export class CDP {
  constructor(wsUrl) {
    this.wsUrl = wsUrl;
    this.nextId = 1;
    this.pending = new Map();
    this.handlers = new Map();
  }
  connect() {
    return new Promise((resolve, reject) => {
      const ws = new WebSocket(this.wsUrl);
      this.ws = ws;
      ws.addEventListener('open', () => resolve());
      ws.addEventListener('error', e => reject(new Error('WS error: ' + (e.message || 'connect failed'))));
      ws.addEventListener('message', ev => {
        const msg = JSON.parse(typeof ev.data === 'string' ? ev.data : Buffer.from(ev.data).toString('utf8'));
        if (msg.id && this.pending.has(msg.id)) {
          const { resolve: res, reject: rej } = this.pending.get(msg.id);
          this.pending.delete(msg.id);
          if (msg.error) rej(new Error(`${msg.error.message} (${msg.error.code})`));
          else res(msg.result);
        } else if (msg.method) {
          const list = this.handlers.get(msg.method);
          if (list) for (const fn of list) { try { fn(msg.params); } catch {} }
        }
      });
    });
  }
  on(method, fn) {
    if (!this.handlers.has(method)) this.handlers.set(method, []);
    this.handlers.get(method).push(fn);
    return () => {
      const l = this.handlers.get(method) || [];
      const i = l.indexOf(fn);
      if (i >= 0) l.splice(i, 1);
    };
  }
  send(method, params = {}) {
    const id = this.nextId++;
    return new Promise((resolve, reject) => {
      this.pending.set(id, { resolve, reject });
      this.ws.send(JSON.stringify({ id, method, params }));
    });
  }
  async evaluate(expression, { awaitPromise = true } = {}) {
    const r = await this.send('Runtime.evaluate', { expression, awaitPromise, returnByValue: true });
    if (r.exceptionDetails) {
      throw new Error('Evaluate failed: ' + (r.exceptionDetails.exception?.description || r.exceptionDetails.text));
    }
    return r.result?.value;
  }
  async setViewport({ width, height, dpr = 1, mobile = false }) {
    await this.send('Emulation.setDeviceMetricsOverride', {
      width, height, deviceScaleFactor: dpr, mobile,
      screenWidth: width, screenHeight: height,
    });
    await this.send('Emulation.setTouchEmulationEnabled', { enabled: mobile, maxTouchPoints: mobile ? 5 : 1 });
  }
  async goto(url, { readyExpr = "Boolean(window.__acreDebug) && !document.querySelector('#boot-load')", timeoutMs = 20000 } = {}) {
    const loaded = new Promise(resolve => {
      const off = this.on('Page.loadEventFired', () => { off(); resolve(); });
      setTimeout(() => { off(); resolve(); }, 8000);
    });
    await this.send('Page.navigate', { url });
    await loaded;
    const t0 = Date.now();
    while (Date.now() - t0 < timeoutMs) {
      try { if (await this.evaluate(readyExpr)) return true; } catch {}
      await sleep(120);
    }
    throw new Error('Timed out waiting for game ready: ' + url);
  }
  async screenshot({ format = 'png', quality } = {}) {
    const params = { format, fromSurface: true, captureBeyondViewport: false };
    if (quality) params.quality = quality;
    const r = await this.send('Page.captureScreenshot', params);
    return Buffer.from(r.data, 'base64');
  }
}

export { sleep };
