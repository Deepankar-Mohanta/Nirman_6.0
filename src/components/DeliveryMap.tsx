import {
  AdvancedMarker,
  InfoWindow,
  Map as GoogleMap,
  Pin,
  useAdvancedMarkerRef,
  useMap,
  useMapsLibrary,
} from '@vis.gl/react-google-maps';
import { AlertTriangle, MapPin, Navigation, ShieldCheck } from 'lucide-react';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { DeliveryRecord } from '../types/platform';
import { hasGoogleMapsApiKey, useSafeMapsStatus } from './MapsProviderShell';

export interface RouteSummary {
  distanceKm: number;
  etaMinutes: number;
  legLabel: string;
}

interface DeliveryMapProps {
  delivery: DeliveryRecord;
  onRouteSummary?: (summary: RouteSummary | null) => void;
}

function dispatchQuotaErrorIfNeeded(err: unknown) {
  const text = err instanceof Error ? err.message : String(err ?? '');
  if (
    text.includes('RESOURCE_EXHAUSTED') ||
    text.includes('OVER_QUERY_LIMIT') ||
    text.includes('QuotaExceeded')
  ) {
    window.dispatchEvent(new CustomEvent('gmp-quota-exceeded'));
  }
}

function DeliveryRouteLayer({
  delivery,
  onRouteSummary,
  onRouteError,
}: {
  delivery: DeliveryRecord;
  onRouteSummary?: (summary: RouteSummary | null) => void;
  onRouteError: (msg: string | null) => void;
}) {
  const map = useMap();
  const routesLib = useMapsLibrary('routes');
  const polylinesRef = useRef<google.maps.Polyline[]>([]);

  const routeTarget = useMemo(() => {
    const hasLivePersonnel =
      delivery.trackingActive && delivery.latestPersonnelLocation !== null;

    if (hasLivePersonnel && delivery.latestPersonnelLocation) {
      const origin = {
        lat: delivery.latestPersonnelLocation.lat,
        lng: delivery.latestPersonnelLocation.lng,
      };
      if (delivery.status === 'Accepted' || delivery.status === 'Arriving at Donor') {
        return {
          origin,
          destination: {
            lat: delivery.pickupLocation.lat,
            lng: delivery.pickupLocation.lng,
          },
          legLabel: 'Personnel to Donor Pickup',
        };
      }
      return {
        origin,
        destination: {
          lat: delivery.destinationLocation.lat,
          lng: delivery.destinationLocation.lng,
        },
        legLabel: 'Personnel to Receiver Destination',
      };
    }

    return {
      origin: {
        lat: delivery.pickupLocation.lat,
        lng: delivery.pickupLocation.lng,
      },
      destination: {
        lat: delivery.destinationLocation.lat,
        lng: delivery.destinationLocation.lng,
      },
      legLabel: 'Pickup to Destination',
    };
  }, [
    delivery.trackingActive,
    delivery.latestPersonnelLocation,
    delivery.status,
    delivery.pickupLocation.lat,
    delivery.pickupLocation.lng,
    delivery.destinationLocation.lat,
    delivery.destinationLocation.lng,
  ]);

  useEffect(() => {
    if (!map) return;

    // Keep all relevant points framed inside viewport even before route arrives
    if (typeof google !== 'undefined' && google.maps?.LatLngBounds) {
      const bounds = new google.maps.LatLngBounds();
      bounds.extend({ lat: delivery.pickupLocation.lat, lng: delivery.pickupLocation.lng });
      bounds.extend({
        lat: delivery.destinationLocation.lat,
        lng: delivery.destinationLocation.lng,
      });
      if (delivery.trackingActive && delivery.latestPersonnelLocation) {
        bounds.extend({
          lat: delivery.latestPersonnelLocation.lat,
          lng: delivery.latestPersonnelLocation.lng,
        });
      }
      map.fitBounds(bounds, 56);
    }
  }, [
    map,
    delivery.id,
    delivery.pickupLocation.lat,
    delivery.pickupLocation.lng,
    delivery.destinationLocation.lat,
    delivery.destinationLocation.lng,
    delivery.trackingActive,
    delivery.latestPersonnelLocation,
  ]);

  useEffect(() => {
    if (!routesLib || !map) return;

    let cancelled = false;
    polylinesRef.current.forEach((p) => p.setMap(null));
    polylinesRef.current = [];
    onRouteError(null);

    const request = {
      origin: routeTarget.origin,
      destination: routeTarget.destination,
      travelMode: 'DRIVING',
      fields: ['path', 'distanceMeters', 'durationMillis', 'viewport', 'legs'],
    };

    const routeClass = (routesLib as unknown as {
      Route?: {
        computeRoutes: (req: typeof request) => Promise<{
          routes?: Array<{
            distanceMeters?: number;
            durationMillis?: number;
            viewport?: google.maps.LatLngBounds;
            createPolylines: () => google.maps.Polyline[];
          }>;
        }>;
      };
    }).Route;

    if (!routeClass?.computeRoutes) {
      return;
    }

    routeClass
      .computeRoutes(request)
      .then((response) => {
        if (cancelled) return;
        const primaryRoute = response?.routes?.[0];
        if (!primaryRoute) {
          onRouteSummary?.(null);
          return;
        }

        const newPolylines = primaryRoute.createPolylines();
        newPolylines.forEach((polyline) => {
          polyline.setOptions({
            strokeColor: '#0B4F28',
            strokeOpacity: 0.88,
            strokeWeight: 5,
          });
          polyline.setMap(map);
        });
        polylinesRef.current = newPolylines;

        const distanceMeters = primaryRoute.distanceMeters ?? 0;
        const durationMillis = primaryRoute.durationMillis ?? 0;
        if (distanceMeters > 0 && durationMillis > 0) {
          onRouteSummary?.({
            distanceKm: Number((distanceMeters / 1000).toFixed(1)),
            etaMinutes: Math.max(1, Math.round(durationMillis / 60000)),
            legLabel: routeTarget.legLabel,
          });
        } else {
          onRouteSummary?.(null);
        }
      })
      .catch((err: unknown) => {
        if (cancelled) return;
        dispatchQuotaErrorIfNeeded(err);
        onRouteSummary?.(null);
        onRouteError('Live route details unavailable right now; showing map locations.');
      });

    return () => {
      cancelled = true;
      polylinesRef.current.forEach((p) => p.setMap(null));
      polylinesRef.current = [];
    };
  }, [routesLib, map, routeTarget, onRouteSummary, onRouteError]);

  return null;
}

