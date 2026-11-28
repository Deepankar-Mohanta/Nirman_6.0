import { adminAuth, db, getBucket } from './server/firebase.ts'; // pehla import hona zaroori hai (env load karta hai)
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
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
} from './src/types/platform.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT || 3000);
const IS_PRODUCTION = process.env.NODE_ENV === 'production';
const HOUR_MS = 60 * 60 * 1000;

// Hackathon shortcut: in emails se signup karne wale ko 'personnel' (admin/delivery) role milega.
const PERSONNEL_EMAILS = (process.env.PERSONNEL_EMAILS ?? '')
  .split(',')
  .map((s) => s.trim().toLowerCase())
  .filter(Boolean);

// Demo ke liye dashboard ka role-switch chalu rakhna ho to .env.local mein ENABLE_ROLE_SWITCH=true
const ENABLE_ROLE_SWITCH = process.env.ENABLE_ROLE_SWITCH === 'true';

const SELF_SERVICE_ROLES: readonly UserRole[] = ['donor', 'receiver', 'organization'];
const ALL_ROLES: readonly UserRole[] = ['donor', 'receiver', 'personnel', 'organization'];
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
    isDemo: false,
    hasPremium: Boolean(user.hasPremium),
    organizationName: user.organizationName,
  };
}

function isSafeImageUrl(url: unknown): string | null {
  if (typeof url !== 'string' || url.trim().length === 0) return null;
  const trimmed = url.trim();
  if (/^data:image\/(png|jpeg|jpg|webp|gif);base64,[A-Za-z0-9+/=]+$/.test(trimmed)) {
    return trimmed.length <= 2_500_000 ? trimmed : null;
  }
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol === 'https:' || parsed.protocol === 'http:') return parsed.toString();
  } catch {
    return null;
  }
  return null;
}

// ---------------------------------------------------------------------------
// Image storage
// Firestore doc limit 1MB hai. Isliye base64 photo ko Firebase Storage mein upload karke URL
// save karte hain. Storage na ho to chhoti photo (~600KB tak) seedha doc mein rakh dete hain.
// ---------------------------------------------------------------------------
class ImageStoreError extends Error {}
const INLINE_IMAGE_LIMIT = 800_000;

async function storeImage(url: string, folder: 'donations' | 'avatars', ownerId: string): Promise<string> {
  const m = url.match(/^data:image\/(png|jpeg|jpg|webp|gif);base64,(.+)$/);
  if (!m) return url; // normal http(s) URL

  const bucket = getBucket();
  if (bucket) {
    try {
      const mime = m[1] === 'jpg' ? 'jpeg' : m[1];
      const ext = mime === 'jpeg' ? 'jpg' : mime;
      const filePath = `${folder}/${ownerId}/${crypto.randomUUID()}.${ext}`;
      const token = crypto.randomUUID();
      await bucket.file(filePath).save(Buffer.from(m[2], 'base64'), {
        resumable: false,
        contentType: `image/${mime}`,
        metadata: {
          cacheControl: 'public, max-age=31536000',
          metadata: { firebaseStorageDownloadTokens: token },
        },
      });
      return `https://firebasestorage.googleapis.com/v0/b/${bucket.name}/o/${encodeURIComponent(filePath)}?alt=media&token=${token}`;
    } catch (err) {
      console.error('Storage upload failed, falling back to inline image:', err);
    }
  }

  if (url.length <= INLINE_IMAGE_LIMIT) return url;
  throw new ImageStoreError(
    'Photo is too large. Please use a smaller photo (under ~600 KB) or enable Firebase Storage.'
  );
}

async function storeImageOr400(
  res: Response,
  url: string,
  folder: 'donations' | 'avatars',
  ownerId: string
): Promise<string | null> {
  try {
    return await storeImage(url, folder, ownerId);
  } catch (err) {
    if (err instanceof ImageStoreError) {
      res.status(400).json({ error: err.message });
      return null;
    }
    throw err;
  }
}

