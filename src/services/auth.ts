import { User, UserProfile } from '../types';
import { getSupabase } from './supabase';
import { authHeaders, getSessionToken, purgeLegacySecrets, saveSessionToken } from './session';

const AUTH_USER_KEY = 'netflex_current_user';
const DEMO_USER_ID = 'user_guest_demo';

export const AVATAR_PRESETS = [
  {
    id: 'avatar_red',
    name: 'Classic Red',
    url: 'https://images.unsplash.com/photo-1534528741775-53994a69daeb?w=150&h=150&fit=crop&crop=faces',
  },
  {
    id: 'avatar_blue',
    name: 'Deep Blue',
    url: 'https://images.unsplash.com/photo-1507003211169-0a1dd7228f2d?w=150&h=150&fit=crop&crop=faces',
  },
  {
    id: 'avatar_yellow',
    name: 'Vibrant Yellow',
    url: 'https://images.unsplash.com/photo-1494790108377-be9c29b29330?w=150&h=150&fit=crop&crop=faces',
  },
  {
    id: 'avatar_green',
    name: 'Fresh Green',
    url: 'https://images.unsplash.com/photo-1500648767791-00dcc994a43e?w=150&h=150&fit=crop&crop=faces',
  },
  {
    id: 'avatar_kids',
    name: 'Kids Zone',
    url: 'https://images.unsplash.com/photo-1543610892-0b1f7e6d8ac1?w=150&h=150&fit=crop&crop=faces',
  },
];

export interface AuthResult {
  success: boolean;
  user?: User;
  error?: string;
  code?: string;
  needConfig?: boolean;
}

function readStoredUser(): User | null {
  try {
    const raw = localStorage.getItem(AUTH_USER_KEY);
    return raw ? JSON.parse(raw) : null;
  } catch {
    return null;
  }
}

export function getCurrentUser(): User | null {
  const user = readStoredUser();
  if (!user) return null;
  if (user.id === DEMO_USER_ID) return user;
  if (!getSessionToken()) return null;
  return user;
}

export function getCurrentProfile(user?: User | null): UserProfile | null {
  const current = user || getCurrentUser();
  if (!current || !current.profiles || current.profiles.length === 0) return null;
  return current.profiles.find((profile) => profile.id === current.currentProfileId) || current.profiles[0];
}

export function saveCurrentUser(user: User | null): void {
  try {
    if (user) localStorage.setItem(AUTH_USER_KEY, JSON.stringify(user));
    else localStorage.removeItem(AUTH_USER_KEY);
  } catch {
    // ignore
  }
}

async function rememberSession(data: { token?: string; user?: User; watchlist?: unknown; history?: unknown }): Promise<User | null> {
  if (!data?.token || !data.user) return null;
  saveSessionToken(data.token);
  saveCurrentUser(data.user);
  purgeLegacySecrets();
  try {
    const { mergeRemoteLibrary } = await import('./api');
    await mergeRemoteLibrary(data.watchlist as never, data.history as never);
  } catch (err) {
    console.warn('[Auth] Library merge failed:', err);
  }
  return data.user;
}

async function postAuth(path: string, body: object): Promise<AuthResult> {
  let res: Response;
  try {
    res = await fetch(path, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
    });
  } catch {
    return { success: false, code: 'auth_failed', error: 'auth_failed' };
  }
  const data = await res.json().catch(() => ({}));
  if (!res.ok || !data?.success) {
    return { success: false, code: data?.code || 'auth_failed', error: data?.code || 'auth_failed' };
  }
  const user = await rememberSession(data);
  if (!user) return { success: false, code: 'auth_failed', error: 'auth_failed' };
  return { success: true, user };
}

export async function login(account: string, password: string): Promise<AuthResult> {
  return postAuth('/api/auth/login', {
    account: account.trim().toLowerCase(),
    password,
  });
}

export async function register(email: string, username: string, password: string): Promise<AuthResult> {
  const cleanEmail = email.trim().toLowerCase();
  const cleanUsername = username.trim();
  if (!cleanEmail || !cleanUsername || !password) {
    return { success: false, code: 'invalid_input', error: 'invalid_input' };
  }
  return postAuth('/api/auth/register', {
    email: cleanEmail,
    username: cleanUsername,
    password,
  });
}

export function quickDemoLogin(): User {
  saveSessionToken(null);
  const demoUser: User = {
    id: DEMO_USER_ID,
    email: 'guest@netflex.com',
    username: 'Netflix Member',
    currentProfileId: 'profile_1',
    profiles: [
      { id: 'profile_1', name: 'Primary', avatar: AVATAR_PRESETS[0].url },
      { id: 'profile_2', name: 'Friend', avatar: AVATAR_PRESETS[1].url },
      { id: 'profile_3', name: 'Living Room', avatar: AVATAR_PRESETS[2].url },
      { id: 'profile_4', name: 'Kids', avatar: AVATAR_PRESETS[4].url, isKids: true },
    ],
  };
  saveCurrentUser(demoUser);
  return demoUser;
}

