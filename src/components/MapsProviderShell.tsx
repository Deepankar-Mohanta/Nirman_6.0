import { APIProvider, useApiLoadingStatus, APILoadingStatus } from '@vis.gl/react-google-maps';
import type { ReactNode } from 'react';

const GOOGLE_MAPS_API_KEY = (import.meta.env.VITE_GOOGLE_MAPS_API_KEY as string | undefined)?.trim() ?? '';

export function hasGoogleMapsApiKey(): boolean {
  return GOOGLE_MAPS_API_KEY.length > 0;
}

export function MapsProviderShell({ children }: { children: ReactNode }) {
  if (!GOOGLE_MAPS_API_KEY) {
    return <>{children}</>;
  }

  return (
    <APIProvider
      apiKey={GOOGLE_MAPS_API_KEY}
      libraries={['marker', 'routes', 'places']}
      language="en"
      region="IN"
    >
      {children}
    </APIProvider>
  );
}

export function useSafeMapsStatus(): {
  hasKey: boolean;
  isFailed: boolean;
} {
  if (!GOOGLE_MAPS_API_KEY) {
    return { hasKey: false, isFailed: false };
  }
  // Safe hook call only when APIProvider is mounted above
  // eslint-disable-next-line react-hooks/rules-of-hooks
  const status = useApiLoadingStatus();
  return {
    hasKey: true,
    isFailed: status === APILoadingStatus.FAILED || status === APILoadingStatus.AUTH_FAILURE,
  };
}
