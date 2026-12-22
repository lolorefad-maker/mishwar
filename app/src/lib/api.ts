import * as SecureStore from 'expo-secure-store';
import Constants from 'expo-constants';
import { Platform } from 'react-native';

/** API base URL: EXPO_PUBLIC_API_URL in production builds; in development, the dev machine on port 4700. */
function resolveBase(): string {
  const env = process.env.EXPO_PUBLIC_API_URL;
  if (env) return env.replace(/\/$/, '');
  if (Platform.OS === 'web') return `http://${typeof window !== 'undefined' ? window.location.hostname : 'localhost'}:4700`;
  const host = Constants.expoConfig?.hostUri?.split(':')[0];
  return `http://${host || 'localhost'}:4700`;
}
export const API_BASE = resolveBase();

// Tokens live in the iOS Keychain / Android Keystore (SecureStore). Web is for development preview only.
const store = {
  async get(k: string) {
    if (Platform.OS === 'web') return typeof localStorage !== 'undefined' ? localStorage.getItem(k) : null;
    return SecureStore.getItemAsync(k);
  },
  async set(k: string, v: string | null) {
    if (Platform.OS === 'web') { if (v == null) localStorage.removeItem(k); else localStorage.setItem(k, v); return; }
    if (v == null) await SecureStore.deleteItemAsync(k);
    else await SecureStore.setItemAsync(k, v, { keychainAccessible: SecureStore.WHEN_UNLOCKED_THIS_DEVICE_ONLY });
  },
};
export const prefs = store;

let accessToken: string | null = null;
let refreshing: Promise<boolean> | null = null;
let onSignedOut: (() => void) | null = null;
export const setSignedOutHandler = (fn: () => void) => { onSignedOut = fn; };

export async function saveSession(s: { accessToken: string; refreshToken: string }) {
  accessToken = s.accessToken;
  await store.set('mishwar.refresh', s.refreshToken);
}
export async function clearSession() {
  accessToken = null;
  await store.set('mishwar.refresh', null);
}
export const getRefreshToken = () => store.get('mishwar.refresh');

async function refresh(): Promise<boolean> {
  const rt = await store.get('mishwar.refresh');
  if (!rt) return false;
  try {
    const res = await fetch(`${API_BASE}/v1/auth/refresh`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ refreshToken: rt }) });
    if (!res.ok) { if (res.status === 401) await clearSession(); return false; } // a busy server must not sign anyone out
    const data = await res.json();
    await saveSession(data);
    return true;
  } catch { return false; }
}

export class ApiError extends Error {
  constructor(public status: number, message: string, public code?: string, public fields?: { path: string; message: string }[]) { super(message); }
}

type Opts = { method?: string; body?: unknown; form?: FormData; headers?: Record<string, string>; auth?: boolean };

export async function api<T = any>(path: string, opts: Opts = {}, retried = false): Promise<T> {
  const headers: Record<string, string> = { ...(opts.headers || {}) };
  if (accessToken && opts.auth !== false) headers.authorization = `Bearer ${accessToken}`;
  let body: any;
  if (opts.form) body = opts.form;
  else if (opts.body !== undefined) { headers['content-type'] = 'application/json'; body = JSON.stringify(opts.body); }
  let res: Response;
  try {
    res = await fetch(`${API_BASE}${path}`, { method: opts.method || (body ? 'POST' : 'GET'), headers, body });
  } catch {
    throw new ApiError(0, 'No connection. Check your internet and try again.', 'NETWORK');
  }
  if (res.status === 401 && !retried && opts.auth !== false && !path.startsWith('/v1/auth/')) {
    refreshing ??= refresh().finally(() => { refreshing = null; });
    if (await refreshing) return api<T>(path, opts, true);
    onSignedOut?.();
  }
  const text = await res.text();
  const data = text ? JSON.parse(text) : null;
  if (!res.ok) throw new ApiError(res.status, data?.error || 'Something went wrong', data?.code, data?.fields);
  return data as T;
}

/** Restore a session on app start using the stored refresh token. */
export async function restoreSession(): Promise<boolean> {
  // Shared with api(): two refreshes at once would look like a stolen token and end the session.
  refreshing ??= refresh().finally(() => { refreshing = null; });
  return refreshing;
}

/** Appends a picked image (native uri or web blob url) to FormData. */
export async function appendImage(form: FormData, field: string, uri: string, name = 'photo.jpg') {
  if (Platform.OS === 'web') {
    const blob = await (await fetch(uri)).blob();
    form.append(field, blob, name);
  } else {
    form.append(field, { uri, name, type: 'image/jpeg' } as any);
  }
}

export const newIdempotencyKey = () => `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 12)}`;
