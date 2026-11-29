export type UserRole = 'donor' | 'receiver' | 'personnel' | 'organization';

export type OrganizationType =
  | 'NGO'
  | 'Charity'
  | 'Community Organization'
  | 'Shelter'
  | 'Trust'
  | 'Other';

export type OrganizationAccountStatus =
  | 'pending_email_verification'
  | 'active'
  | 'suspended';

export interface PublicContactVisibility {
  showEmail: boolean;
  showPhone: boolean;
  showAddress: boolean;
}

export interface OrganizationProfile {
  organizationId: string;
  userId: string;
  organizationName: string;
  logoUrl: string;
  officialEmail: string;
  mobileNumber: string;
  city: string;
  state: string;
  address: string;
  location: string;
  organizationType: OrganizationType;
  accountStatus: OrganizationAccountStatus;
  emailVerified: boolean;
  verificationBadgeStatus: 'not_requested' | 'pending_review' | 'approved' | 'rejected';
  coverImage?: string;
  about?: string;
  mission?: string;
  websiteUrl?: string;
  socialLinks?: {
    twitter?: string;
    facebook?: string;
    instagram?: string;
    linkedin?: string;
  };
  publicContactVisibility?: PublicContactVisibility;
  acceptedCategories?: string[];
  published?: boolean;
  totalDonationsReceived?: number;
  campaignsCompleted?: number;
  achievements?: string[];
  acceptedTermsAt: string;
  createdAt: string;
  updatedAt: string;
}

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
  emailVerified?: boolean;
  hasPremium?: boolean;
  isDemo: boolean;
  organizationId?: string;
  organizationName?: string;
}

export interface AuthSession {
  token: string;
  user: AuthUser;
  organization?: OrganizationProfile;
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
  requestedAmount?: number;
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

export interface DemoSubscriptionInfo {
  active: boolean;
  subscriptionType: 'demo';
  price: number;
  currency: 'INR';
  activatedAt: string;
  label: string;
}

export interface OrganizationPremiumRequest {
  id: string;
  userId: string;
  organizationId?: string;
  organizationName: string;
  officialEmail: string;
  mobileNumber: string;
  organizationAddress: string;
  premiumStatus: 'inactive' | 'active_demo';
  verificationStatus: 'not_requested' | 'pending_review' | 'approved' | 'rejected';
  apiKeyPrefix?: string;
  demoSubscription?: DemoSubscriptionInfo;
  createdAt: string;
}

export type UrgencyLevel = 'Urgent' | 'Critical' | 'Immediate';
export type UrgentRequestStatus = 'active' | 'fulfilled' | 'expired' | 'closed';

export interface UrgentRequest {
  id: string;
  organizationId: string;
  organizationName: string;
  organizationVerified?: boolean;
  title: string;
  category: DonationCategory;
  itemSubcategory?: ItemSubcategory | string;
  quantityRequired: number;
  quantityReceived: number;
  urgencyLevel: UrgencyLevel;
  reason: string;
  location: string;
  deadline: string;
  imageUrl: string | null;
  status: UrgentRequestStatus;
  published: boolean;
  countedDonationIds?: string[];
  isDemoData?: boolean;
  createdAt: string;
  updatedAt?: string;
}

export type GoalPeriod = 'monthly' | 'annual' | 'campaign';
export type DonationGoalStatus = 'active' | 'completed' | 'expired';

export interface DonationGoal {
  id: string;
  organizationId: string;
  goalName: string;
  goalPeriod: GoalPeriod;
  category: DonationCategory;
  itemCategoryLabel?: string;
  targetQuantity: number;
  quantityReceived: number;
  startDate: string;
  deadline: string;
  status: DonationGoalStatus;
  displayPublicly: boolean;
  countedDonationIds?: string[];
  isDemoData?: boolean;
  createdAt: string;
  updatedAt?: string;
}

export interface QrCodeRecord {
  id: string;
  organizationId: string;
  targetType: 'profile' | 'campaign' | 'urgent_request';
  targetId?: string;
  title: string;
  targetUrl: string;
  includeLogo: boolean;
  createdAt: string;
  regeneratedAt?: string;
}

export interface VerifiedDonationReceipt {
  id: string;
  donationRefId: string;
  organizationId: string;
  targetType: 'urgent_request' | 'goal';
  targetId: string;
  donorName: string;
  quantity: number;
  note?: string;
  verifiedAt: string;
  isDemoData: boolean;
}

export interface PublicOrganizationShowcase {
  organizationId: string;
  organizationName: string;
  logoUrl: string;
  coverImage?: string;
  organizationType: OrganizationType;
  isVerified: boolean;
  about: string;
  mission: string;
  location: string;
  city: string;
  state: string;
  publicContact: {
    officialEmail?: string;
    mobileNumber?: string;
    address?: string;
  };
  websiteUrl?: string;
  socialLinks: {
    twitter?: string;
    facebook?: string;
    instagram?: string;
    linkedin?: string;
  };
  acceptedCategories: string[];
  achievements: string[];
  published: boolean;
  stats: {
    totalDonationsReceived: number;
    completedCampaigns: number;
    activeUrgentRequestsCount: number;
    hasRealRecords: boolean;
  };
  activeUrgentRequests: UrgentRequest[];
  publicGoals: DonationGoal[];
  publicProfilePath: string;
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
  activeDemoPremium: boolean;
  subscription: DemoSubscriptionInfo | null;
  priceInr: number;
  request: OrganizationPremiumRequest | null;
  organization: OrganizationProfile;
  ecologicalImpact: {
    mealsDiverted: number;
    itemsReused: number;
    co2SavedKg: number;
    wasteDivertedKg: number;
  };
  leaderboard: LeaderboardEntry[];
  apiEndpointBase: string;
}
