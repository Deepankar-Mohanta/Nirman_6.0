import type {
  AuthUser,
  ClaimRecord,
  DeliveryRecord,
  DonationCategory,
  DonationGoal,
  DonationGoalStatus,
  DonationListing,
  GeoPointData,
  GoalPeriod,
  ItemCondition,
  ItemSubcategory,
  ListingStatus,
  OrganizationPremiumRequest,
  OrganizationProfile,
  OrganizationType,
  PlatformMessage,
  PremiumOverview,
  PublicContactVisibility,
  PublicOrganizationShowcase,
  QrCodeRecord,
  UrgencyLevel,
  UrgentRequest,
  UrgentRequestStatus,
  VerifiedDonationReceipt,
} from '../types/platform';
import { authService } from './authService';

function getAuthHeaders(): HeadersInit {
  const session = authService.getCurrentSession();
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
  };
  if (session?.token) {
    headers.Authorization = `Bearer ${session.token}`;
  }
  return headers;
}

async function requestJson<T>(url: string, init?: RequestInit): Promise<T> {
  const res = await fetch(url, {
    credentials: 'same-origin',
    ...init,
    headers: {
      ...getAuthHeaders(),
      ...(init?.headers ?? {}),
    },
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    const message =
      typeof data?.error === 'string' && data.error.length > 0
        ? data.error
        : 'Request failed. Please try again.';
    throw new Error(message);
  }
  return data as T;
}

export interface CreateDonationInput {
  category: DonationCategory;
  title: string;
  description: string;
  quantity: string;
  location: string;
  pickupCoordinates?: { lat: number; lng: number; source: 'gps' | 'manual' };
  imageUrl?: string | null;
  cookedAt?: string;
  storageDetails?: string;
  itemCategory?: ItemSubcategory;
  condition?: ItemCondition;
}

export interface CreateClaimResponse {
  claim: ClaimRecord;
  delivery?: DeliveryRecord;
  paymentProviderConnected: boolean;
  message: string;
}

export const platformService = {
  async listDonations(params?: {
    category?: 'all' | DonationCategory;
    itemCategories?: ItemSubcategory[];
    q?: string;
    mine?: boolean;
  }): Promise<{ donations: DonationListing[]; unreadCount: number }> {
    const search = new URLSearchParams();
    if (params?.category && params.category !== 'all') {
      search.set('category', params.category);
    }
    if (params?.category === 'items' && params.itemCategories && params.itemCategories.length > 0) {
      search.set('itemCategory', params.itemCategories.join(','));
    }
    if (params?.q?.trim()) {
      search.set('q', params.q.trim());
    }
    if (params?.mine) {
      search.set('mine', 'true');
    }
    const qs = search.toString();
    return requestJson(`/api/donations${qs ? `?${qs}` : ''}`);
  },

  async createDonation(input: CreateDonationInput): Promise<{ donation: DonationListing }> {
    return requestJson('/api/donations', {
      method: 'POST',
      body: JSON.stringify(input),
    });
  },

  async updateDonationStatus(
    id: string,
    status: ListingStatus
  ): Promise<{ donation: DonationListing }> {
    return requestJson(`/api/donations/${encodeURIComponent(id)}/status`, {
      method: 'PATCH',
      body: JSON.stringify({ status }),
    });
  },

  async deleteDonation(id: string): Promise<{ ok: boolean }> {
    return requestJson(`/api/donations/${encodeURIComponent(id)}`, {
      method: 'DELETE',
    });
  },

  async createClaim(payload: {
    donationId: string;
    note?: string;
    requestedAmount?: number;
    deliveryNeeded?: boolean;
    destinationLocation?: GeoPointData;
  }): Promise<CreateClaimResponse> {
    return requestJson('/api/claims', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  },

  async listClaims(): Promise<{ claims: ClaimRecord[] }> {
    return requestJson('/api/claims');
  },

  async listMessages(): Promise<{ messages: PlatformMessage[]; unreadCount: number }> {
    return requestJson('/api/messages');
  },

  async markMessageRead(id: string): Promise<{ message: PlatformMessage; unreadCount: number }> {
    return requestJson(`/api/messages/${encodeURIComponent(id)}/read`, {
      method: 'PATCH',
    });
  },

  async uploadImage(imageDataUrl: string): Promise<{ url: string }> {
    return requestJson('/api/uploads/images', {
      method: 'POST',
      body: JSON.stringify({ imageDataUrl }),
    });
  },

  async getPremiumOverview(): Promise<PremiumOverview> {
    return requestJson('/api/premium/overview');
  },

  async activateDemoPremium(): Promise<{
    ok: boolean;
    user: AuthUser;
    organization: OrganizationProfile;
    request: OrganizationPremiumRequest;
    message: string;
  }> {
    return requestJson('/api/premium/activate-demo', {
      method: 'POST',
      body: JSON.stringify({ confirmedDemo: true }),
    });
  },

  async listVerificationQueue(): Promise<{ requests: OrganizationPremiumRequest[] }> {
    return requestJson('/api/personnel/verifications');
  },

  async decideVerification(
    requestId: string,
    decision: 'approved' | 'rejected'
  ): Promise<{ request: OrganizationPremiumRequest }> {
    return requestJson(`/api/personnel/verifications/${encodeURIComponent(requestId)}/decision`, {
      method: 'POST',
      body: JSON.stringify({ decision }),
    });
  },

  async updateProfile(payload: {
    fullName: string;
    photoUrl: string | null;
  }): Promise<{ user: AuthUser }> {
    return requestJson('/api/profile', {
      method: 'PATCH',
      body: JSON.stringify(payload),
    });
  },

  async getMyOrganizationProfile(): Promise<{
    organization: OrganizationProfile;
    user: AuthUser;
  }> {
    return requestJson('/api/organizations/me');
  },

  async updateMyOrganizationProfile(payload: {
    organizationName: string;
    officialEmail: string;
    mobileNumber: string;
    city: string;
    state: string;
    address: string;
    organizationType: OrganizationType;
    logoDataUrl?: string;
  }): Promise<{ organization: OrganizationProfile; user: AuthUser }> {
    return requestJson('/api/organizations/me', {
      method: 'PATCH',
      body: JSON.stringify(payload),
    });
  },

  async sendOrgVerificationEmail(): Promise<{
    ok: boolean;
    alreadyVerified?: boolean;
    message: string;
    previewVerificationCode?: string;
  }> {
    return requestJson('/api/org-auth/send-verification', {
      method: 'POST',
    });
  },

  async verifyOrgEmail(code: string): Promise<{
    user: AuthUser;
    organization: OrganizationProfile;
    message: string;
  }> {
    return requestJson('/api/org-auth/verify-email', {
      method: 'POST',
      body: JSON.stringify({ code }),
    });
  },

  // =========================================================================
  // Feature 1: Urgent Donation Request System
  // =========================================================================
  async listPublicUrgentRequests(params?: {
    category?: 'all' | DonationCategory;
    location?: string;
    q?: string;
  }): Promise<{ urgentRequests: UrgentRequest[] }> {
    const search = new URLSearchParams();
    if (params?.category && params.category !== 'all') {
      search.set('category', params.category);
    }
    if (params?.location?.trim()) {
      search.set('location', params.location.trim());
    }
    if (params?.q?.trim()) {
      search.set('q', params.q.trim());
    }
    const qs = search.toString();
    return requestJson(`/api/urgent-requests${qs ? `?${qs}` : ''}`);
  },

  async listMyUrgentRequests(): Promise<{ urgentRequests: UrgentRequest[] }> {
    return requestJson('/api/organizations/me/urgent-requests');
  },

  async createUrgentRequest(payload: {
    title: string;
    category: DonationCategory;
    itemSubcategory?: string;
    quantityRequired: number;
    urgencyLevel: UrgencyLevel;
    reason: string;
    location: string;
    deadline: string;
    imageUrl?: string | null;
    published?: boolean;
  }): Promise<{ urgentRequest: UrgentRequest }> {
    return requestJson('/api/urgent-requests', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  },

  async updateUrgentRequest(
    id: string,
    payload: {
      title?: string;
      category?: DonationCategory;
      itemSubcategory?: string;
      quantityRequired?: number;
      urgencyLevel?: UrgencyLevel;
      reason?: string;
      location?: string;
      deadline?: string;
      imageUrl?: string | null;
      status?: UrgentRequestStatus;
      published?: boolean;
    }
  ): Promise<{ urgentRequest: UrgentRequest }> {
    return requestJson(`/api/urgent-requests/${encodeURIComponent(id)}`, {
      method: 'PATCH',
      body: JSON.stringify(payload),
    });
  },

  async recordUrgentRequestReceipt(
    id: string,
    payload: {
      donationRefId: string;
      donorName: string;
      quantity: number;
      note?: string;
      isDemoData?: boolean;
    }
  ): Promise<{ urgentRequest: UrgentRequest; receipt: VerifiedDonationReceipt }> {
    return requestJson(`/api/urgent-requests/${encodeURIComponent(id)}/verify-receipt`, {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  },

  async deleteUrgentRequest(id: string): Promise<{ ok: boolean }> {
    return requestJson(`/api/urgent-requests/${encodeURIComponent(id)}`, {
      method: 'DELETE',
    });
  },

  // =========================================================================
  // Feature 2: Public Organization Profile Showcase
  // =========================================================================
  async updatePublicProfile(payload: {
    about?: string;
    mission?: string;
    websiteUrl?: string;
    coverImage?: string;
    socialLinks?: {
      twitter?: string;
      facebook?: string;
      instagram?: string;
      linkedin?: string;
    };
    publicContactVisibility?: PublicContactVisibility;
    acceptedCategories?: string[];
    achievements?: string[];
    published?: boolean;
  }): Promise<{ organization: OrganizationProfile; showcase: PublicOrganizationShowcase }> {
    return requestJson('/api/organizations/me/public-profile', {
      method: 'PATCH',
      body: JSON.stringify(payload),
    });
  },

  async getPublicProfilePreview(): Promise<{ showcase: PublicOrganizationShowcase }> {
    return requestJson('/api/organizations/me/public-profile-preview');
  },

  async getPublicProfile(orgId: string): Promise<{ showcase: PublicOrganizationShowcase }> {
    return requestJson(`/api/organizations/${encodeURIComponent(orgId)}/public`);
  },

  // =========================================================================
  // Feature 3: Organization QR Code Generator
  // =========================================================================
  async listQrCodes(): Promise<{ qrCodes: QrCodeRecord[] }> {
    return requestJson('/api/organizations/me/qr');
  },

  async createQrCode(payload: {
    targetType: 'profile' | 'campaign' | 'urgent_request';
    targetId?: string;
    title: string;
    includeLogo?: boolean;
    originUrl?: string;
  }): Promise<{ qrCode: QrCodeRecord }> {
    return requestJson('/api/organizations/me/qr', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  },

  async regenerateQrCode(
    id: string,
    payload?: { includeLogo?: boolean; originUrl?: string }
  ): Promise<{ qrCode: QrCodeRecord }> {
    return requestJson(`/api/organizations/me/qr/${encodeURIComponent(id)}/regenerate`, {
      method: 'POST',
      body: JSON.stringify(payload ?? {}),
    });
  },

  async deleteQrCode(id: string): Promise<{ ok: boolean }> {
    return requestJson(`/api/organizations/me/qr/${encodeURIComponent(id)}`, {
      method: 'DELETE',
    });
  },

  // =========================================================================
  // Feature 4: Donation Goal Progress Tracker
  // =========================================================================
  async listGoals(): Promise<{
    goals: DonationGoal[];
    receipts: VerifiedDonationReceipt[];
  }> {
    return requestJson('/api/organizations/me/goals');
  },

  async createGoal(payload: {
    goalName: string;
    goalPeriod: GoalPeriod;
    category: DonationCategory;
    itemCategoryLabel?: string;
    targetQuantity: number;
    startDate: string;
    deadline: string;
    displayPublicly?: boolean;
  }): Promise<{ goal: DonationGoal }> {
    return requestJson('/api/organizations/me/goals', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  },

  async updateGoal(
    id: string,
    payload: {
      goalName?: string;
      goalPeriod?: GoalPeriod;
      targetQuantity?: number;
      startDate?: string;
      deadline?: string;
      status?: DonationGoalStatus;
      displayPublicly?: boolean;
    }
  ): Promise<{ goal: DonationGoal }> {
    return requestJson(`/api/organizations/me/goals/${encodeURIComponent(id)}`, {
      method: 'PATCH',
      body: JSON.stringify(payload),
    });
  },

  async recordGoalVerifiedDonation(
    id: string,
    payload: {
      donationRefId: string;
      donorName: string;
      quantity: number;
      note?: string;
      isDemoData?: boolean;
    }
  ): Promise<{ goal: DonationGoal; receipt: VerifiedDonationReceipt }> {
    return requestJson(`/api/organizations/me/goals/${encodeURIComponent(id)}/verify-donation`, {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  },

  async deleteGoal(id: string): Promise<{ ok: boolean }> {
    return requestJson(`/api/organizations/me/goals/${encodeURIComponent(id)}`, {
      method: 'DELETE',
    });
  },
};
