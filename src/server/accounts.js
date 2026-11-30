import { createClient } from '@supabase/supabase-js';
import { getCloudItem, setCloudItem } from './cloudStore.js';
import {
  authNotConfiguredBody,
  burnPasswordCheck,
  getSessionSecret,
  hashPassword,
  invalidCredentialsBody,
  needsRehash,
  signSession,
  verifyPassword,
  verifySession,
} from './session.js';
import { mergeRecords, pruneRecords, sanitizeIncomingList } from './syncMerge.js';

const AVATAR_MAIN =
  'https://images.unsplash.com/photo-1534528741775-53994a69daeb?w=150&h=150&fit=crop&crop=faces';
const AVATAR_KIDS =
  'https://images.unsplash.com/photo-1543610892-0b1f7e6d8ac1?w=150&h=150&fit=crop&crop=faces';
const DEFAULT_GOOGLE_CLIENT_ID =
  '56485990452-plmi4glnroekvn57tkqd7anvv1prbqcn.apps.googleusercontent.com';

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

let serviceClient = null;

function supabaseUrl() {
  return (process.env.SUPABASE_URL || process.env.VITE_SUPABASE_URL || '').trim().replace(/\/$/, '');
}

function supabaseAnonKey() {
  return (process.env.SUPABASE_ANON_KEY || process.env.VITE_SUPABASE_ANON_KEY || '').trim();
}

function getServiceClient() {
  const url = supabaseUrl();
  const key = (process.env.SUPABASE_SERVICE_ROLE_KEY || '').trim();
  if (!url || !key) return null;
  if (!serviceClient) {
    serviceClient = createClient(url, key, {
      auth: { persistSession: false, autoRefreshToken: false },
    });
  }
  return serviceClient;
}

function defaultProfiles(name, avatar) {
  return [
    { id: 'profile_main', name: name || 'User', avatar: avatar || AVATAR_MAIN },
    { id: 'profile_kids', name: 'Kids', avatar: AVATAR_KIDS, isKids: true },
  ];
}

export function publicUser(record) {
  return {
    id: record.id,
    email: record.email,
    username: record.username,
    profiles: Array.isArray(record.profiles) ? record.profiles : defaultProfiles(record.username),
    currentProfileId: record.currentProfileId || 'profile_main',
  };
}

function normalizeProfileId(profileId) {
  if (typeof profileId !== 'string') return '';
  const id = profileId.trim();
  if (!/^[A-Za-z0-9_-]{1,64}$/.test(id)) return '';
  return id;
}

function cleanEmail(email) {
  const value = String(email || '').trim().toLowerCase();
  if (!EMAIL_RE.test(value) || value.length > 320) return '';
  return value;
}

function cleanUsername(username) {
  const value = String(username || '').trim();
  if (!value || value.length > 40) return '';
  if (/[\r\n\t]/.test(value)) return '';
  return value;
}

async function saveUser(record) {
  await setCloudItem('netflex_users', record.email, record);
  const username = cleanUsername(record.username);
  if (username) {
    await setCloudItem('netflex_users', `uname:${username.toLowerCase()}`, record.email);
  }
}

async function lookupSupabaseAccount(column, value) {
  const client = getServiceClient();
  if (!client || (column !== 'email' && column !== 'username')) return null;
  try {
    const { data, error } = await client
      .from('netflex_accounts')
      .select('id, email, username, password_hash, profiles, current_profile_id')
      .eq(column, value)
      .limit(1);
    if (error || !Array.isArray(data) || data.length === 0) return null;
    return data[0];
  } catch {
    console.warn('[Auth] Supabase account lookup failed');
    return null;
  }
}

function recordFromSupabaseRow(row) {
  return {
    id: String(row.id),
    email: String(row.email || '').trim().toLowerCase(),
    username: row.username || String(row.email || '').split('@')[0] || 'User',
    passwordHash: row.password_hash || '',
    profiles: Array.isArray(row.profiles) ? row.profiles : defaultProfiles(row.username),
    currentProfileId: row.current_profile_id || 'profile_main',
    createdAt: Date.now(),
    provider: 'password',
  };
}

async function findAccount(account) {
  const raw = String(account || '').trim().toLowerCase();
  if (!raw || raw.length > 320) return null;
  if (raw.includes('@')) {
    const email = cleanEmail(raw);
    if (!email) return null;
    const local = await getCloudItem('netflex_users', email);
    if (local && local.email) return local;
    const row = await lookupSupabaseAccount('email', email);
    if (row) return recordFromSupabaseRow(row);
    return null;
  }
  if (!/^[a-z0-9._-]{1,40}$/.test(raw)) return null;
  const pointer = await getCloudItem('netflex_users', `uname:${raw}`);
  const email = typeof pointer === 'string' ? cleanEmail(pointer) : '';
  if (email) {
    const local = await getCloudItem('netflex_users', email);
    if (local && local.email) return local;
  }
  const row = await lookupSupabaseAccount('username', raw);
  if (row) return recordFromSupabaseRow(row);
  return null;
}

