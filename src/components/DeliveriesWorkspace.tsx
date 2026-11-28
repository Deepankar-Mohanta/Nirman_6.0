import {
  AlertTriangle,
  CheckCircle2,
  Clock,
  ExternalLink,
  LocateFixed,
  MapPin,
  Navigation,
  Package,
  Radio,
  ShieldCheck,
  Truck,
  UserCheck,
  XCircle,
} from 'lucide-react';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { deliveryService } from '../services/deliveryService';
import { ACTIVE_TRACKING_STATUSES } from '../services/firebaseDeliverySchema';
import type {
  AuthUser,
  DeliveryRecord,
  DeliveryStatus,
  GeoPointData,
} from '../types/platform';
import { DeliveryMap, type RouteSummary } from './DeliveryMap';
import { LocationPickerField } from './LocationPickerField';

const WORKFLOW_STEPS: DeliveryStatus[] = [
  'Requested',
  'Assigned',
  'Accepted',
  'Arriving at Donor',
  'Picked Up',
  'On the Way',
  'Delivered',
];

const ORDER_CONFIRMED_MAP_STATUSES: readonly DeliveryStatus[] = [
  'Accepted',
  'Arriving at Donor',
  'Picked Up',
  'On the Way',
  'Delivered',
];

function getStatusPillClasses(status: DeliveryStatus): string {
  switch (status) {
    case 'Delivered':
      return 'bg-[#D8F3DC] text-[#0B4F28] border-[#BCE3C4]';
    case 'Cancelled':
      return 'bg-red-50 text-red-700 border-red-200';
    case 'On the Way':
    case 'Picked Up':
    case 'Arriving at Donor':
    case 'Accepted':
      return 'bg-[#EEF8EE] text-[#15803D] border-[#B7E4C7]';
    case 'Assigned':
      return 'bg-amber-50 text-amber-900 border-amber-200';
    default:
      return 'bg-[#F3F5EE] text-[#355E45] border-[#DCE4DE]';
  }
}

function buildGoogleMapsNavUrl(lat: number, lng: number): string {
  return `https://www.google.com/maps/dir/?api=1&destination=${encodeURIComponent(
    `${lat},${lng}`
  )}&travelmode=driving`;
}

interface DeliveriesWorkspaceProps {
  user: AuthUser;
  onDataMutated?: () => Promise<void>;
}

