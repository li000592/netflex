const DEFAULT_ZLIB_DOMAIN = process.env.ZLIB_DOMAIN || 'https://zh.z-lib.gd';

const FALLBACK_DOMAINS = [
  'https://zh.z-lib.gd',
  'https://z-lib.gd',
  'https://z-library.ec',
  'https://z-library.sk',
  'https://1lib.sk',
];

const BROWSER_UA =
  'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36';

const MAX_BOOK_BYTES = 80 * 1024 * 1024; // 80 MB safety cap for proxied reading/download

/**
 * Validate and normalize a user-supplied Z-Library mirror domain.
 * Rejects non-HTTPS schemes, localhost, private/loopback IPs, and invalid hostnames.
 */
export function sanitizeZlibDomain(rawDomain) {
  const candidate = String(rawDomain || '').trim() || DEFAULT_ZLIB_DOMAIN;
  const withScheme = /^https?:\/\//i.test(candidate) ? candidate : `https://${candidate}`;
  let parsed;
  try {
    parsed = new URL(withScheme);
  } catch {
    return DEFAULT_ZLIB_DOMAIN;
  }
  if (parsed.protocol !== 'https:') {
    return DEFAULT_ZLIB_DOMAIN;
  }
  const host = parsed.hostname.toLowerCase();
  if (
    !host ||
    host === 'localhost' ||
    host.endsWith('.local') ||
    host.endsWith('.internal') ||
    host.includes(':') ||
    /^\d+\.\d+\.\d+\.\d+$/.test(host)
  ) {
    return DEFAULT_ZLIB_DOMAIN;
  }
  return `${parsed.protocol}//${parsed.host}`;
}

export function extractZlibAuth(headers = {}, query = {}) {
  const getHeader = (name) => {
    const val = headers[name] || headers[name.toLowerCase()];
    return Array.isArray(val) ? val[0] : val;
  };
  const domain = sanitizeZlibDomain(
    getHeader('x-zlib-domain') || (Array.isArray(query.domain) ? query.domain[0] : query.domain)
  );
  const userid = String(getHeader('x-zlib-userid') || process.env.ZLIB_USERID || '').trim();
  const userkey = String(getHeader('x-zlib-userkey') || process.env.ZLIB_USERKEY || '').trim();
  return { domain, userid, userkey };
}

function buildCookieHeader(userid, userkey) {
  if (!userid || !userkey) return '';
  return `remix_userid=${encodeURIComponent(userid)}; remix_userkey=${encodeURIComponent(userkey)}`;
}

async function zlibJsonFetch(domain, path, { method = 'GET', body, userid, userkey, timeoutMs = 12000 } = {}) {
  const headers = {
    'User-Agent': BROWSER_UA,
    Accept: 'application/json, text/plain, */*',
  };
  const cookie = buildCookieHeader(userid, userkey);
  if (cookie) {
    headers.Cookie = cookie;
    headers['remix-userid'] = userid;
    headers['remix-userkey'] = userkey;
  }
  if (body && method === 'POST') {
    headers['Content-Type'] = 'application/x-www-form-urlencoded';
  }

  const res = await fetch(`${domain}${path}`, {
    method,
    headers,
    body,
    redirect: 'follow',
    signal: AbortSignal.timeout(timeoutMs),
  });

  const text = await res.text();
  let json;
  try {
    json = JSON.parse(text);
  } catch {
    throw new Error(`Invalid JSON from ${domain}${path} (status ${res.status})`);
  }
  return { status: res.status, json };
}

async function zlibFetchWithFallback(preferredDomain, path, options = {}) {
  const candidates = [preferredDomain, ...FALLBACK_DOMAINS.filter((d) => d !== preferredDomain)];
  let lastError = null;
  for (const domain of candidates) {
    try {
      const result = await zlibJsonFetch(domain, path, options);
      return { ...result, domain };
    } catch (err) {
      lastError = err;
    }
  }
  throw lastError || new Error('All Z-Library mirrors failed');
}

function normalizeBook(raw) {
  if (!raw || typeof raw !== 'object') return null;
  const id = String(raw.id || '').trim();
  if (!id) return null;
  let hash = String(raw.hash || '').trim();
  if (!hash && typeof raw.terms_hash === 'string') {
    hash = raw.terms_hash.slice(0, 6);
  }
  return {
    id,
    hash,
    title: String(raw.title || 'Untitled').trim(),
    author: String(raw.author || '').trim(),
    cover: String(raw.cover || '').trim(),
    year: raw.year ? String(raw.year) : '',
    publisher: String(raw.publisher || '').trim(),
    language: String(raw.language || '').trim(),
    extension: String(raw.extension || '').toLowerCase().trim(),
    filesizeString: String(raw.filesizeString || '').trim(),
    filesize: Number(raw.filesize || 0),
    pages: Number(raw.pages || 0),
    isbn: String(raw.identifier || raw.isbn || '').trim(),
    description: String(raw.description || '').trim(),
    rating: raw.qualityScore || raw.interestScore || '',
    url: String(raw.url || raw.href || '').trim(),
  };
}

