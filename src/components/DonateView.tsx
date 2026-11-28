import { useMapsLibrary } from '@vis.gl/react-google-maps';
import { AlertTriangle, Apple, Clock, LocateFixed, MapPin, Package, PenLine, Upload, X } from 'lucide-react';
import { ChangeEvent, FormEvent, useEffect, useMemo, useRef, useState } from 'react';
import { platformService } from '../services/platformService';
import type {
  DonationCategory,
  DonationListing,
  ItemCondition,
  ItemSubcategory,
  UserRole,
} from '../types/platform';
import { hasGoogleMapsApiKey } from './MapsProviderShell';

const ITEM_SUBCATEGORIES: ItemSubcategory[] = [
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

const ITEM_CONDITIONS: ItemCondition[] = ['New', 'Like New', 'Good', 'Fair'];

function toLocalDateTimeValue(date: Date): string {
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}T${pad(
    date.getHours()
  )}:${pad(date.getMinutes())}`;
}

interface DonateViewProps {
  userRole: UserRole;
  onCreated: (listing: DonationListing) => void;
  onCancel: () => void;
}

export function DonateView({ userRole, onCreated, onCancel }: DonateViewProps) {
  const [category, setCategory] = useState<DonationCategory>('food');
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [quantity, setQuantity] = useState('');
  const [location, setLocation] = useState('');
  const [imageUrl, setImageUrl] = useState<string | null>(null);

  // Food fields
  const [cookedAt, setCookedAt] = useState(() =>
    toLocalDateTimeValue(new Date(Date.now() - 30 * 60 * 1000))
  );

  // Item fields
  const [itemCategory, setItemCategory] = useState<ItemSubcategory>(
    'Books and educational materials'
  );
  const [condition, setCondition] = useState<ItemCondition>('Good');

  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const placesLib = useMapsLibrary('places');
  const sessionTokenRef = useRef<google.maps.places.AutocompleteSessionToken | null>(null);
  const [pickupMode, setPickupMode] = useState<'gps' | 'manual'>('manual');
  const [placeSuggestions, setPlaceSuggestions] = useState<
    google.maps.places.AutocompleteSuggestion[]
  >([]);
  const [pickupCoords, setPickupCoords] = useState<{
    lat: number;
    lng: number;
    source: 'gps' | 'manual';
  } | null>(null);
  const [gpsStatus, setGpsStatus] = useState<string | null>(null);

  useEffect(() => {
    if (
      !hasGoogleMapsApiKey() ||
      !placesLib ||
      pickupMode !== 'manual' ||
      location.trim().length < 3 ||
      pickupCoords?.source === 'manual'
    ) {
      setPlaceSuggestions([]);
      return;
    }

    const timer = window.setTimeout(() => {
      const { AutocompleteSessionToken, AutocompleteSuggestion } = placesLib;
      if (!sessionTokenRef.current) {
        sessionTokenRef.current = new AutocompleteSessionToken();
      }
      AutocompleteSuggestion.fetchAutocompleteSuggestions({
        input: location.trim(),
        sessionToken: sessionTokenRef.current,
      })
        .then((res) => {
          setPlaceSuggestions(res?.suggestions ?? []);
        })
        .catch(() => {
          setPlaceSuggestions([]);
        });
    }, 300);

    return () => window.clearTimeout(timer);
  }, [placesLib, pickupMode, location, pickupCoords]);

  const canDonate = userRole !== 'receiver';

  const cookedElapsedHours = useMemo(() => {
    if (!cookedAt) return 0;
    const ms = Date.now() - new Date(cookedAt).getTime();
    return ms / (60 * 60 * 1000);
  }, [cookedAt]);

  const isFoodExpired3h = category === 'food' && cookedElapsedHours > 3;
  const isFoodFuture = category === 'food' && cookedElapsedHours < -0.02;

  const handleImageFile = (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (!file.type.startsWith('image/')) {
      setError('Please select a valid image file (PNG, JPG, WebP).');
      return;
    }
    if (file.size > 1_500_000) {
      setError('Please choose an image smaller than 1.5 MB.');
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        setImageUrl(reader.result);
        setError(null);
      }
    };
    reader.readAsDataURL(file);
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);

    if (!canDonate) {
      setError('Receiver accounts cannot post donations. Switch to Donor or Organization.');
      return;
    }

    if (!imageUrl) {
      setError('Please upload a photograph before publishing your donation.');
      return;
    }

    if (category === 'food') {
      if (isFoodFuture) {
        setError('Cooking time cannot be in the future.');
        return;
      }
      if (isFoodExpired3h) {
        setError(
          'Food cooked more than 3 hours ago cannot be listed for human donation.'
        );
        return;
      }
    }

    setSubmitting(true);
    try {
      let resolvedCoords = pickupCoords;
      if (!resolvedCoords && hasGoogleMapsApiKey() && placesLib?.Place?.searchByText && location.trim().length >= 3) {
        try {
          const response = await placesLib.Place.searchByText({
            textQuery: location.trim(),
            fields: ['location'],
          });
          const loc = response?.places?.[0]?.location;
          if (loc) {
            resolvedCoords = {
              lat: Number(loc.lat().toFixed(6)),
              lng: Number(loc.lng().toFixed(6)),
              source: 'manual',
            };
          }
        } catch {
          // Proceed cleanly with manual address text if lookup fails
        }
      }

      const { donation } = await platformService.createDonation({
        category,
        title: title.trim(),
        description: description.trim(),
        quantity: quantity.trim(),
        location: location.trim(),
        ...(resolvedCoords ? { pickupCoordinates: resolvedCoords } : {}),
        imageUrl,
        ...(category === 'food'
          ? {
              cookedAt: new Date(cookedAt).toISOString(),
            }
          : {
              itemCategory,
              condition,
            }),
      });
      onCreated(donation);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to create listing.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <section className="bg-white rounded-2xl border border-[#E7E4DA] shadow-[0_2px_12px_rgba(11,79,40,0.04)] p-6 sm:p-8">
      <div className="flex flex-wrap items-center justify-between gap-4 pb-6 border-b border-[#EFECE4]">
        <div>
          <h2 className="text-xl sm:text-2xl font-bold text-[#0B4F28]">
            Create a Donation Listing
          </h2>
          <p className="text-sm text-[#4D6B59] mt-1">
            Share fresh meals within safety guidelines or reusable items with your community.
          </p>
        </div>
        <button
          type="button"
          onClick={onCancel}
          className="px-4 py-2 rounded-full text-sm font-medium text-[#355E45] hover:bg-[#F3F8F3] transition-colors cursor-pointer"
        >
          Back to Dashboard
        </button>
      </div>

      {!canDonate ? (
        <div className="mt-6 rounded-xl bg-amber-50 border border-amber-200 p-5 text-sm text-amber-900">
          Your active role is <strong>Receiver</strong>. Only Donor, Organization, or Personnel
          accounts can publish donation listings. You can switch your demo test role in{' '}
          <strong>Settings</strong>.
        </div>
      ) : (
        <form onSubmit={handleSubmit} className="mt-6 space-y-6">
          {/* Category Switch */}
          <div>
            <label className="block text-sm font-semibold text-[#0B4F28] mb-2">
              Donation Type
            </label>
            <div className="inline-flex rounded-full bg-[#F3F5EE] p-1 border border-[#E5E3D8]">
              <button
                type="button"
                onClick={() => {
                  setCategory('food');
                  setError(null);
                }}
                className={`inline-flex items-center gap-2 px-5 py-2 rounded-full text-sm font-medium transition-colors cursor-pointer ${
                  category === 'food'
                    ? 'bg-[#0B4F28] text-white'
                    : 'text-[#2F5740] hover:text-[#0B4F28]'
                }`}
              >
                <Apple className="w-4 h-4" />
                <span>Food</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  setCategory('items');
                  setError(null);
                }}
                className={`inline-flex items-center gap-2 px-5 py-2 rounded-full text-sm font-medium transition-colors cursor-pointer ${
                  category === 'items'
                    ? 'bg-[#0B4F28] text-white'
                    : 'text-[#2F5740] hover:text-[#0B4F28]'
                }`}
              >
                <Package className="w-4 h-4" />
                <span>Items</span>
              </button>
            </div>
          </div>

          {/* Food Safety Rules Banner */}
          {category === 'food' && (
            <div
              className={`rounded-xl p-4 border text-sm flex items-start gap-3 ${
                isFoodExpired3h || isFoodFuture
                  ? 'bg-red-50 border-red-200 text-red-900'
                  : 'bg-[#EEF8EE] border-[#CBE5CE] text-[#174A2C]'
              }`}
            >
              <AlertTriangle className="w-5 h-5 shrink-0 mt-0.5" />
              <div className="space-y-1">
                <p className="font-semibold">Food Time & Safety Policy (Backend Enforced)</p>
                <p className="text-xs leading-relaxed">
                  Food can only be listed for human donation if cooked within the previous{' '}
                  <strong>3 hours</strong>. At <strong>4 hours</strong> after cooking time, the
                  platform automatically removes it from active human consumption and sends a
                  reminder suggesting you consider composting where appropriate (without
                  automatically certifying food as safe for composting).
                </p>
              </div>
            </div>
          )}

          <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
            <div>
              <label htmlFor="don-title" className="block text-sm font-medium text-[#124630] mb-1.5">
                {category === 'food' ? 'Food Name' : 'Item Name'}
              </label>
              <input
                id="don-title"
                type="text"
                required
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder={
                  category === 'food'
                    ? 'e.g., Fresh Vegetable Biryani (5 Portions)'
                    : 'e.g., School Backpacks (6 pcs)'
                }
                className="w-full min-h-[44px] px-3.5 rounded-xl border border-[#DCE4DE] text-sm text-[#124630] focus:outline-none focus:border-[#0B4F28] focus:ring-2 focus:ring-[#0B4F28]/15"
              />
            </div>

            <div>
              <label htmlFor="don-qty" className="block text-sm font-medium text-[#124630] mb-1.5">
                {category === 'food' ? 'Quantity / Number of Servings' : 'Quantity'}
              </label>
              <input
                id="don-qty"
                type="text"
                required
                value={quantity}
                onChange={(e) => setQuantity(e.target.value)}
                placeholder={category === 'food' ? 'e.g., 5 servings' : 'e.g., 4 units'}
                className="w-full min-h-[44px] px-3.5 rounded-xl border border-[#DCE4DE] text-sm text-[#124630] focus:outline-none focus:border-[#0B4F28] focus:ring-2 focus:ring-[#0B4F28]/15"
              />
            </div>

            {category === 'food' ? (
              <>
                <div>
                  <label
                    htmlFor="don-cooked-at"
                    className="block text-sm font-medium text-[#124630] mb-1.5"
                  >
                    Time When Food Was Cooked
                  </label>
                  <div className="relative">
                    <Clock className="w-4 h-4 text-[#4E6D5B] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                    <input
                      id="don-cooked-at"
                      type="datetime-local"
                      required
                      value={cookedAt}
                      onChange={(e) => setCookedAt(e.target.value)}
                      className="w-full min-h-[44px] pl-10 pr-3.5 rounded-xl border border-[#DCE4DE] text-sm text-[#124630] focus:outline-none focus:border-[#0B4F28] focus:ring-2 focus:ring-[#0B4F28]/15"
                    />
                  </div>
                  <p className="text-xs text-[#4D6B59] mt-1 tabular-nums">
                    {isFoodFuture
                      ? 'Timestamp is in the future.'
                      : isFoodExpired3h
                        ? `Elapsed: ${cookedElapsedHours.toFixed(1)}h — exceeds 3-hour limit.`
                        : `Elapsed: ${Math.max(0, cookedElapsedHours).toFixed(1)}h (eligible within 3h window).`}
                  </p>
                </div>
              </>
            ) : (
              <>
                <div>
                  <label
                    htmlFor="don-item-cat"
                    className="block text-sm font-medium text-[#124630] mb-1.5"
                  >
                    Item Category
                  </label>
                  <select
                    id="don-item-cat"
                    value={itemCategory}
                    onChange={(e) => setItemCategory(e.target.value as ItemSubcategory)}
                    className="w-full min-h-[44px] px-3.5 rounded-xl border border-[#DCE4DE] bg-white text-sm text-[#124630] focus:outline-none focus:border-[#0B4F28] focus:ring-2 focus:ring-[#0B4F28]/15"
                  >
                    {ITEM_SUBCATEGORIES.map((sub) => (
                      <option key={sub} value={sub}>
                        {sub}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label
                    htmlFor="don-condition"
                    className="block text-sm font-medium text-[#124630] mb-1.5"
                  >
                    Condition
                  </label>
                  <select
                    id="don-condition"
                    value={condition}
                    onChange={(e) => setCondition(e.target.value as ItemCondition)}
                    className="w-full min-h-[44px] px-3.5 rounded-xl border border-[#DCE4DE] bg-white text-sm text-[#124630] focus:outline-none focus:border-[#0B4F28] focus:ring-2 focus:ring-[#0B4F28]/15"
                  >
                    {ITEM_CONDITIONS.map((cond) => (
                      <option key={cond} value={cond}>
                        {cond}
                      </option>
                    ))}
                  </select>
                </div>
              </>
            )}

            <div>
              <div className="flex flex-wrap items-center justify-between gap-2 mb-1.5">
                <label htmlFor="don-location" className="block text-sm font-medium text-[#124630]">
                  Pickup Location
                </label>
                <div className="inline-flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => {
                      setPickupMode('gps');
                      setPlaceSuggestions([]);
                      setGpsStatus(null);
                      if (!('geolocation' in navigator)) {
                        setGpsStatus('Device GPS not supported; enter address manually.');
                        setPickupMode('manual');
                        return;
                      }
                      setGpsStatus('Requesting permission for precise GPS location...');
                      navigator.geolocation.getCurrentPosition(
                        (pos) => {
                          const lat = Number(pos.coords.latitude.toFixed(6));
                          const lng = Number(pos.coords.longitude.toFixed(6));
                          setPickupCoords({ lat, lng, source: 'gps' });
                          if (!location.trim()) {
                            setLocation(`Precise GPS (${lat.toFixed(4)}, ${lng.toFixed(4)})`);
                          }
                          setGpsStatus(
                            `Precise GPS saved (${lat.toFixed(4)}, ${lng.toFixed(4)}). Shown only after delivery confirmation.`
                          );
                        },
                        () => {
                          setPickupMode('manual');
                          setGpsStatus(
                            'Precise location permission denied; please enter your pickup address manually.'
                          );
                        },
                        { enableHighAccuracy: true, timeout: 10000, maximumAge: 0 }
                      );
                    }}
                    className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-xs font-semibold border transition-colors cursor-pointer ${
                      pickupMode === 'gps'
                        ? 'bg-[#0B4F28] text-white border-[#0B4F28]'
                        : 'bg-[#F5FAF5] text-[#0B4F28] border-[#CFE6D2] hover:bg-[#D8F3DC]'
                    }`}
                  >
                    <LocateFixed className="w-3.5 h-3.5" />
                    <span>Allow Precise GPS</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setPickupMode('manual');
                      setGpsStatus('Enter your pickup street address or select a suggestion below.');
                    }}
                    className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-xs font-semibold border transition-colors cursor-pointer ${
                      pickupMode === 'manual'
                        ? 'bg-[#0B4F28] text-white border-[#0B4F28]'
                        : 'bg-white text-[#124630] border-[#DCE4DE] hover:bg-[#F3F5EE]'
                    }`}
                  >
                    <PenLine className="w-3.5 h-3.5" />
                    <span>Enter Manually</span>
                  </button>
                </div>
              </div>
              <input
                id="don-location"
                type="text"
                required
                value={location}
                onChange={(e) => {
                  setLocation(e.target.value);
                  if (pickupCoords?.source === 'manual') {
                    setPickupCoords(null);
                  }
                }}
                placeholder="e.g., South Extension, New Delhi"
                className="w-full min-h-[44px] px-3.5 rounded-xl border border-[#DCE4DE] text-sm text-[#124630] focus:outline-none focus:border-[#0B4F28] focus:ring-2 focus:ring-[#0B4F28]/15"
              />
              {placeSuggestions.length > 0 && (
                <ul className="mt-1 rounded-xl border border-[#DCE4DE] bg-white shadow-lg divide-y divide-[#F1EEE6] max-h-40 overflow-y-auto">
                  {placeSuggestions.map((suggestion, idx) => (
                    <li key={idx}>
                      <button
                        type="button"
                        onClick={async () => {
                          if (!suggestion.placePrediction) return;
                          try {
                            const place = suggestion.placePrediction.toPlace();
                            await place.fetchFields({
                              fields: ['location', 'formattedAddress', 'displayName'],
                            });
                            const loc = place.location;
                            const resolvedAddr =
                              place.formattedAddress ||
                              place.displayName ||
                              suggestion.placePrediction.text.text;
                            setLocation(resolvedAddr);
                            if (loc) {
                              const lat = Number(loc.lat().toFixed(6));
                              const lng = Number(loc.lng().toFixed(6));
                              setPickupCoords({ lat, lng, source: 'manual' });
                              setGpsStatus(
                                `Manual address coordinates verified (${lat.toFixed(4)}, ${lng.toFixed(4)}).`
                              );
                            }
                          } finally {
                            sessionTokenRef.current = null;
                            setPlaceSuggestions([]);
                          }
                        }}
                        className="w-full text-left px-3 py-2 text-xs text-[#14331F] hover:bg-[#F3F8F3] flex items-center gap-2 cursor-pointer"
                      >
                        <MapPin className="w-3.5 h-3.5 text-[#0B4F28] shrink-0" />
                        <span className="truncate">{suggestion.placePrediction?.text.text}</span>
                      </button>
                    </li>
                  ))}
                </ul>
              )}
              {gpsStatus && (
                <p className="text-[11px] text-[#4D6B59] mt-1">{gpsStatus}</p>
              )}
            </div>

            <div>
              <label className="block text-sm font-medium text-[#124630] mb-1.5">
                Photograph *
              </label>
              <div className="flex items-center gap-3">
                <label className="inline-flex items-center gap-2 px-4 min-h-[44px] rounded-xl border border-[#DCE4DE] text-sm font-medium text-[#0B4F28] hover:bg-[#F5FAF5] cursor-pointer">
                  <Upload className="w-4 h-4" />
                  <span>{imageUrl ? 'Change Photo' : 'Upload Photo'}</span>
                  <input
                    type="file"
                    accept="image/*"
                    onChange={handleImageFile}
                    className="sr-only"
                  />
                </label>
                {imageUrl && (
                  <div className="flex items-center gap-2">
                    <img
                      src={imageUrl}
                      alt="Donation preview"
                      className="w-11 h-11 rounded-lg object-cover border border-[#DCE4DE]"
                    />
                    <button
                      type="button"
                      onClick={() => setImageUrl(null)}
                      aria-label="Remove uploaded photo"
                      className="p-1.5 rounded-full text-[#4D6B59] hover:bg-red-50 hover:text-red-600 cursor-pointer"
                    >
                      <X className="w-4 h-4" />
                    </button>
                  </div>
                )}
              </div>
            </div>
          </div>

          <div>
            <label htmlFor="don-desc" className="block text-sm font-medium text-[#124630] mb-1.5">
              Description (Optional)
            </label>
            <textarea
              id="don-desc"
              rows={3}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder={
                category === 'food'
                  ? 'Describe ingredients, allergens, packaging, and pickup window...'
                  : 'Describe dimensions, working state, and pickup details...'
              }
              className="w-full p-3.5 rounded-xl border border-[#DCE4DE] text-sm text-[#124630] focus:outline-none focus:border-[#0B4F28] focus:ring-2 focus:ring-[#0B4F28]/15"
            />
          </div>

          {error && (
            <p role="alert" className="text-sm font-medium text-red-700 bg-red-50 border border-red-200 px-4 py-2.5 rounded-xl">
              {error}
            </p>
          )}

          <div className="flex flex-wrap items-center justify-end gap-3 pt-2">
            <button
              type="button"
              onClick={onCancel}
              className="px-5 min-h-[44px] rounded-full border border-[#D4DDD6] text-sm font-medium text-[#2F5740] hover:bg-[#F5F7F2] cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={submitting || isFoodExpired3h || isFoodFuture}
              className="px-7 min-h-[44px] rounded-full bg-[#F5B700] hover:bg-[#E2A900] text-[#14331C] font-semibold text-sm shadow-xs transition-colors disabled:opacity-50 disabled:cursor-not-allowed cursor-pointer"
            >
              {submitting ? 'Publishing...' : 'Publish Donation'}
            </button>
          </div>
        </form>
      )}
    </section>
  );
}
