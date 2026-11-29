const TOKEN_KEY = 'netflex_session';
const LEGACY_PASSWORD_STORE = 'netflex_registered_users';

export function getSessionToken(): string | null {
  try {
    return localStorage.getItem(TOKEN_KEY) || null;
  } catch {
    return null;
  }
}

export function saveSessionToken(token: string | null): void {
  try {
    if (token) localStorage.setItem(TOKEN_KEY, token);
    else localStorage.removeItem(TOKEN_KEY);
  } catch {
    // ignore quota / private mode
  }
}

export function authHeaders(json = false): Record<string, string> {
  const headers: Record<string, string> = {};
  if (json) headers['Content-Type'] = 'application/json';
  const token = getSessionToken();
  if (token) headers.Authorization = `Bearer ${token}`;
  return headers;
}

/** Drop the old local password database. The client must not keep password hashes. */
export function purgeLegacySecrets(): void {
  try {
    localStorage.removeItem(LEGACY_PASSWORD_STORE);
  } catch {
    // ignore
  }
}
