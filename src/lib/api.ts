import { auth } from './firebase';
import { supabase as primarySupabase } from '../supabaseClient';
import {
  fetchApprovedTechniciansFromSupabase,
  fetchCategoriesFromSupabase,
  isSupabaseClientConfigured,
  supabase,
  uploadImageToSupabaseStorage,
} from './supabase';

// In-memory session token storage (never stored in localStorage per security guidelines)
let inMemoryOtpSessionToken: string | null = null;

export function setOtpSessionToken(token: string | null) {
  inMemoryOtpSessionToken = token;
}

export function getOtpSessionToken(): string | null {
  return inMemoryOtpSessionToken;
}

function withTimeout<T>(promise: Promise<T>, ms: number, fallback: T): Promise<T> {
  return new Promise<T>((resolve) => {
    const timer = setTimeout(() => resolve(fallback), ms);
    promise
      .then((val) => {
        clearTimeout(timer);
        resolve(val);
      })
      .catch(() => {
        clearTimeout(timer);
        resolve(fallback);
      });
  });
}

function clearStoredSupabaseSessions() {
  try {
    if (typeof window === 'undefined' || !window.localStorage) return;
    const toRemove: string[] = [];
    for (let i = 0; i < window.localStorage.length; i++) {
      const key = window.localStorage.key(i);
      if (key && key.startsWith('sb-') && key.endsWith('-auth-token')) {
        toRemove.push(key);
      }
    }
    toRemove.forEach((k) => window.localStorage.removeItem(k));
  } catch {
    // Ignore storage cleanup errors
  }
}

function isJwtExpiredLocally(token: string): boolean {
  try {
    const parts = token.split('.');
    if (parts.length !== 3) return true;
    const base64 = parts[1].replace(/-/g, '+').replace(/_/g, '/');
    const padded = base64.padEnd(base64.length + ((4 - (base64.length % 4)) % 4), '=');
    const payload = JSON.parse(atob(padded));
    if (typeof payload?.exp !== 'number') return false;
    return payload.exp * 1000 <= Date.now() + 5000;
  } catch {
    return false;
  }
}

function readStoredSupabaseToken(): string | null {
  try {
    if (typeof window === 'undefined' || !window.localStorage) return null;
    for (let i = 0; i < window.localStorage.length; i++) {
      const key = window.localStorage.key(i);
      if (key && key.startsWith('sb-') && key.endsWith('-auth-token')) {
        const raw = window.localStorage.getItem(key);
        if (!raw) continue;
        const parsed = JSON.parse(raw);
        const token = parsed?.access_token || parsed?.currentSession?.access_token;
        if (typeof token === 'string' && token.length > 20 && !isJwtExpiredLocally(token)) {
          return token;
        }
      }
    }
  } catch {
    // Ignore storage read errors
  }
  return null;
}

async function getValidSupabaseToken(client: typeof primarySupabase | null): Promise<string | null> {
  if (!client) return null;

  const sessionResult = await withTimeout(
    client.auth.getSession(),
    4000,
    { data: { session: null }, error: null } as any
  );
  const session = sessionResult?.data?.session;
  if (!session?.access_token) {
    return readStoredSupabaseToken();
  }

  const nowSec = Math.floor(Date.now() / 1000);
  const expiresAt = session.expires_at ?? 0;
  if ((expiresAt > 0 && expiresAt - nowSec < 60) || isJwtExpiredLocally(session.access_token)) {
    const refreshedResult = await withTimeout(
      client.auth.refreshSession(),
      5000,
      { data: { session: null }, error: null } as any
    );
    const freshToken = refreshedResult?.data?.session?.access_token;
    if (freshToken && !isJwtExpiredLocally(freshToken)) {
      return freshToken;
    }
    if (isJwtExpiredLocally(session.access_token)) {
      return null;
    }
  }
  return session.access_token;
}

