import type { DeliveryRecord, DeliveryStatus, GeoPointData } from '../types/platform';
import { authService } from './authService';
import type { CreateDeliveryInput, DeliveryBackendAdapter } from './firebaseDeliverySchema';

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

async function requestDeliveryJson<T>(url: string, init?: RequestInit): Promise<T> {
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
        : 'Delivery request failed. Please try again.';
    throw new Error(message);
  }
  return data as T;
}

/**
 * Prototype API adapter backed by role-enforced Express endpoints.
 * Replace with a Cloud Firestore + Firebase Functions implementation of
 * DeliveryBackendAdapter once Firebase is connected.
 */
export const deliveryService: DeliveryBackendAdapter = {
  mode: 'prototype-api',

  async listDeliveries(): Promise<{ deliveries: DeliveryRecord[] }> {
    return requestDeliveryJson('/api/deliveries');
  },

  async createDelivery(input: CreateDeliveryInput): Promise<{ delivery: DeliveryRecord }> {
    return requestDeliveryJson('/api/deliveries', {
      method: 'POST',
      body: JSON.stringify(input),
    });
  },

  async updatePickupLocation(
    deliveryId: string,
    pickupLocation: GeoPointData
  ): Promise<{ delivery: DeliveryRecord }> {
    return requestDeliveryJson(
      `/api/deliveries/${encodeURIComponent(deliveryId)}/pickup-location`,
      {
        method: 'PATCH',
        body: JSON.stringify({ pickupLocation }),
      }
    );
  },

  async assignDelivery(
    deliveryId: string,
    personnelId?: string
  ): Promise<{ delivery: DeliveryRecord }> {
    return requestDeliveryJson(`/api/deliveries/${encodeURIComponent(deliveryId)}/assign`, {
      method: 'POST',
      body: JSON.stringify({ personnelId }),
    });
  },

  async acceptDelivery(deliveryId: string): Promise<{ delivery: DeliveryRecord }> {
    return requestDeliveryJson(`/api/deliveries/${encodeURIComponent(deliveryId)}/accept`, {
      method: 'POST',
    });
  },

  async declineDelivery(deliveryId: string): Promise<{ delivery: DeliveryRecord }> {
    return requestDeliveryJson(`/api/deliveries/${encodeURIComponent(deliveryId)}/decline`, {
      method: 'POST',
    });
  },

  async updateDeliveryStatus(
    deliveryId: string,
    status: DeliveryStatus
  ): Promise<{ delivery: DeliveryRecord }> {
    return requestDeliveryJson(`/api/deliveries/${encodeURIComponent(deliveryId)}/status`, {
      method: 'PATCH',
      body: JSON.stringify({ status }),
    });
  },

  async confirmDonorHandover(deliveryId: string): Promise<{ delivery: DeliveryRecord }> {
    return requestDeliveryJson(
      `/api/deliveries/${encodeURIComponent(deliveryId)}/donor-handover`,
      {
        method: 'POST',
      }
    );
  },

  async confirmReceiverReceipt(deliveryId: string): Promise<{ delivery: DeliveryRecord }> {
    return requestDeliveryJson(
      `/api/deliveries/${encodeURIComponent(deliveryId)}/receiver-receipt`,
      {
        method: 'POST',
      }
    );
  },

  async updatePersonnelLocation(
    deliveryId: string,
    coords: { lat: number; lng: number; accuracyMeters?: number }
  ): Promise<{ delivery: DeliveryRecord }> {
    return requestDeliveryJson(`/api/deliveries/${encodeURIComponent(deliveryId)}/location`, {
      method: 'POST',
      body: JSON.stringify(coords),
    });
  },

  async stopPersonnelTracking(deliveryId: string): Promise<{ delivery: DeliveryRecord }> {
    return requestDeliveryJson(
      `/api/deliveries/${encodeURIComponent(deliveryId)}/stop-tracking`,
      {
        method: 'POST',
      }
    );
  },
};
