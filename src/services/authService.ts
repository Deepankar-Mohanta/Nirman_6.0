import { getApp, getApps, initializeApp } from 'firebase/app';
import {
  GoogleAuthProvider,
  createUserWithEmailAndPassword,
  getAuth,
  onIdTokenChanged,
  sendPasswordResetEmail,
  signInWithEmailAndPassword,
  signInWithPopup,
  signOut,
  updateProfile,
} from 'firebase/auth';
import type { User as FirebaseUser } from 'firebase/auth';
import type {
  AuthSession,
  AuthUser,
  OrganizationProfile,
  OrganizationType,
} from '../types/platform';

export interface LoginCredentials {
  email: string;
  password: string;
}

export interface RegisterCredentials {
  fullName: string;
  email: string;
  password: string;
}

export interface OrganizationRegisterPayload {
  organizationName: string;
  officialEmail: string;
  mobileNumber: string;
  password: string;
  confirmPassword: string;
  city: string;
  state: string;
  address: string;
  organizationType: OrganizationType;
  logoDataUrl: string;
  acceptedTerms: boolean;
}

export interface OrganizationAuthResponse extends AuthSession {
  organization: OrganizationProfile;
  message?: string;
  verificationPreviewCode?: string;
}

export interface AuthProviderAdapter {
  readonly providerName: 'demo' | 'firebase';
  loginWithEmail(credentials: LoginCredentials): Promise<AuthSession>;
  registerWithEmail(credentials: RegisterCredentials): Promise<AuthSession>;
  loginOrganization(credentials: LoginCredentials): Promise<OrganizationAuthResponse>;
  registerOrganization(payload: OrganizationRegisterPayload): Promise<OrganizationAuthResponse>;
  requestOrganizationPasswordReset(email: string): Promise<{
    ok: boolean;
    message: string;
    previewResetCode?: string;
  }>;
  resetOrganizationPassword(payload: {
    email: string;
    resetCode: string;
    newPassword: string;
    confirmPassword: string;
  }): Promise<{ ok: boolean; message: string }>;
  loginWithGoogle?: () => Promise<AuthSession>;
  restoreSession(): Promise<AuthSession | null>;
  logout(): Promise<void>;
  getCurrentSession(): AuthSession | null;
  updateProfileLocally?(user: AuthUser, organization?: OrganizationProfile): void;
}

// ---------------------------------------------------------------------------
// Firebase client (config .env.local / Vercel ke VITE_FIREBASE_* variables se)
// ---------------------------------------------------------------------------
const firebaseApp = getApps().length
  ? getApp()
  : initializeApp({
      apiKey: import.meta.env.VITE_FIREBASE_API_KEY,
      authDomain: import.meta.env.VITE_FIREBASE_AUTH_DOMAIN,
      projectId: import.meta.env.VITE_FIREBASE_PROJECT_ID,
      storageBucket: import.meta.env.VITE_FIREBASE_STORAGE_BUCKET,
      messagingSenderId: import.meta.env.VITE_FIREBASE_MESSAGING_SENDER_ID,
      appId: import.meta.env.VITE_FIREBASE_APP_ID,
    });
const auth = getAuth(firebaseApp);

/**
 * In-memory session only. token = Firebase ID token (platformService / deliveryService
 * isi ko "Authorization: Bearer ..." mein bhejte hain). Firebase token ~1 ghante mein
 * refresh karta hai, onIdTokenChanged se hum use yahan update rakhte hain.
 */
let activeSession: AuthSession | null = null;

onIdTokenChanged(auth, async (fbUser) => {
  if (!fbUser) return;
  if (activeSession) {
    try {
      activeSession = { ...activeSession, token: await fbUser.getIdToken() };
    } catch {
      /* ignore */
    }
  }
});

function friendlyFirebaseError(err: unknown): Error {
  const code = (err as { code?: string })?.code ?? '';
  const map: Record<string, string> = {
    'auth/email-already-in-use': 'This email is already registered. Please log in instead.',
    'auth/invalid-email': 'Please enter a valid email address.',
    'auth/weak-password': 'Password must be at least 6 characters.',
    'auth/invalid-credential': 'Incorrect email or password.',
    'auth/wrong-password': 'Incorrect email or password.',
    'auth/user-not-found': 'No account found with this email.',
    'auth/too-many-requests': 'Too many attempts. Please wait a bit and try again.',
    'auth/popup-closed-by-user': 'Google sign-in was cancelled.',
    'auth/cancelled-popup-request': 'Google sign-in was cancelled.',
    'auth/popup-blocked': 'Popup was blocked by the browser. Please allow popups and try again.',
    'auth/unauthorized-domain':
      'This domain is not authorized in Firebase. Add it in Firebase Console > Authentication > Settings > Authorized domains.',
    'auth/operation-not-allowed':
      'This sign-in method is not enabled. Enable it in Firebase Console > Authentication > Sign-in method.',
    'auth/network-request-failed': 'Network error. Please check your internet connection.',
  };
  if (map[code]) return new Error(map[code]);
  if (err instanceof Error) return err;
  return new Error('Authentication failed. Please try again.');
}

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

function pickName(fbUser: FirebaseUser, preferred?: string): string {
  const candidates = [preferred, fbUser.displayName, (fbUser.email ?? '').split('@')[0]];
  for (const c of candidates) {
    const v = (c ?? '').trim();
    if (v.length >= 2) return v;
  }
  return 'CASHA User';
}

