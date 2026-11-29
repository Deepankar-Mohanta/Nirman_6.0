import { adminAuth, db } from './firebase.js'; // pehla import hona zaroori hai (env load karta hai)
import crypto from 'node:crypto';
import express from 'express';
import type { NextFunction, Request, RequestHandler, Response } from 'express';
import type {
  AuthUser,
  ClaimRecord,
  DeliveryRecord,
  DeliveryStatus,
  DonationListing,
  GeoPointData,
  ItemCondition,
  ItemSubcategory,
  LeaderboardEntry,
  ListingStatus,
  OrganizationPremiumRequest,
  PlatformMessage,
  UserRole,
} from '../src/types/platform';

const HOUR_MS = 60 * 60 * 1000;

// Hackathon shortcut: in emails se signup karne wale ko 'personnel' (admin) role milega.
// .env.local mein: PERSONNEL_EMAILS=tumhari@email.com,teammate@email.com
const PERSONNEL_EMAILS = (process.env.PERSONNEL_EMAILS ?? '')
  .split(',')
  .map((s) => s.trim().toLowerCase())
  .filter(Boolean);

const SELF_SERVICE_ROLES: readonly UserRole[] = ['donor', 'receiver', 'organization'];
const VALID_ITEM_SUBCATEGORIES: readonly ItemSubcategory[] = [
  'Books and educational materials',
  'Clothing and fabrics',
  'Electronics',
  'Furniture',
  'Toys',
  'Household items',
  'Hygiene essentials',
  'Accessibility and mobility equipment',
  'School supplies',
  'Utensils and kitchen items',
];
const VALID_CONDITIONS: readonly ItemCondition[] = ['New', 'Like New', 'Good', 'Fair'];

// Delivery: GPS tracking sirf in statuses mein allowed hai
const ACTIVE_DELIVERY_TRACKING_STATUSES: readonly DeliveryStatus[] = [
  'Accepted',
  'Arriving at Donor',
  'Picked Up',
  'On the Way',
];
const DELIVERY_STATUS_FLOW: readonly DeliveryStatus[] = [
  'Requested',
  'Assigned',
  'Accepted',
  'Arriving at Donor',
  'Picked Up',
  'On the Way',
  'Delivered',
  'Cancelled',
];

interface StoredUser extends AuthUser {}

interface AuthedRequest extends Request {
  authUser?: StoredUser;
  uid?: string;
  tokenEmail?: string;
}

const DEFAULT_LEADERBOARD: LeaderboardEntry[] = [
  { rank: 1, organizationName: 'GreenBridge Foundation', isVerified: true, donationsCompleted: 148, co2SavedKg: 842, peopleReached: 1120 },
  { rank: 2, organizationName: 'Seva Care Collective', isVerified: true, donationsCompleted: 119, co2SavedKg: 675, peopleReached: 890 },
  { rank: 3, organizationName: 'HopeHands Initiative', isVerified: false, donationsCompleted: 84, co2SavedKg: 490, peopleReached: 615 },
];

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------
const nowIso = () => new Date().toISOString();

// Transaction / helper ke andar se clean HTTP error phenkne ke liye
class HttpError extends Error {
  constructor(public status: number, message: string) {
    super(message);
  }
}

function withId<T>(doc: FirebaseFirestore.DocumentSnapshot): T {
  return { id: doc.id, ...doc.data() } as T;
}

function byNewest<T extends { createdAt: string }>(a: T, b: T): number {
  return Date.parse(b.createdAt) - Date.parse(a.createdAt);
}

// Express 4 async errors ko catch karne ke liye
const wrap =
  (fn: (req: AuthedRequest, res: Response, next: NextFunction) => Promise<unknown>): RequestHandler =>
  (req, res, next) => {
    fn(req as AuthedRequest, res, next).catch((err) => {
      if (err instanceof HttpError) {
        if (!res.headersSent) res.status(err.status).json({ error: err.message });
        return;
      }
      console.error(err);
      if (!res.headersSent) res.status(500).json({ error: 'Something went wrong on the server.' });
    });
  };

function sanitizeUser(user: StoredUser): AuthUser {
  return {
    id: user.id,
    fullName: user.fullName,
    email: user.email,
    role: user.role,
    photoUrl: user.photoUrl ?? null,
    isVerified: Boolean(user.isVerified),
    hasPremium: Boolean(user.hasPremium),
    isDemo: false,
    organizationName: user.organizationName,
  };
}

// Firestore doc limit 1MB hai, isliye base64 image chhoti rakho.
// Better: frontend se Firebase Storage mein upload karke https URL bhejo.
function isSafeImageUrl(url: unknown): string | null {
  if (typeof url !== 'string' || url.trim().length === 0) return null;
  const trimmed = url.trim();
  if (/^data:image\/(png|jpeg|jpg|webp|gif);base64,[A-Za-z0-9+/=]+$/.test(trimmed)) {
    return trimmed.length <= 700_000 ? trimmed : null;
  }
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol === 'https:' || parsed.protocol === 'http:') return parsed.toString();
  } catch {
    return null;
  }
  return null;
}

function bearerToken(req: Request): string | null {
  const h = req.headers.authorization;
  if (!h || !h.startsWith('Bearer ')) return null;
  return h.slice(7).trim() || null;
}

// ---------------------------------------------------------------------------
// Auth middleware (Firebase ID token verify)
// ---------------------------------------------------------------------------
// Sirf token check karta hai (signup ke time profile abhi nahi bana hota)
async function requireToken(req: AuthedRequest, res: Response, next: NextFunction): Promise<void> {
  const token = bearerToken(req);
  if (!token) {
    res.status(401).json({ error: 'Authentication required.' });
    return;
  }
  try {
    const decoded = await adminAuth.verifyIdToken(token);
    req.uid = decoded.uid;
    req.tokenEmail = decoded.email;
  } catch {
    res.status(401).json({ error: 'Session expired or invalid.' });
    return;
  }
  next();
}

// Token + Firestore profile (role yahin se aata hai)
async function requireAuth(req: AuthedRequest, res: Response, next: NextFunction): Promise<void> {
  const token = bearerToken(req);
  if (!token) {
    res.status(401).json({ error: 'Authentication required.' });
    return;
  }
  try {
    const decoded = await adminAuth.verifyIdToken(token);
    req.uid = decoded.uid;
    req.tokenEmail = decoded.email;
    const snap = await db.collection('users').doc(decoded.uid).get();
    if (!snap.exists) {
      res.status(403).json({ error: 'Profile not found. Please complete signup.', code: 'NO_PROFILE' });
      return;
    }
    req.authUser = withId<StoredUser>(snap);
  } catch {
    res.status(401).json({ error: 'Session expired or invalid.' });
    return;
  }
  next();
}

function requireRole(allowedRoles: readonly UserRole[]) {
  return (req: AuthedRequest, res: Response, next: NextFunction): void => {
    if (!req.authUser) {
      res.status(401).json({ error: 'Authentication required.' });
      return;
    }
    if (!allowedRoles.includes(req.authUser.role)) {
      res.status(403).json({ error: `Access restricted. Required role: ${allowedRoles.join(' or ')}.` });
      return;
    }
    next();
  };
}

