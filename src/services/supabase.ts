import { createClient, SupabaseClient } from '@supabase/supabase-js';
import { WatchHistoryItem, WatchlistItem } from '../types';

const STORAGE_URL_KEY = 'netflex_supabase_url';
const STORAGE_KEY_KEY = 'netflex_supabase_anon_key';

// Default project configuration fallback (clean default without stale hosts)
const DEFAULT_SUPABASE_URL = '';
const DEFAULT_SUPABASE_ANON_KEY = '';

let cachedClient: SupabaseClient | null = null;

export function getSupabaseConfig(): { url: string; anonKey: string } {
  const envUrl = (import.meta as any).env?.VITE_SUPABASE_URL || '';
  const envKey = (import.meta as any).env?.VITE_SUPABASE_ANON_KEY || '';

  const localUrl = localStorage.getItem(STORAGE_URL_KEY) || '';
  const localKey = localStorage.getItem(STORAGE_KEY_KEY) || '';

  return {
    url: localUrl || envUrl || DEFAULT_SUPABASE_URL,
    anonKey: localKey || envKey || DEFAULT_SUPABASE_ANON_KEY,
  };
}

export function saveSupabaseConfig(url: string, anonKey: string): void {
  localStorage.setItem(STORAGE_URL_KEY, url.trim());
  localStorage.setItem(STORAGE_KEY_KEY, anonKey.trim());
  cachedClient = null; // Reset client
}

export function isSupabaseConfigured(): boolean {
  const { url, anonKey } = getSupabaseConfig();
  return Boolean(url && anonKey && url.startsWith('http'));
}

export function getSupabase(): SupabaseClient | null {
  if (cachedClient) return cachedClient;

  const { url, anonKey } = getSupabaseConfig();
  if (url && anonKey && url.startsWith('http')) {
    try {
      cachedClient = createClient(url, anonKey, {
        auth: {
          persistSession: true,
          autoRefreshToken: true,
        },
      });
      return cachedClient;
    } catch (err) {
      console.warn('Failed to initialize Supabase client:', err);
      return null;
    }
  }
  return null;
}

// Watch data and account rows are not readable with the anon key.
// Sync goes through /api/user/sync, which checks a server session.
// These exports remain so older imports fail closed instead of querying PostgREST.
export async function cloudFetchWatchlist(_userId: string, _profileId: string): Promise<WatchlistItem[]> {
  return [];
}

export async function cloudSaveWatchlist(
  _userId: string,
  _profileId: string,
  _item: WatchlistItem,
  _action: 'add' | 'remove'
): Promise<void> {}

export async function cloudFetchWatchHistory(_userId: string, _profileId: string): Promise<WatchHistoryItem[]> {
  return [];
}

export async function cloudSaveWatchHistory(
  _userId: string,
  _profileId: string,
  _item: WatchHistoryItem
): Promise<void> {}

export async function cloudClearWatchHistory(_userId: string, _profileId: string): Promise<void> {}
