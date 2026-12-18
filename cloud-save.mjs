/**
 * Quarantine Cut — cloud save merge logic (pure, headless-testable).
 *
 * On CrazyGames the Data module is the primary save (it falls back to localStorage for guests
 * and syncs to the CrazyGames account once the player logs in). We store the player under the
 * same key as the local save so existing localStorage progress is migrated on first boot.
 * In web mode platform.cloudGet/cloudSet are safe no-ops / localStorage fallbacks.
 */
import { sanitizePlayer, STORAGE_KEY } from './player.mjs?v=18';

export const CLOUD_KEY = STORAGE_KEY;

export function parseSave(raw, now = Date.now()) {
  if (raw == null) return null;
  let data = raw;
  if (typeof data === 'string') {
    const text = data.trim();
    if (!text || data.length > 800000) return null;
    try { data = JSON.parse(text); } catch { return null; }
  }
  if (!data || typeof data !== 'object' || Array.isArray(data) || data.version !== 1) return null;
  return sanitizePlayer(data, now);
}

/**
 * Merge the local save and the cloud save. The newest `updatedAt` wins; ties go to the save with
 * more completed levels (then cloud). Returns which side should be written back where.
 */
export function mergeSaves(localRaw, cloudRaw, now = Date.now()) {
  const local = parseSave(localRaw, now);
  const cloud = parseSave(cloudRaw, now);
  if (cloud && !local) return { player: cloud, source: 'cloud', writeLocal: true, writeCloud: false };
  if (local && !cloud) return { player: local, source: 'local', writeLocal: false, writeCloud: true };
  if (!local && !cloud) return { player: sanitizePlayer(null, now), source: 'new', writeLocal: false, writeCloud: false };
  const cloudWins = cloud.updatedAt > local.updatedAt ||
    (cloud.updatedAt === local.updatedAt && cloud.progress.completed.length > local.progress.completed.length);
  if (cloudWins) return { player: cloud, source: 'cloud', writeLocal: true, writeCloud: false };
  return { player: local, source: 'local', writeLocal: false, writeCloud: local.updatedAt > cloud.updatedAt };
}
