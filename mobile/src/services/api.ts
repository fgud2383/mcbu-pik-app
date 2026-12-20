import Constants from 'expo-constants';
import * as SecureStore from 'expo-secure-store';
import { clearSyncQueueItem, enqueueOfflineMutation, getSyncQueue, loadCache, saveCache } from './offlineCache';

export const API_BASE_URL =
  process.env.EXPO_PUBLIC_API_URL ||
  (Constants.expoConfig?.extra?.apiUrl as string) ||
  'https://mcbu-pik-api.vercel.app/api';

const ACCESS_KEY = 'mcbu_pik_access_token';
const REFRESH_KEY = 'mcbu_pik_refresh_token';

let activeTeamHeader: string | null = null;

export function setActiveTeamHeader(teamId: string | null) {
  activeTeamHeader = teamId;
}

export async function storeTokens(accessToken: string, refreshToken: string) {
  await SecureStore.setItemAsync(ACCESS_KEY, accessToken);
  await SecureStore.setItemAsync(REFRESH_KEY, refreshToken);
}

export async function clearTokens() {
  await SecureStore.deleteItemAsync(ACCESS_KEY);
  await SecureStore.deleteItemAsync(REFRESH_KEY);
}

export async function getAccessToken() {
  return SecureStore.getItemAsync(ACCESS_KEY);
}

async function tryRefreshToken(): Promise<string | null> {
  const refreshToken = await SecureStore.getItemAsync(REFRESH_KEY);
  if (!refreshToken) return null;

  try {
    const res = await fetch(`${API_BASE_URL}/auth/refresh`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ refreshToken }),
    });
    if (!res.ok) return null;
    const data = await res.json();
    await storeTokens(data.accessToken, data.refreshToken);
    return data.accessToken;
  } catch {
    return null;
  }
}

export async function apiRequest<T = any>(
  path: string,
  options: {
    method?: 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE';
    body?: unknown;
    cacheKey?: string;
    queueIfOffline?: boolean;
  } = {}
): Promise<T> {
  const method = options.method || 'GET';
  let token = await getAccessToken();

  const doFetch = async (bearer: string | null) => {
    const headers: Record<string, string> = { 'Content-Type': 'application/json' };
    if (bearer) headers.Authorization = `Bearer ${bearer}`;
    if (activeTeamHeader) headers['X-Team-Id'] = activeTeamHeader;

    return fetch(`${API_BASE_URL}${path}`, {
      method,
      headers,
      body: options.body !== undefined ? JSON.stringify(options.body) : undefined,
    });
  };

  try {
    let res = await doFetch(token);

    if (res.status === 401 && token) {
      const refreshed = await tryRefreshToken();
      if (refreshed) {
        res = await doFetch(refreshed);
      }
    }

    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      throw new Error(data.error || `Sunucu hatası (${res.status})`);
    }

    if (method === 'GET' && options.cacheKey) {
      await saveCache(options.cacheKey, data);
    }

    return data as T;
  } catch (err: any) {
    // Çevrimdışı okuma desteği (Envanter, Görevler, Dijital Kimlik, Notlar)
    if (method === 'GET' && options.cacheKey) {
      const cached = await loadCache<T>(options.cacheKey);
      if (cached) {
        return { ...(cached.data as any), _fromCache: true };
      }
    }

    // Çevrimdışı yazma kuyruğu (İnternet gelince senkronize olur)
    if (method !== 'GET' && options.queueIfOffline) {
      await enqueueOfflineMutation({ path, method, body: options.body });
      return { queuedOffline: true } as T;
    }

    throw err;
  }
}

export async function flushOfflineSyncQueue(): Promise<number> {
  const queue = await getSyncQueue();
  let synced = 0;
  for (const item of queue) {
    try {
      await apiRequest(item.path, { method: item.method, body: item.body });
      await clearSyncQueueItem(item.id);
      synced++;
    } catch {
      break; // Hâlâ çevrimdışı
    }
  }
  return synced;
}
