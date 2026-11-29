/** How long a deletion tombstone is kept so offline devices still learn about it. */
export const TOMBSTONE_TTL_MS = 90 * 24 * 60 * 60 * 1000;
export const MAX_SYNC_ITEMS = 400;

export function itemStamp(item) {
  if (!item || typeof item !== 'object') return 0;
  let max = 0;
  for (const key of ['updatedAt', 'deletedAt', 'addedAt']) {
    const value = Number(item[key]);
    if (Number.isFinite(value) && value > max) max = value;
  }
  return max;
}

export function isTombstone(item) {
  const deleted = Number(item?.deletedAt) || 0;
  if (!deleted) return false;
  const updated = Math.max(Number(item?.updatedAt) || 0, Number(item?.addedAt) || 0);
  return deleted >= updated;
}

/**
 * Newest stamp wins. Equal stamps prefer a tombstone so a deletion is not
 * undone by an older copy of the same item that lacked deletedAt.
 * `b` is the incoming side when stamps and tombstone state are identical.
 */
export function mergeRecords(a, b) {
  const map = new Map();
  const consider = (item) => {
    if (!item || typeof item !== 'object' || item.id == null) return;
    const id = String(item.id);
    if (!id || id.length > 200) return;
    const next = { ...item, id };
    const prev = map.get(id);
    if (!prev) {
      map.set(id, next);
      return;
    }
    const prevStamp = itemStamp(prev);
    const nextStamp = itemStamp(next);
    if (nextStamp > prevStamp) {
      map.set(id, next);
      return;
    }
    if (nextStamp === prevStamp && isTombstone(next) && !isTombstone(prev)) {
      map.set(id, next);
    }
  };
  for (const item of Array.isArray(a) ? a : []) consider(item);
  for (const item of Array.isArray(b) ? b : []) consider(item);
  return Array.from(map.values());
}

export function visibleRecords(list) {
  if (!Array.isArray(list)) return [];
  return list.filter((item) => item && !isTombstone(item));
}

export function pruneRecords(list, now = Date.now()) {
  const kept = (Array.isArray(list) ? list : []).filter((item) => {
    if (!item || item.id == null) return false;
    if (!isTombstone(item)) return true;
    return now - itemStamp(item) < TOMBSTONE_TTL_MS;
  });
  if (kept.length <= MAX_SYNC_ITEMS) return kept;
  const ranked = [...kept].sort((x, y) => itemStamp(y) - itemStamp(x));
  return ranked.slice(0, MAX_SYNC_ITEMS);
}

export function sanitizeIncomingList(list) {
  if (!Array.isArray(list)) return null;
  const out = [];
  for (const item of list.slice(0, MAX_SYNC_ITEMS)) {
    if (!item || typeof item !== 'object' || item.id == null) continue;
    const id = String(item.id).slice(0, 200);
    if (!id) continue;
    out.push({ ...item, id });
  }
  return out;
}
