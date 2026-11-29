import {
  createUserWithEmailAndPassword,
  signInWithEmailAndPassword,
  signInWithPopup,
  GoogleAuthProvider,
  signOut,
} from 'firebase/auth';
import { auth } from './firebase';
import { api } from './api';

export async function registerWithEmail(fullName: string, email: string, password: string, role = 'donor') {
  await createUserWithEmailAndPassword(auth, email, password);
  const { user } = await api('/api/auth/profile', {
    method: 'POST',
    body: JSON.stringify({ fullName, role }),
  });
  return user;
}

export async function loginWithEmail(email: string, password: string) {
  await signInWithEmailAndPassword(auth, email, password);
  const { user } = await api('/api/auth/me');
  return user;
}

export async function loginWithGoogle(role = 'donor') {
  const cred = await signInWithPopup(auth, new GoogleAuthProvider());
  // profile pehle se hai to wahi wapas aata hai, nahi hai to naya banta hai
  const { user } = await api('/api/auth/profile', {
    method: 'POST',
    body: JSON.stringify({ fullName: cred.user.displayName || 'New User', role }),
  });
  return user;
}

export const logout = () => signOut(auth);