import { useMapsLibrary } from '@vis.gl/react-google-maps';
import { CheckCircle2, LocateFixed, MapPin, PenLine, Search, ShieldCheck } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import type { GeoPointData } from '../types/platform';
import { hasGoogleMapsApiKey } from './MapsProviderShell';

interface LocationPickerFieldProps {
  label: string;
  purposeExplanation: string;
  value: GeoPointData | null;
  onChange: (point: GeoPointData | null) => void;
  defaultAddress?: string;
}

function dispatchQuotaIfNeeded(err: unknown) {
  const msg = err instanceof Error ? err.message : String(err ?? '');
  if (
    msg.includes('RESOURCE_EXHAUSTED') ||
    msg.includes('OVER_QUERY_LIMIT') ||
    msg.includes('QuotaExceeded')
  ) {
    window.dispatchEvent(new CustomEvent('gmp-quota-exceeded'));
  }
}

function PlacesAddressSearch({
  inputValue,
  onSelectPlace,
}: {
  inputValue: string;
  onSelectPlace: (point: GeoPointData) => void;
}) {
  const placesLib = useMapsLibrary('places');
  const sessionTokenRef = useRef<google.maps.places.AutocompleteSessionToken | null>(null);
  const [suggestions, setSuggestions] = useState<
    google.maps.places.AutocompleteSuggestion[]
  >([]);
  const [open, setOpen] = useState(false);

  useEffect(() => {
    if (!placesLib || inputValue.trim().length < 3) {
      setSuggestions([]);
      return;
    }

    const timer = window.setTimeout(() => {
      const { AutocompleteSessionToken, AutocompleteSuggestion } = placesLib;
      if (!sessionTokenRef.current) {
        sessionTokenRef.current = new AutocompleteSessionToken();
      }
      AutocompleteSuggestion.fetchAutocompleteSuggestions({
        input: inputValue.trim(),
        sessionToken: sessionTokenRef.current,
      })
        .then((res) => {
          const list = res?.suggestions ?? [];
          setSuggestions(list);
          setOpen(list.length > 0);
        })
        .catch((err: unknown) => {
          dispatchQuotaIfNeeded(err);
          setSuggestions([]);
        });
    }, 300);

    return () => window.clearTimeout(timer);
  }, [placesLib, inputValue]);

  const handleChoose = async (suggestion: google.maps.places.AutocompleteSuggestion) => {
    if (!suggestion.placePrediction) return;
    try {
      const place = suggestion.placePrediction.toPlace();
      await place.fetchFields({ fields: ['location', 'formattedAddress', 'displayName'] });
      const loc = place.location;
      if (loc) {
        onSelectPlace({
          lat: Number(loc.lat().toFixed(6)),
          lng: Number(loc.lng().toFixed(6)),
          address:
            place.formattedAddress ||
            place.displayName ||
            suggestion.placePrediction.text.text,
          source: 'manual',
        });
      }
    } catch (err) {
      dispatchQuotaIfNeeded(err);
    } finally {
      sessionTokenRef.current = null;
      setSuggestions([]);
      setOpen(false);
    }
  };

  if (!open || suggestions.length === 0) return null;

  return (
    <ul className="mt-1 rounded-xl border border-[#DCE4DE] bg-white shadow-lg divide-y divide-[#F1EEE6] max-h-44 overflow-y-auto z-20">
      {suggestions.map((suggestion, idx) => (
        <li key={idx}>
          <button
            type="button"
            onClick={() => void handleChoose(suggestion)}
            className="w-full text-left px-3.5 py-2 text-xs text-[#14331F] hover:bg-[#F3F8F3] flex items-center gap-2 cursor-pointer"
          >
            <MapPin className="w-3.5 h-3.5 text-[#0B4F28] shrink-0" />
            <span className="truncate">{suggestion.placePrediction?.text.text}</span>
          </button>
        </li>
      ))}
    </ul>
  );
}

