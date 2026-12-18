import test from 'node:test';
import assert from 'node:assert/strict';
import { createPlatform, isCrazyGamesHost } from '../platform.mjs?v=15';

function fakeWin({ host = 'example.com', sdk = null, search = '' } = {}) {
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
      head: { appendChild() {} },
    },
  };
  if (sdk) win.CrazyGames = { SDK: sdk };
  return win;
}

test('isCrazyGamesHost matches CG domains and app origins only', () => {
  assert.equal(isCrazyGamesHost('www.crazygames.com'), true);
  assert.equal(isCrazyGamesHost('crazygames.com'), true);
  assert.equal(isCrazyGamesHost('developer.crazygames.dev'), true);
  assert.equal(isCrazyGamesHost('ninhxvien.github.io'), false);
  assert.equal(isCrazyGamesHost('crazygames.com.evil.example'), false);
  assert.equal(isCrazyGamesHost(''), false);
});

test('web mode: no SDK, hooks are safe no-ops and cloud falls back to localStorage', async () => {
  const win = fakeWin({ host: 'ninhxvien.github.io', search: '?v=15' });
  const platform = createPlatform({ win, search: '?v=15' });
  const res = await platform.init();
  assert.deepEqual(res, { mode: 'web', cg: false, mock: false });
  assert.equal(platform.isCG(), false);
  assert.equal(platform.adsSupported(), false);
  assert.doesNotThrow(() => {
    platform.loadingStart(); platform.loadingStop();
    platform.gameplayStart(); platform.gameplayStop(); platform.happytime();
  });
  const ad = await platform.showRewardedAd();
  assert.equal(ad.ok, false);
  await platform.cloudSet('save', '1');
  assert.equal(await platform.cloudGet('save'), null, 'web mode does not mirror to localStorage via cloudSet');
  assert.equal(win.localStorage.getItem('save'), null);
});

test('mock CG mode (?cg=1): init, lifecycle events, mute sync, ads and cloud data', async () => {
  const win = fakeWin({ host: '127.0.0.1', search: '?cg=1' });
  const platform = createPlatform({ win, search: '?cg=1' });
  const res = await platform.init();
  assert.equal(res.mode, 'mock');
  assert.equal(platform.isCG(), true);
  const sdk = win.CrazyGames.SDK;

  platform.loadingStart(); platform.loadingStop();
  platform.gameplayStart(); platform.gameplayStop(); platform.happytime();
  assert.ok(sdk.__calls.includes('init'));
  assert.deepEqual(sdk.__calls.slice(1), ['loadingStart', 'loadingStop', 'gameplayStart', 'gameplayStop', 'happytime']);

  // muteAudio from settings and settings change listener
  const seen = [];
  platform.onMuteChange(m => seen.push(m));
  assert.equal(platform.isMuted(), false);
  sdk.game.__setMute(true);
  assert.equal(platform.isMuted(), true);
  sdk.game.__setMute(false);
  assert.deepEqual(seen, [true, false]);

  // rewarded ad resolves ok on adFinished
  const ok = await platform.showRewardedAd();
  assert.deepEqual(ok, { ok: true });
  // midgame ad error is reported, never throws
  const errPlatform = createPlatform({ win: fakeWin({ host: '127.0.0.1', search: '?cg=1&ad=cooldown' }), search: '?cg=1&ad=cooldown' });
  await errPlatform.init();
  const err = await errPlatform.showMidgameAd();
  assert.deepEqual(err, { ok: false, error: 'adCooldown' });

  // mobile detection from SDK system info (mock returns mobile by default, desktop when &mobile=0)
  assert.equal(platform.isMobile(), true);
  const desk = createPlatform({ win: fakeWin({ host: '127.0.0.1', search: '?cg=1&mobile=0' }), search: '?cg=1&mobile=0' });
  await desk.init();
  assert.equal(desk.isMobile(), false);

  // cloud data round-trip through SDK.data (mock stores in localStorage with cg: prefix)
  await platform.cloudSet('qc-save', '{"level":7}');
  assert.equal(await platform.cloudGet('qc-save'), '{"level":7}');
});