// ---------------------------------------------------------------------------
// Food safety: 4 ghante ke baad listing expire + compost notice
// ---------------------------------------------------------------------------
export async function evaluateFoodTimeRules(): Promise<void> {
  const now = Date.now();
  const snap = await db.collection('donations').where('status', '==', 'active').limit(200).get();
  const batch = db.batch();
  let writes = 0;

  for (const doc of snap.docs) {
    const l = doc.data() as DonationListing;
    if (l.category !== 'food' || !l.cookedAt) continue;
    const cookedMs = Date.parse(l.cookedAt);
    if (Number.isNaN(cookedMs) || now - cookedMs < 4 * HOUR_MS) continue;

    batch.update(doc.ref, { status: 'expired_for_consumption', compostNoticeSent: true });
    writes++;

    if (!l.compostNoticeSent) {
      batch.set(db.collection('messages').doc(), {
        recipientId: l.donorId,
        senderName: 'Food Safety & Sustainability Monitor',
        subject: `4-Hour Notice: ${l.title}`,
        body: `It has been over 4 hours since "${l.title}" was cooked. It is no longer eligible for human donation. You may consider composting where appropriate; please inspect the food yourself first, as CASHA does not automatically classify food as safe or suitable for composting.`,
        kind: 'compost_suggestion',
        unread: true,
        createdAt: nowIso(),
      });
      writes++;
    }
  }
  if (writes > 0) await batch.commit();
}

let lastEvalAt = 0;
export async function maybeEvaluateFoodRules(): Promise<void> {
  if (Date.now() - lastEvalAt < 30_000) return;
  lastEvalAt = Date.now();
  try {
    await evaluateFoodTimeRules();
  } catch (err) {
    console.error('Food rule evaluation failed:', err);
  }
}

// NOTE: setInterval yahan se hata diya (Vercel serverless mein background timer nahi chalta).
// Local dev ke liye server.ts mein interval hai; Vercel par request-time check + Vercel Cron use hota hai.

// ---------------------------------------------------------------------------
// Demo data: sirf tab daalta hai jab donations collection khaali ho
// ---------------------------------------------------------------------------
export async function seedIfEmpty(): Promise<void> {
  if (process.env.SEED_DEMO_DATA === 'false') return;
  const existing = await db.collection('donations').limit(1).get();
  if (!existing.empty) return;

  const now = Date.now();
  const seed: DonationListing[] = [
    {
      id: 'don-101', donorId: 'seed-priya', donorName: 'Priya Sharma', donorRole: 'donor', donorVerified: false,
      category: 'food', title: 'Cooked Rice (3 Portions)',
      description: 'Freshly steamed vegetable pulao packed cleanly in food-grade insulated containers.',
      quantity: '3 portions', location: 'New Delhi', imageUrl: null, thumbnailKey: 'rice',
      createdAt: new Date(now - 1 * HOUR_MS).toISOString(), cookedAt: new Date(now - 1 * HOUR_MS).toISOString(),
      storageDetails: 'Kept sealed in insulated thermal containers above 60°C.', status: 'active', compostNoticeSent: false,
    },
    {
      id: 'don-102', donorId: 'seed-greenbridge', donorName: 'GreenBridge Foundation', donorRole: 'organization', donorVerified: true,
      category: 'items', title: 'Books (10 pcs)',
      description: 'Gently used science and mathematics textbooks and notebooks for high-school learners.',
      quantity: '10 books', location: 'Delhi', imageUrl: null, thumbnailKey: 'books',
      itemCategory: 'Books and educational materials', condition: 'Good',
      createdAt: new Date(now - 3 * HOUR_MS).toISOString(), status: 'active',
    },
    {
      id: 'don-103', donorId: 'seed-rohan', donorName: 'Rohan Mehta', donorRole: 'donor', donorVerified: false,
      category: 'items', title: 'Fabrics & Clothes',
      description: 'Washed and folded cotton sweaters, shirts, and seasonal blankets ready for distribution.',
      quantity: '12 pieces', location: 'Noida', imageUrl: null, thumbnailKey: 'clothes',
      itemCategory: 'Clothing and fabrics', condition: 'Like New',
      createdAt: new Date(now - 4 * HOUR_MS).toISOString(), status: 'active',
    },
    {
      id: 'don-104', donorId: 'seed-ashutosh', donorName: 'Ashutosh Rana', donorRole: 'donor', donorVerified: false,
      category: 'items', title: 'Mobile Phone',
      description: 'Working Android smartphone reset to factory defaults for student e-learning access.',
      quantity: '1 unit', location: 'Gurgaon', imageUrl: null, thumbnailKey: 'phone',
      itemCategory: 'Electronics', condition: 'Good',
      createdAt: new Date(now - 5 * HOUR_MS).toISOString(), status: 'active',
    },
  ];

  const batch = db.batch();
  for (const { id, ...data } of seed) batch.set(db.collection('donations').doc(id), data);
  await batch.commit();
  console.log('Seeded demo donations.');
}

// ---------------------------------------------------------------------------
// ---------------------------------------------------------------------------
// Delivery helpers (Firestore: collection "deliveries", pickup coords: "donationPickups")
// ---------------------------------------------------------------------------
function parseValidCoordinates(raw: unknown): { lat: number; lng: number } | null {
  if (!raw || typeof raw !== 'object') return null;
  const obj = raw as Record<string, unknown>;
  const lat = Number(obj.lat);
  const lng = Number(obj.lng);
  if (!Number.isFinite(lat) || !Number.isFinite(lng) || lat < -90 || lat > 90 || lng < -180 || lng > 180) {
    return null;
  }
  return { lat: Number(lat.toFixed(6)), lng: Number(lng.toFixed(6)) };
}

function parseGeoPointData(raw: unknown, fallbackAddress?: string): GeoPointData | null {
  if (!raw || typeof raw !== 'object') return null;
  const obj = raw as Record<string, unknown>;
  const coords = parseValidCoordinates(obj);
  if (!coords) return null;
  const address =
    typeof obj.address === 'string' && obj.address.trim().length >= 2
      ? obj.address.trim().slice(0, 220)
      : (fallbackAddress ?? '').trim().slice(0, 220);
  if (address.length < 2) return null;
  const source: 'gps' | 'manual' = obj.source === 'gps' ? 'gps' : 'manual';
  return { lat: coords.lat, lng: coords.lng, address, source };
}

function sanitizeDeliveryRecord(delivery: DeliveryRecord): DeliveryRecord {
  const isTrackingAllowed =
    Boolean(delivery.trackingActive) && ACTIVE_DELIVERY_TRACKING_STATUSES.includes(delivery.status);
  return {
    ...delivery,
    trackingActive: isTrackingAllowed,
    latestPersonnelLocation: isTrackingAllowed ? delivery.latestPersonnelLocation : null,
  };
}

function canUserAccessDelivery(user: StoredUser, delivery: DeliveryRecord): boolean {
  if (delivery.donorId === user.id || delivery.receiverId === user.id) return true;
  if (user.role === 'personnel') {
    return (
      delivery.deliveryPersonnelId === user.id ||
      delivery.status === 'Requested' ||
      delivery.status === 'Assigned'
    );
  }
  return false;
}

function deliveryMessageDoc(recipientId: string, senderName: string, subject: string, body: string) {
  return { recipientId, senderName, subject, body, kind: 'delivery', unread: true, createdAt: nowIso() };
}