export function LocationPickerField({
  label,
  purposeExplanation,
  value,
  onChange,
  defaultAddress = '',
}: LocationPickerFieldProps) {
  const placesLib = useMapsLibrary('places');
  const [mode, setMode] = useState<'prompt' | 'gps' | 'manual'>(
    value ? value.source : 'prompt'
  );
  const [addressText, setAddressText] = useState(value?.address ?? defaultAddress);
  const [manualLat, setManualLat] = useState(value ? String(value.lat) : '');
  const [manualLng, setManualLng] = useState(value ? String(value.lng) : '');
  const [showCoordEditor, setShowCoordEditor] = useState(false);
  const [gpsLoading, setGpsLoading] = useState(false);
  const [lookupLoading, setLookupLoading] = useState(false);
  const [gpsError, setGpsError] = useState<string | null>(null);

  useEffect(() => {
    if (value) {
      setAddressText(value.address);
      setManualLat(String(value.lat));
      setManualLng(String(value.lng));
      setMode(value.source);
    }
  }, [value]);

  const handleUseDeviceGps = () => {
    setGpsError(null);
    setMode('gps');
    if (!('geolocation' in navigator)) {
      setGpsError('Device GPS is not supported in this browser. Please enter your address manually.');
      setMode('manual');
      return;
    }

    setGpsLoading(true);
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        const lat = Number(pos.coords.latitude.toFixed(6));
        const lng = Number(pos.coords.longitude.toFixed(6));
        const labelAddress =
          addressText.trim().length >= 2 && !addressText.startsWith('GPS Location (')
            ? addressText.trim()
            : `Precise GPS (${lat.toFixed(4)}, ${lng.toFixed(4)})`;
        setManualLat(String(lat));
        setManualLng(String(lng));
        setAddressText(labelAddress);
        onChange({
          lat,
          lng,
          address: labelAddress,
          source: 'gps',
        });
        setGpsLoading(false);
      },
      (err) => {
        setGpsLoading(false);
        if (err.code === err.PERMISSION_DENIED) {
          setGpsError(
            'Precise location permission was denied. Please allow browser location access or enter your address manually below.'
          );
        } else {
          setGpsError('Unable to detect precise GPS signal. Please enter your address manually below.');
        }
        setMode('manual');
      },
      { enableHighAccuracy: true, timeout: 10000, maximumAge: 0 }
    );
  };

  const handleSwitchToManual = () => {
    setGpsError(null);
    setMode('manual');
  };

  const applyManualCoordinates = (
    nextAddress: string,
    nextLatStr: string,
    nextLngStr: string
  ) => {
    const lat = Number(nextLatStr);
    const lng = Number(nextLngStr);
    if (
      nextAddress.trim().length >= 2 &&
      nextLatStr.trim() !== '' &&
      nextLngStr.trim() !== '' &&
      Number.isFinite(lat) &&
      Number.isFinite(lng) &&
      lat >= -90 &&
      lat <= 90 &&
      lng >= -180 &&
      lng <= 180
    ) {
      onChange({
        lat: Number(lat.toFixed(6)),
        lng: Number(lng.toFixed(6)),
        address: nextAddress.trim(),
        source: 'manual',
      });
    } else if (value) {
      onChange(null);
    }
  };

  const handleLookupManualAddress = async () => {
    const query = addressText.trim();
    if (query.length < 3) {
      setGpsError('Please enter at least 3 characters for your address.');
      return;
    }
    if (!placesLib?.Place?.searchByText) {
      setShowCoordEditor(true);
      setGpsError('Select an address suggestion or enter latitude and longitude manually.');
      return;
    }

    setGpsError(null);
    setLookupLoading(true);
    try {
      const response = await placesLib.Place.searchByText({
        textQuery: query,
        fields: ['location', 'formattedAddress', 'displayName'],
      });
      const firstPlace = response?.places?.[0];
      const loc = firstPlace?.location;
      if (!firstPlace || !loc) {
        setGpsError('Address not found on Google Maps. Pick a suggestion or enter coordinates manually.');
        setShowCoordEditor(true);
        return;
      }
      const lat = Number(loc.lat().toFixed(6));
      const lng = Number(loc.lng().toFixed(6));
      const resolvedAddress =
        firstPlace.formattedAddress || firstPlace.displayName || query;
      setAddressText(resolvedAddress);
      setManualLat(String(lat));
      setManualLng(String(lng));
      onChange({
        lat,
        lng,
        address: resolvedAddress,
        source: 'manual',
      });
    } catch (err) {
      dispatchQuotaIfNeeded(err);
      setGpsError('Unable to verify address automatically. Please enter coordinates manually.');
      setShowCoordEditor(true);
    } finally {
      setLookupLoading(false);
    }
  };

  return (
    <div className="rounded-xl border border-[#DCE4DE] bg-[#FAF8F2] p-4 space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <span className="text-xs font-bold uppercase tracking-wide text-[#0B4F28]">
          {label}
        </span>
        {value && (
          <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-semibold bg-[#D8F3DC] text-[#0B4F28]">
            <CheckCircle2 className="w-3 h-3" />
            <span>{value.source === 'gps' ? 'Precise GPS Set' : 'Manual Address Set'}</span>
          </span>
        )}
      </div>

      <p className="text-[11px] text-[#4D6B59] flex items-start gap-1.5 leading-relaxed">
        <ShieldCheck className="w-3.5 h-3.5 text-[#0B4F28] shrink-0 mt-0.5" />
        <span>{purposeExplanation}</span>
      </p>

      {/* Clear Permission vs Manual Entry Choice */}
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
        <button
          type="button"
          onClick={handleUseDeviceGps}
          disabled={gpsLoading}
          className={`flex items-center justify-center gap-2 px-3.5 py-2.5 rounded-xl border text-xs font-semibold transition-colors cursor-pointer disabled:opacity-50 ${
            mode === 'gps'
              ? 'bg-[#0B4F28] text-white border-[#0B4F28]'
              : 'bg-white text-[#0B4F28] border-[#CFE6D2] hover:bg-[#EEF8EE]'
          }`}
        >
          <LocateFixed className="w-4 h-4 shrink-0" />
          <span>{gpsLoading ? 'Requesting GPS Permission...' : 'Allow Precise Location (GPS)'}</span>
        </button>

        <button
          type="button"
          onClick={handleSwitchToManual}
          className={`flex items-center justify-center gap-2 px-3.5 py-2.5 rounded-xl border text-xs font-semibold transition-colors cursor-pointer ${
            mode === 'manual'
              ? 'bg-[#0B4F28] text-white border-[#0B4F28]'
              : 'bg-white text-[#14331F] border-[#DCE4DE] hover:bg-[#F3F5EE]'
          }`}
        >
          <PenLine className="w-4 h-4 shrink-0" />
          <span>Enter Location Manually</span>
        </button>
      </div>

      {mode === 'prompt' && !value && (
        <p className="text-[11px] text-[#5A7564]">
          Choose <strong>Allow Precise Location (GPS)</strong> to grant browser location permission,
          or <strong>Enter Location Manually</strong> to type your address.
        </p>
      )}

      {/* GPS Mode Summary + Optional Landmark Label */}
      {mode === 'gps' && (
        <div className="rounded-xl bg-white border border-[#CFE6D2] p-3 space-y-2">
          {gpsLoading ? (
            <p className="text-xs text-[#0B4F28] font-medium">
              Waiting for your browser location permission prompt...
            </p>
          ) : value && value.source === 'gps' ? (
            <>
              <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                <span className="font-semibold text-[#0B4F28]">Precise GPS Captured</span>
                <span className="tabular-nums text-[#4D6B59]">
                  {value.lat.toFixed(5)}, {value.lng.toFixed(5)}
                </span>
              </div>
              <input
                type="text"
                value={addressText}
                onChange={(e) => {
                  const next = e.target.value;
                  setAddressText(next);
                  if (next.trim().length >= 2) {
                    onChange({
                      lat: value.lat,
                      lng: value.lng,
                      address: next.trim(),
                      source: 'gps',
                    });
                  }
                }}
                placeholder="Optional: add apartment, gate, or landmark note..."
                className="w-full min-h-[38px] px-3 rounded-lg border border-[#DCE4DE] text-xs text-[#124630] focus:outline-none focus:border-[#0B4F28]"
              />
            </>
          ) : null}
        </div>
      )}

      {/* Manual Entry Mode */}
      {mode === 'manual' && (
        <div className="space-y-2.5">
          <div className="flex gap-2">
            <input
              type="text"
              value={addressText}
              onChange={(e) => {
                const next = e.target.value;
                setAddressText(next);
                applyManualCoordinates(next, manualLat, manualLng);
              }}
              placeholder="Enter street address, building, or area..."
              className="flex-1 min-h-[40px] px-3 rounded-xl border border-[#DCE4DE] bg-white text-xs sm:text-sm text-[#124630] focus:outline-none focus:border-[#0B4F28]"
            />
            {hasGoogleMapsApiKey() && (
              <button
                type="button"
                disabled={lookupLoading || addressText.trim().length < 3}
                onClick={() => void handleLookupManualAddress()}
                className="inline-flex items-center gap-1.5 px-3.5 min-h-[40px] rounded-xl bg-[#EEF8EE] border border-[#CFE6D2] text-xs font-semibold text-[#0B4F28] hover:bg-[#D8F3DC] disabled:opacity-50 cursor-pointer shrink-0"
              >
                <Search className="w-3.5 h-3.5" />
                <span>{lookupLoading ? 'Finding...' : 'Confirm Address'}</span>
              </button>
            )}
          </div>

          {hasGoogleMapsApiKey() && (
            <PlacesAddressSearch
              inputValue={addressText}
              onSelectPlace={(point) => {
                setGpsError(null);
                setAddressText(point.address);
                setManualLat(String(point.lat));
                setManualLng(String(point.lng));
                onChange(point);
              }}
            />
          )}

          <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-[#5A7564]">
            <span>
              {value && value.source === 'manual' ? (
                <>
                  Verified Coordinates:{' '}
                  <strong className="tabular-nums text-[#14331F]">
                    {value.lat.toFixed(5)}, {value.lng.toFixed(5)}
                  </strong>
                </>
              ) : (
                'Pick a suggested address or click "Confirm Address" to set coordinates.'
              )}
            </span>
            <button
              type="button"
              onClick={() => setShowCoordEditor((prev) => !prev)}
              className="font-semibold text-[#0B4F28] hover:underline cursor-pointer"
            >
              {showCoordEditor ? 'Hide Coordinates' : 'Enter Lat/Lng Manually'}
            </button>
          </div>

          {showCoordEditor && (
            <div className="grid grid-cols-2 gap-2.5 pt-1">
              <div>
                <label className="block text-[11px] font-medium text-[#124630] mb-1">Latitude</label>
                <input
                  type="number"
                  step="any"
                  placeholder="e.g., 28.6139"
                  value={manualLat}
                  onChange={(e) => {
                    setManualLat(e.target.value);
                    applyManualCoordinates(addressText, e.target.value, manualLng);
                  }}
                  className="w-full min-h-[36px] px-2.5 rounded-lg border border-[#DCE4DE] bg-white text-xs tabular-nums"
                />
              </div>
              <div>
                <label className="block text-[11px] font-medium text-[#124630] mb-1">Longitude</label>
                <input
                  type="number"
                  step="any"
                  placeholder="e.g., 77.2090"
                  value={manualLng}
                  onChange={(e) => {
                    setManualLng(e.target.value);
                    applyManualCoordinates(addressText, manualLat, e.target.value);
                  }}
                  className="w-full min-h-[36px] px-2.5 rounded-lg border border-[#DCE4DE] bg-white text-xs tabular-nums"
                />
              </div>
            </div>
          )}
        </div>
      )}

      {gpsError && (
        <p role="alert" className="text-xs text-red-700 bg-red-50 border border-red-200 rounded-lg px-3 py-2">
          {gpsError}
        </p>
      )}
    </div>
  );
}
