import { BookReadingProgress, ZlibBook, ZlibSession } from '../types';

const ZLIB_SESSION_KEY = 'netflex_zlib_session';
const ZLIB_SHELF_KEY = 'netflex_zlib_bookshelf';
const ZLIB_PROGRESS_KEY = 'netflex_zlib_reading_progress';
const DEFAULT_ZLIB_DOMAIN = 'https://zh.z-lib.gd';

export function getZlibSession(): ZlibSession | null {
  try {
    const raw = localStorage.getItem(ZLIB_SESSION_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    if (parsed && typeof parsed === 'object') {
      return {
        domain: parsed.domain || DEFAULT_ZLIB_DOMAIN,
        userid: parsed.userid || '',
        userkey: parsed.userkey || '',
        email: parsed.email || '',
        name: parsed.name || '',
        downloadsToday: parsed.downloadsToday,
        downloadsLimit: parsed.downloadsLimit,
      };
    }
  } catch {
    // ignore corrupted storage
  }
  return null;
}

export function saveZlibSession(session: ZlibSession | null): void {
  try {
    if (!session) {
      localStorage.removeItem(ZLIB_SESSION_KEY);
    } else {
      localStorage.setItem(ZLIB_SESSION_KEY, JSON.stringify(session));
    }
  } catch {
    // ignore storage quota errors
  }
}

function buildAuthHeaders(session?: ZlibSession | null): Record<string, string> {
  const s = session ?? getZlibSession();
  const headers: Record<string, string> = {};
  if (s?.domain) headers['x-zlib-domain'] = s.domain;
  if (s?.userid) headers['x-zlib-userid'] = s.userid;
  if (s?.userkey) headers['x-zlib-userkey'] = s.userkey;
  return headers;
}

export async function loginZlib(email: string, password: string, domain?: string): Promise<ZlibSession> {
  const res = await fetch('/api/zlib/login', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ email, password, domain: domain || DEFAULT_ZLIB_DOMAIN }),
  });
  const data = await res.json();
  if (!res.ok || !data.success || !data.user) {
    throw new Error(data.error || 'Z-Library 登录失败');
  }
  const session: ZlibSession = {
    domain: data.domain || domain || DEFAULT_ZLIB_DOMAIN,
    userid: data.user.id,
    userkey: data.user.remix_userkey,
    email: data.user.email,
    name: data.user.name,
    downloadsToday: data.user.downloads_today,
    downloadsLimit: data.user.downloads_limit,
  };
  saveZlibSession(session);
  return session;
}

export async function verifyZlibCookie(
  userid: string,
  userkey: string,
  domain?: string
): Promise<ZlibSession> {
  const candidate: ZlibSession = {
    domain: domain || DEFAULT_ZLIB_DOMAIN,
    userid: userid.trim(),
    userkey: userkey.trim(),
  };
  const res = await fetch('/api/zlib/profile', {
    headers: buildAuthHeaders(candidate),
  });
  const data = await res.json();
  if (!res.ok || !data.success || !data.user) {
    throw new Error(data.error || 'Cookie 验证失败，请检查 remix_userid 与 remix_userkey');
  }
  const session: ZlibSession = {
    domain: data.domain || candidate.domain,
    userid: data.user.id || candidate.userid,
    userkey: candidate.userkey,
    email: data.user.email,
    name: data.user.name,
    downloadsToday: data.user.downloads_today,
    downloadsLimit: data.user.downloads_limit,
  };
  saveZlibSession(session);
  return session;
}

export async function fetchZlibPopular(session?: ZlibSession | null): Promise<{ books: ZlibBook[]; domain: string }> {
  const res = await fetch('/api/zlib/popular', {
    headers: buildAuthHeaders(session),
  });
  const data = await res.json();
  if (!res.ok || !data.success) {
    throw new Error(data.error || '获取 Z-Library 热门书籍失败');
  }
  return { books: data.books || [], domain: data.domain || DEFAULT_ZLIB_DOMAIN };
}

