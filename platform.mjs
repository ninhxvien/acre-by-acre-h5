/**
 * Quarantine Cut — CrazyGames SDK v3 adapter (ad-free build).
 *
 * SDK loading:
 *  - index.html loads https://sdk.crazygames.com/crazygames-sdk-v3.js in <head> before game code.
 *  - This module awaits SDK.init() on CrazyGames origins (*.crazygames.com / *.crazygames.dev);
 *    if the head script failed it retries by injecting the script once.
 *  - Local QA simulator: add ?cg=1 on any non-CG host (no network, replaces window.CrazyGames with a mock).
 *    Extra QA params: &muteAudio=true, &mobile=0, &home=1.
 *  - Everywhere else (GitHub Pages, plain preview): 'web' mode with safe no-ops.
 *
 * No advertising is integrated anywhere in this build (no banner, no midgame, no rewarded video):
 * only SDK lifecycle events, the CrazyGames mute setting, system info and cloud save are used.
 */

const CG_HOST_RE = /(^|\.)crazygames\.(com|dev)$/i;
const SDK_URL = 'https://sdk.crazygames.com/crazygames-sdk-v3.js';

export function isCrazyGamesHost(hostname = '') {
  return CG_HOST_RE.test(String(hostname || ''));
}

export function createPlatform({ win = typeof window !== 'undefined' ? window : null, search = '' } = {}) {
  const loc = win?.location || {};
  const query = new URLSearchParams(search || loc.search || '');
  const forced = query.get('cg'); // '1' = local CG simulator, '0' = force web
  const hostIsCG = isCrazyGamesHost(loc.hostname);
  const mock = forced === '1' && !hostIsCG;
  const wantsCG = mock || (forced !== '0' && (hostIsCG || forced === '1'));

  let sdk = null;
  let ready = false;
  let muted = false;
  let sysInfo = null;
  let injected = false;
  const muteListeners = new Set();

  function sdkObj() {
    return sdk || win?.CrazyGames?.SDK || null;
  }

  function notifyMute(next) {
    const val = Boolean(next);
    if (val === muted) return;
    muted = val;
    for (const fn of muteListeners) { try { fn(muted); } catch {} }
  }

  function initMuteFromSdk() {
    const g = sdkObj()?.game;
    try {
      if (g?.settings && typeof g.settings.muteAudio === 'boolean') notifyMute(g.settings.muteAudio);
      if (g && typeof g.addSettingsChangeListener === 'function' && !g.__qcMuteHooked) {
        g.__qcMuteHooked = true;
        g.addSettingsChangeListener(newSettings => notifyMute(Boolean(newSettings?.muteAudio)));
      }
    } catch {}
  }

  // Local simulator of the CrazyGames SDK v3 surface (no network) for QA on ?cg=1
  function createMockSdk() {
    const calls = [];
    const state = { muteAudio: query.get('muteAudio') === 'true' };
    const mockGame = {
      settings: state,
      __listeners: [],
      addSettingsChangeListener(fn) { mockGame.__listeners.push(fn); },
      removeSettingsChangeListener(fn) {
        const i = mockGame.__listeners.indexOf(fn);
        if (i >= 0) mockGame.__listeners.splice(i, 1);
      },
      __setMute(v) { state.muteAudio = Boolean(v); mockGame.__listeners.forEach(fn => fn({ muteAudio: state.muteAudio })); },
      loadingStart: () => calls.push('loadingStart'),
      loadingStop: () => calls.push('loadingStop'),
      gameplayStart: () => calls.push('gameplayStart'),
      gameplayStop: () => calls.push('gameplayStop'),
      happytime: () => calls.push('happytime'),
      getSystemInfo: async () => ({ device: { type: query.get('mobile') === '0' ? 'desktop' : 'mobile' } }),
    };
    return {
      init: async () => { calls.push('init'); },
      game: mockGame,
      data: {
        async getItem(k) { try { return win.localStorage.getItem('cg:' + k); } catch { return null; } },
        async setItem(k, v) { try { win.localStorage.setItem('cg:' + k, String(v)); } catch {} },
      },
      __calls: calls,
    };
  }

  function loadSdkScript(timeoutMs = 4000) {
    return new Promise(resolve => {
      if (!win?.document) { resolve(false); return; }
      if (win.CrazyGames?.SDK) { resolve(true); return; }
      if (injected) { resolve(false); return; }
      injected = true;
      const s = win.document.createElement('script');
      let settled = false;
      const done = ok => { if (!settled) { settled = true; resolve(ok); } };
      s.src = SDK_URL;
      s.async = true;
      s.onload = () => done(Boolean(win.CrazyGames?.SDK));
      s.onerror = () => done(false);
      try { win.document.head.appendChild(s); } catch { done(false); return; }
      setTimeout(() => done(Boolean(win.CrazyGames?.SDK)), timeoutMs);
    });
  }

  async function init() {
    if (!wantsCG || !win) { ready = false; return { mode: 'web', cg: false, mock: false }; }
    if (mock) {
      sdk = createMockSdk();
      win.CrazyGames = { SDK: sdk };
      try { await sdk.init(); } catch { ready = false; return { mode: 'web', cg: false, mock: false }; }
      ready = true;
      initMuteFromSdk();
      try { sysInfo = await sdk.game.getSystemInfo(); } catch {}
      return { mode: 'mock', cg: true, mock: true };
    }
    // Head script normally already provides window.CrazyGames.SDK; fall back to injecting it once.
    const loaded = await loadSdkScript();
    sdk = win.CrazyGames?.SDK || null;
    if (!loaded || !sdk || typeof sdk.init !== 'function') {
      sdk = null; ready = false; return { mode: 'web', cg: false, mock: false };
    }
    try { await sdk.init(); } catch { ready = false; return { mode: 'web', cg: false, mock: false }; }
    ready = true;
    initMuteFromSdk();
    if (query.get('muteAudio') === 'true') notifyMute(true);
    try {
      if (typeof sdk.game?.getSystemInfo === 'function') sysInfo = await sdk.game.getSystemInfo();
    } catch {}
    return { mode: 'cg', cg: true, mock: false };
  }

  const game = () => (ready ? sdkObj()?.game : null);

  function isMobile() {
    const type = sysInfo?.device?.type;
    if (type) return type === 'mobile' || type === 'tablet';
    try { return Boolean(win?.matchMedia?.('(pointer: coarse)')?.matches); } catch { return false; }
  }

  return {
    get ready() { return ready; },
    get forcedMock() { return mock; },
    init,
    isCG: () => ready,
    isMobile,
    getSystemInfo: () => sysInfo,
    // --- loading & gameplay lifecycle (never call these for tab focus changes; CG handles that) ---
    loadingStart() { try { game()?.loadingStart?.(); } catch {} },
    loadingStop() { try { game()?.loadingStop?.(); } catch {} },
    gameplayStart() { try { game()?.gameplayStart?.(); } catch {} },
    gameplayStop() { try { game()?.gameplayStop?.(); } catch {} },
    happytime() { try { game()?.happytime?.(); } catch {} },
    // --- mute setting ---
    isMuted: () => muted,
    onMuteChange(fn) { muteListeners.add(fn); return () => muteListeners.delete(fn); },
    // --- cloud save via CrazyGames data module, localStorage fallback ---
    async cloudGet(key) {
      try {
        const data = ready ? sdkObj()?.data : null;
        if (data && typeof data.getItem === 'function') return await data.getItem(key);
      } catch {}
      try { return win?.localStorage?.getItem(key) ?? null; } catch { return null; }
    },
    async cloudSet(key, value) {
      try {
        const data = ready ? sdkObj()?.data : null;
        if (data && typeof data.setItem === 'function') await data.setItem(key, value);
      } catch {}
    },
  };
}