export async function getBearerToken(): Promise<string | null> {
  if (inMemoryOtpSessionToken) {
    return inMemoryOtpSessionToken;
  }
  const primaryToken = await getValidSupabaseToken(primarySupabase);
  if (primaryToken) {
    return primaryToken;
  }
  if (isSupabaseClientConfigured && supabase && supabase !== primarySupabase) {
    const secondaryToken = await getValidSupabaseToken(supabase);
    if (secondaryToken) {
      return secondaryToken;
    }
  }
  const currentUser = auth.currentUser;
  if (currentUser) {
    return await withTimeout(currentUser.getIdToken(), 4000, null);
  }
  return null;
}

export async function apiRequest<T>(
  path: string,
  options: RequestInit = {}
): Promise<T> {
  // Automatic Supabase direct query delegation when VITE_SUPABASE_URL & VITE_SUPABASE_ANON_KEY are configured
  if (isSupabaseClientConfigured && (!options.method || options.method === 'GET')) {
    if (path === '/api/service-categories') {
      const supaCategories = await fetchCategoriesFromSupabase();
      if (supaCategories) {
        return { categories: supaCategories } as unknown as T;
      }
    }
  }

  const performFetch = async (token: string | null) => {
    const headers: Record<string, string> = {
      'Content-Type': 'application/json',
      ...(options.headers as Record<string, string> | undefined),
    };
    if (token) {
      headers.Authorization = `Bearer ${token}`;
    }
    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), 12000);
    try {
      return await fetch(path, {
        ...options,
        headers,
        signal: options.signal || controller.signal,
      });
    } finally {
      clearTimeout(timeoutId);
    }
  };

  let token = await getBearerToken();
  let res: Response;
  try {
    res = await performFetch(token);
  } catch (err: any) {
    if (err?.name === 'AbortError') {
      throw new Error('Request timed out. Please check your connection and try again.');
    }
    throw err;
  }

  // Retry once with a refreshed Supabase token if the previous token was rejected as expired/invalid
  if (res.status === 401 && !inMemoryOtpSessionToken && token) {
    const refreshed = await withTimeout(
      primarySupabase.auth.refreshSession(),
      5000,
      { data: { session: null }, error: null } as any
    );
    const freshToken = refreshed?.data?.session?.access_token || null;
    if (freshToken && freshToken !== token) {
      token = freshToken;
      res = await performFetch(token);
    }
  }

  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    if (
      res.status === 401 &&
      !inMemoryOtpSessionToken &&
      (data?.code === 'SUPABASE_TOKEN_INVALID' || data?.code === 'SUPABASE_TOKEN_EXPIRED')
    ) {
      clearStoredSupabaseSessions();
      if (typeof window !== 'undefined') {
        window.dispatchEvent(
          new CustomEvent('fixonix:session-expired', { detail: data.error })
        );
      }
    }
    const err = new Error(data.error || `Request failed (${res.status})`) as Error & {
      status?: number;
      data?: any;
    };
    err.status = res.status;
    err.data = data;
    throw err;
  }
  return data as T;
}

/**
 * Uploads to Supabase Storage (`repair-media`) if configured, otherwise compresses into a lightweight Data URL (~30KB) for PostgreSQL storage.
 */
export async function compressImageFile(
  file: File,
  maxDimension = 420,
  folder: 'profiles' | 'bookings' = 'profiles'
): Promise<string> {
  if (isSupabaseClientConfigured) {
    const publicUrl = await uploadImageToSupabaseStorage(file, folder);
    if (publicUrl) return publicUrl;
  }

  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('Failed to read image file.'));
    reader.onload = () => {
      const img = new Image();
      img.onerror = () => reject(new Error('Invalid image format.'));
      img.onload = () => {
        const canvas = document.createElement('canvas');
        let { width, height } = img;
        if (width > height && width > maxDimension) {
          height = Math.round((height * maxDimension) / width);
          width = maxDimension;
        } else if (height >= width && height > maxDimension) {
          width = Math.round((width * maxDimension) / height);
          height = maxDimension;
        }
        canvas.width = width;
        canvas.height = height;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          reject(new Error('Could not initialize image compressor.'));
          return;
        }
        ctx.drawImage(img, 0, 0, width, height);
        resolve(canvas.toDataURL('image/jpeg', 0.76));
      };
      img.src = String(reader.result);
    };
    reader.readAsDataURL(file);
  });
}