export async function zlibLogin({ email, password, domain }) {
  const cleanEmail = String(email || '').trim();
  const cleanPassword = String(password || '');
  if (!cleanEmail || !cleanPassword) {
    return { status: 400, body: { success: false, error: 'Email and password are required' } };
  }
  const targetDomain = sanitizeZlibDomain(domain);
  const form = new URLSearchParams({ email: cleanEmail, password: cleanPassword });
  try {
    const { json, domain: usedDomain } = await zlibFetchWithFallback(targetDomain, '/eapi/user/login', {
      method: 'POST',
      body: form.toString(),
    });
    if (!json || json.success !== 1 || !json.user) {
      return {
        status: 401,
        body: { success: false, error: json?.error || 'Z-Library login failed' },
      };
    }
    return {
      status: 200,
      body: {
        success: true,
        domain: usedDomain,
        user: {
          id: String(json.user.id),
          email: json.user.email || cleanEmail,
          name: json.user.name || json.user.email || cleanEmail,
          remix_userkey: json.user.remix_userkey,
          downloads_today: Number(json.user.downloads_today || 0),
          downloads_limit: Number(json.user.downloads_limit || 10),
        },
      },
    };
  } catch (err) {
    return { status: 502, body: { success: false, error: err.message || 'Z-Library connection failed' } };
  }
}

export async function zlibProfile({ domain, userid, userkey }) {
  if (!userid || !userkey) {
    return { status: 401, body: { success: false, error: 'userid and userkey are required' } };
  }
  const targetDomain = sanitizeZlibDomain(domain);
  try {
    const { json, domain: usedDomain } = await zlibFetchWithFallback(targetDomain, '/eapi/user/profile', {
      userid,
      userkey,
    });
    if (!json || json.success !== 1 || !json.user) {
      return {
        status: 401,
        body: { success: false, error: json?.error || 'Cookie 无效或已过期，请重新获取 remix_userid 与 remix_userkey' },
      };
    }
    return {
      status: 200,
      body: {
        success: true,
        domain: usedDomain,
        user: {
          id: String(json.user.id || userid),
          email: json.user.email || '',
          name: json.user.name || json.user.email || `User #${userid}`,
          remix_userkey: userkey,
          downloads_today: Number(json.user.downloads_today || 0),
          downloads_limit: Number(json.user.downloads_limit || 10),
        },
      },
    };
  } catch (err) {
    return { status: 502, body: { success: false, error: err.message || 'Z-Library profile check failed' } };
  }
}

export async function zlibPopular({ domain, userid, userkey }) {
  const targetDomain = sanitizeZlibDomain(domain);
  try {
    const { json, domain: usedDomain } = await zlibFetchWithFallback(targetDomain, '/eapi/book/most-popular', {
      userid,
      userkey,
    });
    const books = Array.isArray(json?.books) ? json.books.map(normalizeBook).filter(Boolean) : [];
    return {
      status: 200,
      body: {
        success: true,
        domain: usedDomain,
        authenticated: Boolean(userid && userkey),
        books,
      },
    };
  } catch (err) {
    return { status: 502, body: { success: false, error: err.message || 'Failed to fetch popular books', books: [] } };
  }
}

export async function zlibSearch({ q, page = 1, limit = 24, extensions, languages, order, domain, userid, userkey }) {
  const query = String(q || '').trim();
  if (!query) {
    return { status: 400, body: { success: false, error: 'Search query is required', books: [] } };
  }
  const targetDomain = sanitizeZlibDomain(domain);
  const form = new URLSearchParams();
  form.set('message', query);
  form.set('page', String(Math.max(1, Number(page) || 1)));
  form.set('limit', String(Math.min(50, Math.max(1, Number(limit) || 24))));
  if (order) form.set('order', String(order));

  if (extensions) {
    String(extensions)
      .split(',')
      .map((s) => s.trim().toLowerCase())
      .filter(Boolean)
      .forEach((ext) => form.append('extensions[]', ext));
  }
  if (languages) {
    String(languages)
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean)
      .forEach((lang) => form.append('languages[]', lang));
  }

  try {
    const { json, domain: usedDomain } = await zlibFetchWithFallback(targetDomain, '/eapi/book/search', {
      method: 'POST',
      body: form.toString(),
      userid,
      userkey,
    });
    if (json?.success === 0) {
      return {
        status: userid && userkey ? 403 : 401,
        body: {
          success: false,
          authRequired: !(userid && userkey),
          error: json.error || 'Z-Library login required to search',
          books: [],
        },
      };
    }
    const books = Array.isArray(json?.books) ? json.books.map(normalizeBook).filter(Boolean) : [];
    return {
      status: 200,
      body: {
        success: true,
        domain: usedDomain,
        books,
        pagination: json?.pagination || null,
      },
    };
  } catch (err) {
    return { status: 502, body: { success: false, error: err.message || 'Z-Library search failed', books: [] } };
  }
}

