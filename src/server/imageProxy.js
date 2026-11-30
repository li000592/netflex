import { VIDEO_SOURCES } from '../config/sources.js';

const MAX_IMAGE_BYTES = 5 * 1024 * 1024;
const imageCache = new Map();
const ALLOWED_TYPES = new Set([
  'image/jpeg',
  'image/png',
  'image/gif',
  'image/webp',
  'image/avif',
  'image/bmp',
  'image/x-icon',
  'image/vnd.microsoft.icon',
]);

function sourceHostnames() {
  const hosts = new Set();
  for (const source of VIDEO_SOURCES) {
    try {
      hosts.add(new URL(source.url).hostname.toLowerCase());
    } catch {
      // skip malformed configured URL
    }
  }
  return hosts;
}

const SOURCE_HOSTS = sourceHostnames();

export function hostAllowed(hostname) {
  const host = String(hostname || '')
    .toLowerCase()
    .replace(/\.$/, '');
  if (!host || host === 'localhost' || host.endsWith('.local') || host.endsWith('.internal')) return false;
  if (host.includes(':') || /^\d+\.\d+\.\d+\.\d+$/.test(host)) return false;
  if (host === 'douban.com' || host.endsWith('.douban.com')) return true;
  if (host === 'doubanio.com' || host.endsWith('.doubanio.com')) return true;
  if (host === 'cdn-zlib.sk' || host.endsWith('.cdn-zlib.sk')) return true;
  if (host === 'z-lib.gd' || host.endsWith('.z-lib.gd')) return true;
  return SOURCE_HOSTS.has(host);
}

export function assertProxyUrl(raw) {
  if (typeof raw !== 'string' || !raw.trim() || raw.length > 2000) {
    return { ok: false, status: 400 };
  }
  let parsed;
  try {
    parsed = new URL(raw.trim());
  } catch {
    return { ok: false, status: 400 };
  }
  if (parsed.username || parsed.password) return { ok: false, status: 400 };
  if (parsed.protocol === 'http:' && hostAllowed(parsed.hostname)) {
    parsed = new URL(`https://${parsed.host}${parsed.pathname}${parsed.search}`);
  }
  if (parsed.protocol !== 'https:') return { ok: false, status: 400 };
  if (parsed.port && parsed.port !== '443') return { ok: false, status: 400 };
  if (!hostAllowed(parsed.hostname)) return { ok: false, status: 403 };
  return { ok: true, url: parsed };
}

function upgradeDoubanPath(url) {
  if (!url.hostname.endsWith('doubanio.com') && url.hostname !== 'doubanio.com') return url;
  const next = url.href
    .replace('/s_ratio_poster/', '/l_ratio_poster/')
    .replace('/m_ratio_poster/', '/l_ratio_poster/')
    .replace('/photo/s/', '/photo/l/')
    .replace('/photo/m/', '/photo/l/');
  try {
    return new URL(next);
  } catch {
    return url;
  }
}

function cacheGet(key) {
  const hit = imageCache.get(key);
  if (!hit) return null;
  imageCache.delete(key);
  imageCache.set(key, hit);
  return hit;
}

function cacheSet(key, value) {
  imageCache.set(key, value);
  if (imageCache.size > 80) {
    const first = imageCache.keys().next().value;
    imageCache.delete(first);
  }
}

export async function proxyImage(rawUrl) {
  const checked = assertProxyUrl(typeof rawUrl === 'string' ? rawUrl : '');
  if (!checked.ok) {
    return { status: checked.status, json: { error: 'Invalid image URL' } };
  }
  const finalUrl = upgradeDoubanPath(checked.url);
  const recheck = assertProxyUrl(finalUrl.href);
  if (!recheck.ok) return { status: 403, json: { error: 'Invalid image URL' } };

  const cacheKey = recheck.url.href;
  const cached = cacheGet(cacheKey);
  if (cached) {
    return { status: 200, headers: cached.headers, body: cached.body };
  }

  const isDouban = recheck.url.hostname.endsWith('douban.com') || recheck.url.hostname.endsWith('doubanio.com');
  let imgResp;
  try {
    imgResp = await fetch(recheck.url.href, {
      redirect: 'manual',
      signal: AbortSignal.timeout(8000),
      headers: {
        Referer: isDouban ? 'https://movie.douban.com/' : '',
        'User-Agent':
          'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/133.0.0.0 Safari/537.36',
        Accept: 'image/avif,image/webp,image/apng,image/*,*/*;q=0.8',
      },
    });
  } catch {
    return { status: 502, json: { error: 'Failed to fetch image' } };
  }

  if (imgResp.status >= 300 && imgResp.status < 400) {
    return { status: 502, json: { error: 'Failed to fetch image' } };
  }
  if (!imgResp.ok) {
    return { status: 502, json: { error: 'Failed to fetch image' } };
  }

  const landed = assertProxyUrl(imgResp.url || recheck.url.href);
  if (!landed.ok) return { status: 403, json: { error: 'Invalid image URL' } };

  const contentType = (imgResp.headers.get('content-type') || '').toLowerCase().split(';')[0].trim();
  if (!ALLOWED_TYPES.has(contentType)) {
    return { status: 415, json: { error: 'Unsupported image type' } };
  }

  const declared = Number(imgResp.headers.get('content-length') || 0);
  if (Number.isFinite(declared) && declared > MAX_IMAGE_BYTES) {
    return { status: 413, json: { error: 'Image too large' } };
  }

  const reader = imgResp.body?.getReader?.();
  if (!reader) return { status: 502, json: { error: 'Failed to fetch image' } };
  const chunks = [];
  let received = 0;
  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      received += value.byteLength;
      if (received > MAX_IMAGE_BYTES) {
        await reader.cancel();
        return { status: 413, json: { error: 'Image too large' } };
      }
      chunks.push(value);
    }
  } catch {
    return { status: 502, json: { error: 'Failed to fetch image' } };
  }

  const body = Buffer.concat(chunks.map((chunk) => Buffer.from(chunk)));
  const headers = {
    'Content-Type': contentType,
    'X-Content-Type-Options': 'nosniff',
    'Cache-Control': 'public, max-age=86400',
  };
  if (body.length <= 1024 * 1024) cacheSet(cacheKey, { headers, body });
  return { status: 200, headers, body };
}