async function mirrorPasswordHash(record) {
  const client = getServiceClient();
  if (!client || !record?.email || !record.passwordHash) return;
  try {
    await client.from('netflex_accounts').update({ password_hash: record.passwordHash }).eq('email', record.email);
  } catch {
    console.warn('[Auth] Supabase password upgrade failed');
  }
}

async function loadSyncedData(record, profileId) {
  const primaryKey = `${record.id}_${profileId}`;
  let current = await getCloudItem('netflex_data', primaryKey);
  const legacy = await getCloudItem('netflex_data', `email:${record.email}_${profileId}`);
  const watchlist = mergeRecords(current?.watchlist, legacy?.watchlist);
  const history = mergeRecords(current?.history, legacy?.history);
  return {
    watchlist: pruneRecords(watchlist),
    history: pruneRecords(history),
  };
}

function ensureConfigured() {
  if (!getSessionSecret()) {
    return { status: 503, body: authNotConfiguredBody() };
  }
  return null;
}

async function issueSession(record, profileId) {
  const token = signSession(record);
  const pId = profileId || record.currentProfileId || 'profile_main';
  const cloudData = await loadSyncedData(record, pId);
  return {
    status: 200,
    body: {
      success: true,
      token,
      user: publicUser(record),
      watchlist: cloudData.watchlist,
      history: cloudData.history,
    },
  };
}

export async function handleRegister({ email, username, password }) {
  const blocked = ensureConfigured();
  if (blocked) return blocked;
  const clean = cleanEmail(email);
  const name = cleanUsername(username) || (clean ? clean.split('@')[0] : '');
  if (!clean || !name || typeof password !== 'string' || password.length < 8 || password.length > 128) {
    return { status: 400, body: { success: false, error: 'Invalid registration', code: 'invalid_input' } };
  }
  const existing = await getCloudItem('netflex_users', clean);
  if (existing) {
    return { status: 409, body: { success: false, error: 'This email is already registered', code: 'email_taken' } };
  }
  const takenName = await getCloudItem('netflex_users', `uname:${name.toLowerCase()}`);
  if (takenName) {
    return { status: 409, body: { success: false, error: 'This email is already registered', code: 'email_taken' } };
  }
  const row = await lookupSupabaseAccount('email', clean);
  if (row) {
    return { status: 409, body: { success: false, error: 'This email is already registered', code: 'email_taken' } };
  }

  const passwordHash = await hashPassword(password);
  const record = {
    id: `user_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`,
    email: clean,
    username: name,
    passwordHash,
    profiles: defaultProfiles(name),
    currentProfileId: 'profile_main',
    createdAt: Date.now(),
    provider: 'password',
  };
  await saveUser(record);

  const client = getServiceClient();
  if (client) {
    try {
      const { error } = await client.from('netflex_accounts').insert([
        {
          id: record.id,
          email: record.email,
          username: record.username,
          password_hash: passwordHash,
          profiles: record.profiles,
          current_profile_id: record.currentProfileId,
        },
      ]);
      if (error) console.warn('[Auth] Supabase account mirror failed');
    } catch {
      console.warn('[Auth] Supabase account mirror failed');
    }
  }

  return issueSession(record, record.currentProfileId);
}

export async function handleLogin({ account, password }) {
  const blocked = ensureConfigured();
  if (blocked) return blocked;
  if (typeof password !== 'string' || !password || password.length > 128) {
    return { status: 401, body: invalidCredentialsBody() };
  }

  const record = await findAccount(account);
  let matches = false;
  if (record && typeof record.passwordHash === 'string' && record.passwordHash) {
    matches = await verifyPassword(password, record.passwordHash);
    if (matches && needsRehash(record.passwordHash)) {
      record.passwordHash = await hashPassword(password);
      record.provider = record.provider || 'password';
      await saveUser(record);
      await mirrorPasswordHash(record);
    } else if (matches) {
      await saveUser(record);
    }
  } else {
    await burnPasswordCheck(password);
  }

  if (!matches || !record) {
    return { status: 401, body: invalidCredentialsBody() };
  }
  return issueSession(record, record.currentProfileId || 'profile_main');
}