async function notifyUserDeliveryEvent(recipientId: string, senderName: string, subject: string, body: string) {
  if (!recipientId) return;
  await db.collection('messages').doc().set(deliveryMessageDoc(recipientId, senderName, subject, body));
}

export interface CreateAppOptions {
  /** true => pehli /api request par demo data seed hoga (sirf jab donations collection khaali ho) */
  seedOnFirstRequest?: boolean;
}

export function createApp(options: CreateAppOptions = {}) {
  const app = express();
  app.disable('x-powered-by');
  app.use(express.json({ limit: '4mb' }));

  // Serverless mein listen() ke baad seeding nahi ho sakti, isliye pehli request par ek baar (await ke saath)
  if (options.seedOnFirstRequest) {
    let seeding: Promise<void> | null = null;
    app.use('/api', (_req: Request, _res: Response, next: NextFunction) => {
      seeding ??= seedIfEmpty().catch((err) => console.error('Seeding skipped:', err?.message ?? err));
      void seeding.then(() => next());
    });
  }

  // Deploy check: https://<your-app>.vercel.app/api/health
  app.get('/api/health', (_req: Request, res: Response) => {
    res.json({ ok: true, time: nowIso() });
  });

  // =========================================================================
  // Auth (Firebase Auth frontend par, yahan sirf profile + role)
  // =========================================================================
  app.post(
    '/api/auth/profile',
    requireToken,
    wrap(async (req, res) => {
      const uid = req.uid!;
      const ref = db.collection('users').doc(uid);
      const existing = await ref.get();
      if (existing.exists) {
        res.status(200).json({ user: sanitizeUser(withId<StoredUser>(existing)) });
        return;
      }

      const fullName = typeof req.body?.fullName === 'string' ? req.body.fullName.trim() : '';
      const email = (req.tokenEmail ?? '').toLowerCase();
      const requestedRole = req.body?.role;

      if (fullName.length < 2) {
        res.status(400).json({ error: 'Please enter your full name.' });
        return;
      }

      // 'personnel' signup se kabhi nahi milta (sirf PERSONNEL_EMAILS ya Firestore se manually)
      let role: UserRole = SELF_SERVICE_ROLES.includes(requestedRole) ? requestedRole : 'donor';
      if (email && PERSONNEL_EMAILS.includes(email)) role = 'personnel';

      const user: Omit<StoredUser, 'id'> & { createdAt: string } = {
        fullName,
        email,
        role,
        photoUrl: null,
        isVerified: false,
        isDemo: false,
        organizationName:
          role === 'organization'
            ? String(req.body?.organizationName ?? '').trim() || `${fullName} Foundation`
            : undefined,
        createdAt: nowIso(),
      };
      await ref.set(user);
      res.status(201).json({ user: sanitizeUser({ id: uid, ...user }) });
    })
  );

  app.get('/api/auth/me', requireAuth, (req: AuthedRequest, res: Response) => {
    res.json({ user: sanitizeUser(req.authUser!) });
  });

  // =========================================================================
  // Donations
  // =========================================================================
  app.get(
    '/api/donations',
    requireAuth,
    wrap(async (req, res) => {
      await maybeEvaluateFoodRules();
      const user = req.authUser!;
      const category = typeof req.query.category === 'string' ? req.query.category : 'all';
      const q = typeof req.query.q === 'string' ? req.query.q.trim().toLowerCase() : '';
      const mine = req.query.mine === 'true';

      // Sirf equality filters (composite index ki zaroorat nahi), sorting memory mein
      let query: FirebaseFirestore.Query = db.collection('donations');
      query = mine ? query.where('donorId', '==', user.id) : query.where('status', '==', 'active');
      if (category === 'food' || category === 'items') query = query.where('category', '==', category);

      const snap = await query.limit(300).get();
      let list = snap.docs.map((d) => withId<DonationListing>(d));

      if (q) {
        list = list.filter(
          (d) =>
            d.title.toLowerCase().includes(q) ||
            d.description.toLowerCase().includes(q) ||
            d.location.toLowerCase().includes(q) ||
            (d.itemCategory && d.itemCategory.toLowerCase().includes(q))
        );
      }
      list.sort(byNewest);

      const unread = await db
        .collection('messages')
        .where('recipientId', '==', user.id)
        .where('unread', '==', true)
        .count()
        .get();

      res.json({ donations: list.slice(0, 100), unreadCount: unread.data().count });
    })
  );

  app.post(
    '/api/donations',
    requireAuth,
    requireRole(['donor', 'organization', 'personnel']),
    wrap(async (req, res) => {
      const user = req.authUser!;
      const category = req.body?.category;
      const title = typeof req.body?.title === 'string' ? req.body.title.trim() : '';
      const description = typeof req.body?.description === 'string' ? req.body.description.trim() : '';
      const quantity = typeof req.body?.quantity === 'string' ? req.body.quantity.trim() : '';
      const location = typeof req.body?.location === 'string' ? req.body.location.trim() : '';
      const imageUrl = isSafeImageUrl(req.body?.imageUrl);

      if (category !== 'food' && category !== 'items') {
        res.status(400).json({ error: 'Donation category must be either food or items.' });
        return;
      }
      if (title.length < 2 || !quantity || !location) {
        res.status(400).json({ error: 'Please provide a valid title, quantity, and location.' });
        return;
      }
      if (!imageUrl) {
        res.status(400).json({ error: 'A photograph is required for all donation listings.' });
        return;
      }

      const donorName =
        user.role === 'organization' && user.organizationName ? user.organizationName : user.fullName;
      const ref = db.collection('donations').doc();

      // Pickup GPS coordinates alag collection mein (listing ke saath public nahi hote)
      const rawPickupCoords = parseValidCoordinates(req.body?.pickupCoordinates);
      const pickupSource: 'gps' | 'manual' = req.body?.pickupCoordinates?.source === 'gps' ? 'gps' : 'manual';
      const savePickup = async () => {
        if (!rawPickupCoords) return;
        await db.collection('donationPickups').doc(ref.id).set({
          lat: rawPickupCoords.lat,
          lng: rawPickupCoords.lng,
          source: pickupSource,
          donorId: user.id,
          createdAt: nowIso(),
        });
      };

      if (category === 'food') {
        const cookedAtRaw = typeof req.body?.cookedAt === 'string' ? req.body.cookedAt : '';
        const storageDetails =
          typeof req.body?.storageDetails === 'string' ? req.body.storageDetails.trim() : '';

        if (!cookedAtRaw) {
          res.status(400).json({ error: 'Cooked time is required for food donations.' });
          return;
        }
        const cookedMs = Date.parse(cookedAtRaw);
        if (Number.isNaN(cookedMs)) {
          res.status(400).json({ error: 'Invalid cooking timestamp.' });
          return;
        }
        const now = Date.now();
        if (cookedMs > now + 60_000) {
          res.status(400).json({ error: 'Cooking time cannot be in the future.' });
          return;
        }
        if (now - cookedMs > 3 * HOUR_MS) {
          res.status(400).json({
            error: 'Food safety rule: Food cooked more than 3 hours ago cannot be listed for human donation.',
          });
          return;
        }

        const data: Omit<DonationListing, 'id'> = {
          donorId: user.id,
          donorName,
          donorRole: user.role,
          donorVerified: Boolean(user.isVerified),
          category: 'food',
          title,
          description,
          quantity,
          location,
          imageUrl,
          thumbnailKey: 'food',
          createdAt: new Date(now).toISOString(),
          cookedAt: new Date(cookedMs).toISOString(),
          ...(storageDetails ? { storageDetails } : {}),
          status: 'active',
          compostNoticeSent: false,
        };
        await ref.set(data);
        await savePickup();
        res.status(201).json({ donation: { id: ref.id, ...data } });
        return;
      }

      const itemCategory = req.body?.itemCategory;
      const condition = req.body?.condition;
      if (!VALID_ITEM_SUBCATEGORIES.includes(itemCategory)) {
        res.status(400).json({ error: 'Please select a valid item category.' });
        return;
      }
      if (!VALID_CONDITIONS.includes(condition)) {
        res.status(400).json({ error: 'Please select the item condition.' });
        return;
      }

      const data: Omit<DonationListing, 'id'> = {
        donorId: user.id,
        donorName,
        donorRole: user.role,
        donorVerified: Boolean(user.isVerified),
        category: 'items',
        title,
        description,
        quantity,
        location,
        imageUrl,
        thumbnailKey: 'item',
        itemCategory,
        condition,
        createdAt: nowIso(),
        status: 'active',
      };
      await ref.set(data);
      await savePickup();
      res.status(201).json({ donation: { id: ref.id, ...data } });
    })
  );

  app.patch(
    '/api/donations/:id/status',
    requireAuth,
    wrap(async (req, res) => {
      const ref = db.collection('donations').doc(req.params.id);
      const snap = await ref.get();
      if (!snap.exists) {
        res.status(404).json({ error: 'Donation listing not found.' });
        return;
      }
      const listing = withId<DonationListing>(snap);
      const user = req.authUser!;
      if (listing.donorId !== user.id && user.role !== 'personnel') {
        res.status(403).json({ error: 'You do not have permission to modify this listing.' });
        return;
      }

      const status = req.body?.status as ListingStatus;
      if (status !== 'active' && status !== 'inactive') {
        res.status(400).json({ error: 'Status must be active or inactive.' });
        return;
      }
      if (status === 'active' && listing.category === 'food' && listing.cookedAt) {
        if (Date.now() - Date.parse(listing.cookedAt) > 3 * HOUR_MS) {
          res.status(400).json({ error: 'Food cooked more than 3 hours ago cannot be reactivated for human donation.' });
          return;
        }
      }

      await ref.update({ status });
      res.json({ donation: { ...listing, status } });
    })
  );

  app.delete(
    '/api/donations/:id',
    requireAuth,
    wrap(async (req, res) => {
      const ref = db.collection('donations').doc(req.params.id);
      const snap = await ref.get();
      if (!snap.exists) {
        res.status(404).json({ error: 'Donation listing not found.' });
        return;
      }
      const user = req.authUser!;
      if ((snap.data() as DonationListing).donorId !== user.id && user.role !== 'personnel') {
        res.status(403).json({ error: 'You do not have permission to remove this listing.' });
        return;
      }
      await ref.delete();
      res.json({ ok: true });
    })
  );

  // =========================================================================
  // Claims
  // =========================================================================
  app.post(
    '/api/claims',
    requireAuth,
    wrap(async (req, res) => {
      await maybeEvaluateFoodRules();
      const user = req.authUser!;
      const donationId = typeof req.body?.donationId === 'string' ? req.body.donationId : '';
      const note = typeof req.body?.note === 'string' ? req.body.note.trim() : undefined;

      if (!donationId) {
        res.status(400).json({ error: 'donationId is required.' });
        return;
      }
      const listingRef = db.collection('donations').doc(donationId);
      const listingSnap = await listingRef.get();
      if (!listingSnap.exists) {
        res.status(404).json({ error: 'Donation listing not found.' });
        return;
      }
      const listing = withId<DonationListing>(listingSnap);

      if (listing.donorId === user.id) {
        res.status(400).json({ error: 'You cannot claim your own donation listing.' });
        return;
      }
      if (listing.status !== 'active') {
        res.status(400).json({ error: 'This donation is no longer available for claiming.' });
        return;
      }

      const deliveryNeeded = Boolean(req.body?.deliveryNeeded);
      const parsedDestination = deliveryNeeded ? parseGeoPointData(req.body?.destinationLocation) : null;
      if (deliveryNeeded && !parsedDestination) {
        res.status(400).json({
          error: 'Please share your GPS location or select/enter a valid delivery destination.',
        });
        return;
      }

      const isFood = listing.category === 'food';
      if (isFood && listing.cookedAt && Date.now() - Date.parse(listing.cookedAt) > 4 * HOUR_MS) {
        await listingRef.update({ status: 'expired_for_consumption' });
        res.status(400).json({ error: 'This food donation has exceeded the safe window for human consumption.' });
        return;
      }

      const claimRef = db.collection('claims').doc();
      const batch = db.batch();

      // Delivery record (agar receiver ne delivery maangi ho)
      let delivery: DeliveryRecord | undefined;
      if (deliveryNeeded && parsedDestination) {
        const pickupSnap = await db.collection('donationPickups').doc(listing.id).get();
        const saved = pickupSnap.exists
          ? (pickupSnap.data() as { lat: number; lng: number; source: 'gps' | 'manual' })
          : null;
        const pickupLocation: GeoPointData = {
          lat: saved?.lat ?? 28.6139,
          lng: saved?.lng ?? 77.209,
          address: listing.location,
          source: saved?.source ?? 'manual',
        };
        const deliveryRef = db.collection('deliveries').doc();
        const deliveryData: Omit<DeliveryRecord, 'id'> = {
          donationId: listing.id,
          donationTitle: listing.title,
          donationCategory: listing.category,
          donorId: listing.donorId,
          donorName: listing.donorName,
          receiverId: user.id,
          receiverName: user.fullName,
          deliveryPersonnelId: null,
          deliveryPersonnelName: null,
          pickupLocation,
          destinationLocation: parsedDestination,
          status: 'Requested',
          createdAt: nowIso(),
          donorHandoverConfirmed: false,
          receiverReceiptConfirmed: false,
          trackingActive: false,
          latestPersonnelLocation: null,
          notes: note,
        };
        batch.set(deliveryRef, deliveryData);
        delivery = { id: deliveryRef.id, ...deliveryData };
        batch.set(
          db.collection('messages').doc(),
          deliveryMessageDoc(
            listing.donorId,
            user.fullName,
            `Delivery Requested: ${listing.title}`,
            `${user.fullName} requested delivery for "${listing.title}". Open Deliveries to review pickup coordinates and confirm handover once delivery personnel arrives.`
          )
        );
        batch.set(
          db.collection('messages').doc(),
          deliveryMessageDoc(
            user.id,
            'CASHA Dispatch',
            `Delivery Request Created: ${listing.title}`,
            `Your delivery request (${deliveryRef.id}) is queued for delivery personnel assignment.`
          )
        );
      }

      if (isFood) {
        const claim: Omit<ClaimRecord, 'id'> = {
          donationId: listing.id,
          donationTitle: listing.title,
          category: 'food',
          receiverId: user.id,
          receiverName: user.fullName,
          donorName: listing.donorName,
          location: listing.location,
          platformFeeInr: 0,
          paymentStatus: 'not_required',
          claimStatus: 'requested',
          ...(delivery ? { deliveryId: delivery.id } : {}),
          note,
          createdAt: nowIso(),
        };
        batch.set(claimRef, claim);
        batch.set(db.collection('messages').doc(), {
          recipientId: listing.donorId,
          senderName: user.fullName,
          subject: `Food Claim Request: ${listing.title}`,
          body: `${user.fullName} requested "${listing.title}" (${listing.location}).${note ? ` Note: ${note}` : ''}`,
          kind: 'claim',
          unread: true,
          createdAt: nowIso(),
        });
        await batch.commit();

        res.status(201).json({
          claim: { id: claimRef.id, ...claim },
          ...(delivery ? { delivery: sanitizeDeliveryRecord(delivery) } : {}),
          paymentProviderConnected: false,
          message: delivery
            ? 'Food claim & GPS delivery request created with ₹0 platform fee.'
            : 'Food claim request submitted with ₹0 platform fee.',
        });
        return;
      }

      // Item claim: ₹40 fee. Payment kabhi fake confirm nahi karte.
      const claim: Omit<ClaimRecord, 'id'> = {
        donationId: listing.id,
        donationTitle: listing.title,
        category: 'items',
        receiverId: user.id,
        receiverName: user.fullName,
        donorName: listing.donorName,
        location: listing.location,
        platformFeeInr: 40,
        paymentStatus: 'awaiting_payment_provider',
        claimStatus: 'pending_payment',
        ...(delivery ? { deliveryId: delivery.id } : {}),
        note,
        createdAt: nowIso(),
      };
      batch.set(claimRef, claim);
      await batch.commit();

      res.status(201).json({
        claim: { id: claimRef.id, ...claim },
        ...(delivery ? { delivery: sanitizeDeliveryRecord(delivery) } : {}),
        paymentProviderConnected: Boolean(process.env.PAYMENT_PROVIDER_SECRET),
        message: delivery
          ? 'Claim and delivery request saved. A ₹40 platform fee payment must be confirmed by the payment provider before this item claim can be marked as paid.'
          : 'Claim saved as pending payment. A ₹40 platform fee payment must be confirmed by the payment provider before this item claim can be marked as paid.',
      });
    })
  );

  app.get(
    '/api/claims',
    requireAuth,
    wrap(async (req, res) => {
      const user = req.authUser!;
      const base = db.collection('claims');
      const snap =
        user.role === 'personnel'
          ? await base.limit(300).get()
          : await base.where('receiverId', '==', user.id).limit(300).get();
      const list = snap.docs.map((d) => withId<ClaimRecord>(d)).sort(byNewest);
      res.json({ claims: list });
    })
  );

  // =========================================================================
  // Messages
  // =========================================================================
  app.get(
    '/api/messages',
    requireAuth,
    wrap(async (req, res) => {
      await maybeEvaluateFoodRules();
      const snap = await db.collection('messages').where('recipientId', '==', req.authUser!.id).limit(200).get();
      const list = snap.docs.map((d) => withId<PlatformMessage>(d)).sort(byNewest);
      res.json({ messages: list, unreadCount: list.filter((m) => m.unread).length });
    })
  );

  app.patch(
    '/api/messages/:id/read',
    requireAuth,
    wrap(async (req, res) => {
      const ref = db.collection('messages').doc(req.params.id);
      const snap = await ref.get();
      if (!snap.exists || (snap.data() as PlatformMessage).recipientId !== req.authUser!.id) {
        res.status(404).json({ error: 'Message not found.' });
        return;
      }
      await ref.update({ unread: false });

      const unread = await db
        .collection('messages')
        .where('recipientId', '==', req.authUser!.id)
        .where('unread', '==', true)
        .count()
        .get();

      res.json({ message: { ...withId<PlatformMessage>(snap), unread: false }, unreadCount: unread.data().count });
    })
  );

  // =========================================================================
  // Deliveries (GPS delivery + live tracking) — Firestore collection: "deliveries"
  // =========================================================================
  const loadDelivery = async (id: string) => {
    const ref = db.collection('deliveries').doc(id);
    const snap = await ref.get();
    if (!snap.exists) throw new HttpError(404, 'Delivery record not found.');
    return { ref, delivery: withId<DeliveryRecord>(snap) };
  };

  app.get(
    '/api/deliveries',
    requireAuth,
    wrap(async (req, res) => {
      const user = req.authUser!;
      const col = db.collection('deliveries');
      const jobs = [
        col.where('donorId', '==', user.id).limit(200).get(),
        col.where('receiverId', '==', user.id).limit(200).get(),
      ];
      if (user.role === 'personnel') {
        jobs.push(col.where('deliveryPersonnelId', '==', user.id).limit(200).get());
        jobs.push(col.where('status', 'in', ['Requested', 'Assigned']).limit(200).get());
      }
      const merged = new Map<string, DeliveryRecord>();
      (await Promise.all(jobs)).forEach((snap) =>
        snap.forEach((d) => merged.set(d.id, withId<DeliveryRecord>(d)))
      );
      const visible = [...merged.values()]
        .filter((d) => canUserAccessDelivery(user, d))
        .sort(byNewest)
        .map(sanitizeDeliveryRecord);
      res.json({ deliveries: visible });
    })
  );

  app.post(
    '/api/deliveries',
    requireAuth,
    wrap(async (req, res) => {
      const user = req.authUser!;
      const destinationLocation = parseGeoPointData(req.body?.destinationLocation);
      if (!destinationLocation) {
        res.status(400).json({ error: 'Valid destination coordinates and address are required.' });
        return;
      }
      const donationId =
        typeof req.body?.donationId === 'string' && req.body.donationId.trim()
          ? req.body.donationId.trim()
          : `don-${crypto.randomUUID().slice(0, 6)}`;

      const listingSnap = await db.collection('donations').doc(donationId).get();
      const listing = listingSnap.exists ? withId<DonationListing>(listingSnap) : null;
      const pickupSnap = listing ? await db.collection('donationPickups').doc(listing.id).get() : null;
      const saved = pickupSnap?.exists
        ? (pickupSnap.data() as { lat: number; lng: number; source: 'gps' | 'manual' })
        : null;

      const explicitPickup = parseGeoPointData(req.body?.pickupLocation, listing?.location);
      const pickupLocation: GeoPointData | null =
        explicitPickup ??
        (listing && saved
          ? { lat: saved.lat, lng: saved.lng, address: listing.location, source: saved.source }
          : null);
      if (!pickupLocation) {
        res.status(400).json({ error: 'Valid pickup coordinates and address are required.' });
        return;
      }

      const ref = db.collection('deliveries').doc();
      const data: Omit<DeliveryRecord, 'id'> = {
        donationId,
        donationTitle:
          listing?.title ??
          (typeof req.body?.donationTitle === 'string' && req.body.donationTitle.trim()
            ? req.body.donationTitle.trim()
            : 'Community Donation'),
        donationCategory: listing?.category ?? (req.body?.donationCategory === 'items' ? 'items' : 'food'),
        donorId: listing?.donorId ?? user.id,
        donorName: listing?.donorName ?? user.fullName,
        receiverId: user.id,
        receiverName: user.fullName,
        deliveryPersonnelId: null,
        deliveryPersonnelName: null,
        pickupLocation,
        destinationLocation,
        status: 'Requested',
        createdAt: nowIso(),
        donorHandoverConfirmed: false,
        receiverReceiptConfirmed: false,
        trackingActive: false,
        latestPersonnelLocation: null,
        notes: typeof req.body?.notes === 'string' ? req.body.notes.trim() : undefined,
      };
      await ref.set(data);
      await notifyUserDeliveryEvent(
        data.donorId,
        user.fullName,
        `Delivery Requested: ${data.donationTitle}`,
        `${user.fullName} requested GPS delivery from ${data.pickupLocation.address} to ${data.destinationLocation.address}.`
      );
      res.status(201).json({ delivery: sanitizeDeliveryRecord({ id: ref.id, ...data }) });
    })
  );

  app.patch(
    '/api/deliveries/:id/pickup-location',
    requireAuth,
    wrap(async (req, res) => {
      const user = req.authUser!;
      const { ref, delivery } = await loadDelivery(req.params.id);
      if (delivery.donorId !== user.id && user.role !== 'personnel') {
        res.status(403).json({ error: 'Only the donor or authorized personnel can update pickup location.' });
        return;
      }
      const parsed = parseGeoPointData(req.body?.pickupLocation, delivery.pickupLocation.address);
      if (!parsed) {
        res.status(400).json({ error: 'Please provide valid coordinates and pickup address.' });
        return;
      }
      await ref.update({ pickupLocation: parsed });
      res.json({ delivery: sanitizeDeliveryRecord({ ...delivery, pickupLocation: parsed }) });
    })
  );

  app.post(
    '/api/deliveries/:id/assign',
    requireAuth,
    requireRole(['personnel']),
    wrap(async (req, res) => {
      const user = req.authUser!;
      const { ref, delivery } = await loadDelivery(req.params.id);
      if (delivery.status === 'Delivered' || delivery.status === 'Cancelled') {
        res.status(400).json({ error: 'Completed or cancelled deliveries cannot be assigned.' });
        return;
      }

      // Kisi aur personnel ko assign karna ho to wo user sach mein personnel hona chahiye
      let target = { id: user.id, fullName: user.fullName };
      const requestedId =
        typeof req.body?.personnelId === 'string' && req.body.personnelId.trim() ? req.body.personnelId.trim() : '';
      if (requestedId && requestedId !== user.id) {
        const targetSnap = await db.collection('users').doc(requestedId).get();
        const targetUser = targetSnap.exists ? (targetSnap.data() as StoredUser) : null;
        if (!targetUser || targetUser.role !== 'personnel') {
          res.status(400).json({ error: 'Selected user is not delivery personnel.' });
          return;
        }
        target = { id: requestedId, fullName: targetUser.fullName };
      }

      const patch = {
        deliveryPersonnelId: target.id,
        deliveryPersonnelName: target.fullName,
        status: 'Assigned' as DeliveryStatus,
        assignedAt: nowIso(),
      };
      await ref.update(patch);

      await notifyUserDeliveryEvent(
        delivery.donorId,
        'CASHA Dispatch',
        `Delivery Assigned: ${delivery.donationTitle}`,
        `${target.fullName} has been assigned to pick up "${delivery.donationTitle}".`
      );
      await notifyUserDeliveryEvent(
        delivery.receiverId,
        'CASHA Dispatch',
        `Delivery Assigned: ${delivery.donationTitle}`,
        `${target.fullName} has been assigned to deliver "${delivery.donationTitle}".`
      );
      res.json({ delivery: sanitizeDeliveryRecord({ ...delivery, ...patch }) });
    })
  );

  app.post(
    '/api/deliveries/:id/accept',
    requireAuth,
    requireRole(['personnel']),
    wrap(async (req, res) => {
      const user = req.authUser!;
      const ref = db.collection('deliveries').doc(req.params.id);

      // Transaction: do couriers ek hi delivery accept na kar sakein
      const updated = await db.runTransaction(async (tx) => {
        const snap = await tx.get(ref);
        if (!snap.exists) throw new HttpError(404, 'Delivery record not found.');
        const d = withId<DeliveryRecord>(snap);
        if (d.status === 'Delivered' || d.status === 'Cancelled') {
          throw new HttpError(400, 'Completed or cancelled deliveries cannot be accepted.');
        }
        if (
          d.deliveryPersonnelId &&
          d.deliveryPersonnelId !== user.id &&
          ACTIVE_DELIVERY_TRACKING_STATUSES.includes(d.status)
        ) {
          throw new HttpError(409, 'This delivery has already been accepted by another courier.');
        }
        const patch = {
          deliveryPersonnelId: user.id,
          deliveryPersonnelName: user.fullName,
          status: 'Accepted' as DeliveryStatus,
          acceptedAt: nowIso(),
        };
        tx.update(ref, patch);
        return { ...d, ...patch } as DeliveryRecord;
      });

      await notifyUserDeliveryEvent(
        updated.donorId,
        user.fullName,
        `Delivery Accepted: ${updated.donationTitle}`,
        `${user.fullName} accepted the delivery assignment and will coordinate pickup.`
      );
      await notifyUserDeliveryEvent(
        updated.receiverId,
        user.fullName,
        `Delivery Accepted: ${updated.donationTitle}`,
        `${user.fullName} accepted your delivery request. Live tracking will activate once GPS sharing starts.`
      );
      res.json({ delivery: sanitizeDeliveryRecord(updated) });
    })
  );

  app.post(
    '/api/deliveries/:id/decline',
    requireAuth,
    requireRole(['personnel']),
    wrap(async (req, res) => {
      const { ref, delivery } = await loadDelivery(req.params.id);
      if (delivery.status === 'Delivered' || delivery.status === 'Cancelled') {
        res.status(400).json({ error: 'Completed or cancelled deliveries cannot be declined.' });
        return;
      }
      const patch = {
        deliveryPersonnelId: null,
        deliveryPersonnelName: null,
        status: 'Requested' as DeliveryStatus,
        trackingActive: false,
        latestPersonnelLocation: null,
      };
      await ref.update(patch);
      await notifyUserDeliveryEvent(
        delivery.receiverId,
        'CASHA Dispatch',
        `Delivery Re-queued: ${delivery.donationTitle}`,
        'The previous courier declined the assignment. Your delivery is open for another courier.'
      );
      res.json({ delivery: sanitizeDeliveryRecord({ ...delivery, ...patch }) });
    })
  );

  app.patch(
    '/api/deliveries/:id/status',
    requireAuth,
    requireRole(['personnel']),
    wrap(async (req, res) => {
      const user = req.authUser!;
      const { ref, delivery } = await loadDelivery(req.params.id);
      if (delivery.deliveryPersonnelId && delivery.deliveryPersonnelId !== user.id) {
        res.status(403).json({ error: 'Only the assigned delivery personnel can update status.' });
        return;
      }
      const nextStatus = req.body?.status as DeliveryStatus;
      if (!DELIVERY_STATUS_FLOW.includes(nextStatus)) {
        res.status(400).json({ error: 'Invalid delivery status.' });
        return;
      }
      if (delivery.status === 'Delivered' || delivery.status === 'Cancelled') {
        res.status(400).json({ error: 'Delivery has already ended.' });
        return;
      }

      const now = nowIso();
      const patch: Partial<DeliveryRecord> = { status: nextStatus };
      if (!delivery.deliveryPersonnelId) {
        patch.deliveryPersonnelId = user.id;
        patch.deliveryPersonnelName = user.fullName;
      }
      if (nextStatus === 'Accepted' && !delivery.acceptedAt) patch.acceptedAt = now;
      if (nextStatus === 'Picked Up') patch.pickedUpAt = delivery.pickedUpAt ?? now;
      if (nextStatus === 'Delivered') {
        patch.deliveredAt = now;
        patch.trackingActive = false;
        patch.latestPersonnelLocation = null;
      }
      if (nextStatus === 'Cancelled') {
        patch.cancelledAt = now;
        patch.trackingActive = false;
        patch.latestPersonnelLocation = null;
      }
      await ref.update(patch);

      await notifyUserDeliveryEvent(
        delivery.donorId,
        user.fullName,
        `Delivery Update (${nextStatus}): ${delivery.donationTitle}`,
        `Delivery status for "${delivery.donationTitle}" is now ${nextStatus}.`
      );
      await notifyUserDeliveryEvent(
        delivery.receiverId,
        user.fullName,
        `Delivery Update (${nextStatus}): ${delivery.donationTitle}`,
        `Your delivery for "${delivery.donationTitle}" is now: ${nextStatus}.`
      );
      res.json({ delivery: sanitizeDeliveryRecord({ ...delivery, ...patch }) });
    })
  );

  app.post(
    '/api/deliveries/:id/donor-handover',
    requireAuth,
    wrap(async (req, res) => {
      const user = req.authUser!;
      const { ref, delivery } = await loadDelivery(req.params.id);
      if (delivery.donorId !== user.id) {
        res.status(403).json({ error: 'Only the donor can confirm handover of this donation.' });
        return;
      }
      if (delivery.status === 'Cancelled') {
        res.status(400).json({ error: 'Cancelled deliveries cannot be handed over.' });
        return;
      }
      await ref.update({ donorHandoverConfirmed: true });
      if (delivery.deliveryPersonnelId) {
        await notifyUserDeliveryEvent(
          delivery.deliveryPersonnelId,
          user.fullName,
          `Handover Confirmed: ${delivery.donationTitle}`,
          `${user.fullName} confirmed the donation has been handed over to delivery personnel.`
        );
      }
      await notifyUserDeliveryEvent(
        delivery.receiverId,
        user.fullName,
        `Donor Handover Confirmed: ${delivery.donationTitle}`,
        `${user.fullName} confirmed handover of "${delivery.donationTitle}" to the courier.`
      );
      res.json({ delivery: sanitizeDeliveryRecord({ ...delivery, donorHandoverConfirmed: true }) });
    })
  );

  app.post(
    '/api/deliveries/:id/receiver-receipt',
    requireAuth,
    wrap(async (req, res) => {
      const user = req.authUser!;
      const { ref, delivery } = await loadDelivery(req.params.id);
      if (delivery.receiverId !== user.id) {
        res.status(403).json({ error: 'Only the receiver can confirm receipt of this delivery.' });
        return;
      }
      if (delivery.status === 'Cancelled') {
        res.status(400).json({ error: 'Cancelled deliveries cannot be confirmed.' });
        return;
      }
      const patch: Partial<DeliveryRecord> = {
        receiverReceiptConfirmed: true,
        trackingActive: false,
        latestPersonnelLocation: null,
      };
      if (delivery.status !== 'Delivered') {
        patch.status = 'Delivered';
        patch.deliveredAt = nowIso();
      }
      await ref.update(patch);

      await notifyUserDeliveryEvent(
        delivery.donorId,
        user.fullName,
        `Donation Received: ${delivery.donationTitle}`,
        `${user.fullName} confirmed safe receipt of "${delivery.donationTitle}". Live GPS tracking has ended.`
      );
      if (delivery.deliveryPersonnelId) {
        await notifyUserDeliveryEvent(
          delivery.deliveryPersonnelId,
          user.fullName,
          `Delivery Confirmed: ${delivery.donationTitle}`,
          `${user.fullName} confirmed receipt. GPS tracking has stopped.`
        );
      }
      res.json({ delivery: sanitizeDeliveryRecord({ ...delivery, ...patch }) });
    })
  );

  app.post(
    '/api/deliveries/:id/location',
    requireAuth,
    requireRole(['personnel']),
    wrap(async (req, res) => {
      const user = req.authUser!;
      const { ref, delivery } = await loadDelivery(req.params.id);
      if (delivery.deliveryPersonnelId && delivery.deliveryPersonnelId !== user.id) {
        res.status(403).json({ error: 'Only the assigned delivery personnel can share GPS location.' });
        return;
      }
      if (!ACTIVE_DELIVERY_TRACKING_STATUSES.includes(delivery.status)) {
        res.status(409).json({
          error: 'GPS tracking is strictly restricted to active deliveries (Accepted through On the Way).',
        });
        return;
      }
      const coords = parseValidCoordinates(req.body);
      if (!coords) {
        res.status(400).json({ error: 'Valid GPS latitude and longitude are required.' });
        return;
      }
      const accuracyMeters = Number.isFinite(Number(req.body?.accuracyMeters))
        ? Math.round(Number(req.body.accuracyMeters))
        : undefined;

      const patch: Partial<DeliveryRecord> = {
        trackingActive: true,
        latestPersonnelLocation: {
          lat: coords.lat,
          lng: coords.lng,
          ...(accuracyMeters !== undefined ? { accuracyMeters } : {}),
          updatedAt: nowIso(),
        },
      };
      if (!delivery.deliveryPersonnelId) {
        patch.deliveryPersonnelId = user.id;
        patch.deliveryPersonnelName = user.fullName;
      }
      await ref.update(patch);
      res.json({ delivery: sanitizeDeliveryRecord({ ...delivery, ...patch }) });
    })
  );

  app.post(
    '/api/deliveries/:id/stop-tracking',
    requireAuth,
    requireRole(['personnel']),
    wrap(async (req, res) => {
      const user = req.authUser!;
      const { ref, delivery } = await loadDelivery(req.params.id);
      if (delivery.deliveryPersonnelId && delivery.deliveryPersonnelId !== user.id) {
        res.status(403).json({ error: 'Only the assigned delivery personnel can stop tracking.' });
        return;
      }
      await ref.update({ trackingActive: false, latestPersonnelLocation: null });
      res.json({
        delivery: sanitizeDeliveryRecord({ ...delivery, trackingActive: false, latestPersonnelLocation: null }),
      });
    })
  );

  // =========================================================================
  // Organization Premium + Personnel verification
  // =========================================================================
  app.get(
    '/api/premium/overview',
    requireAuth,
    wrap(async (req, res) => {
      const user = req.authUser!;
      const eligible = user.role === 'organization';

      let request: OrganizationPremiumRequest | null = null;
      if (eligible) {
        const reqSnap = await db.collection('organizationRequests').doc(user.id).get();
        request = reqSnap.exists ? withId<OrganizationPremiumRequest>(reqSnap) : null;
      }

      const foodClaims = await db.collection('claims').where('category', '==', 'food').count().get();
      const itemListings = await db.collection('donations').where('category', '==', 'items').count().get();

      const lbSnap = await db.collection('leaderboard').get();
      const leaderboard = lbSnap.empty
        ? DEFAULT_LEADERBOARD
        : lbSnap.docs.map((d) => d.data() as LeaderboardEntry).sort((a, b) => a.rank - b.rank);

      res.json({
        eligible,
        request,
        ecologicalImpact: {
          mealsDiverted: 420 + foodClaims.data().count * 3,
          itemsReused: 185 + itemListings.data().count,
          co2SavedKg: 1240,
          wasteDivertedKg: 615,
        },
        leaderboard,
        apiEndpointBase: `${
          process.env.APP_URL ||
          (process.env.VERCEL_PROJECT_PRODUCTION_URL
            ? `https://${process.env.VERCEL_PROJECT_PRODUCTION_URL}`
            : 'http://localhost:3000')
        }/api/donations`,
      });
    })
  );

  app.post(
    '/api/premium/request',
    requireAuth,
    requireRole(['organization']),
    wrap(async (req, res) => {
      const user = req.authUser!;
      const organizationName = typeof req.body?.organizationName === 'string' ? req.body.organizationName.trim() : '';
      const officialEmail = typeof req.body?.officialEmail === 'string' ? req.body.officialEmail.trim() : '';
      const mobileNumber = typeof req.body?.mobileNumber === 'string' ? req.body.mobileNumber.trim() : '';
      const organizationAddress =
        typeof req.body?.organizationAddress === 'string' ? req.body.organizationAddress.trim() : '';

      if (
        organizationName.length < 2 ||
        !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(officialEmail) ||
        mobileNumber.length < 7 ||
        organizationAddress.length < 5
      ) {
        res.status(400).json({
          error: 'Please provide organization name, valid official email, mobile number, and address.',
        });
        return;
      }

      const ref = db.collection('organizationRequests').doc(user.id);
      const snap = await ref.get();
      const fields = { organizationName, officialEmail, mobileNumber, organizationAddress };

      let record: OrganizationPremiumRequest;
      if (snap.exists) {
        await ref.update(fields);
        record = { ...withId<OrganizationPremiumRequest>(snap), ...fields };
      } else {
        // Verification badge kabhi auto-approve nahi hota
        const data = {
          userId: user.id,
          ...fields,
          premiumStatus: 'pending_billing',
          verificationStatus: 'pending_review',
          apiKeyPrefix: `lt_org_${crypto.randomBytes(3).toString('hex')}`,
          createdAt: nowIso(),
        };
        await ref.set(data);
        record = { id: user.id, ...data } as OrganizationPremiumRequest;
      }

      await db.collection('users').doc(user.id).update({ organizationName, hasPremium: true });

      res.status(201).json({
        request: record,
        message:
          'Organization Premium application submitted. Verification badge approval is reviewed separately by platform personnel.',
      });
    })
  );

  app.get(
    '/api/personnel/verifications',
    requireAuth,
    requireRole(['personnel']),
    wrap(async (_req, res) => {
      const snap = await db.collection('organizationRequests').limit(300).get();
      res.json({ requests: snap.docs.map((d) => withId<OrganizationPremiumRequest>(d)) });
    })
  );

  app.post(
    '/api/personnel/verifications/:id/decision',
    requireAuth,
    requireRole(['personnel']),
    wrap(async (req, res) => {
      const ref = db.collection('organizationRequests').doc(req.params.id);
      const snap = await ref.get();
      if (!snap.exists) {
        res.status(404).json({ error: 'Verification request not found.' });
        return;
      }
      const decision = req.body?.decision;
      if (decision !== 'approved' && decision !== 'rejected') {
        res.status(400).json({ error: 'Decision must be approved or rejected.' });
        return;
      }

      const target = withId<OrganizationPremiumRequest>(snap);
      const verified = decision === 'approved';

      const batch = db.batch();
      batch.update(ref, { verificationStatus: decision });
      batch.update(db.collection('users').doc(target.userId), { isVerified: verified });
      const theirDonations = await db.collection('donations').where('donorId', '==', target.userId).limit(300).get();
      theirDonations.docs.forEach((d) => batch.update(d.ref, { donorVerified: verified }));
      await batch.commit();

      res.json({ request: { ...target, verificationStatus: decision } });
    })
  );

  // =========================================================================
  // Profile
  // =========================================================================
  app.patch(
    '/api/profile',
    requireAuth,
    wrap(async (req, res) => {
      const user = req.authUser!;
      const fullName = typeof req.body?.fullName === 'string' ? req.body.fullName.trim() : '';
      const rawPhoto = req.body?.photoUrl;
      const photoUrl = rawPhoto === null ? null : isSafeImageUrl(rawPhoto);

      if (fullName.length < 2) {
        res.status(400).json({ error: 'Full name must be at least 2 characters.' });
        return;
      }

      const update: Record<string, unknown> = { fullName };
      if (rawPhoto === null || photoUrl !== null) update.photoUrl = photoUrl;

      const batch = db.batch();
      batch.update(db.collection('users').doc(user.id), update);
      if (user.role !== 'organization') {
        const mine = await db.collection('donations').where('donorId', '==', user.id).limit(300).get();
        mine.docs.forEach((d) => batch.update(d.ref, { donorName: fullName }));
      }
      await batch.commit();

      res.json({ user: sanitizeUser({ ...user, fullName, photoUrl: (update.photoUrl as string | null | undefined) ?? user.photoUrl }) });
    })
  );

  // Food expiry trigger: Vercel Cron (GET + "Authorization: Bearer <CRON_SECRET>") ya
  // koi bhi external cron (POST + "x-cron-secret: <CRON_SECRET>").
  app.all(
    '/api/internal/food-expiry',
    wrap(async (req, res) => {
      const secret = process.env.CRON_SECRET;
      const provided =
        (typeof req.headers['x-cron-secret'] === 'string' ? req.headers['x-cron-secret'] : '') ||
        bearerToken(req) ||
        '';
      if (!secret || provided !== secret) {
        res.status(403).json({ error: 'Forbidden.' });
        return;
      }
      await evaluateFoodTimeRules();
      res.json({ ok: true });
    })
  );

  // =========================================================================
  // Unknown /api routes + error handler (hamesha JSON, kabhi HTML nahi)
  // =========================================================================
    app.use('/api', (req: Request, res: Response) => {
    console.warn(`API 404: ${req.method} ${req.originalUrl}`);
    res.status(404).json({ error: `API route not found: ${req.method} ${req.originalUrl}` });
  });

  // eslint-disable-next-line @typescript-eslint/no-unused-vars
  app.use((err: any, _req: Request, res: Response, _next: NextFunction) => {
    const status = typeof err?.status === 'number' && err.status >= 400 && err.status < 500 ? err.status : 500;
    if (status === 500) console.error(err);
    if (res.headersSent) return;
    res.status(status).json({
      error:
        status === 413
          ? 'Request body is too large.'
          : status === 500
            ? 'Something went wrong on the server.'
            : 'Invalid request.',
    });
  });

  return app;
}
