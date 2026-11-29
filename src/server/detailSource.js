import { VIDEO_SOURCES } from '../config/sources.js';

const detailCache = new Map();
const DETAIL_TTL_MS = 30 * 60 * 1000;

export function resolveVideoSource(sourceId) {
  if (typeof sourceId !== 'string') return null;
  const id = sourceId.trim();
  if (!/^[a-zA-Z0-9_-]{1,40}$/.test(id)) return null;
  return VIDEO_SOURCES.find((source) => source.id === id) || null;
}

export function isSafeVodId(id) {
  return typeof id === 'string' && /^\d{1,12}$/.test(id);
}

/**
 * Fetch MacCMS detail for a configured source id. The client cannot supply a URL.
 * `parseItem` turns the upstream row into the public detail object (and may close over
 * the route-local playlist parser).
 */
export async function fetchDetail({ sourceId, id, parseItem }) {
  const source = resolveVideoSource(sourceId);
  if (!source) {
    return { status: 400, body: { error: 'Unknown source' } };
  }
  const vodId = id == null ? '' : String(id).trim();
  if (!isSafeVodId(vodId)) {
    return { status: 400, body: { error: 'Invalid id' } };
  }

  const cacheKey = `${source.id}:${vodId}`;
  const cached = detailCache.get(cacheKey);
  if (cached && Date.now() - cached.time < DETAIL_TTL_MS) {
    return { status: 200, body: cached.data };
  }

  const join = source.url.includes('?') ? '&' : '?';
  const detailUrl = `${source.url}${join}ac=detail&ids=${vodId}`;

  try {
    const resp = await fetch(detailUrl, {
      headers: { 'User-Agent': 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7)' },
      redirect: 'follow',
      signal: AbortSignal.timeout(12000),
    });
    if (!resp.ok) {
      return { status: 502, body: { error: 'Source unavailable' } };
    }
    const json = await resp.json();
    const item = (json.list && json.list[0]) || null;
    if (!item) return { status: 404, body: { error: 'Not found' } };
    const data = typeof parseItem === 'function' ? parseItem(item) : item;
    detailCache.set(cacheKey, { time: Date.now(), data });
    if (detailCache.size > 200) {
      const first = detailCache.keys().next().value;
      detailCache.delete(first);
    }
    return { status: 200, body: data };
  } catch {
    console.error('Detail error');
    return { status: 500, body: { error: 'Failed to fetch detail' } };
  }
}
