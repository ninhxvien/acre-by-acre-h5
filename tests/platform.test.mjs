import test from 'node:test';
import assert from 'node:assert/strict';
import { createPlatform, isCrazyGamesHost } from '../platform.mjs?v=19';

function fakeWin({ host = 'example.com', search = '', sdk = null, onAppend } = {}) {
  const store = new Map();
  const win = {
    location: { hostname: host, search, href: `https://${host}/${search}` },
    matchMedia: () => ({ matches: false }),
    localStorage: {
      getItem: k => (store.has(k) ? store.get(k) : null),
      setItem: (k, v) => { store.set(k, String(v)); },
    },
    document: {
      createElement: () => ({}),
      head: {
        appendChild(el) {
          if (onAppend) onAppend(el, win);
        },
      },
    },
    __appended: 0,
  };
  if (sdk) win.CrazyGames = { SDK: sdk };
  return win;
}

function fakeSdk() {
  const calls = [];
  let initResolve;
  const listeners = [];
  const sdk = {
    init() { calls.push('init'); return new Promise(r => { initResolve = r; }); },
    finishInit() { initResolve?.(); },
    game: {
      settings: { muteAudio: false },
      __listeners: listeners,
      addSettingsChangeListener(fn) { listeners.push(fn); },
      removeSettingsChangeListener(fn) { const i = listeners.indexOf(fn); if (i >= 0) listeners.splice(i, 1); },
      loadingStart: () => calls.push('loadingStart'),
      loadingStop: () => calls.push('loadingStop'),
      gameplayStart: () => calls.push('gameplayStart'),
      gameplayStop: () => calls.push('gameplayStop'),
      happytime: () => calls.push('happytime'),
      getSystemInfo: async () => ({ device: { type: 'desktop' } }),
    },
    data: {
      store: new Map(),
      async getItem(k) { return this.store.has(k) ? this.store.get(k) : null; },
      async setItem(k, v) { this.store.set(k, v); },
    },
    __calls: calls,
  };
  return sdk;
}

test('isCrazyGamesHost matches CG domains and app origins only', () => {
  assert.equal(isCrazyGamesHost('www.crazygames.com'), true);
  assert.equal(isCrazyGamesHost('crazygames.com'), true);
  assert.equal(isCrazyGamesHost('developer.crazygames.dev'), true);
  assert.equal(isCrazyGamesHost('ninhxvien.github.io'), false);
  assert.equal(isCrazyGamesHost('crazygames.com.evil.example'), false);
  assert.equal(isCrazyGamesHost(''), false);
});

test('web mode: safe no-ops, no SDK init, no ad or script side effects', async () => {
  const win = fakeWin({ host: 'ninhxvien.github.io', search: '?v=19' });
  const platform = createPlatform({ win, search: '?v=19' });
  const res = await platform.init();
  assert.deepEqual(res, { mode: 'web', cg: false, mock: false });
  assert.equal(platform.isCG(), false);
  assert.equal(win.__appended, 0, 'never injects the CrazyGames SDK on non-CG hosts');
  assert.doesNotThrow(() => {
    platform.loadingStart(); platform.loadingStop();
    platform.gameplayStart(); platform.gameplayStop(); platform.happytime();
  });
  // this build has no advertising API at all
  assert.equal(platform.showRewardedAd, undefined);
  assert.equal(platform.showMidgameAd, undefined);
  assert.equal(platform.adsSupported, undefined);
  // cloud data falls back to nothing in web mode
  await platform.cloudSet('save', '1');
  assert.equal(await platform.cloudGet('save'), null);
});

test('CG host + head script: awaits SDK.init(), uses preloaded SDK, wires lifecycle + mute + cloud', async () => {
  const sdk = fakeSdk();
  const win = fakeWin({ host: 'www.crazygames.com', search: '', sdk });
  const platform = createPlatform({ win, search: '' });
  const p = platform.init();
  await new Promise(r => setTimeout(r, 0));
  // init() must wait for SDK.init() to resolve
  assert.equal(platform.isCG(), false);
  sdk.finishInit();
  const res = await p;
  assert.deepEqual(res, { mode: 'cg', cg: true, mock: false });
  assert.equal(win.__appended, 0, 'uses the SDK loaded by the <head> script tag (no re-injection)');
  assert.deepEqual(sdk.__calls, ['init']);

  platform.loadingStart(); platform.loadingStop();
  platform.gameplayStart(); platform.gameplayStop(); platform.happytime();
  assert.deepEqual(sdk.__calls.slice(1), ['loadingStart', 'loadingStop', 'gameplayStart', 'gameplayStop', 'happytime']);
  assert.equal(platform.isMobile(), false, 'desktop from getSystemInfo');

  const seen = [];
  platform.onMuteChange(m => seen.push(m));
  sdk.game.settings.muteAudio = true;
  sdk.game.__listeners.forEach(fn => fn({ muteAudio: true }));
  sdk.game.__listeners.forEach(fn => fn({ muteAudio: false }));
  assert.deepEqual(seen, [true, false]);

  await platform.cloudSet('qc-save', '{"level":7}');
  assert.equal(await platform.cloudGet('qc-save'), '{"level":7}');
  assert.equal(sdk.data.store.get('qc-save'), '{"level":7}');
});

test('CG host fallback: injects SDK script once when the head script failed', async () => {
  const sdk = fakeSdk();
  sdk.init = async () => { sdk.__calls.push('init'); };
  const win = fakeWin({
    host: 'crazygames.com',
    onAppend(el, w) { w.__appended++; w.CrazyGames = { SDK: sdk }; el.onload?.(); },
  });
  const platform = createPlatform({ win, search: '' });
  const res = await platform.init();
  assert.equal(res.mode, 'cg');
  assert.equal(win.__appended, 1);
  assert.ok(sdk.__calls.includes('init'));
});

test('mock CG mode (?cg=1): overrides window.CrazyGames, lifecycle, mute, mobile flag, cloud data, no ads', async () => {
  const win = fakeWin({ host: '127.0.0.1', search: '?cg=1', sdk: fakeSdk() });
  const platform = createPlatform({ win, search: '?cg=1' });
  const res = await platform.init();
  assert.equal(res.mode, 'mock');
  assert.equal(platform.isCG(), true);
  const sdk = win.CrazyGames.SDK;
  assert.deepEqual(Object.keys(sdk).sort(), ['__calls', '__listeners', 'game', 'init', 'data'].filter(k => k in sdk).sort());
  assert.equal(sdk.ad, undefined, 'mock SDK exposes no ad module');
  assert.equal(sdk.data.ad, undefined);

  platform.loadingStart(); platform.loadingStop();
  platform.gameplayStart(); platform.gameplayStop(); platform.happytime();
  assert.deepEqual(sdk.__calls, ['init', 'loadingStart', 'loadingStop', 'gameplayStart', 'gameplayStop', 'happytime']);

  const seen = [];
  platform.onMuteChange(m => seen.push(m));
  sdk.game.__setMute(true);
  sdk.game.__setMute(false);
  assert.deepEqual(seen, [true, false]);

  assert.equal(platform.isMobile(), true);
  const desk = createPlatform({ win: fakeWin({ host: '127.0.0.1', search: '?cg=1&mobile=0' }), search: '?cg=1&mobile=0' });
  await desk.init();
  assert.equal(desk.isMobile(), false);

  await platform.cloudSet('qc-save', '{"level":7}');
  assert.equal(await platform.cloudGet('qc-save'), '{"level":7}');
});