export async function zlibBookDetail({ id, hash, domain, userid, userkey }) {
  const cleanId = String(id || '').replace(/[^0-9]/g, '');
  const cleanHash = String(hash || '').replace(/[^a-zA-Z0-9]/g, '');
  if (!cleanId || !cleanHash) {
    return { status: 400, body: { success: false, error: 'Book id and hash are required' } };
  }
  const targetDomain = sanitizeZlibDomain(domain);
  try {
    const { json, domain: usedDomain } = await zlibFetchWithFallback(
      targetDomain,
      `/eapi/book/${cleanId}/${cleanHash}`,
      { userid, userkey }
    );
    if (!json || json.success !== 1 || !json.book) {
      return { status: 404, body: { success: false, error: json?.error || 'Book not found' } };
    }
    return {
      status: 200,
      body: {
        success: true,
        domain: usedDomain,
        book: normalizeBook(json.book),
      },
    };
  } catch (err) {
    return { status: 502, body: { success: false, error: err.message || 'Failed to fetch book detail' } };
  }
}

export async function zlibBookFile({ id, hash, domain, userid, userkey }) {
  const cleanId = String(id || '').replace(/[^0-9]/g, '');
  const cleanHash = String(hash || '').replace(/[^a-zA-Z0-9]/g, '');
  if (!cleanId || !cleanHash) {
    return { status: 400, json: { success: false, error: 'Book id and hash are required' } };
  }
  if (!userid || !userkey) {
    return {
      status: 401,
      json: { success: false, authRequired: true, error: 'Please sign in to Z-Library to read or download books' },
    };
  }

  const targetDomain = sanitizeZlibDomain(domain);
  try {
    const { json, domain: usedDomain } = await zlibFetchWithFallback(
      targetDomain,
      `/eapi/book/${cleanId}/${cleanHash}/file`,
      { userid, userkey }
    );
    if (!json || json.success !== 1 || !json.file?.downloadLink) {
      return {
        status: 403,
        json: {
          success: false,
          error: json?.error || json?.file?.description || 'Download not permitted (daily limit or auth issue)',
        },
      };
    }

    const downloadLink = json.file.downloadLink;
    const cookie = buildCookieHeader(userid, userkey);
    const fileRes = await fetch(downloadLink, {
      headers: {
        'User-Agent': BROWSER_UA,
        ...(cookie ? { Cookie: cookie } : {}),
        Referer: `${usedDomain}/`,
      },
      redirect: 'follow',
      signal: AbortSignal.timeout(45000),
    });

    if (!fileRes.ok) {
      return { status: fileRes.status, json: { success: false, error: `Upstream file returned ${fileRes.status}` } };
    }

    const contentLength = Number(fileRes.headers.get('content-length') || 0);
    if (contentLength > MAX_BOOK_BYTES) {
      return { status: 413, json: { success: false, error: 'Book file exceeds 80 MB proxy limit' } };
    }

    const arrayBuffer = await fileRes.arrayBuffer();
    if (arrayBuffer.byteLength > MAX_BOOK_BYTES) {
      return { status: 413, json: { success: false, error: 'Book file exceeds 80 MB proxy limit' } };
    }

    const ext = String(json.file.extension || 'epub').toLowerCase();
    const contentTypeMap = {
      epub: 'application/epub+zip',
      pdf: 'application/pdf',
      txt: 'text/plain; charset=utf-8',
      mobi: 'application/x-mobipocket-ebook',
      azw3: 'application/vnd.amazon.ebook',
      fb2: 'application/x-fictionbook+xml',
    };

    const rawTitle = String(json.file.name || `book-${cleanId}`).replace(/[/\\?%*:|"<>]/g, '_');
    const filename = rawTitle.toLowerCase().endsWith(`.${ext}`) ? rawTitle : `${rawTitle}.${ext}`;

    return {
      status: 200,
      buffer: Buffer.from(arrayBuffer),
      contentType: fileRes.headers.get('content-type') || contentTypeMap[ext] || 'application/octet-stream',
      filename,
      extension: ext,
    };
  } catch (err) {
    return { status: 502, json: { success: false, error: err.message || 'Failed to download book file' } };
  }
}
