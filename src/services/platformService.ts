import type {
  AuthUser,
  ClaimRecord,
  DeliveryRecord,
  DonationCategory,
  DonationListing,
  GeoPointData,
  ItemCondition,
  ItemSubcategory,
  ListingStatus,
  OrganizationPremiumRequest,
  PlatformMessage,
  PremiumOverview,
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

  async getPremiumOverview(): Promise<PremiumOverview> {
    return requestJson('/api/premium/overview');
  },

  async submitPremiumRequest(payload: {
    organizationName: string;
    officialEmail: string;
    mobileNumber: string;
    organizationAddress: string;
  }): Promise<{ user: AuthUser; request: OrganizationPremiumRequest; message: string }> {
    return requestJson('/api/premium/request', {
      method: 'POST',
      body: JSON.stringify(payload),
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
};
