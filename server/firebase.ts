import path from 'node:path';
import dotenv from 'dotenv';
import { cert, getApps, initializeApp } from 'firebase-admin/app';
import { getAuth } from 'firebase-admin/auth';
import { getFirestore } from 'firebase-admin/firestore';

// Local: .env.local / .env se load hota hai.
// Vercel: Dashboard ke Environment Variables se aata hai (dotenv ko file na mile to wo chup-chaap skip karta hai,
// aur jo variable pehle se set hai use override nahi karta).
dotenv.config({ path: path.resolve(process.cwd(), '.env.local'), quiet: true });
dotenv.config({ quiet: true });

function required(name: string): string {
  const value = process.env[name]?.trim();
  if (!value) {
    throw new Error(`Missing environment variable: ${name}. Vercel > Project > Settings > Environment Variables mein add karo.`);
  }
  return value;
}

// Vercel / .env mein private key kabhi quotes ke saath, kabhi literal "\n" ke saath, kabhi asli newlines ke saath
// aati hai. Teeno cases handle karte hain.
function normalizePrivateKey(raw: string): string {
  let key = raw.trim();
  if ((key.startsWith('"') && key.endsWith('"')) || (key.startsWith("'") && key.endsWith("'"))) {
    key = key.slice(1, -1);
  }
  return key.replace(/\\n/g, '\n');
}

// Serverless mein ek hi instance par module dobara load ho sakta hai, isliye double-init se bachte hain.
const alreadyInitialized = getApps().length > 0;
const adminApp = alreadyInitialized
  ? getApps()[0]!
  : initializeApp({
      credential: cert({
        projectId: required('FIREBASE_PROJECT_ID'),
        clientEmail: required('FIREBASE_CLIENT_EMAIL'),
        privateKey: normalizePrivateKey(required('FIREBASE_PRIVATE_KEY')),
      }),
    });

export const adminAuth = getAuth(adminApp);
export const db = getFirestore(adminApp);

// Code mein kai jagah optional fields undefined hoti hain (note, organizationName, ...).
// Iske bina Firestore "Cannot use undefined as a Firestore value" error deta hai.
// settings() sirf ek baar, Firestore use hone se pehle call ho sakti hai.
if (!alreadyInitialized) {
  db.settings({ ignoreUndefinedProperties: true });
}