export async function searchZlibBooks(
  query: string,
  options: {
    page?: number;
    limit?: number;
    extensions?: string;
    languages?: string;
    order?: string;
  } = {},
  session?: ZlibSession | null
): Promise<{ books: ZlibBook[]; authRequired?: boolean; pagination?: { current: number; total_pages: number; total_items: number } | null }> {
  const params = new URLSearchParams({ q: query });
  if (options.page) params.set('page', String(options.page));
  if (options.limit) params.set('limit', String(options.limit));
  if (options.extensions) params.set('extensions', options.extensions);
  if (options.languages) params.set('languages', options.languages);
  if (options.order) params.set('order', options.order);

  const res = await fetch(`/api/zlib/search?${params.toString()}`, {
    headers: buildAuthHeaders(session),
  });
  const data = await res.json();
  if (!res.ok || !data.success) {
    const err = new Error(data.error || '搜索失败') as Error & { authRequired?: boolean };
    err.authRequired = Boolean(data.authRequired);
    throw err;
  }
  return { books: data.books || [], pagination: data.pagination || null };
}

export async function fetchZlibBookDetail(id: string, hash: string, session?: ZlibSession | null): Promise<ZlibBook> {
  const res = await fetch(`/api/zlib/book/${encodeURIComponent(id)}/${encodeURIComponent(hash)}`, {
    headers: buildAuthHeaders(session),
  });
  const data = await res.json();
  if (!res.ok || !data.success || !data.book) {
    throw new Error(data.error || '获取书籍详情失败');
  }
  return data.book;
}

export async function fetchZlibBookBlob(
  id: string,
  hash: string,
  download = false,
  session?: ZlibSession | null
): Promise<{ blob: Blob; filename: string; contentType: string }> {
  const url = `/api/zlib/file/${encodeURIComponent(id)}/${encodeURIComponent(hash)}${download ? '?download=1' : ''}`;
  const res = await fetch(url, {
    headers: buildAuthHeaders(session),
  });
  if (!res.ok) {
    let msg = `加载失败 (${res.status})`;
    try {
      const errJson = await res.json();
      msg = errJson.error || msg;
    } catch {
      // ignore
    }
    throw new Error(msg);
  }
  const blob = await res.blob();
  const disposition = res.headers.get('content-disposition') || '';
  const match = disposition.match(/filename\*=UTF-8''([^;]+)/i);
  const filename = match ? decodeURIComponent(match[1]) : `book-${id}`;
  return {
    blob,
    filename,
    contentType: res.headers.get('content-type') || blob.type,
  };
}

// Local Bookshelf (My Books)
export function getBookshelf(): ZlibBook[] {
  try {
    const raw = localStorage.getItem(ZLIB_SHELF_KEY);
    return raw ? JSON.parse(raw) : [];
  } catch {
    return [];
  }
}

export function toggleBookshelf(book: ZlibBook): { list: ZlibBook[]; added: boolean } {
  const list = getBookshelf();
  const exists = list.some((b) => b.id === book.id);
  const next = exists ? list.filter((b) => b.id !== book.id) : [book, ...list];
  try {
    localStorage.setItem(ZLIB_SHELF_KEY, JSON.stringify(next));
  } catch {
    // ignore
  }
  return { list: next, added: !exists };
}

// Local Reading Progress
export function getAllReadingProgress(): BookReadingProgress[] {
  try {
    const raw = localStorage.getItem(ZLIB_PROGRESS_KEY);
    const list: BookReadingProgress[] = raw ? JSON.parse(raw) : [];
    return list.sort((a, b) => (b.updatedAt || 0) - (a.updatedAt || 0));
  } catch {
    return [];
  }
}

export function getBookProgress(id: string): BookReadingProgress | null {
  return getAllReadingProgress().find((p) => p.id === id) || null;
}

export function saveBookProgress(progress: BookReadingProgress): BookReadingProgress[] {
  const list = getAllReadingProgress().filter((p) => p.id !== progress.id);
  const next = [{ ...progress, updatedAt: Date.now() }, ...list].slice(0, 40);
  try {
    localStorage.setItem(ZLIB_PROGRESS_KEY, JSON.stringify(next));
  } catch {
    // ignore
  }
  return next;
}
