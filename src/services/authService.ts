import {
  GoogleAuthProvider,
  createUserWithEmailAndPassword,
  onIdTokenChanged,
  signInWithEmailAndPassword,
  signInWithPopup,
  signOut,
} from 'firebase/auth';
import { auth } from '../firebase';
import type { AuthSession, AuthUser, UserRole } from '../types/platform';

export interface LoginCredentials {
  email: string;
  password: string;
}

export interface RegisterCredentials {
  fullName: string;
  email: string;
  password: string;
  role?: UserRole;
}

export interface AuthProviderAdapter {
  readonly providerName: 'demo' | 'firebase';
  loginWithEmail(credentials: LoginCredentials): Promise<AuthSession>;
  registerWithEmail(credentials: RegisterCredentials): Promise<AuthSession>;
  loginWithGoogle?: () => Promise<AuthSession>;
  logout(): Promise<void>;
  getCurrentSession(): AuthSession | null;
  switchDemoRole?(role: UserRole): Promise<AuthSession>;
  updateProfileLocally?(user: AuthUser): void;
}

/**
 * In-memory session state only.
 * Passwords and auth tokens are never persisted to localStorage or sessionStorage.
 */
let activeSession: AuthSession | null = null;

async function parseJsonResponse<T>(res: Response): Promise<T> {
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    const message =
      typeof data?.error === 'string' && data.error.length > 0
        ? data.error
        : 'Authentication request failed.';
    throw new Error(message);
  }
  return data as T;
}

/**
 * Firebase ke error codes ko simple message mein badalta hai.
 */
function friendlyFirebaseError(err: unknown): Error {
  const code =
    typeof err === 'object' && err !== null && 'code' in err
      ? String((err as { code: unknown }).code)
      : '';

  switch (code) {
    case 'auth/email-already-in-use':
      return new Error('This email is already registered. Please log in instead.');
    case 'auth/invalid-email':
      return new Error('Please enter a valid email address.');
    case 'auth/weak-password':
      return new Error('Password must be at least 6 characters long.');
    case 'auth/invalid-credential':
    case 'auth/wrong-password':
    case 'auth/user-not-found':
      return new Error('Incorrect email or password.');
    case 'auth/too-many-requests':
      return new Error('Too many attempts. Please wait a few minutes and try again.');
    case 'auth/network-request-failed':
      return new Error('Network error. Please check your internet connection.');
    case 'auth/popup-closed-by-user':
    case 'auth/cancelled-popup-request':
      return new Error('Google sign-in was cancelled.');
    case 'auth/popup-blocked':
      return new Error('Your browser blocked the Google sign-in popup. Please allow popups.');
    case 'auth/operation-not-allowed':
      return new Error('This sign-in method is not enabled in Firebase Console yet.');
    default:
      return err instanceof Error ? err : new Error('Authentication request failed.');
  }
}

// ---------------------------------------------------------------------------
// Firebase Auth provider (production / real login)
// ---------------------------------------------------------------------------

/**
 * Firebase login ke baad backend se profile (role, verified, etc.) lata hai.
 * Backend ka POST /api/auth/profile naya profile banata hai, ya agar profile
 * pehle se hai to wahi wapas deta hai (isliye login ke liye bhi yahi chalta hai).
 */
async function buildSessionFromFirebase(
  fullName?: string,
  role?: UserRole
): Promise<AuthSession> {
  const fbUser = auth.currentUser;
  if (!fbUser) {
    throw new Error('Authentication request failed.');
  }

  const token = await fbUser.getIdToken();
  const fallbackName =
    fullName ?? fbUser.displayName ?? fbUser.email?.split('@')[0] ?? 'User';

  const res = await fetch('/api/auth/profile', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${token}`,
    },
    body: JSON.stringify({ fullName: fallbackName, role }),
  });

  let data: { user: AuthUser };
  try {
    data = await parseJsonResponse<{ user: AuthUser }>(res);
  } catch (err) {
    // Profile nahi ban paya to Firebase session bhi band kar do, taaki half-login na rahe
    await signOut(auth).catch(() => {});
    throw err;
  }

  activeSession = { token, user: data.user, provider: 'firebase' };
  return activeSession;
}

// Firebase ID token har ~1 ghante mein badalta hai, isliye session mein refresh rakho.
onIdTokenChanged(auth, async (fbUser) => {
  if (fbUser && activeSession) {
    activeSession = { ...activeSession, token: await fbUser.getIdToken() };
  }
});

export const firebaseAuthProvider: AuthProviderAdapter = {
  providerName: 'firebase',

  async registerWithEmail(credentials) {
    try {
      await createUserWithEmailAndPassword(auth, credentials.email.trim(), credentials.password);
    } catch (err) {
      throw friendlyFirebaseError(err);
    }
    return buildSessionFromFirebase(credentials.fullName.trim(), credentials.role);
  },

  async loginWithEmail(credentials) {
    try {
      await signInWithEmailAndPassword(auth, credentials.email.trim(), credentials.password);
    } catch (err) {
      throw friendlyFirebaseError(err);
    }
    return buildSessionFromFirebase();
  },

  async loginWithGoogle() {
    try {
      await signInWithPopup(auth, new GoogleAuthProvider());
    } catch (err) {
      throw friendlyFirebaseError(err);
    }
    return buildSessionFromFirebase();
  },

  async logout() {
    activeSession = null;
    await signOut(auth).catch(() => {});
  },

  getCurrentSession() {
    return activeSession;
  },

  updateProfileLocally(user: AuthUser) {
    if (activeSession) {
      activeSession = {
        ...activeSession,
        user,
      };
    }
  },
};

// ---------------------------------------------------------------------------
// Demo provider (sirf purane in-memory prototype server ke saath chalta hai)
// Firebase backend mein /api/demo-auth/* routes nahi hain, isliye ise use mat karo.
// ---------------------------------------------------------------------------

export const demoAuthProvider: AuthProviderAdapter = {
  providerName: 'demo',

  async loginWithEmail(credentials) {
    const res = await fetch('/api/demo-auth/login', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        email: credentials.email.trim(),
        password: credentials.password,
      }),
    });
    const session = await parseJsonResponse<AuthSession>(res);
    activeSession = session;
    return session;
  },

  async registerWithEmail(credentials) {
    const res = await fetch('/api/demo-auth/register', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        fullName: credentials.fullName.trim(),
        email: credentials.email.trim(),
        password: credentials.password,
        role: credentials.role ?? 'donor',
      }),
    });
    const session = await parseJsonResponse<AuthSession>(res);
    activeSession = session;
    return session;
  },

  async logout() {
    const token = activeSession?.token;
    activeSession = null;
    if (token) {
      await fetch('/api/demo-auth/logout', {
        method: 'POST',
        headers: { Authorization: `Bearer ${token}` },
      }).catch(() => {});
    }
  },

  getCurrentSession() {
    return activeSession;
  },

  async switchDemoRole(role: UserRole) {
    if (!activeSession) {
      throw new Error('No active session.');
    }
    const res = await fetch('/api/demo-auth/role', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${activeSession.token}`,
      },
      body: JSON.stringify({ role }),
    });
    const session = await parseJsonResponse<AuthSession>(res);
    activeSession = session;
    return session;
  },

  updateProfileLocally(user: AuthUser) {
    if (activeSession) {
      activeSession = {
        ...activeSession,
        user,
      };
    }
  },
};

// ---------------------------------------------------------------------------
// Active provider: ab Firebase use ho raha hai
// ---------------------------------------------------------------------------
export const authService: AuthProviderAdapter = firebaseAuthProvider;