export function DeliveriesWorkspace({
  user,
  onDataMutated,
}: DeliveriesWorkspaceProps) {
  const [deliveries, setDeliveries] = useState<DeliveryRecord[]>([]);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [busyAction, setBusyAction] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [statusNotice, setStatusNotice] = useState<string | null>(null);
  const [routeSummary, setRouteSummary] = useState<RouteSummary | null>(null);

  // Donor pickup editor
  const [editingPickup, setEditingPickup] = useState(false);
  const [draftPickup, setDraftPickup] = useState<GeoPointData | null>(null);

  // Personnel real device GPS watch state
  const [gpsWatchDeliveryId, setGpsWatchDeliveryId] = useState<string | null>(null);
  const [gpsError, setGpsError] = useState<string | null>(null);
  const [gpsConsentAcknowledged, setGpsConsentAcknowledged] = useState(false);
  const watchIdRef = useRef<number | null>(null);

  const loadDeliveries = useCallback(async () => {
    try {
      const res = await deliveryService.listDeliveries();
      setDeliveries(res.deliveries);
      setSelectedId((prev) => {
        if (prev && res.deliveries.some((d) => d.id === prev)) return prev;
        return res.deliveries[0]?.id ?? null;
      });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load deliveries.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadDeliveries();
    const interval = window.setInterval(loadDeliveries, 8000);
    return () => window.clearInterval(interval);
  }, [loadDeliveries]);

  const stopLocalGpsWatch = useCallback(async (deliveryIdToStop?: string | null) => {
    if (watchIdRef.current !== null && 'geolocation' in navigator) {
      navigator.geolocation.clearWatch(watchIdRef.current);
      watchIdRef.current = null;
    }
    setGpsWatchDeliveryId(null);
    if (deliveryIdToStop) {
      try {
        const res = await deliveryService.stopPersonnelTracking(deliveryIdToStop);
        setDeliveries((prev) =>
          prev.map((d) => (d.id === res.delivery.id ? res.delivery : d))
        );
      } catch {
        // Ignore if status already transitioned to Delivered/Cancelled
      }
    }
  }, []);

  // Automatically stop GPS watch if component unmounts or user leaves personnel role
  useEffect(() => {
    return () => {
      if (watchIdRef.current !== null && 'geolocation' in navigator) {
        navigator.geolocation.clearWatch(watchIdRef.current);
        watchIdRef.current = null;
      }
    };
  }, []);

  useEffect(() => {
    if (user.role !== 'personnel' && gpsWatchDeliveryId) {
      void stopLocalGpsWatch(null);
    }
  }, [user.role, gpsWatchDeliveryId, stopLocalGpsWatch]);

  const selectedDelivery = useMemo(
    () => deliveries.find((d) => d.id === selectedId) ?? deliveries[0] ?? null,
    [deliveries, selectedId]
  );

  // Stop local watch automatically if selected/watched delivery reaches Delivered or Cancelled
  useEffect(() => {
    if (!gpsWatchDeliveryId) return;
    const watched = deliveries.find((d) => d.id === gpsWatchDeliveryId);
    if (
      !watched ||
      !ACTIVE_TRACKING_STATUSES.includes(watched.status)
    ) {
      void stopLocalGpsWatch(null);
    }
  }, [deliveries, gpsWatchDeliveryId, stopLocalGpsWatch]);

  useEffect(() => {
    setRouteSummary(null);
    setEditingPickup(false);
    setDraftPickup(selectedDelivery?.pickupLocation ?? null);
  }, [selectedDelivery?.id]);

  const applyUpdatedDelivery = async (updated: DeliveryRecord, message?: string) => {
    setDeliveries((prev) => prev.map((d) => (d.id === updated.id ? updated : d)));
    if (message) setStatusNotice(message);
    if (onDataMutated) {
      await onDataMutated();
    }
  };

  const runDeliveryAction = async (
    action: () => Promise<{ delivery: DeliveryRecord }>,
    successMsg: string
  ) => {
    setError(null);
    setStatusNotice(null);
    setBusyAction(true);
    try {
      const res = await action();
      await applyUpdatedDelivery(res.delivery, successMsg);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to update delivery.');
    } finally {
      setBusyAction(false);
    }
  };

  const handleStartLiveGps = (delivery: DeliveryRecord) => {
    setGpsError(null);
    if (!ACTIVE_TRACKING_STATUSES.includes(delivery.status)) {
      setGpsError('Live GPS sharing is only permitted during an active delivery.');
      return;
    }
    if (!('geolocation' in navigator)) {
      setGpsError('Device GPS is unavailable in this browser.');
      return;
    }
    if (watchIdRef.current !== null) {
      navigator.geolocation.clearWatch(watchIdRef.current);
      watchIdRef.current = null;
    }

    setGpsWatchDeliveryId(delivery.id);
    setStatusNotice('Requesting device GPS permission for active delivery tracking...');

    const watchId = navigator.geolocation.watchPosition(
      async (pos) => {
        try {
          const res = await deliveryService.updatePersonnelLocation(delivery.id, {
            lat: Number(pos.coords.latitude.toFixed(6)),
            lng: Number(pos.coords.longitude.toFixed(6)),
            accuracyMeters: Math.round(pos.coords.accuracy),
          });
          setDeliveries((prev) =>
            prev.map((d) => (d.id === res.delivery.id ? res.delivery : d))
          );
          setStatusNotice('Live GPS location active for this delivery.');
        } catch (err) {
          setGpsError(err instanceof Error ? err.message : 'Unable to update live GPS.');
          void stopLocalGpsWatch(null);
        }
      },
      (err) => {
        if (err.code === err.PERMISSION_DENIED) {
          setGpsError(
            'GPS permission denied. Enable browser location permission to share live location.'
          );
        } else {
          setGpsError('Unable to read live GPS coordinates from your device.');
        }
        void stopLocalGpsWatch(null);
      },
      { enableHighAccuracy: true, timeout: 12000, maximumAge: 5000 }
    );

    watchIdRef.current = watchId;
  };

  const isPersonnel = user.role === 'personnel';
  const isDonorForSelected = Boolean(selectedDelivery && selectedDelivery.donorId === user.id);
  const isReceiverForSelected = Boolean(
    selectedDelivery && selectedDelivery.receiverId === user.id
  );
  const isSelectedActiveForTracking = Boolean(
    selectedDelivery && ACTIVE_TRACKING_STATUSES.includes(selectedDelivery.status)
  );
  const isOrderConfirmedForMap = Boolean(
    selectedDelivery && ORDER_CONFIRMED_MAP_STATUSES.includes(selectedDelivery.status)
  );
  const isWatchingSelected = Boolean(
    selectedDelivery && gpsWatchDeliveryId === selectedDelivery.id
  );

  const handleConfirmOrderAndShareGps = async (delivery: DeliveryRecord) => {
    setError(null);
    setStatusNotice(null);
    setGpsError(null);
    setBusyAction(true);
    try {
      const res = await deliveryService.acceptDelivery(delivery.id);
      setGpsConsentAcknowledged(true);
      await applyUpdatedDelivery(
        res.delivery,
        'Order confirmed! Requesting precise GPS permission to show your location on the map...'
      );
      handleStartLiveGps(res.delivery);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to confirm order.');
    } finally {
      setBusyAction(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* Header Banner (Lives Transformed Green & Mint Palette) */}
      <section className="rounded-2xl bg-gradient-to-r from-[#EEF8EE] via-[#E3F3E4] to-[#D4ECD7] border border-[#CFE6D2] px-6 py-5 sm:px-8 flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-center gap-4">
          <div className="w-12 h-12 rounded-2xl bg-white/85 border border-[#C6E2C9] flex items-center justify-center shrink-0 text-[#0B4F28]">
            <Truck className="w-6 h-6" />
          </div>
          <div>
            <h1 className="text-xl sm:text-2xl font-bold text-[#0B4F28] leading-tight">
              {isPersonnel
                ? 'Delivery Personnel Dashboard'
                : 'GPS Donation Delivery & Live Tracking'}
            </h1>
            <p className="text-xs sm:text-sm text-[#2B583D] mt-0.5">
              {isPersonnel
                ? 'Accept assignments, navigate to pickup and destination, and share GPS strictly during active deliveries.'
                : 'Coordinate pickup, monitor verified delivery status, and track assigned personnel during active delivery.'}
            </p>
          </div>
        </div>

        <span className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full bg-white/85 border border-[#C6E2C9] text-xs font-semibold text-[#0B4F28] capitalize">
          Role: {user.role === 'personnel' ? 'Delivery Personnel' : user.role}
        </span>
      </section>

      {error && (
        <div
          role="alert"
          className="rounded-xl bg-red-50 border border-red-200 px-4 py-3 text-xs sm:text-sm text-red-800 flex items-center justify-between gap-3"
        >
          <span>{error}</span>
          <button
            type="button"
            onClick={() => setError(null)}
            className="text-xs font-semibold underline cursor-pointer"
          >
            Dismiss
          </button>
        </div>
      )}

      {statusNotice && (
        <div className="rounded-xl bg-[#EEF8EE] border border-[#CBE5CE] px-4 py-3 text-xs sm:text-sm text-[#0B4F28] flex items-center justify-between gap-3">
          <span>{statusNotice}</span>
          <button
            type="button"
            onClick={() => setStatusNotice(null)}
            className="text-xs font-semibold underline cursor-pointer"
          >
            Dismiss
          </button>
        </div>
      )}

      {loading ? (
        <section className="bg-white rounded-2xl border border-[#E8E5DC] p-10 text-center text-sm text-[#5A7564]">
          Loading deliveries...
        </section>
      ) : deliveries.length === 0 ? (
        <section className="bg-white rounded-2xl border border-[#E8E5DC] shadow-[0_2px_12px_rgba(11,79,40,0.04)] p-10 text-center space-y-2.5">
          <div className="w-12 h-12 rounded-2xl bg-[#EEF8EE] border border-[#CFE6D2] flex items-center justify-center mx-auto text-[#0B4F28]">
            <Package className="w-6 h-6" />
          </div>
          <h2 className="text-base font-bold text-[#0B4F28]">No Deliveries Yet</h2>
          <p className="text-xs sm:text-sm text-[#4D6B59] max-w-md mx-auto leading-relaxed">
            {isPersonnel
              ? 'There are no open or assigned delivery requests right now. When a receiver requests delivery on a donation, it will appear here for you to confirm.'
              : user.role === 'receiver'
                ? 'You have not requested any deliveries yet. Claim an available donation and select delivery to track it here.'
                : 'No deliveries have been requested for your donations yet. When a receiver claims a donation with delivery requested, it will appear here.'}
          </p>
        </section>
      ) : (
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Left Column: Authorized Delivery List */}
        <section className="lg:col-span-4 bg-white rounded-2xl border border-[#E8E5DC] shadow-[0_2px_12px_rgba(11,79,40,0.04)] overflow-hidden">
          <div className="px-5 py-4 border-b border-[#EFECE4] flex items-center justify-between">
            <h2 className="text-base font-bold text-[#0B4F28]">
              {isPersonnel ? 'Assigned & Open Deliveries' : 'Your Deliveries'}
            </h2>
            <span className="text-xs font-semibold text-[#5A7564] tabular-nums">
              {deliveries.length}
            </span>
          </div>

          <div className="divide-y divide-[#F1EEE6] max-h-[640px] overflow-y-auto">
              {deliveries.map((del) => {
                const isSelected = selectedDelivery?.id === del.id;
                return (
                  <button
                    key={del.id}
                    type="button"
                    onClick={() => setSelectedId(del.id)}
                    className={`w-full text-left px-5 py-4 transition-colors cursor-pointer ${
                      isSelected ? 'bg-[#F3FAF4]' : 'hover:bg-[#FCFBF7]'
                    }`}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <p className="text-sm font-bold text-[#14331F] line-clamp-1">
                        {del.donationTitle}
                      </p>
                      <span
                        className={`shrink-0 px-2.5 py-0.5 rounded-full text-[11px] font-semibold border ${getStatusPillClasses(
                          del.status
                        )}`}
                      >
                        {del.status}
                      </span>
                    </div>
                    <p className="text-xs text-[#4D6B59] mt-1 truncate">
                      From: {del.pickupLocation.address}
                    </p>
                    <p className="text-xs text-[#5A7564] truncate">
                      To: {del.destinationLocation.address}
                    </p>
                    <div className="mt-2 flex items-center justify-between text-[11px] text-[#5A7564]">
                      <span>
                        Courier: {del.deliveryPersonnelName ?? 'Pending assignment'}
                      </span>
                      {del.trackingActive && (
                        <span className="inline-flex items-center gap-1 text-[#15803D] font-semibold">
                          <Radio className="w-3 h-3" /> Live GPS
                        </span>
                      )}
                    </div>
                  </button>
                );
              })}
            </div>
        </section>

        {/* Right Column: Selected Delivery Workflow, Map & Role Controls */}
        <section className="lg:col-span-8 space-y-6">
          {!selectedDelivery ? (
            <div className="bg-white rounded-2xl border border-[#E8E5DC] p-10 text-center text-sm text-[#5A7564]">
              Select a delivery on the left to view route details, status progress, and actions.
            </div>
          ) : (
            <>
              {/* Delivery Overview & 8-Status Progress Bar */}
              <div className="bg-white rounded-2xl border border-[#E8E5DC] shadow-[0_2px_12px_rgba(11,79,40,0.04)] p-5 sm:p-6 space-y-5">
                <div className="flex flex-wrap items-start justify-between gap-4">
                  <div>
                    <div className="flex flex-wrap items-center gap-2">
                      <span
                        className={`px-3 py-1 rounded-full text-xs font-semibold border ${getStatusPillClasses(
                          selectedDelivery.status
                        )}`}
                      >
                        {selectedDelivery.status}
                      </span>
                      {selectedDelivery.trackingActive && (
                        <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-semibold bg-[#D8F3DC] text-[#0B4F28]">
                          <Radio className="w-3.5 h-3.5 text-[#16A34A]" />
                          Live Tracking Active
                        </span>
                      )}
                    </div>
                    <h2 className="text-lg sm:text-xl font-bold text-[#0B4F28] mt-2">
                      {selectedDelivery.donationTitle}
                    </h2>
                    <p className="text-xs text-[#5A7564] mt-0.5 tabular-nums">
                      Delivery ID: {selectedDelivery.id} · Donor: {selectedDelivery.donorName} ·
                      Receiver: {selectedDelivery.receiverName}
                    </p>
                  </div>

                  {routeSummary && (
                    <div className="rounded-xl bg-[#FAF8F2] border border-[#E8E5DC] px-4 py-2.5 text-right tabular-nums">
                      <p className="text-[11px] uppercase tracking-wide text-[#5A7564] font-semibold">
                        Estimated Arrival
                      </p>
                      <p className="text-base font-bold text-[#0B4F28]">
                        ~{routeSummary.etaMinutes} min · {routeSummary.distanceKm} km
                      </p>
                      <p className="text-[11px] text-[#4D6B59]">{routeSummary.legLabel}</p>
                    </div>
                  )}
                </div>

                {/* Progress Stepper */}
                {selectedDelivery.status === 'Cancelled' ? (
                  <div className="rounded-xl bg-red-50 border border-red-200 px-4 py-3 text-xs font-medium text-red-800 flex items-center gap-2">
                    <XCircle className="w-4 h-4 shrink-0" />
                    <span>
                      This delivery was cancelled. Live GPS tracking has been permanently stopped.
                    </span>
                  </div>
                ) : (
                  <div className="grid grid-cols-2 sm:grid-cols-7 gap-2">
                    {WORKFLOW_STEPS.map((step, idx) => {
                      const currentIdx = WORKFLOW_STEPS.indexOf(selectedDelivery.status);
                      const completed = currentIdx > idx || selectedDelivery.status === 'Delivered';
                      const active = currentIdx === idx;
                      return (
                        <div
                          key={step}
                          className={`rounded-xl px-2.5 py-2 border text-center transition-colors ${
                            active
                              ? 'bg-[#0B4F28] text-white border-[#0B4F28]'
                              : completed
                                ? 'bg-[#EEF8EE] text-[#0B4F28] border-[#CBE5CE]'
                                : 'bg-[#FAF8F2] text-[#6F8778] border-[#E8E5DC]'
                          }`}
                        >
                          <p className="text-[10px] font-bold uppercase tracking-wide">
                            Step {idx + 1}
                          </p>
                          <p className="text-[11px] font-semibold mt-0.5 leading-tight">{step}</p>
                        </div>
                      );
                    })}
                  </div>
                )}

                {/* Participant Cards */}
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
                  <div className="rounded-xl bg-[#FAF8F2] border border-[#E8E5DC] p-3.5">
                    <p className="font-semibold text-[#0B4F28] flex items-center gap-1.5">
                      <MapPin className="w-3.5 h-3.5" /> Donor Pickup
                    </p>
                    <p className="font-medium text-[#14331F] mt-1">{selectedDelivery.donorName}</p>
                    <p className="text-[#4D6B59] mt-0.5">{selectedDelivery.pickupLocation.address}</p>
                    <p className="mt-1.5 text-[11px] font-semibold text-[#15803D]">
                      {selectedDelivery.donorHandoverConfirmed
                        ? 'Handover confirmed by donor'
                        : 'Awaiting donor handover'}
                    </p>
                  </div>

                  <div className="rounded-xl bg-[#FAF8F2] border border-[#E8E5DC] p-3.5">
                    <p className="font-semibold text-[#0B4F28] flex items-center gap-1.5">
                      <Truck className="w-3.5 h-3.5" /> Delivery Personnel
                    </p>
                    <p className="font-medium text-[#14331F] mt-1">
                      {selectedDelivery.deliveryPersonnelName ?? 'Pending Personnel'}
                    </p>
                    <p className="text-[#4D6B59] mt-0.5">
                      {selectedDelivery.trackingActive && selectedDelivery.latestPersonnelLocation
                        ? `GPS updated ${new Date(
                            selectedDelivery.latestPersonnelLocation.updatedAt
                          ).toLocaleTimeString()}`
                        : 'GPS shared only while active'}
                    </p>
                  </div>

                  <div className="rounded-xl bg-[#FAF8F2] border border-[#E8E5DC] p-3.5">
                    <p className="font-semibold text-[#B45309] flex items-center gap-1.5">
                      <MapPin className="w-3.5 h-3.5" /> Receiver Destination
                    </p>
                    <p className="font-medium text-[#14331F] mt-1">
                      {selectedDelivery.receiverName}
                    </p>
                    <p className="text-[#4D6B59] mt-0.5">
                      {selectedDelivery.destinationLocation.address}
                    </p>
                    <p className="mt-1.5 text-[11px] font-semibold text-[#15803D]">
                      {selectedDelivery.receiverReceiptConfirmed
                        ? 'Receipt confirmed'
                        : 'Awaiting receipt confirmation'}
                    </p>
                  </div>
                </div>

                {/* Role-Specific Controls */}
                {/* 1. DONOR CONTROLS */}
                {isDonorForSelected && (
                  <div className="rounded-xl border border-[#CFE6D2] bg-[#F7FCF8] p-4 space-y-3">
                    <div className="flex flex-wrap items-center justify-between gap-3">
                      <div>
                        <p className="text-sm font-bold text-[#0B4F28]">Donor Coordination</p>
                        <p className="text-xs text-[#4D6B59]">
                          Share or update your pickup coordinates and confirm handover when the
                          courier collects the donation.
                        </p>
                      </div>
                      <div className="flex flex-wrap items-center gap-2">
                        <button
                          type="button"
                          onClick={() => setEditingPickup((prev) => !prev)}
                          className="px-4 py-2 rounded-full border border-[#0B4F28] text-xs font-semibold text-[#0B4F28] hover:bg-white cursor-pointer"
                        >
                          {editingPickup ? 'Close Pickup Editor' : 'Share / Update Pickup GPS'}
                        </button>
                        {!selectedDelivery.donorHandoverConfirmed &&
                          selectedDelivery.status !== 'Cancelled' && (
                            <button
                              type="button"
                              disabled={busyAction}
                              onClick={() =>
                                void runDeliveryAction(
                                  () => deliveryService.confirmDonorHandover(selectedDelivery.id),
                                  'Confirmed donation handed over to delivery personnel.'
                                )
                              }
                              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-full bg-[#F5B700] hover:bg-[#E2A900] text-[#14331C] text-xs font-semibold cursor-pointer disabled:opacity-50"
                            >
                              <UserCheck className="w-3.5 h-3.5" />
                              <span>Confirm Handed Over</span>
                            </button>
                          )}
                      </div>
                    </div>

                    {editingPickup && (
                      <div className="space-y-3 pt-2">
                        <LocationPickerField
                          label="Pickup Location (GPS or Manual Address)"
                          purposeExplanation="Used strictly to guide the assigned delivery personnel and show route progress to the receiver."
                          value={draftPickup}
                          onChange={setDraftPickup}
                        />
                        <div className="flex justify-end">
                          <button
                            type="button"
                            disabled={busyAction || !draftPickup}
                            onClick={() => {
                              if (!draftPickup) return;
                              void runDeliveryAction(
                                () =>
                                  deliveryService.updatePickupLocation(
                                    selectedDelivery.id,
                                    draftPickup
                                  ),
                                'Pickup coordinates updated.'
                              ).then(() => setEditingPickup(false));
                            }}
                            className="px-5 py-2 rounded-full bg-[#0B4F28] hover:bg-[#093E20] text-white text-xs font-semibold cursor-pointer disabled:opacity-50"
                          >
                            Save Pickup Location
                          </button>
                        </div>
                      </div>
                    )}
                  </div>
                )}

                {/* 2. DELIVERY PERSONNEL DEDICATED CONTROLS */}
                {isPersonnel && (
                  <div className="rounded-xl border border-[#CBE5CE] bg-[#EEF8EE] p-4 space-y-4">
                    <div className="flex flex-wrap items-center justify-between gap-3">
                      <div>
                        <p className="text-sm font-bold text-[#0B4F28]">
                          Delivery Personnel Controls
                        </p>
                        <p className="text-xs text-[#2B583D]">
                          Accept or decline assignments, open Google Maps turn-by-turn navigation,
                          update status, and share GPS only while active.
                        </p>
                      </div>

                      <div className="flex flex-wrap items-center gap-2">
                        <a
                          href={buildGoogleMapsNavUrl(
                            selectedDelivery.pickupLocation.lat,
                            selectedDelivery.pickupLocation.lng
                          )}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-full bg-white border border-[#C6E2C9] text-xs font-semibold text-[#0B4F28] hover:bg-[#F5FAF5]"
                        >
                          <Navigation className="w-3.5 h-3.5" />
                          <span>Navigate to Donor</span>
                          <ExternalLink className="w-3 h-3" />
                        </a>
                        <a
                          href={buildGoogleMapsNavUrl(
                            selectedDelivery.destinationLocation.lat,
                            selectedDelivery.destinationLocation.lng
                          )}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-full bg-white border border-[#C6E2C9] text-xs font-semibold text-[#0B4F28] hover:bg-[#F5FAF5]"
                        >
                          <Navigation className="w-3.5 h-3.5" />
                          <span>Navigate to Receiver</span>
                          <ExternalLink className="w-3 h-3" />
                        </a>
                      </div>
                    </div>

                    {/* Accept / Decline & Status Workflow Buttons */}
                    <div className="flex flex-wrap items-center gap-2">
                      {(selectedDelivery.status === 'Requested' ||
                        selectedDelivery.status === 'Assigned') && (
                        <>
                          <button
                            type="button"
                            disabled={busyAction}
                            onClick={() => void handleConfirmOrderAndShareGps(selectedDelivery)}
                            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-full bg-[#0B4F28] hover:bg-[#093E20] text-white text-xs font-semibold cursor-pointer disabled:opacity-50"
                          >
                            <LocateFixed className="w-3.5 h-3.5" />
                            <span>Confirm Order & Share Live GPS</span>
                          </button>
                          <button
                            type="button"
                            disabled={busyAction}
                            onClick={() =>
                              void runDeliveryAction(
                                () => deliveryService.acceptDelivery(selectedDelivery.id),
                                'Order confirmed. Grant GPS permission below to display your live location on the map.'
                              )
                            }
                            className="px-4 py-2 rounded-full border border-[#0B4F28] bg-white hover:bg-[#F5FAF5] text-[#0B4F28] text-xs font-semibold cursor-pointer disabled:opacity-50"
                          >
                            Confirm Order Only
                          </button>
                          <button
                            type="button"
                            disabled={busyAction}
                            onClick={() =>
                              void runDeliveryAction(
                                () => deliveryService.declineDelivery(selectedDelivery.id),
                                'Assignment declined and returned to Requested queue.'
                              )
                            }
                            className="px-4 py-2 rounded-full border border-red-200 bg-white hover:bg-red-50 text-red-700 text-xs font-semibold cursor-pointer disabled:opacity-50"
                          >
                            Decline Assignment
                          </button>
                        </>
                      )}

                      {selectedDelivery.status === 'Accepted' && (
                        <button
                          type="button"
                          disabled={busyAction}
                          onClick={() =>
                            void runDeliveryAction(
                              () =>
                                deliveryService.updateDeliveryStatus(
                                  selectedDelivery.id,
                                  'Arriving at Donor'
                                ),
                              'Status updated to Arriving at Donor.'
                            )
                          }
                          className="px-4 py-2 rounded-full bg-[#0B4F28] hover:bg-[#093E20] text-white text-xs font-semibold cursor-pointer disabled:opacity-50"
                        >
                          Start Delivery (Arriving at Donor)
                        </button>
                      )}

                      {(selectedDelivery.status === 'Accepted' ||
                        selectedDelivery.status === 'Arriving at Donor') && (
                        <button
                          type="button"
                          disabled={busyAction}
                          onClick={() =>
                            void runDeliveryAction(
                              () =>
                                deliveryService.updateDeliveryStatus(
                                  selectedDelivery.id,
                                  'Picked Up'
                                ),
                              'Pickup confirmed.'
                            )
                          }
                          className="px-4 py-2 rounded-full bg-[#F5B700] hover:bg-[#E2A900] text-[#14331C] text-xs font-semibold cursor-pointer disabled:opacity-50"
                        >
                          Confirm Pickup
                        </button>
                      )}

                      {selectedDelivery.status === 'Picked Up' && (
                        <button
                          type="button"
                          disabled={busyAction}
                          onClick={() =>
                            void runDeliveryAction(
                              () =>
                                deliveryService.updateDeliveryStatus(
                                  selectedDelivery.id,
                                  'On the Way'
                                ),
                              'Delivery marked On the Way to receiver.'
                            )
                          }
                          className="px-4 py-2 rounded-full bg-[#0B4F28] hover:bg-[#093E20] text-white text-xs font-semibold cursor-pointer disabled:opacity-50"
                        >
                          Mark On the Way
                        </button>
                      )}

                      {(selectedDelivery.status === 'Picked Up' ||
                        selectedDelivery.status === 'On the Way') && (
                        <button
                          type="button"
                          disabled={busyAction}
                          onClick={() =>
                            void runDeliveryAction(
                              () =>
                                deliveryService.updateDeliveryStatus(
                                  selectedDelivery.id,
                                  'Delivered'
                                ),
                              'Arrival & delivery confirmed. Live GPS tracking stopped automatically.'
                            ).then(() => stopLocalGpsWatch(null))
                          }
                          className="px-4 py-2 rounded-full bg-[#16A34A] hover:bg-[#15803D] text-white text-xs font-semibold cursor-pointer disabled:opacity-50"
                        >
                          Confirm Arrival & Delivered
                        </button>
                      )}

                      {selectedDelivery.status !== 'Delivered' &&
                        selectedDelivery.status !== 'Cancelled' && (
                          <button
                            type="button"
                            disabled={busyAction}
                            onClick={() =>
                              void runDeliveryAction(
                                () =>
                                  deliveryService.updateDeliveryStatus(
                                    selectedDelivery.id,
                                    'Cancelled'
                                  ),
                                'Delivery cancelled and GPS tracking stopped.'
                              ).then(() => stopLocalGpsWatch(null))
                            }
                            className="px-3.5 py-2 rounded-full border border-red-200 bg-white hover:bg-red-50 text-red-700 text-xs font-semibold cursor-pointer disabled:opacity-50"
                          >
                            Cancel Delivery
                          </button>
                        )}
                    </div>

                    {/* Explicit GPS Consent & Live Sharing Controls */}
                    <div className="rounded-xl bg-white border border-[#CFE6D2] p-3.5 space-y-2.5">
                      <div className="flex items-start gap-2 text-xs text-[#2B583D]">
                        <ShieldCheck className="w-4 h-4 text-[#0B4F28] shrink-0 mt-0.5" />
                        <p className="leading-relaxed">
                          <strong>Location Privacy & Consent:</strong> GPS is requested only to
                          share real-time arrival progress with the donor and receiver while this
                          delivery is active. Tracking stops automatically upon delivery or
                          cancellation. No simulated GPS coordinates are ever used.
                        </p>
                      </div>

                      {isSelectedActiveForTracking ? (
                        <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
                          <label className="inline-flex items-center gap-2 text-xs text-[#14331F] cursor-pointer">
                            <input
                              type="checkbox"
                              checked={gpsConsentAcknowledged || isWatchingSelected}
                              onChange={(e) => setGpsConsentAcknowledged(e.target.checked)}
                              className="rounded border-[#0B4F28] text-[#0B4F28]"
                            />
                            <span>I consent to share my live device GPS for this active delivery.</span>
                          </label>

                          {isWatchingSelected ? (
                            <button
                              type="button"
                              onClick={() => void stopLocalGpsWatch(selectedDelivery.id)}
                              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-full bg-red-600 hover:bg-red-700 text-white text-xs font-semibold cursor-pointer"
                            >
                              <Radio className="w-3.5 h-3.5" />
                              <span>Stop GPS Sharing</span>
                            </button>
                          ) : (
                            <button
                              type="button"
                              disabled={!gpsConsentAcknowledged}
                              onClick={() => handleStartLiveGps(selectedDelivery)}
                              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-full bg-[#0B4F28] hover:bg-[#093E20] text-white text-xs font-semibold disabled:opacity-45 disabled:cursor-not-allowed cursor-pointer"
                            >
                              <LocateFixed className="w-3.5 h-3.5" />
                              <span>Share Live GPS Location</span>
                            </button>
                          )}
                        </div>
                      ) : (
                        <p className="text-xs text-[#5A7564] flex items-center gap-1.5">
                          <AlertTriangle className="w-3.5 h-3.5 text-[#B45309]" />
                          Confirm this order first to unlock live GPS sharing on the map. Tracking
                          automatically shuts off once Delivered or Cancelled.
                        </p>
                      )}

                      {gpsError && (
                        <p role="alert" className="text-xs font-medium text-red-700">
                          {gpsError}
                        </p>
                      )}
                    </div>
                  </div>
                )}

                {/* 3. RECEIVER CONTROLS */}
                {isReceiverForSelected && (
                  <div className="rounded-xl border border-amber-200 bg-amber-50/70 p-4 flex flex-wrap items-center justify-between gap-3">
                    <div>
                      <p className="text-sm font-bold text-[#14331F]">Receiver Delivery Status</p>
                      <p className="text-xs text-[#4D6B59]">
                        {selectedDelivery.trackingActive
                          ? 'Order confirmed — live delivery personnel location is visible on the map below.'
                          : selectedDelivery.status === 'Delivered'
                            ? 'Delivery completed and live tracking has stopped.'
                            : !isOrderConfirmedForMap
                              ? 'Waiting for delivery personnel to confirm your order. The live map will appear once confirmed.'
                              : 'Order confirmed! Live personnel marker appears on the map as soon as the courier grants GPS permission.'}
                      </p>
                    </div>

                    {!selectedDelivery.receiverReceiptConfirmed &&
                      (selectedDelivery.status === 'Picked Up' ||
                        selectedDelivery.status === 'On the Way' ||
                        selectedDelivery.status === 'Delivered') && (
                        <button
                          type="button"
                          disabled={busyAction}
                          onClick={() =>
                            void runDeliveryAction(
                              () => deliveryService.confirmReceiverReceipt(selectedDelivery.id),
                              'Donation receipt confirmed. Thank you!'
                            )
                          }
                          className="inline-flex items-center gap-1.5 px-4 py-2 rounded-full bg-[#0B4F28] hover:bg-[#093E20] text-white text-xs font-semibold cursor-pointer disabled:opacity-50"
                        >
                          <CheckCircle2 className="w-3.5 h-3.5" />
                          <span>Confirm Receipt</span>
                        </button>
                      )}
                  </div>
                )}

                {/* Interactive Google Map — Shown After Order Confirmation */}
                {isOrderConfirmedForMap ? (
                  <div className="space-y-3">
                    {selectedDelivery.status !== 'Delivered' && (
                      <div
                        className={`rounded-xl px-4 py-2.5 text-xs font-medium flex items-center gap-2 border ${
                          selectedDelivery.trackingActive &&
                          selectedDelivery.latestPersonnelLocation
                            ? 'bg-[#EEF8EE] border-[#CBE5CE] text-[#0B4F28]'
                            : 'bg-amber-50 border-amber-200 text-amber-900'
                        }`}
                      >
                        <Radio className="w-4 h-4 shrink-0" />
                        <span>
                          {selectedDelivery.trackingActive &&
                          selectedDelivery.latestPersonnelLocation
                            ? `Order confirmed — ${
                                selectedDelivery.deliveryPersonnelName ?? 'Delivery personnel'
                              }'s live GPS location is shown on the map below.`
                            : isPersonnel
                              ? 'Order confirmed! Allow precise GPS location above so the donor and receiver can see your location on the map.'
                              : 'Order confirmed! Waiting for the delivery person to grant precise GPS permission so their live location appears on the map.'}
                        </span>
                      </div>
                    )}

                    <DeliveryMap
                      delivery={selectedDelivery}
                      onRouteSummary={setRouteSummary}
                    />
                  </div>
                ) : selectedDelivery.status !== 'Cancelled' ? (
                  <div className="rounded-2xl border border-dashed border-[#C6DEC9] bg-[#FAF8F2] p-6 text-center space-y-2.5">
                    <div className="w-11 h-11 rounded-full bg-[#EEF8EE] border border-[#CBE5CE] flex items-center justify-center mx-auto text-[#0B4F28]">
                      <MapPin className="w-5 h-5" />
                    </div>
                    <h3 className="text-sm font-bold text-[#0B4F28]">
                      Live Map Unlocks After Order Confirmation
                    </h3>
                    <p className="text-xs text-[#4D6B59] max-w-md mx-auto leading-relaxed">
                      {isPersonnel
                        ? 'Review the pickup and drop-off areas above, then click "Confirm Order & Share Live GPS" to unlock the map and display your live location.'
                        : `This delivery is currently "${selectedDelivery.status}". Once delivery personnel confirms the order, the interactive Google Map will display the delivery man's live location and route.`}
                    </p>
                    <div className="pt-1 flex flex-wrap justify-center gap-3 text-[11px] text-[#355E45]">
                      <span className="px-3 py-1 rounded-full bg-white border border-[#E8E5DC]">
                        Pickup: {selectedDelivery.pickupLocation.address}
                      </span>
                      <span className="px-3 py-1 rounded-full bg-white border border-[#E8E5DC]">
                        Drop-off: {selectedDelivery.destinationLocation.address}
                      </span>
                    </div>
                  </div>
                ) : null}

                {/* Structured Audit & Timestamps */}
                <div className="rounded-xl bg-[#FAF8F2] border border-[#E8E5DC] p-4 grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs">
                  <div>
                    <p className="text-[#5A7564] flex items-center gap-1">
                      <Clock className="w-3 h-3" /> Created
                    </p>
                    <p className="font-semibold text-[#14331F] mt-0.5 tabular-nums">
                      {new Date(selectedDelivery.createdAt).toLocaleString()}
                    </p>
                  </div>
                  <div>
                    <p className="text-[#5A7564]">Picked Up</p>
                    <p className="font-semibold text-[#14331F] mt-0.5 tabular-nums">
                      {selectedDelivery.pickedUpAt
                        ? new Date(selectedDelivery.pickedUpAt).toLocaleString()
                        : 'Pending'}
                    </p>
                  </div>
                  <div>
                    <p className="text-[#5A7564]">Delivered</p>
                    <p className="font-semibold text-[#14331F] mt-0.5 tabular-nums">
                      {selectedDelivery.deliveredAt
                        ? new Date(selectedDelivery.deliveredAt).toLocaleString()
                        : 'Pending'}
                    </p>
                  </div>
                  <div>
                    <p className="text-[#5A7564]">Donation Ref</p>
                    <p className="font-semibold text-[#14331F] mt-0.5 truncate">
                      {selectedDelivery.donationId}
                    </p>
                  </div>
                </div>
              </div>
            </>
          )}
        </section>
      </div>
      )}
    </div>
  );
}