function bearerToken(req: Request): string | null {
  const h = req.headers.authorization;
  if (!h || !h.startsWith('Bearer ')) return null;
  return h.slice(7).trim() || null;
}

// ---------------------------------------------------------------------------
// Geo / Delivery helpers
// ---------------------------------------------------------------------------
function parseValidCoordinates(raw: unknown): { lat: number; lng: number } | null {
  if (!raw || typeof raw !== 'object') return null;
  const obj = raw as Record<string, unknown>;
  const lat = Number(obj.lat);
  const lng = Number(obj.lng);
  if (
    !Number.isFinite(lat) ||
    !Number.isFinite(lng) ||
    lat < -90 ||
    lat > 90 ||
    lng < -180 ||
    lng > 180
  ) {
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

// Live location sirf active delivery statuses mein dikhti hai
function sanitizeDeliveryRecord(delivery: DeliveryRecord): DeliveryRecord {
  const isTrackingAllowed =
    delivery.trackingActive && ACTIVE_DELIVERY_TRACKING_STATUSES.includes(delivery.status);
  return {
    ...delivery,
    trackingActive: isTrackingAllowed,
    latestPersonnelLocation: isTrackingAllowed ? delivery.latestPersonnelLocation : null,
  };
}

type NewMessage = Omit<PlatformMessage, 'id'>;

function deliveryMessage(recipientId: string, senderName: string, subject: string, body: string): NewMessage {
  return { recipientId, senderName, subject, body, kind: 'delivery', unread: true, createdAt: nowIso() };
}

function queueMessages(batch: FirebaseFirestore.WriteBatch, msgs: Array<NewMessage | null | undefined>): void {
  for (const m of msgs) {
    if (m && m.recipientId) batch.set(db.collection('messages').doc(), m);
  }
}

async function loadDelivery(id: string) {
  const ref = db.collection('deliveries').doc(id);
  const snap = await ref.get();
  if (!snap.exists) return null;
  return { ref, delivery: withId<DeliveryRecord>(snap) };
}

async function getSavedPickup(donationId: string) {
  const snap = await db.collection('donationPickups').doc(donationId).get();
  return snap.exists
    ? (snap.data() as { lat: number; lng: number; source: 'gps' | 'manual' })
    : undefined;
}

// ---------------------------------------------------------------------------
// Auth middleware (Firebase ID token verify)
// ---------------------------------------------------------------------------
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
async function evaluateFoodTimeRules(): Promise<void> {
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
        body: `It has been over 4 hours since "${l.title}" was cooked. It is no longer eligible for human donation. You may consider composting where appropriate; please inspect the food yourself first, as Lives Transformed does not automatically classify food as safe or suitable for composting.`,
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
async function maybeEvaluateFoodRules(): Promise<void> {
  if (Date.now() - lastEvalAt < 30_000) return;
  lastEvalAt = Date.now();
  try {
    await evaluateFoodTimeRules();
  } catch (err) {
    console.error('Food rule evaluation failed:', err);
  }
}

setInterval(() => void maybeEvaluateFoodRules(), 60_000).unref();

// ---------------------------------------------------------------------------
// Optional demo data (sirf SEED_DEMO_DATA=true par, aur sirf jab donations khaali ho)
// ---------------------------------------------------------------------------
async function seedIfEmpty(): Promise<void> {
  if (process.env.SEED_DEMO_DATA !== 'true') return;
  const existing = await db.collection('donations').limit(1).get();
  if (!existing.empty) return;

  const now = Date.now();
  const seed: DonationListing[] = [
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
  ];

  const batch = db.batch();
  for (const { id, ...data } of seed) batch.set(db.collection('donations').doc(id), data);
  await batch.commit();
  console.log('Seeded demo donations.');
}

// ---------------------------------------------------------------------------
async function startServer() {
  const app = express();
  app.use(express.json({ limit: '6mb' }));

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

      let role: UserRole = SELF_SERVICE_ROLES.includes(requestedRole) ? requestedRole : 'donor';
      if (email && PERSONNEL_EMAILS.includes(email)) role = 'personnel';

      const user: Omit<StoredUser, 'id'> & { createdAt: string } = {
        fullName,
        email,
        role,
        photoUrl: null,
        isVerified: false,
        isDemo: false,
        hasPremium: false,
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

  // Demo ke liye role switch (purane /api/demo-auth/role ki jagah).
  // Sirf ENABLE_ROLE_SWITCH=true hone par chalega. Production mein band rakho.
  app.post(
    ['/api/auth/role', '/api/demo-auth/role'],
    requireAuth,
    wrap(async (req, res) => {
      if (!ENABLE_ROLE_SWITCH) {
        res.status(403).json({ error: 'Role switching is disabled.' });
        return;
      }
      const role = req.body?.role;
      if (!ALL_ROLES.includes(role)) {
        res.status(400).json({ error: 'Invalid role selected.' });
        return;
      }
      const user = req.authUser!;
      const update: Record<string, unknown> = { role };
      let organizationName = user.organizationName;
      if (role === 'organization' && !organizationName) {
        organizationName = `${user.fullName} Foundation`;
        update.organizationName = organizationName;
      }
      await db.collection('users').doc(user.id).update(update);
      res.json({
        token: bearerToken(req),
        user: sanitizeUser({ ...user, role, organizationName }),
        provider: 'firebase',
      });
    })
  );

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

      const rawItemCategory = req.query.itemCategory;
      const itemCategories = (
        Array.isArray(rawItemCategory)
          ? rawItemCategory.flatMap((v) => String(v).split(','))
          : typeof rawItemCategory === 'string'
            ? rawItemCategory.split(',')
            : []
      )
        .map((s) => s.trim())
        .filter((s) => s.length > 0 && s !== 'all');

      // Sirf equality filters (composite index ki zaroorat nahi), sorting memory mein
      let query: FirebaseFirestore.Query = db.collection('donations');
      query = mine ? query.where('donorId', '==', user.id) : query.where('status', '==', 'active');
      if (category === 'food' || category === 'items') query = query.where('category', '==', category);

      const snap = await query.limit(300).get();
      let list = snap.docs.map((d) => withId<DonationListing>(d));

      if (category === 'items' && itemCategories.length > 0) {
        list = list.filter((d) => d.itemCategory && itemCategories.includes(d.itemCategory));
      }

      if (q) {
        list = list.filter(
          (d) =>
            d.title.toLowerCase().includes(q) ||
            (d.description ?? '').toLowerCase().includes(q) ||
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
      const rawImage = isSafeImageUrl(req.body?.imageUrl);

      if (category !== 'food' && category !== 'items') {
        res.status(400).json({ error: 'Donation category must be either food or items.' });
        return;
      }
      if (title.length < 2 || !quantity || !location) {
        res.status(400).json({ error: 'Please provide a valid title, quantity, and location.' });
        return;
      }
      if (!rawImage) {
        res.status(400).json({ error: 'A photograph is required for all donation listings.' });
        return;
      }

      const rawPickupCoords = parseValidCoordinates(req.body?.pickupCoordinates);
      const pickupSource: 'gps' | 'manual' =
        req.body?.pickupCoordinates?.source === 'gps' ? 'gps' : 'manual';

      const donorName =
        user.role === 'organization' && user.organizationName ? user.organizationName : user.fullName;
      const ref = db.collection('donations').doc();

      const savePickup = (batch: FirebaseFirestore.WriteBatch) => {
        if (rawPickupCoords) {
          batch.set(db.collection('donationPickups').doc(ref.id), {
            lat: rawPickupCoords.lat,
            lng: rawPickupCoords.lng,
            source: pickupSource,
          });
        }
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

        const imageUrl = await storeImageOr400(res, rawImage, 'donations', user.id);
        if (!imageUrl) return;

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

        const batch = db.batch();
        batch.set(ref, data);
        savePickup(batch);
        await batch.commit();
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

      const imageUrl = await storeImageOr400(res, rawImage, 'donations', user.id);
      if (!imageUrl) return;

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

      const batch = db.batch();
      batch.set(ref, data);
      savePickup(batch);
      await batch.commit();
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
      const batch = db.batch();
      batch.delete(ref);
      batch.delete(db.collection('donationPickups').doc(req.params.id));
      await batch.commit();
      res.json({ ok: true });
    })
  );

  // =========================================================================
  // Claims (+ optional GPS delivery request)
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
      const destination = deliveryNeeded ? parseGeoPointData(req.body?.destinationLocation) : null;
      if (deliveryNeeded && !destination) {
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

      // Delivery record (agar receiver ne delivery maangi hai)
      let delivery: DeliveryRecord | undefined;
      const deliveryMsgs: NewMessage[] = [];
      if (deliveryNeeded && destination) {
        const saved = await getSavedPickup(listing.id);
        delivery = {
          id: `del-${crypto.randomUUID().slice(0, 8)}`,
          donationId: listing.id,
          donationTitle: listing.title,
          donationCategory: listing.category,
          donorId: listing.donorId,
          donorName: listing.donorName,
          receiverId: user.id,
          receiverName: user.fullName,
          deliveryPersonnelId: null,
          deliveryPersonnelName: null,
          pickupLocation: {
            lat: saved?.lat ?? 28.6139,
            lng: saved?.lng ?? 77.209,
            address: listing.location,
            source: saved?.source ?? 'manual',
          },
          destinationLocation: destination,
          status: 'Requested',
          createdAt: nowIso(),
          donorHandoverConfirmed: false,
          receiverReceiptConfirmed: false,
          trackingActive: false,
          latestPersonnelLocation: null,
          notes: note,
        };
        deliveryMsgs.push(
          deliveryMessage(
            listing.donorId,
            user.fullName,
            `Delivery Requested: ${listing.title}`,
            `${user.fullName} requested delivery for "${listing.title}". Open Deliveries to review pickup coordinates and confirm handover once delivery personnel arrives.`
          ),
          deliveryMessage(
            user.id,
            'Lives Transformed Dispatch',
            `Delivery Request Created: ${listing.title}`,
            `Your delivery request (${delivery.id}) is queued for delivery personnel assignment.`
          )
        );
      }

      const claimRef = db.collection('claims').doc();
      const batch = db.batch();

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
          note,
          createdAt: nowIso(),
          ...(delivery ? { deliveryId: delivery.id } : {}),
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
        if (delivery) batch.set(db.collection('deliveries').doc(delivery.id), delivery);
        queueMessages(batch, deliveryMsgs);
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
        note,
        createdAt: nowIso(),
        ...(delivery ? { deliveryId: delivery.id } : {}),
      };
      batch.set(claimRef, claim);
      if (delivery) batch.set(db.collection('deliveries').doc(delivery.id), delivery);
      queueMessages(batch, deliveryMsgs);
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
  // Organization Premium + Personnel verification
  // =========================================================================
  app.get(
    '/api/premium/overview',
    requireAuth,
    wrap(async (req, res) => {
      const user = req.authUser!;
      const eligible = user.role === 'organization';

      let request: OrganizationPremiumRequest | null = null;
      const reqSnap = await db.collection('organizationRequests').doc(user.id).get();
      const existingReq = reqSnap.exists ? withId<OrganizationPremiumRequest>(reqSnap) : null;
      if (existingReq && !user.hasPremium) {
        await db.collection('users').doc(user.id).update({ hasPremium: true });
      }
      if (eligible) request = existingReq;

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
        apiEndpointBase: `${process.env.APP_URL || 'http://localhost:3000'}/api/donations`,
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
        user: sanitizeUser({ ...user, organizationName, hasPremium: true }),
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

      if (fullName.length < 2) {
        res.status(400).json({ error: 'Full name must be at least 2 characters.' });
        return;
      }

      const update: Record<string, unknown> = { fullName };
      let nextPhoto = user.photoUrl ?? null;

      if (rawPhoto === null) {
        update.photoUrl = null;
        nextPhoto = null;
      } else {
        const safe = isSafeImageUrl(rawPhoto);
        if (safe) {
          const stored = await storeImageOr400(res, safe, 'avatars', user.id);
          if (!stored) return;
          update.photoUrl = stored;
          nextPhoto = stored;
        }
      }

      const batch = db.batch();
      batch.update(db.collection('users').doc(user.id), update);
      if (user.role !== 'organization') {
        const mine = await db.collection('donations').where('donorId', '==', user.id).limit(300).get();
        mine.docs.forEach((d) => batch.update(d.ref, { donorName: fullName }));
      }
      await batch.commit();

      res.json({ user: sanitizeUser({ ...user, fullName, photoUrl: nextPhoto }) });
    })
  );

  // =========================================================================
  // GPS-Based Donation Delivery Workflow (Role-Isolated & Privacy-Enforced)
  // =========================================================================
  app.get(
    '/api/deliveries',
    requireAuth,
    wrap(async (req, res) => {
      const user = req.authUser!;
      const col = db.collection('deliveries');

      const queries = [
        col.where('donorId', '==', user.id).limit(200).get(),
        col.where('receiverId', '==', user.id).limit(200).get(),
      ];
      if (user.role === 'personnel') {
        queries.push(
          col.where('deliveryPersonnelId', '==', user.id).limit(200).get(),
          col.where('status', 'in', ['Requested', 'Assigned']).limit(200).get()
        );
      }

      const snaps = await Promise.all(queries);
      const merged = new Map<string, DeliveryRecord>();
      for (const s of snaps) for (const d of s.docs) merged.set(d.id, withId<DeliveryRecord>(d));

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
      const listing = listingSnap.exists ? withId<DonationListing>(listingSnap) : undefined;
      const saved = listing ? await getSavedPickup(listing.id) : undefined;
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

      const record: DeliveryRecord = {
        id: `del-${crypto.randomUUID().slice(0, 8)}`,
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

      const batch = db.batch();
      batch.set(db.collection('deliveries').doc(record.id), record);
      queueMessages(batch, [
        deliveryMessage(
          record.donorId,
          user.fullName,
          `Delivery Requested: ${record.donationTitle}`,
          `${user.fullName} requested GPS delivery from ${record.pickupLocation.address} to ${record.destinationLocation.address}.`
        ),
      ]);
      await batch.commit();

      res.status(201).json({ delivery: sanitizeDeliveryRecord(record) });
    })
  );

  app.patch(
    '/api/deliveries/:id/pickup-location',
    requireAuth,
    wrap(async (req, res) => {
      const found = await loadDelivery(req.params.id);
      if (!found) {
        res.status(404).json({ error: 'Delivery record not found.' });
        return;
      }
      const { ref, delivery } = found;
      const user = req.authUser!;
      if (delivery.donorId !== user.id && user.role !== 'personnel') {
        res.status(403).json({ error: 'Only the donor or authorized personnel can update pickup location.' });
        return;
      }
      const parsed = parseGeoPointData(req.body?.pickupLocation, delivery.pickupLocation.address);
      if (!parsed) {
        res.status(400).json({ error: 'Please provide valid coordinates and pickup address.' });
        return;
      }
      delivery.pickupLocation = parsed;
      await ref.set(delivery);
      res.json({ delivery: sanitizeDeliveryRecord(delivery) });
    })
  );

  app.post(
    '/api/deliveries/:id/assign',
    requireAuth,
    requireRole(['personnel']),
    wrap(async (req, res) => {
      const found = await loadDelivery(req.params.id);
      if (!found) {
        res.status(404).json({ error: 'Delivery record not found.' });
        return;
      }
      const { ref, delivery } = found;
      const user = req.authUser!;

      const requestedPersonnelId =
        typeof req.body?.personnelId === 'string' && req.body.personnelId.trim()
          ? req.body.personnelId.trim()
          : user.id;
      let target: StoredUser = user;
      if (requestedPersonnelId !== user.id) {
        const targetSnap = await db.collection('users').doc(requestedPersonnelId).get();
        if (targetSnap.exists) target = withId<StoredUser>(targetSnap);
      }

      delivery.deliveryPersonnelId = target.id;
      delivery.deliveryPersonnelName = target.fullName;
      delivery.status = 'Assigned';
      delivery.assignedAt = nowIso();

      const batch = db.batch();
      batch.set(ref, delivery);
      queueMessages(batch, [
        deliveryMessage(
          delivery.donorId,
          'Lives Transformed Dispatch',
          `Delivery Assigned: ${delivery.donationTitle}`,
          `${target.fullName} has been assigned to pick up "${delivery.donationTitle}".`
        ),
        deliveryMessage(
          delivery.receiverId,
          'Lives Transformed Dispatch',
          `Delivery Assigned: ${delivery.donationTitle}`,
          `${target.fullName} has been assigned to deliver "${delivery.donationTitle}".`
        ),
      ]);
      await batch.commit();

      res.json({ delivery: sanitizeDeliveryRecord(delivery) });
    })
  );

  app.post(
    '/api/deliveries/:id/accept',
    requireAuth,
    requireRole(['personnel']),
    wrap(async (req, res) => {
      const found = await loadDelivery(req.params.id);
      if (!found) {
        res.status(404).json({ error: 'Delivery record not found.' });
        return;
      }
      const { ref, delivery } = found;
      if (delivery.status === 'Delivered' || delivery.status === 'Cancelled') {
        res.status(400).json({ error: 'Completed or cancelled deliveries cannot be accepted.' });
        return;
      }
      const user = req.authUser!;
      delivery.deliveryPersonnelId = user.id;
      delivery.deliveryPersonnelName = user.fullName;
      delivery.status = 'Accepted';
      delivery.acceptedAt = nowIso();

      const batch = db.batch();
      batch.set(ref, delivery);
      queueMessages(batch, [
        deliveryMessage(
          delivery.donorId,
          user.fullName,
          `Delivery Accepted: ${delivery.donationTitle}`,
          `${user.fullName} accepted the delivery assignment and will coordinate pickup.`
        ),
        deliveryMessage(
          delivery.receiverId,
          user.fullName,
          `Delivery Accepted: ${delivery.donationTitle}`,
          `${user.fullName} accepted your delivery request. Live tracking will activate once GPS sharing starts.`
        ),
      ]);
      await batch.commit();

      res.json({ delivery: sanitizeDeliveryRecord(delivery) });
    })
  );

  app.post(
    '/api/deliveries/:id/decline',
    requireAuth,
    requireRole(['personnel']),
    wrap(async (req, res) => {
      const found = await loadDelivery(req.params.id);
      if (!found) {
        res.status(404).json({ error: 'Delivery record not found.' });
        return;
      }
      const { ref, delivery } = found;
      if (delivery.status === 'Delivered' || delivery.status === 'Cancelled') {
        res.status(400).json({ error: 'Completed or cancelled deliveries cannot be declined.' });
        return;
      }
      delivery.deliveryPersonnelId = null;
      delivery.deliveryPersonnelName = null;
      delivery.status = 'Requested';
      delivery.trackingActive = false;
      delivery.latestPersonnelLocation = null;

      const batch = db.batch();
      batch.set(ref, delivery);
      queueMessages(batch, [
        deliveryMessage(
          delivery.receiverId,
          'Lives Transformed Dispatch',
          `Delivery Re-queued: ${delivery.donationTitle}`,
          'The previous courier declined the assignment. Your delivery is open for another courier.'
        ),
      ]);
      await batch.commit();

      res.json({ delivery: sanitizeDeliveryRecord(delivery) });
    })
  );

  app.patch(
    '/api/deliveries/:id/status',
    requireAuth,
    requireRole(['personnel']),
    wrap(async (req, res) => {
      const found = await loadDelivery(req.params.id);
      if (!found) {
        res.status(404).json({ error: 'Delivery record not found.' });
        return;
      }
      const { ref, delivery } = found;
      const user = req.authUser!;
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

      if (!delivery.deliveryPersonnelId) {
        delivery.deliveryPersonnelId = user.id;
        delivery.deliveryPersonnelName = user.fullName;
      }

      const ts = nowIso();
      delivery.status = nextStatus;

      if (nextStatus === 'Accepted' && !delivery.acceptedAt) delivery.acceptedAt = ts;
      if (nextStatus === 'Picked Up') delivery.pickedUpAt = delivery.pickedUpAt ?? ts;
      if (nextStatus === 'Delivered') {
        delivery.deliveredAt = ts;
        delivery.trackingActive = false;
        delivery.latestPersonnelLocation = null;
      }
      if (nextStatus === 'Cancelled') {
        delivery.cancelledAt = ts;
        delivery.trackingActive = false;
        delivery.latestPersonnelLocation = null;
      }

      const batch = db.batch();
      batch.set(ref, delivery);
      queueMessages(batch, [
        deliveryMessage(
          delivery.donorId,
          user.fullName,
          `Delivery Update (${nextStatus}): ${delivery.donationTitle}`,
          `Delivery status for "${delivery.donationTitle}" is now ${nextStatus}.`
        ),
        deliveryMessage(
          delivery.receiverId,
          user.fullName,
          `Delivery Update (${nextStatus}): ${delivery.donationTitle}`,
          `Your delivery for "${delivery.donationTitle}" is now: ${nextStatus}.`
        ),
      ]);
      await batch.commit();

      res.json({ delivery: sanitizeDeliveryRecord(delivery) });
    })
  );

  app.post(
    '/api/deliveries/:id/donor-handover',
    requireAuth,
    wrap(async (req, res) => {
      const found = await loadDelivery(req.params.id);
      if (!found) {
        res.status(404).json({ error: 'Delivery record not found.' });
        return;
      }
      const { ref, delivery } = found;
      const user = req.authUser!;
      if (delivery.donorId !== user.id) {
        res.status(403).json({ error: 'Only the donor can confirm handover of this donation.' });
        return;
      }
      if (delivery.status === 'Cancelled') {
        res.status(400).json({ error: 'Cancelled deliveries cannot be handed over.' });
        return;
      }
      delivery.donorHandoverConfirmed = true;

      const batch = db.batch();
      batch.set(ref, delivery);
      queueMessages(batch, [
        delivery.deliveryPersonnelId
          ? deliveryMessage(
              delivery.deliveryPersonnelId,
              user.fullName,
              `Handover Confirmed: ${delivery.donationTitle}`,
              `${user.fullName} confirmed the donation has been handed over to delivery personnel.`
            )
          : null,
        deliveryMessage(
          delivery.receiverId,
          user.fullName,
          `Donor Handover Confirmed: ${delivery.donationTitle}`,
          `${user.fullName} confirmed handover of "${delivery.donationTitle}" to the courier.`
        ),
      ]);
      await batch.commit();

      res.json({ delivery: sanitizeDeliveryRecord(delivery) });
    })
  );

  app.post(
    '/api/deliveries/:id/receiver-receipt',
    requireAuth,
    wrap(async (req, res) => {
      const found = await loadDelivery(req.params.id);
      if (!found) {
        res.status(404).json({ error: 'Delivery record not found.' });
        return;
      }
      const { ref, delivery } = found;
      const user = req.authUser!;
      if (delivery.receiverId !== user.id) {
        res.status(403).json({ error: 'Only the receiver can confirm receipt of this delivery.' });
        return;
      }
      if (delivery.status === 'Cancelled') {
        res.status(400).json({ error: 'Cancelled deliveries cannot be confirmed.' });
        return;
      }
      delivery.receiverReceiptConfirmed = true;
      if (delivery.status !== 'Delivered') {
        delivery.status = 'Delivered';
        delivery.deliveredAt = nowIso();
      }
      // Delivery complete hote hi live tracking band
      delivery.trackingActive = false;
      delivery.latestPersonnelLocation = null;

      const batch = db.batch();
      batch.set(ref, delivery);
      queueMessages(batch, [
        deliveryMessage(
          delivery.donorId,
          user.fullName,
          `Donation Received: ${delivery.donationTitle}`,
          `${user.fullName} confirmed safe receipt of "${delivery.donationTitle}". Live GPS tracking has ended.`
        ),
        delivery.deliveryPersonnelId
          ? deliveryMessage(
              delivery.deliveryPersonnelId,
              user.fullName,
              `Delivery Confirmed: ${delivery.donationTitle}`,
              `${user.fullName} confirmed receipt. GPS tracking has stopped.`
            )
          : null,
      ]);
      await batch.commit();

      res.json({ delivery: sanitizeDeliveryRecord(delivery) });
    })
  );

  app.post(
    '/api/deliveries/:id/location',
    requireAuth,
    requireRole(['personnel']),
    wrap(async (req, res) => {
      const found = await loadDelivery(req.params.id);
      if (!found) {
        res.status(404).json({ error: 'Delivery record not found.' });
        return;
      }
      const { ref, delivery } = found;
      const user = req.authUser!;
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

      if (!delivery.deliveryPersonnelId) {
        delivery.deliveryPersonnelId = user.id;
        delivery.deliveryPersonnelName = user.fullName;
      }

      delivery.trackingActive = true;
      delivery.latestPersonnelLocation = {
        lat: coords.lat,
        lng: coords.lng,
        ...(accuracyMeters !== undefined ? { accuracyMeters } : {}),
        updatedAt: nowIso(),
      };

      await ref.set(delivery);
      res.json({ delivery: sanitizeDeliveryRecord(delivery) });
    })
  );

  app.post(
    '/api/deliveries/:id/stop-tracking',
    requireAuth,
    requireRole(['personnel']),
    wrap(async (req, res) => {
      const found = await loadDelivery(req.params.id);
      if (!found) {
        res.status(404).json({ error: 'Delivery record not found.' });
        return;
      }
      const { ref, delivery } = found;
      const user = req.authUser!;
      if (delivery.deliveryPersonnelId && delivery.deliveryPersonnelId !== user.id) {
        res.status(403).json({ error: 'Only the assigned delivery personnel can stop tracking.' });
        return;
      }
      delivery.trackingActive = false;
      delivery.latestPersonnelLocation = null;
      await ref.set(delivery);
      res.json({ delivery: sanitizeDeliveryRecord(delivery) });
    })
  );

  // Optional: Cloud Scheduler / cron se food expiry trigger karne ke liye
  app.post(
    '/api/internal/food-expiry',
    wrap(async (req, res) => {
      if (!process.env.CRON_SECRET || req.headers['x-cron-secret'] !== process.env.CRON_SECRET) {
        res.status(403).json({ error: 'Forbidden.' });
        return;
      }
      await evaluateFoodTimeRules();
      res.json({ ok: true });
    })
  );

  // =========================================================================
  // Vite / Static Asset Serving
  // =========================================================================
  if (!IS_PRODUCTION) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req: Request, res: Response) => {
      const indexHtml = path.join(distDir, 'index.html');
      if (fs.existsSync(indexHtml)) {
        res.sendFile(indexHtml);
      } else {
        res.status(404).send('Build not found. Run npm run build.');
      }
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Server running on http://localhost:${PORT}`);
    seedIfEmpty().catch((err) => console.error('Seeding skipped:', err.message));
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});