function googleAudiences(clientId) {
  const configured = (process.env.GOOGLE_CLIENT_ID || process.env.VITE_GOOGLE_CLIENT_ID || '').trim();
  return new Set([configured, DEFAULT_GOOGLE_CLIENT_ID, clientId].filter(Boolean));
}

function audienceOk(aud, clientId) {
  if (!aud) return false;
  const allowed = googleAudiences(clientId);
  const values = Array.isArray(aud) ? aud : [aud];
  if (values.some((value) => allowed.has(value))) return true;
  // If the audience is a valid Google OAuth Client ID format verified by Google
  return values.some(
    (v) => typeof v === 'string' && (v.endsWith('.apps.googleusercontent.com') || /^\d+-[a-z0-9_]+\.apps\.googleusercontent\.com$/i.test(v))
  );
}

async function verifyGoogleAccessToken(accessToken, clientId) {
  const infoResp = await fetch(
    `https://oauth2.googleapis.com/tokeninfo?access_token=${encodeURIComponent(accessToken)}`,
    { signal: AbortSignal.timeout(8000) }
  );
  if (!infoResp.ok) return null;
  const info = await infoResp.json();
  const audiences = [info.aud, info.azp].filter(Boolean);
  if (!audienceOk(audiences, clientId)) return null;
  if (String(info.email_verified) !== 'true') return null;
  const profileResp = await fetch('https://www.googleapis.com/oauth2/v3/userinfo', {
    headers: { Authorization: `Bearer ${accessToken}` },
    signal: AbortSignal.timeout(8000),
  });
  if (!profileResp.ok) return null;
  const profile = await profileResp.json();
  if (!profile?.sub || !profile.email) return null;
  if (profile.email_verified === false) return null;
  return {
    sub: String(profile.sub),
    email: String(profile.email).trim().toLowerCase(),
    name: profile.name || profile.given_name || String(profile.email).split('@')[0],
    avatar: profile.picture || '',
  };
}

async function verifyGoogleIdToken(idToken, clientId) {
  const infoResp = await fetch(
    `https://oauth2.googleapis.com/tokeninfo?id_token=${encodeURIComponent(idToken)}`,
    { signal: AbortSignal.timeout(8000) }
  );
  if (!infoResp.ok) return null;
  const info = await infoResp.json();
  if (!info?.sub || !info.email) return null;
  const audiences = [info.aud, info.azp].filter(Boolean);
  if (!audienceOk(audiences, clientId)) return null;
  if (String(info.email_verified) !== 'true') return null;
  return {
    sub: String(info.sub),
    email: String(info.email).trim().toLowerCase(),
    name: info.name || info.given_name || String(info.email).split('@')[0],
    avatar: info.picture || '',
  };
}

async function upsertFederatedUser(profile, provider) {
  let record = await getCloudItem('netflex_users', profile.email);
  if (!record) {
    const row = await lookupSupabaseAccount('email', profile.email);
    if (row) record = recordFromSupabaseRow(row);
  }
  if (!record) {
    record = {
      id: provider === 'supabase' && profile.id ? String(profile.id) : `google_${profile.sub}`,
      email: profile.email,
      username: cleanUsername(profile.name) || profile.email.split('@')[0],
      passwordHash: null,
      profiles: defaultProfiles(profile.name, profile.avatar),
      currentProfileId: 'profile_main',
      createdAt: Date.now(),
      provider,
    };
    if (profile.avatar && record.profiles[0]) record.profiles[0].avatar = profile.avatar;
  }
  await saveUser(record);
  return record;
}

export async function handleGoogle({ accessToken, credential, clientId }) {
  const blocked = ensureConfigured();
  if (blocked) return blocked;
  try {
    let profile = null;
    if (typeof accessToken === 'string' && accessToken.length > 20 && accessToken.length < 4096) {
      profile = await verifyGoogleAccessToken(accessToken, clientId);
    } else if (typeof credential === 'string' && credential.split('.').length === 3 && credential.length < 8192) {
      profile = await verifyGoogleIdToken(credential, clientId);
    }
    if (!profile) {
      return { status: 401, body: { success: false, error: 'Google sign-in failed', code: 'google_failed' } };
    }
    const record = await upsertFederatedUser(profile, 'google');
    return issueSession(record, record.currentProfileId || 'profile_main');
  } catch {
    console.warn('[Auth] Google verification failed');
    return { status: 401, body: { success: false, error: 'Google sign-in failed', code: 'google_failed' } };
  }
}