function buildOrganization(
  user: AuthUser,
  p?: Partial<OrganizationRegisterPayload>
): OrganizationProfile {
  const city = p?.city ?? '';
  const state = p?.state ?? '';
  return {
    organizationId: user.id,
    userId: user.id,
    organizationName: user.organizationName ?? user.fullName,
    logoUrl: p?.logoDataUrl ?? user.photoUrl ?? '',
    officialEmail: user.email,
    mobileNumber: p?.mobileNumber ?? '',
    city,
    state,
    address: p?.address ?? '',
    location: [city, state].filter(Boolean).join(', '),
    organizationType: p?.organizationType ?? 'NGO',
    accountStatus: 'active',
    emailVerified: false,
    verificationBadgeStatus: user.isVerified ? 'approved' : 'not_requested',
  } as unknown as OrganizationProfile;
}

/** Firebase user ke token se backend par profile banata/laata hai (POST /api/auth/profile idempotent hai). */
async function buildSession(
  fbUser: FirebaseUser,
  extra?: {
    fullName?: string;
    role?: 'donor' | 'receiver' | 'organization';
    organizationName?: string;
    orgPayload?: Partial<OrganizationRegisterPayload>;
  }
): Promise<AuthSession> {
  const token = await fbUser.getIdToken();
  const res = await fetch('/api/auth/profile', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
    body: JSON.stringify({
      fullName: pickName(fbUser, extra?.fullName),
      ...(extra?.role ? { role: extra.role } : {}),
      ...(extra?.organizationName ? { organizationName: extra.organizationName } : {}),
    }),
  });
  const data = await parseJsonResponse<{ user: AuthUser }>(res);
  const session: AuthSession = {
    token,
    user: data.user,
    provider: 'firebase',
    ...(data.user.role === 'organization'
      ? { organization: buildOrganization(data.user, extra?.orgPayload) }
      : {}),
  };
  activeSession = session;
  return session;
}

export const firebaseAuthProvider: AuthProviderAdapter = {
  providerName: 'firebase',

  async loginWithEmail(credentials) {
    try {
      const cred = await signInWithEmailAndPassword(auth, credentials.email.trim(), credentials.password);
      return await buildSession(cred.user);
    } catch (err) {
      throw friendlyFirebaseError(err);
    }
  },

  async registerWithEmail(credentials) {
    try {
      const fullName = credentials.fullName.trim();
      const cred = await createUserWithEmailAndPassword(auth, credentials.email.trim(), credentials.password);
      if (fullName) await updateProfile(cred.user, { displayName: fullName }).catch(() => {});
      return await buildSession(cred.user, { fullName });
    } catch (err) {
      throw friendlyFirebaseError(err);
    }
  },

  async loginWithGoogle() {
    try {
      const cred = await signInWithPopup(auth, new GoogleAuthProvider());
      return await buildSession(cred.user);
    } catch (err) {
      throw friendlyFirebaseError(err);
    }
  },

  async loginOrganization(credentials) {
    try {
      const cred = await signInWithEmailAndPassword(auth, credentials.email.trim(), credentials.password);
      const session = await buildSession(cred.user);
      if (session.user.role !== 'organization') {
        await signOut(auth).catch(() => {});
        activeSession = null;
        throw new Error('This account is not an organization account. Please use the normal login.');
      }
      return { ...session, organization: session.organization ?? buildOrganization(session.user) };
    } catch (err) {
      throw friendlyFirebaseError(err);
    }
  },

  async registerOrganization(payload) {
    if (payload.password !== payload.confirmPassword) throw new Error('Passwords do not match.');
    if (!payload.acceptedTerms) throw new Error('Please accept the terms to continue.');
    try {
      const name = payload.organizationName.trim();
      const cred = await createUserWithEmailAndPassword(auth, payload.officialEmail.trim(), payload.password);
      await updateProfile(cred.user, { displayName: name }).catch(() => {});
      const session = await buildSession(cred.user, {
        fullName: name,
        role: 'organization',
        organizationName: name,
        orgPayload: payload,
      });
      return {
        ...session,
        organization: session.organization ?? buildOrganization(session.user, payload),
        message: 'Organization account created.',
      };
    } catch (err) {
      throw friendlyFirebaseError(err);
    }
  },

  async requestOrganizationPasswordReset(email) {
    try {
      await sendPasswordResetEmail(auth, email.trim());
      return { ok: true, message: 'Password reset link has been sent to your email.' };
    } catch (err) {
      throw friendlyFirebaseError(err);
    }
  },

  async resetOrganizationPassword() {
    throw new Error('Please use the password reset link sent to your email.');
  },

  async restoreSession() {
    try {
      await auth.authStateReady();
      const fbUser = auth.currentUser;
      if (!fbUser) {
        activeSession = null;
        return null;
      }
      return await buildSession(fbUser);
    } catch {
      activeSession = null;
      return null;
    }
  },

  async logout() {
    activeSession = null;
    await signOut(auth).catch(() => {});
  },

  getCurrentSession() {
    return activeSession;
  },

  updateProfileLocally(user: AuthUser, organization?: OrganizationProfile) {
    if (activeSession) {
      activeSession = {
        ...activeSession,
        user,
        ...(organization ? { organization } : {}),
      };
    }
  },
};

// Purane imports (demoAuthProvider) toot na jayein
export const demoAuthProvider = firebaseAuthProvider;
export const authService: AuthProviderAdapter = firebaseAuthProvider;