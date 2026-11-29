import { auth } from './firebase';

/**
 * Backend (/api/...) ko call karne ka helper.
 * Har request mein fresh Firebase ID token apne aap lag jaata hai
 * (token 1 ghante mein expire hota hai, getIdToken() use auto-refresh kar deta hai).
 */
export async function api<T = any>(path: string, options: RequestInit = {}): Promise<T> {
  const token = await auth.currentUser?.getIdToken();
  const res = await fetch(path, {
    ...options,
    headers: {
      'Content-Type': 'application/json',
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
      ...(options.headers as Record<string, string> | undefined),
    },
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw Object.assign(new Error(data.error || 'Request failed.'), {
      status: res.status,
      code: data.code,
    });
  }
  return data as T;
}