function DeliveryMarkers({ delivery }: { delivery: DeliveryRecord }) {
  const [pickupMarkerRef, pickupMarker] = useAdvancedMarkerRef();
  const [destMarkerRef, destMarker] = useAdvancedMarkerRef();
  const [courierMarkerRef, courierMarker] = useAdvancedMarkerRef();
  const [openWindow, setOpenWindow] = useState<'pickup' | 'dest' | 'courier' | null>(null);

  const handleClose = useCallback(() => setOpenWindow(null), []);

  return (
    <>
      {/* Donor Pickup Marker */}
      <AdvancedMarker
        ref={pickupMarkerRef}
        position={{ lat: delivery.pickupLocation.lat, lng: delivery.pickupLocation.lng }}
        title={`Donor Pickup: ${delivery.pickupLocation.address}`}
        onClick={() => setOpenWindow('pickup')}
      >
        <Pin background="#0B4F28" borderColor="#063319" glyphColor="#FFFFFF" glyph="P" />
      </AdvancedMarker>

      {openWindow === 'pickup' && pickupMarker && (
        <InfoWindow anchor={pickupMarker} onCloseClick={handleClose} maxWidth={230}>
          <div className="text-xs text-[#14331F] space-y-1">
            <p className="font-bold text-[#0B4F28]">Donor Pickup Point</p>
            <p className="font-medium">{delivery.donorName}</p>
            <p className="text-[#4D6B59]">{delivery.pickupLocation.address}</p>
          </div>
        </InfoWindow>
      )}

      {/* Receiver Destination Marker */}
      <AdvancedMarker
        ref={destMarkerRef}
        position={{
          lat: delivery.destinationLocation.lat,
          lng: delivery.destinationLocation.lng,
        }}
        title={`Receiver Destination: ${delivery.destinationLocation.address}`}
        onClick={() => setOpenWindow('dest')}
      >
        <Pin background="#D97706" borderColor="#92400E" glyphColor="#FFFFFF" glyph="D" />
      </AdvancedMarker>

      {openWindow === 'dest' && destMarker && (
        <InfoWindow anchor={destMarker} onCloseClick={handleClose} maxWidth={230}>
          <div className="text-xs text-[#14331F] space-y-1">
            <p className="font-bold text-[#B45309]">Receiver Destination</p>
            <p className="font-medium">{delivery.receiverName}</p>
            <p className="text-[#4D6B59]">{delivery.destinationLocation.address}</p>
          </div>
        </InfoWindow>
      )}

      {/* Active Delivery Personnel GPS Marker (ONLY when trackingActive is true) */}
      {delivery.trackingActive && delivery.latestPersonnelLocation && (
        <>
          <AdvancedMarker
            ref={courierMarkerRef}
            position={{
              lat: delivery.latestPersonnelLocation.lat,
              lng: delivery.latestPersonnelLocation.lng,
            }}
            title={`Delivery Personnel: ${delivery.deliveryPersonnelName ?? 'Assigned Courier'}`}
            onClick={() => setOpenWindow('courier')}
          >
            <div className="relative flex items-center justify-center">
              <span className="absolute w-9 h-9 rounded-full bg-[#22C55E]/35 animate-ping" />
              <div className="relative w-8 h-8 rounded-full bg-[#16A34A] border-2 border-white shadow-md flex items-center justify-center text-white">
                <Navigation className="w-4 h-4" />
              </div>
            </div>
          </AdvancedMarker>

          {openWindow === 'courier' && courierMarker && (
            <InfoWindow anchor={courierMarker} onCloseClick={handleClose} maxWidth={240}>
              <div className="text-xs text-[#14331F] space-y-1">
                <p className="font-bold text-[#15803D]">Delivery Personnel Live Location</p>
                <p className="font-medium">
                  {delivery.deliveryPersonnelName ?? 'Assigned Personnel'}
                </p>
                <p className="text-[#4D6B59]">
                  Updated{' '}
                  {new Date(delivery.latestPersonnelLocation.updatedAt).toLocaleTimeString()}
                  {delivery.latestPersonnelLocation.accuracyMeters
                    ? ` (±${delivery.latestPersonnelLocation.accuracyMeters}m)`
                    : ''}
                </p>
              </div>
            </InfoWindow>
          )}
        </>
      )}
    </>
  );
}

