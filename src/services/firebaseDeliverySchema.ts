import type { DeliveryRecord, DeliveryStatus, GeoPointData } from '../types/platform';

/**
 * Firebase-ready collection paths, callable Cloud Function signatures,
 * and adapter interface for swapping the Express store with
 * Firebase Auth + Cloud Firestore + Firebase Functions.
 */
export const FIRESTORE_COLLECTIONS = {
  USERS: 'users',
  ORGANIZATIONS: 'organizations',
  ORGANIZATION_SUBSCRIPTIONS: 'organizationSubscriptions',
  URGENT_REQUESTS: 'urgentRequests',
  DONATION_GOALS: 'donationGoals',
  QR_CODES: 'qrCodes',
  VERIFIED_DONATION_RECEIPTS: 'verifiedDonationReceipts',
  DONATIONS: 'donations',
  CLAIMS: 'claims',
  DELIVERIES: 'deliveries',
  DELIVERY_TRACKING_LOGS: 'trackingEvents',
  NOTIFICATIONS: 'notifications',
} as const;

export const FIREBASE_CLOUD_FUNCTIONS = {
  ASSIGN_DELIVERY: 'assignDelivery',
  UPDATE_DELIVERY_STATUS: 'updateDeliveryStatus',
  UPDATE_PERSONNEL_LOCATION: 'updatePersonnelLocation',
  CONFIRM_HANDOVER: 'confirmDonorHandover',
  CONFIRM_RECEIPT: 'confirmReceiverReceipt',
  ACTIVATE_DEMO_PREMIUM: 'activateOrganizationDemoPremium',
  RECORD_VERIFIED_DONATION: 'recordVerifiedDonationProgress',
} as const;

export const ACTIVE_TRACKING_STATUSES: readonly DeliveryStatus[] = [
  'Accepted',
  'Arriving at Donor',
  'Picked Up',
  'On the Way',
];

export interface CreateDeliveryInput {
  donationId?: string;
  donationTitle?: string;
  donationCategory?: 'food' | 'items';
  pickupLocation?: GeoPointData;
  destinationLocation: GeoPointData;
  notes?: string;
}

export interface DeliveryBackendAdapter {
  readonly mode: 'prototype-api' | 'firebase';
  listDeliveries(): Promise<{ deliveries: DeliveryRecord[] }>;
  createDelivery(input: CreateDeliveryInput): Promise<{ delivery: DeliveryRecord }>;
  updatePickupLocation(
    deliveryId: string,
    pickupLocation: GeoPointData
  ): Promise<{ delivery: DeliveryRecord }>;
  assignDelivery(
    deliveryId: string,
    personnelId?: string
  ): Promise<{ delivery: DeliveryRecord }>;
  acceptDelivery(deliveryId: string): Promise<{ delivery: DeliveryRecord }>;
  declineDelivery(deliveryId: string): Promise<{ delivery: DeliveryRecord }>;
  updateDeliveryStatus(
    deliveryId: string,
    status: DeliveryStatus
  ): Promise<{ delivery: DeliveryRecord }>;
  confirmDonorHandover(deliveryId: string): Promise<{ delivery: DeliveryRecord }>;
  confirmReceiverReceipt(deliveryId: string): Promise<{ delivery: DeliveryRecord }>;
  updatePersonnelLocation(
    deliveryId: string,
    coords: { lat: number; lng: number; accuracyMeters?: number }
  ): Promise<{ delivery: DeliveryRecord }>;
  stopPersonnelTracking(deliveryId: string): Promise<{ delivery: DeliveryRecord }>;
}
