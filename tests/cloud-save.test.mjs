import test from 'node:test';
import assert from 'node:assert/strict';
import { sanitizePlayer, newPlayer } from '../player.mjs?v=18';
import { mergeSaves, parseSave, CLOUD_KEY } from '../cloud-save.mjs?v=18';

const makeSave = (updatedAt, extra = {}) => ({
  ...newPlayer(updatedAt),
  ...extra,
  updatedAt,
});

test('sanitizePlayer keeps a valid updatedAt timestamp', () => {
  const p = sanitizePlayer(makeSave(1700000000000), 1800000000000);
  assert.equal(p.updatedAt, 1700000000000);
  assert.equal(sanitizePlayer({ version: 1, updatedAt: 'bad' }, 1800000000000).updatedAt, 1800000000000);
});

test('parseSave rejects empty / corrupt / foreign data', () => {
  assert.equal(parseSave(null), null);
  assert.equal(parseSave(''), null);
  assert.equal(parseSave('{oops'), null);
  assert.equal(parseSave('{"version":2}'), null);
  assert.equal(parseSave('[]'), null);
  assert.ok(parseSave(JSON.stringify(makeSave(1000))));
  assert.ok(parseSave(makeSave(1000)));
});

test('cloud-only save wins and is written to local; local-only save migrates to cloud', () => {
  const cloudRaw = JSON.stringify(makeSave(2000, { coins: 777 }));
  const cloudOnly = mergeSaves(null, cloudRaw, 5000);
  assert.equal(cloudOnly.source, 'cloud');
  assert.equal(cloudOnly.player.coins, 777);
  assert.equal(cloudOnly.writeLocal, true);
  assert.equal(cloudOnly.writeCloud, false);

  const localRaw = JSON.stringify(makeSave(2000, { coins: 321 }));
  const localOnly = mergeSaves(localRaw, null, 5000);
  assert.equal(localOnly.source, 'local');
  assert.equal(localOnly.player.coins, 321);
  assert.equal(localOnly.writeLocal, false);
  assert.equal(localOnly.writeCloud, true);
});

test('newest updatedAt wins regardless of which side is newer', () => {
  const localOld = JSON.stringify(makeSave(1000, { coins: 10 }));
  const cloudNew = JSON.stringify(makeSave(3000, { coins: 99 }));
  const a = mergeSaves(localOld, cloudNew, 5000);
  assert.equal(a.source, 'cloud');
  assert.equal(a.player.coins, 99);
  assert.equal(a.writeLocal, true);
  assert.equal(a.writeCloud, false);

  const localNew = JSON.stringify(makeSave(4000, { coins: 55 }));
  const b = mergeSaves(localNew, cloudNew, 5000);
  assert.equal(b.source, 'local');
  assert.equal(b.player.coins, 55);
  assert.equal(b.writeLocal, false);
  assert.equal(b.writeCloud, true);
});

test('equal timestamps prefer more progress, otherwise keep local without redundant cloud write', () => {
  const localA = makeSave(5000, { progress: { version: 1, levelCount: 100, completed: [1, 2], unlockedItems: [] } });
  const cloudB = makeSave(5000, { progress: { version: 1, levelCount: 100, completed: [1, 2, 3, 4], unlockedItems: [] }, coins: 400 });
  const more = mergeSaves(JSON.stringify(localA), JSON.stringify(cloudB), 6000);
  assert.equal(more.source, 'cloud');
  assert.equal(more.player.coins, 400);
  assert.deepEqual(more.player.progress.completed, [1, 2, 3, 4]);

  const same = mergeSaves(JSON.stringify(localA), JSON.stringify(localA), 6000);
  assert.equal(same.source, 'local');
  assert.equal(same.writeCloud, false);
  assert.equal(same.writeLocal, false);
});

test('corrupt cloud data never wipes local progress; corrupt both yields a fresh player', () => {
  const localRaw = JSON.stringify(makeSave(2000, { coins: 123 }));
  const c = mergeSaves(localRaw, '{broken', 9000);
  assert.equal(c.source, 'local');
  assert.equal(c.player.coins, 123);
  assert.equal(c.writeCloud, true);

  const none = mergeSaves('{broken', 'also-bad', 9000);
  assert.equal(none.source, 'new');
  assert.equal(none.writeLocal, false);
  assert.equal(none.writeCloud, false);
  assert.equal(none.player.updatedAt, 9000);
});

test('cloud save key matches the local storage key for migration', () => {
  assert.equal(CLOUD_KEY, 'quarantinecut-player-v1');
});
