import test from 'node:test';
import assert from 'node:assert/strict';
import { newProgress, completeLevel, isLevelUnlocked, sanitizeProgress } from '../flow-state.mjs';
import { newPlayer, spendLife, syncLives, claimDaily, buyShopItem, LIFE_REGEN_MS } from '../player.mjs';

test('template flow-state handles progression, replay, jump-ahead, and corrupt data', () => {
  const r1 = completeLevel(newProgress(), 1, { unlockIds: ['star'] });
  assert.equal(r1.firstCompletion, true);
  assert.equal(r1.awarded, 50);
  assert.equal(r1.nextLevel, 2);

  const rReplay = completeLevel(r1.progress, 1, { unlockIds: ['star'] });
  assert.equal(rReplay.firstCompletion, false);
  assert.equal(rReplay.awarded, 15);

  const rJump = completeLevel(r1.progress, 10);
  assert.equal(isLevelUnlocked(rJump.progress, 3), false);
  assert.equal(isLevelUnlocked(rJump.progress, 10), true);

  assert.deepEqual(sanitizeProgress('{bad').completed, []);
});

test('template player handles lives regen, daily claim, and shop purchases', () => {
  const t0 = new Date('2026-12-17T08:00:00').getTime();
  let p = spendLife(newPlayer(t0), t0).player;
  assert.equal(p.lives, 4);
  assert.equal(syncLives(p, t0 + LIFE_REGEN_MS + 1000).lives, 5);

  const d1 = claimDaily(p, t0);
  assert.equal(d1.ok, true);
  assert.equal(claimDaily(d1.player, t0 + 3600_000).ok, false);

  const free = buyShopItem(d1.player, 'free_coins', t0);
  assert.equal(free.ok, true);
  assert.equal(buyShopItem(free.player, 'free_coins', t0 + 1000).ok, false);
});