export function DeliveryMap({ delivery, onRouteSummary }: DeliveryMapProps) {
  const { hasKey, isFailed } = useSafeMapsStatus();
  const [routeError, setRouteError] = useState<string | null>(null);

  const defaultCenter = useMemo(
    () => ({
      lat: (delivery.pickupLocation.lat + delivery.destinationLocation.lat) / 2,
      lng: (delivery.pickupLocation.lng + delivery.destinationLocation.lng) / 2,
    }),
    [
      delivery.pickupLocation.lat,
      delivery.pickupLocation.lng,
      delivery.destinationLocation.lat,
      delivery.destinationLocation.lng,
    ]
  );

  if (!hasGoogleMapsApiKey() || !hasKey || isFailed) {
    return (
      <div className="rounded-2xl border border-[#DCE4DE] bg-[#FAF8F2] p-5 space-y-3">
        <div className="flex items-start gap-2.5 text-sm text-[#14331F]">
          <AlertTriangle className="w-5 h-5 text-[#B45309] shrink-0 mt-0.5" />
          <div>
            <p className="font-semibold">Interactive Google Map Unavailable</p>
            <p className="text-xs text-[#4D6B59] mt-0.5">
              {isFailed
                ? 'Unable to load Google Maps right now. Coordinate details below remain accessible to authorized participants.'
                : 'Configure VITE_GOOGLE_MAPS_API_KEY to render the live interactive map and route.'}
            </p>
          </div>
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
          <div className="rounded-xl bg-white border border-[#E8E5DC] p-3">
            <p className="font-semibold text-[#0B4F28] flex items-center gap-1.5">
              <MapPin className="w-3.5 h-3.5" /> Pickup Location
            </p>
            <p className="text-[#14331F] mt-1">{delivery.pickupLocation.address}</p>
            <p className="text-[#5A7564] tabular-nums mt-0.5">
              {delivery.pickupLocation.lat.toFixed(5)}, {delivery.pickupLocation.lng.toFixed(5)}
            </p>
          </div>
          <div className="rounded-xl bg-white border border-[#E8E5DC] p-3">
            <p className="font-semibold text-[#B45309] flex items-center gap-1.5">
              <MapPin className="w-3.5 h-3.5" /> Destination Location
            </p>
            <p className="text-[#14331F] mt-1">{delivery.destinationLocation.address}</p>
            <p className="text-[#5A7564] tabular-nums mt-0.5">
              {delivery.destinationLocation.lat.toFixed(5)},{' '}
              {delivery.destinationLocation.lng.toFixed(5)}
            </p>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-2.5">
      <div className="rounded-2xl overflow-hidden border border-[#DCE4DE] shadow-xs bg-[#F3F5EE] h-[340px] sm:h-[390px] w-full relative">
        <GoogleMap
          mapId="DEMO_MAP_ID"
          defaultCenter={defaultCenter}
          defaultZoom={12}
          gestureHandling="greedy"
          streetViewControl={false}
          mapTypeControl={false}
          internalUsageAttributionIds={['gmp_mcp_codeassist_v1_aistudio']}
          style={{ width: '100%', height: '100%' }}
        >
          <DeliveryMarkers delivery={delivery} />
          <DeliveryRouteLayer
            delivery={delivery}
            onRouteSummary={onRouteSummary}
            onRouteError={setRouteError}
          />
        </GoogleMap>
      </div>

      {/* Legend & Privacy Indicator */}
      <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-[#4D6B59] px-1">
        <div className="flex flex-wrap items-center gap-3">
          <span className="inline-flex items-center gap-1.5">
            <span className="w-2.5 h-2.5 rounded-full bg-[#0B4F28]" />
            Pickup (P)
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="w-2.5 h-2.5 rounded-full bg-[#D97706]" />
            Destination (D)
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span
              className={`w-2.5 h-2.5 rounded-full ${
                delivery.trackingActive && delivery.latestPersonnelLocation
                  ? 'bg-[#16A34A]'
                  : 'bg-[#CBD5CE]'
              }`}
            />
            {delivery.trackingActive && delivery.latestPersonnelLocation
              ? 'Live Courier GPS'
              : 'Live GPS Inactive'}
          </span>
        </div>

        <span className="inline-flex items-center gap-1 text-[11px] text-[#3F634E]">
          <ShieldCheck className="w-3.5 h-3.5 text-[#0B4F28]" />
          Restricted to authorized delivery participants
        </span>
      </div>

      {routeError && (
        <p className="text-xs text-amber-800 bg-amber-50 border border-amber-200 rounded-xl px-3 py-2">
          {routeError}
        </p>
      )}
    </div>
  );
}
