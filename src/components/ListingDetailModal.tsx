import { AlertTriangle, BadgeCheck, Clock, MapPin, ShieldAlert, Trash2, Truck, X, ZoomIn } from 'lucide-react';
import { FormEvent, useEffect, useState } from 'react';
import { platformService } from '../services/platformService';
import type { ClaimRecord, DeliveryRecord, DonationListing, GeoPointData } from '../types/platform';
import { DonationThumbnail } from './DonationThumbnail';
import { LocationPickerField } from './LocationPickerField';

interface ListingDetailModalProps {
  listing: DonationListing;
  currentUserId: string;
  canRemove?: boolean;
  onClose: () => void;
  onClaimCreated: (claim: ClaimRecord, message: string, delivery?: DeliveryRecord) => void;
  onOpenDeliveries?: () => void;
  onRemove?: (id: string) => Promise<void>;
}

export function ListingDetailModal({
  listing,
  currentUserId,
  canRemove = false,
  onClose,
  onClaimCreated,
  onOpenDeliveries,
  onRemove,
}: ListingDetailModalProps) {
  const [note, setNote] = useState('');
  const [deliveryNeeded, setDeliveryNeeded] = useState(false);
  const [destinationLocation, setDestinationLocation] = useState<GeoPointData | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [removing, setRemoving] = useState(false);
  const [showFullPhoto, setShowFullPhoto] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [claimResult, setClaimResult] = useState<{
    claim: ClaimRecord;
    delivery?: DeliveryRecord;
    paymentProviderConnected: boolean;
    message: string;
  } | null>(null);

  useEffect(() => {
    if (!showFullPhoto) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setShowFullPhoto(false);
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [showFullPhoto]);

  const isOwnListing = listing.donorId === currentUserId;
  const isItem = listing.category === 'items';

  const rawQtyDigits = listing.quantity.replace(/[^0-9]/g, '');
  const parsedQty = rawQtyDigits ? parseInt(rawQtyDigits, 10) : NaN;
  const maxAvailableQuantity = Number.isFinite(parsedQty) && parsedQty > 0 ? parsedQty : 1;
  const [requestedAmount, setRequestedAmount] = useState(1);

  const handleClaim = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    if (deliveryNeeded && !destinationLocation) {
      setError('Please share your GPS location or enter a delivery address.');
      return;
    }
    setSubmitting(true);
    try {
      const result = await platformService.createClaim({
        donationId: listing.id,
        note: note.trim() || undefined,
        requestedAmount,
        deliveryNeeded,
        ...(deliveryNeeded && destinationLocation ? { destinationLocation } : {}),
      });
      setClaimResult(result);
      onClaimCreated(result.claim, result.message, result.delivery);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to submit claim.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/45 p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="listing-detail-title"
    >
      <div className="bg-white rounded-2xl w-full max-w-[580px] max-h-[90vh] overflow-y-auto shadow-2xl border border-[#E5E3DA]">
        <div className="flex items-center justify-between px-6 py-4 border-b border-[#EFECE4]">
          <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-semibold bg-[#D8F3DC] text-[#0B4F28]">
            {listing.category === 'food' ? 'Food Donation' : listing.itemCategory || 'Reusable Item'}
          </span>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close listing details"
            className="p-1.5 rounded-full text-[#4D6B59] hover:bg-[#F2F6F2] cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="p-6 space-y-5">
          <div className="flex flex-col sm:flex-row gap-4">
            {listing.imageUrl ? (
              <button
                type="button"
                onClick={() => setShowFullPhoto(true)}
                aria-label={`View full-size photo of ${listing.title}`}
                className="group relative w-full sm:w-44 h-32 rounded-xl overflow-hidden shrink-0 cursor-zoom-in focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0B4F28]"
              >
                <DonationThumbnail listing={listing} className="w-full h-full" />
                <span className="absolute inset-0 bg-black/0 group-hover:bg-black/25 transition-colors flex items-end justify-end p-2">
                  <span className="inline-flex items-center gap-1 px-2 py-1 rounded-full bg-black/65 text-white text-[11px] font-medium opacity-90 group-hover:opacity-100">
                    <ZoomIn className="w-3 h-3" />
                    <span>Full size</span>
                  </span>
                </span>
              </button>
            ) : (
              <DonationThumbnail
                listing={listing}
                className="w-full sm:w-44 h-32 rounded-xl shrink-0"
              />
            )}
            <div className="min-w-0 flex-1">
              <h2
                id="listing-detail-title"
                className="text-xl font-bold text-[#0B4F28] leading-snug"
              >
                {listing.title}
              </h2>
              {listing.description && (
                <p className="text-sm text-[#425F4D] mt-2 leading-relaxed">
                  {listing.description}
                </p>
              )}
              <div className="mt-3 flex flex-wrap gap-x-4 gap-y-1.5 text-xs text-[#4D6B59]">
                <span className="inline-flex items-center gap-1">
                  <MapPin className="w-3.5 h-3.5 text-[#0B4F28]" />
                  {listing.location}
                </span>
                <span>Quantity: {listing.quantity}</span>
                {listing.condition && <span>Condition: {listing.condition}</span>}
              </div>
            </div>
          </div>

          {/* Donor Info */}
          <div className="rounded-xl bg-[#FAF8F2] border border-[#E8E5DC] p-4 flex items-center justify-between gap-3">
            <div>
              <p className="text-xs uppercase tracking-wide font-semibold text-[#5E7B69]">
                Donor Information
              </p>
              <div className="flex items-center gap-1.5 mt-1">
                <span className="text-sm font-semibold text-[#124630]">{listing.donorName}</span>
                {listing.donorVerified && (
                  <BadgeCheck
                    aria-label="Verified account"
                    className="w-4 h-4 text-[#16A34A] shrink-0"
                  />
                )}
              </div>
              <p className="text-xs text-[#5E7B69] capitalize">{listing.donorRole}</p>
            </div>
            <div className="text-right text-xs text-[#5E7B69]">
              <p>Pickup Area</p>
              <p className="font-medium text-[#124630]">{listing.location}</p>
            </div>
          </div>

          {/* Food Safety & Storage */}
          {listing.category === 'food' && (
            <div className="rounded-xl bg-[#EEF8EE] border border-[#CBE5CE] p-4 space-y-2 text-xs text-[#174A2C]">
              <div className="flex items-center gap-2 font-semibold text-sm">
                <Clock className="w-4 h-4 text-[#0B4F28]" />
                <span>Food Safety & Storage Details</span>
              </div>
              {listing.cookedAt && (
                <p>
                  <strong>Cooked At:</strong>{' '}
                  <span className="tabular-nums">
                    {new Date(listing.cookedAt).toLocaleString()}
                  </span>
                </p>
              )}
              {listing.storageDetails && (
                <p>
                  <strong>Storage:</strong> {listing.storageDetails}
                </p>
              )}
              <p className="flex items-start gap-1.5 text-[#2D5A3F] pt-1">
                <AlertTriangle className="w-3.5 h-3.5 shrink-0 mt-0.5" />
                <span>
                  Please inspect food temperature, aroma, and packaging upon pickup before
                  serving.
                </span>
              </p>
            </div>
          )}

          {/* Platform Fee Notice for Items */}
          {isItem && (
            <div className="rounded-xl bg-amber-50 border border-amber-200 p-4 space-y-1.5 text-xs text-amber-950">
              <div className="flex items-center justify-between text-sm font-semibold">
                <span>Platform Fee (Items)</span>
                <span className="tabular-nums text-[#0B4F28]">₹40</span>
              </div>
              <p className="leading-relaxed">
                A <strong>₹40 platform fee</strong> applies to reusable item claims. Claims are
                marked as paid only after confirmation from an integrated payment provider.
              </p>
            </div>
          )}

          {claimResult ? (
            <div className="rounded-xl bg-[#F4F8F4] border border-[#CFE3D2] p-4 space-y-2.5 text-sm text-[#124630]">
              <p className="font-semibold">
                {claimResult.claim.claimStatus === 'requested'
                  ? 'Food Claim Request Submitted'
                  : 'Claim Saved — Payment Confirmation Required'}
              </p>
              <p className="text-xs text-[#3F634E] leading-relaxed">{claimResult.message}</p>
              <p className="text-xs font-medium text-[#0B4F28] tabular-nums">
                Reference ID: {claimResult.claim.id} · Amount: {claimResult.claim.requestedAmount ?? requestedAmount} · Fee: ₹{claimResult.claim.platformFeeInr} ·
                Payment status: {claimResult.claim.paymentStatus.replace(/_/g, ' ')}
              </p>
              {claimResult.delivery && (
                <div className="pt-2 space-y-2 border-t border-[#D6E6D8]">
                  <p className="text-xs text-[#3F634E]">
                    Once delivery personnel confirms your order, the interactive map in{' '}
                    <strong>Deliveries</strong> will display the delivery person&apos;s live
                    location.
                  </p>
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="text-xs font-semibold text-[#0B4F28]">
                      Delivery ID: {claimResult.delivery.id} ({claimResult.delivery.status})
                    </span>
                    {onOpenDeliveries && (
                      <button
                        type="button"
                        onClick={() => {
                          onClose();
                          onOpenDeliveries();
                        }}
                        className="px-3.5 py-1.5 rounded-full bg-[#0B4F28] text-white text-xs font-semibold cursor-pointer"
                      >
                        Track in Deliveries →
                      </button>
                    )}
                  </div>
                </div>
              )}
            </div>
          ) : isOwnListing ? (
            <div className="flex flex-wrap items-center justify-between gap-3 bg-[#F5F7F2] px-4 py-3 rounded-xl">
              <p className="text-xs font-medium text-[#4D6B59]">
                This is your own listing. You can remove it here or manage it in{' '}
                <strong>My Donations</strong>.
              </p>
              {canRemove && onRemove && (
                <button
                  type="button"
                  disabled={removing}
                  onClick={async () => {
                    setRemoving(true);
                    try {
                      await onRemove(listing.id);
                    } finally {
                      setRemoving(false);
                    }
                  }}
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-full border border-red-200 bg-white hover:bg-red-50 text-red-700 text-xs font-semibold transition-colors disabled:opacity-50 cursor-pointer shrink-0"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                  <span>{removing ? 'Removing...' : 'Remove Listing'}</span>
                </button>
              )}
            </div>
          ) : (
            <form onSubmit={handleClaim} className="space-y-4">
              <div>
                <label
                  htmlFor="claim-note"
                  className="block text-xs font-semibold text-[#124630] mb-1.5"
                >
                  Pickup / Coordination Note (Optional)
                </label>
                <input
                  id="claim-note"
                  type="text"
                  value={note}
                  onChange={(e) => setNote(e.target.value)}
                  placeholder="Preferred pickup time or delivery contact info..."
                  className="w-full min-h-[42px] px-3.5 rounded-xl border border-[#DCE4DE] text-sm text-[#124630] focus:outline-none focus:border-[#0B4F28]"
                />
              </div>

              <div className="space-y-3">
                <label className="flex items-center gap-2.5 text-xs font-semibold text-[#0B4F28] cursor-pointer">
                  <input
                    type="checkbox"
                    checked={deliveryNeeded}
                    onChange={(e) => setDeliveryNeeded(e.target.checked)}
                    className="rounded border-[#0B4F28] text-[#0B4F28]"
                  />
                  <Truck className="w-4 h-4" />
                  <span>Need Delivery? Create GPS Delivery Request</span>
                </label>

                {deliveryNeeded && (
                  <LocationPickerField
                    label="Delivery Destination"
                    purposeExplanation="Used only to route assigned delivery personnel to your drop-off location. Coordinates are hidden from unrelated users."
                    value={destinationLocation}
                    onChange={setDestinationLocation}
                  />
                )}
              </div>

              {isItem && (
                <div className="flex items-start gap-2 text-xs text-[#5E7B69]">
                  <ShieldAlert className="w-4 h-4 text-[#B45309] shrink-0 mt-0.5" />
                  <span>
                    Proceeding creates a pending claim with ₹40 fee awaiting verified payment
                    provider confirmation (no fake payment confirmation is issued).
                  </span>
                </div>
              )}

              {error && (
                <p role="alert" className="text-xs font-medium text-red-700 bg-red-50 px-3 py-2 rounded-lg">
                  {error}
                </p>
              )}

              <div className="flex flex-wrap items-center justify-end gap-2.5 sm:gap-3">
                {/* Amount the receiver wants (placed on the left side of Close button) */}
                <div
                  className="inline-flex items-center min-h-[42px] px-2.5 rounded-full border border-[#C8D9CC] bg-[#F4F9F4] text-xs font-medium text-[#124630] shadow-2xs"
                  title="Choose the amount/quantity you want to receive"
                >
                  <span className="text-xs font-semibold text-[#305E41] pl-1 pr-1.5 whitespace-nowrap">
                    Amount:
                  </span>
                  <button
                    type="button"
                    onClick={() => setRequestedAmount((prev) => Math.max(1, prev - 1))}
                    disabled={requestedAmount <= 1}
                    aria-label="Decrease requested amount"
                    className="w-7 h-7 rounded-full bg-white border border-[#D0DFD4] text-[#0B4F28] font-bold text-sm flex items-center justify-center hover:bg-[#E2F0E4] disabled:opacity-35 disabled:cursor-not-allowed cursor-pointer transition-colors"
                  >
                    −
                  </button>
                  <input
                    type="number"
                    min={1}
                    max={maxAvailableQuantity}
                    value={requestedAmount}
                    onChange={(e) => {
                      const val = parseInt(e.target.value, 10);
                      if (!isNaN(val)) {
                        setRequestedAmount(Math.max(1, Math.min(maxAvailableQuantity, val)));
                      }
                    }}
                    aria-label="Amount the receiver wants"
                    className="w-9 text-center font-bold text-sm text-[#0B4F28] bg-transparent border-0 focus:outline-none tabular-nums"
                  />
                  <button
                    type="button"
                    onClick={() => setRequestedAmount((prev) => Math.min(maxAvailableQuantity, prev + 1))}
                    disabled={requestedAmount >= maxAvailableQuantity}
                    aria-label="Increase requested amount"
                    className="w-7 h-7 rounded-full bg-white border border-[#D0DFD4] text-[#0B4F28] font-bold text-sm flex items-center justify-center hover:bg-[#E2F0E4] disabled:opacity-35 disabled:cursor-not-allowed cursor-pointer transition-colors"
                  >
                    +
                  </button>
                  {maxAvailableQuantity > 1 && (
                    <span className="text-[11px] text-[#5A7E66] pr-1 pl-1 font-normal whitespace-nowrap">
                      / {maxAvailableQuantity} max
                    </span>
                  )}
                </div>

                <button
                  type="button"
                  onClick={onClose}
                  className="px-4 min-h-[42px] rounded-full border border-[#D4DDD6] text-sm font-medium text-[#2F5740] hover:bg-[#F5F7F2] cursor-pointer"
                >
                  Close
                </button>
                <button
                  type="submit"
                  disabled={submitting}
                  className="px-6 min-h-[42px] rounded-full bg-[#0B4F28] hover:bg-[#093E20] text-white text-sm font-semibold transition-colors disabled:opacity-50 cursor-pointer"
                >
                  {submitting
                    ? 'Submitting...'
                    : isItem
                      ? 'Request Claim (₹40 Fee)'
                      : requestedAmount > 1
                        ? `Claim ${requestedAmount} Items (Free)`
                        : 'Claim Now (Free)'}
                </button>
              </div>
            </form>
          )}
        </div>
      </div>

      {showFullPhoto && listing.imageUrl && (
        <div
          className="fixed inset-0 z-[60] flex items-center justify-center bg-black/85 p-4"
          role="dialog"
          aria-modal="true"
          aria-label={`Full-size photo of ${listing.title}`}
          onClick={() => setShowFullPhoto(false)}
        >
          <button
            type="button"
            onClick={() => setShowFullPhoto(false)}
            aria-label="Close full-size photo"
            className="absolute top-4 right-4 p-2 rounded-full bg-white/15 hover:bg-white/25 text-white transition-colors cursor-pointer"
          >
            <X className="w-6 h-6" />
          </button>
          <img
            src={listing.imageUrl}
            alt={listing.title}
            referrerPolicy="no-referrer"
            onClick={(e) => e.stopPropagation()}
            className="max-w-[92vw] max-h-[88vh] object-contain rounded-xl shadow-2xl"
          />
        </div>
      )}
    </div>
  );
}