export function switchProfile(profileId: string): User | null {
  const user = getCurrentUser();
  if (!user) return null;
  const target = user.profiles.find((profile) => profile.id === profileId);
  if (!target) return null;
  const next = { ...user, currentProfileId: profileId };
  saveCurrentUser(next);
  if (getSessionToken() && user.id !== DEMO_USER_ID) {
    fetch('/api/auth/profile', {
      method: 'POST',
      headers: authHeaders(true),
      body: JSON.stringify({ profileId }),
    }).catch(() => {});
  }
  return next;
}

const DEFAULT_GOOGLE_CLIENT_ID = '56485990452-plmi4glnroekvn57tkqd7anvv1prbqcn.apps.googleusercontent.com';
const GOOGLE_CLIENT_ID_KEY = 'netflex_google_client_id';

export function getGoogleClientId(): string {
  const envId = (import.meta as any).env?.VITE_GOOGLE_CLIENT_ID || '';
  const localId = localStorage.getItem(GOOGLE_CLIENT_ID_KEY) || '';
  return localId || envId || DEFAULT_GOOGLE_CLIENT_ID;
}

export function saveGoogleClientId(clientId: string): void {
  localStorage.setItem(GOOGLE_CLIENT_ID_KEY, clientId.trim());
}

export async function completeGoogleAccessToken(accessToken: string, clientId?: string): Promise<AuthResult> {
  if (!accessToken) return { success: false, code: 'google_failed', error: 'google_failed' };
  return postAuth('/api/auth/google', {
    accessToken,
    clientId: clientId || getGoogleClientId(),
  });
}

export async function completeSupabaseAccessToken(accessToken: string): Promise<AuthResult> {
  if (!accessToken) return { success: false, code: 'supabase_failed', error: 'supabase_failed' };
  return postAuth('/api/auth/supabase', { accessToken });
}

export async function signInWithGoogle(lang: string = 'zh'): Promise<AuthResult> {
  const googleClientId = getGoogleClientId();
  if (!googleClientId) {
    return {
      success: false,
      needConfig: true,
      code: 'google_config',
      error: lang === 'zh' ? '需要先配置 Google Client ID' : 'Google Client ID configuration is required.',
    };
  }

  return new Promise((resolve) => {
    const handleSdkLoaded = () => {
      const google = (window as any).google;
      if (!google?.accounts?.oauth2) {
        resolve({
          success: false,
          error: lang === 'zh' ? 'Google SDK 初始化失败' : 'Failed to initialize Google SDK',
        });
        return;
      }

      try {
        const client = google.accounts.oauth2.initTokenClient({
          client_id: googleClientId,
          scope: 'https://www.googleapis.com/auth/userinfo.profile https://www.googleapis.com/auth/userinfo.email',
          callback: async (tokenResponse: any) => {
            if (tokenResponse?.error) {
              resolve({
                success: false,
                error: tokenResponse.error_description || tokenResponse.error,
              });
              return;
            }
            if (!tokenResponse?.access_token) {
              resolve({
                success: false,
                code: 'google_failed',
                error: lang === 'zh' ? '授权未返回令牌' : 'No token received',
              });
              return;
            }
            const result = await completeGoogleAccessToken(tokenResponse.access_token, googleClientId);
            if (result.success && result.user) {
              resolve({ success: true, user: result.user });
            } else {
              resolve({
                success: false,
                code: result.code || 'google_failed',
                error: result.code || (lang === 'zh' ? '获取 Google 个人信息失败' : 'Failed to get Google profile'),
              });
            }
          },
          error_callback: (err: any) => {
            resolve({
              success: false,
              error: err?.message || (lang === 'zh' ? 'Google 登录窗口已关闭' : 'Google login popup closed'),
            });
          },
        });
        client.requestAccessToken({ prompt: 'consent' });
      } catch {
        const redirectUrl = `https://accounts.google.com/o/oauth2/v2/auth?client_id=${encodeURIComponent(
          googleClientId
        )}&redirect_uri=${encodeURIComponent(
          window.location.origin
        )}&response_type=token&scope=${encodeURIComponent(
          'https://www.googleapis.com/auth/userinfo.profile https://www.googleapis.com/auth/userinfo.email'
        )}&hl=${lang === 'zh' ? 'zh-CN' : 'en'}`;
        window.location.href = redirectUrl;
      }
    };

    if ((window as any).google?.accounts?.oauth2) {
      handleSdkLoaded();
    } else {
      const existing = document.querySelector('script[src*="accounts.google.com/gsi/client"]');
      if (existing) {
        existing.addEventListener('load', handleSdkLoaded);
      } else {
        const script = document.createElement('script');
        const hl = lang === 'zh' ? 'zh-CN' : 'en';
        script.src = `https://accounts.google.com/gsi/client?hl=${hl}`;
        script.async = true;
        script.defer = true;
        script.onload = handleSdkLoaded;
        script.onerror = () =>
          resolve({
            success: false,
            error: lang === 'zh' ? '加载 Google 认证服务失败，请检查网络' : 'Failed to load Google SDK',
          });
        document.head.appendChild(script);
      }
    }
  });
}

export function logout(): void {
  saveSessionToken(null);
  saveCurrentUser(null);
  const supabase = getSupabase();
  if (supabase) {
    supabase.auth.signOut().catch(() => {});
  }
}
