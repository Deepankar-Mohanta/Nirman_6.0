import dotenv from 'dotenv';
import { initializeApp, cert, getApps } from 'firebase-admin/app';
import { getAuth } from 'firebase-admin/auth';
import { getFirestore } from 'firebase-admin/firestore';
import { getStorage } from 'firebase-admin/storage';

// .env.local aur .env dono load honge (local development ke liye)
dotenv.config({ path: '.env.local' });
dotenv.config();

const projectId = process.env.FIREBASE_PROJECT_ID;
const clientEmail = process.env.FIREBASE_CLIENT_EMAIL;
const privateKey = process.env.FIREBASE_PRIVATE_KEY?.replace(/\\n/g, '\n');
const storageBucket = process.env.FIREBASE_STORAGE_BUCKET;

if (!projectId || !clientEmail || !privateKey) {
  throw new Error(
    'Firebase env vars missing. .env.local mein FIREBASE_PROJECT_ID, FIREBASE_CLIENT_EMAIL, FIREBASE_PRIVATE_KEY daalo.'
  );
}

if (!getApps().length) {
  initializeApp({
    credential: cert({ projectId, clientEmail, privateKey }),
    ...(storageBucket ? { storageBucket } : {}),
  });
}

export const adminAuth = getAuth();
export const db = getFirestore();

// Storage optional hai: FIREBASE_STORAGE_BUCKET set na ho to null milta hai
export function getBucket() {
  if (!storageBucket) return null;
  return getStorage().bucket();
}

try {
  // undefined fields ko Firestore error ke bina ignore karega
  db.settings({ ignoreUndefinedProperties: true });
} catch {
  // settings pehle hi set ho chuki hain
}