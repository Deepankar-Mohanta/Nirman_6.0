export type UserRole = 'donor' | 'receiver' | 'personnel' | 'organization';

export type DonationCategory = 'food' | 'items';

export type ItemSubcategory =
  | 'Books and educational materials'
  | 'Clothing and fabrics'
  | 'Electronics'
  | 'Furniture'
  | 'Toys'
  | 'Household items'
  | 'Hygiene essentials'
  | 'Accessibility and mobility equipment'
  | 'School supplies'
  | 'Utensils and kitchen items';

export type ItemCondition = 'New' | 'Like New' | 'Good' | 'Fair';

export type ListingStatus = 'active' | 'inactive' | 'claimed' | 'expired_for_consumption';

export interface AuthUser {
  id: string;
  fullName: string;
  email: string;
  role: UserRole;
  photoUrl: string | null;
  isVerified: boolean;
  hasPremium?: boolean;
  isDemo: boolean;
  organizationName?: string;
}

export interface AuthSession {
  token: string;
  user: AuthUser;
  provider: 'demo' | 'firebase';
}

export interface DonationListing {
  id: string;
  donorId: string;
  donorName: string;
  donorRole: UserRole;
  donorVerified: boolean;
  category: DonationCategory;
  title: string;
  description: string;
  quantity: string;
  location: string;
  imageUrl: string | null;
  thumbnailKey: 'rice' | 'books' | 'clothes' | 'phone' | 'food' | 'item';
  createdAt: string;
  status: ListingStatus;
  // Food-specific fields
  cookedAt?: string;
  storageDetails?: string;
  compostNoticeSent?: boolean;
  // Item-specific fields
  itemCategory?: ItemSubcategory;
  condition?: ItemCondition;
}

export type DeliveryStatus =
  | 'Requested'
  | 'Assigned'
  | 'Accepted'
  | 'Arriving at Donor'
  | 'Picked Up'
  | 'On the Way'
  | 'Delivered'
  | 'Cancelled';

export interface GeoPointData {
  lat: number;
  lng: number;
  address: string;
  source: 'gps' | 'manual';
}

export interface PersonnelLiveLocation {
  lat: number;
  lng: number;
  accuracyMeters?: number;
  updatedAt: string;
}

export interface DeliveryRecord {
  id: string;
  donationId: string;
  donationTitle: string;
  donationCategory: DonationCategory;
  donorId: string;
  donorName: string;
  receiverId: string;
  receiverName: string;
  deliveryPersonnelId: string | null;
  deliveryPersonnelName: string | null;
  pickupLocation: GeoPointData;
  destinationLocation: GeoPointData;
  status: DeliveryStatus;
  createdAt: string;
  assignedAt?: string;
  acceptedAt?: string;
  pickedUpAt?: string;
  deliveredAt?: string;
  cancelledAt?: string;
  donorHandoverConfirmed: boolean;
  receiverReceiptConfirmed: boolean;
  trackingActive: boolean;
  latestPersonnelLocation: PersonnelLiveLocation | null;
  notes?: string;
  routeEtaMinutes?: number | null;
  routeDistanceKm?: number | null;
}

export interface ClaimRecord {
  id: string;
  donationId: string;
  donationTitle: string;
  category: DonationCategory;
  receiverId: string;
  receiverName: string;
  donorName: string;
  location: string;
  platformFeeInr: number;
  paymentStatus: 'not_required' | 'awaiting_payment_provider' | 'paid';
  claimStatus: 'requested' | 'pending_payment' | 'confirmed';
  deliveryId?: string;
  note?: string;
  createdAt: string;
}

export interface PlatformMessage {
  id: string;
  recipientId: string;
  senderName: string;
  subject: string;
  body: string;
  kind: 'message' | 'compost_suggestion' | 'verification' | 'claim' | 'delivery';
  unread: boolean;
  createdAt: string;
}

export interface OrganizationPremiumRequest {
  id: string;
  userId: string;
  organizationName: string;
  officialEmail: string;
  mobileNumber: string;
  organizationAddress: string;
  premiumStatus: 'active_trial' | 'pending_billing';
  verificationStatus: 'pending_review' | 'approved' | 'rejected';
  apiKeyPrefix?: string;
  createdAt: string;
}

export interface LeaderboardEntry {
  rank: number;
  organizationName: string;
  isVerified: boolean;
  donationsCompleted: number;
  co2SavedKg: number;
  peopleReached: number;
}

export interface PremiumOverview {
  eligible: boolean;
  request: OrganizationPremiumRequest | null;
  ecologicalImpact: {
    mealsDiverted: number;
    itemsReused: number;
    co2SavedKg: number;
    wasteDivertedKg: number;
  };
  leaderboard: LeaderboardEntry[];
  apiEndpointBase: string;
}