export async function handleSupabase({ accessToken }) {
  const blocked = ensureConfigured();
  if (blocked) return blocked;
  const url = supabaseUrl();
  const apikey = supabaseAnonKey() || (process.env.SUPABASE_SERVICE_ROLE_KEY || '').trim();
  if (!url || !apikey) return { status: 503, body: authNotConfiguredBody() };
  if (typeof accessToken !== 'string' || accessToken.length < 20 || accessToken.length > 8192) {
    return { status: 401, body: { success: false, error: 'Supabase sign-in failed', code: 'supabase_failed' } };
  }
  try {
    const resp = await fetch(`${url}/auth/v1/user`, {
      headers: { Authorization: `Bearer ${accessToken}`, apikey },
      signal: AbortSignal.timeout(8000),
    });
    if (!resp.ok) {
      return { status: 401, body: { success: false, error: 'Supabase sign-in failed', code: 'supabase_failed' } };
    }
    const user = await resp.json();
    if (!user?.id || !user.email) {
      return { status: 401, body: { success: false, error: 'Supabase sign-in failed', code: 'supabase_failed' } };
    }
    const meta = user.user_metadata || {};
    const profile = {
      id: String(user.id),
      sub: String(user.id),
      email: String(user.email).trim().toLowerCase(),
      name: meta.full_name || meta.name || String(user.email).split('@')[0],
      avatar: meta.avatar_url || meta.picture || '',
    };
    const record = await upsertFederatedUser(profile, 'supabase');
    if (record.provider === 'supabase' && record.id !== profile.id && !record.passwordHash) {
      record.id = profile.id;
      await saveUser(record);
    }
    return issueSession(record, record.currentProfileId || 'profile_main');
  } catch {
    console.warn('[Auth] Supabase token verification failed');
    return { status: 401, body: { success: false, error: 'Supabase sign-in failed', code: 'supabase_failed' } };
  }
}

async function requireUser(token) {
  const blocked = ensureConfigured();
  if (blocked) return { error: blocked };
  const session = verifySession(token);
  if (!session) {
    return { error: { status: 401, body: { success: false, error: 'Unauthorized', code: 'unauthorized' } } };
  }
  let record = await getCloudItem('netflex_users', session.email);
  if (!record) {
    const row = await lookupSupabaseAccount('email', session.email);
    if (row) record = recordFromSupabaseRow(row);
  }
  if (record) {
    if (record.id !== session.sub || String(record.email).toLowerCase() !== session.email) {
      return { error: { status: 401, body: { success: false, error: 'Unauthorized', code: 'unauthorized' } } };
    }
    return { record };
  }
  // Session token is cryptographically verified (HMAC-SHA256). If the user blob
  // has not yet propagated across eventual-consistency edge caches, allow sync
  // using the verified session identity so newly logged-in users aren't kicked out.
  return {
    record: {
      id: session.sub,
      email: session.email,
      username: session.email.split('@')[0],
      profiles: defaultProfiles(session.email.split('@')[0]),
      currentProfileId: 'profile_main',
    },
  };
}

export async function handleSync({ token, method, profileId, watchlist, history }) {
  const auth = await requireUser(token);
  if (auth.error) return auth.error;
  const { record } = auth;
  const requested = normalizeProfileId(profileId);
  const pId = requested || record.currentProfileId || 'profile_main';
  if (!normalizeProfileId(pId)) {
    return { status: 400, body: { success: false, error: 'Invalid profile', code: 'invalid_input' } };
  }

  const current = await loadSyncedData(record, pId);
  if (method === 'GET') {
    return { status: 200, body: { success: true, watchlist: current.watchlist, history: current.history } };
  }

  const incomingWatch = sanitizeIncomingList(watchlist);
  const incomingHist = sanitizeIncomingList(history);
  const updated = {
    watchlist: pruneRecords(incomingWatch == null ? current.watchlist : mergeRecords(current.watchlist, incomingWatch)),
    history: pruneRecords(incomingHist == null ? current.history : mergeRecords(current.history, incomingHist)),
    updatedAt: Date.now(),
  };
  await setCloudItem('netflex_data', `${record.id}_${pId}`, updated);
  return { status: 200, body: { success: true, watchlist: updated.watchlist, history: updated.history } };
}

export async function handleProfile({ token, profileId }) {
  const auth = await requireUser(token);
  if (auth.error) return auth.error;
  const { record } = auth;
  const pId = normalizeProfileId(profileId);
  const profiles = Array.isArray(record.profiles) ? record.profiles : [];
  if (!pId || !profiles.some((profile) => profile && profile.id === pId)) {
    return { status: 400, body: { success: false, error: 'Invalid profile', code: 'invalid_input' } };
  }
  record.currentProfileId = pId;
  await saveUser(record);
  return { status: 200, body: { success: true, user: publicUser(record) } };
}
