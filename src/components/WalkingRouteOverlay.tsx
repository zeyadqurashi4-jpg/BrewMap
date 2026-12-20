import { useEffect, useRef } from 'react';
import { useMap, useMapsLibrary } from '@vis.gl/react-google-maps';
import type {
  TravelMode,
  WalkingRouteSummary,
  WalkingStepPreview,
} from '../types/coffee.ts';
import { notifyQuotaIfTriggered } from '../utils/quota.ts';

interface WalkingRouteOverlayProps {
  origin: { lat: number; lng: number } | null;
  destination: { lat: number; lng: number } | null;
  destinationId: string | null;
  destinationName: string | null;
  travelMode: TravelMode;
  onRouteComputed: (summary: WalkingRouteSummary | null) => void;
  onRouteLoading: (loading: boolean) => void;
  onRouteError: (error: string | null) => void;
}

const MODE_STROKE_COLOR: Record<TravelMode, string> = {
  WALKING: '#B45309',
  BICYCLING: '#0F766E',
  DRIVING: '#1E293B',
};

const MODE_LABEL: Record<TravelMode, string> = {
  WALKING: 'walking',
  BICYCLING: 'biking',
  DRIVING: 'driving',
};

type ComputeRoutesPromise = ReturnType<
  typeof google.maps.routes.Route.computeRoutes
>;

export function WalkingRouteOverlay({
  origin,
  destination,
  destinationId,
  destinationName,
  travelMode,
  onRouteComputed,
  onRouteLoading,
  onRouteError,
}: WalkingRouteOverlayProps) {
  const map = useMap();
  const routesLib = useMapsLibrary('routes');

  const polylinesRef = useRef<google.maps.Polyline[]>([]);
  const lastFetchedKeyRef = useRef<string | null>(null);
  const inFlightRef = useRef<{
    key: string;
    promise: ComputeRoutesPromise;
  } | null>(null);

  // Cache successful route summaries by origin->dest:mode key to preserve API quota
  const routeCacheRef = useRef<
    Record<string, { summary: WalkingRouteSummary; route: google.maps.routes.Route }>
  >({});

  const onRouteComputedRef = useRef(onRouteComputed);
  const onRouteLoadingRef = useRef(onRouteLoading);
  const onRouteErrorRef = useRef(onRouteError);
  const originRef = useRef(origin);
  const destinationRef = useRef(destination);
  const destIdRef = useRef(destinationId);
  const destNameRef = useRef(destinationName);

  useEffect(() => {
    onRouteComputedRef.current = onRouteComputed;
    onRouteLoadingRef.current = onRouteLoading;
    onRouteErrorRef.current = onRouteError;
    originRef.current = origin;
    destinationRef.current = destination;
    destIdRef.current = destinationId;
    destNameRef.current = destinationName;
  });

  const originKey = origin
    ? `${origin.lat.toFixed(5)},${origin.lng.toFixed(5)}`
    : '';
  const destKey = destination
    ? `${destination.lat.toFixed(5)},${destination.lng.toFixed(5)}`
    : '';
  const destIdKey = destinationId ?? '';

  useEffect(() => {
    if (!originKey || !destKey || !destIdKey) {
      polylinesRef.current.forEach((p) => p.setMap(null));
      polylinesRef.current = [];
      lastFetchedKeyRef.current = null;
      inFlightRef.current = null;
      onRouteComputedRef.current(null);
      onRouteErrorRef.current(null);
      onRouteLoadingRef.current(false);
      return;
    }

    if (!routesLib || !map) {
      return;
    }

    const requestKey = `${originKey}->${destKey}:${travelMode}`;
    const strokeColor = MODE_STROKE_COLOR[travelMode];

    // Serve from local session cache if already computed
    const cached = routeCacheRef.current[requestKey];
    if (cached) {
      polylinesRef.current.forEach((p) => p.setMap(null));
      const newPolylines = cached.route.createPolylines();
      newPolylines.forEach((polyline: google.maps.Polyline) => {
        polyline.setOptions({
          strokeColor,
          strokeWeight: 5,
          strokeOpacity: 0.92,
        });
        polyline.setMap(map);
      });
      polylinesRef.current = newPolylines;
      if (cached.route.viewport) {
        map.fitBounds(cached.route.viewport, {
          top: 80,
          right: 60,
          bottom: 120,
          left: 60,
        });
      }
      lastFetchedKeyRef.current = requestKey;
      onRouteErrorRef.current(null);
      onRouteLoadingRef.current(false);
      onRouteComputedRef.current(cached.summary);
      return;
    }

    if (lastFetchedKeyRef.current === requestKey) {
      polylinesRef.current.forEach((p) => {
        if (p.getMap() !== map) p.setMap(map);
      });
      return;
    }

    let cancelled = false;
    const reusesInFlight = inFlightRef.current?.key === requestKey;
    let activePromise: ComputeRoutesPromise;

    if (reusesInFlight && inFlightRef.current) {
      activePromise = inFlightRef.current.promise;
    } else {
      polylinesRef.current.forEach((p) => p.setMap(null));
      polylinesRef.current = [];
      lastFetchedKeyRef.current = null;

      const request: google.maps.routes.ComputeRoutesRequest = {
        origin: originRef.current!,
        destination: destinationRef.current!,
        travelMode,
        fields: ['path', 'distanceMeters', 'durationMillis', 'viewport', 'legs'],
      };

      activePromise = routesLib.Route.computeRoutes(request);
      inFlightRef.current = { key: requestKey, promise: activePromise };
    }

    onRouteErrorRef.current(null);
    onRouteLoadingRef.current(true);

    activePromise
      .then(({ routes }) => {
        if (cancelled) return;
        if (inFlightRef.current?.key === requestKey) {
          inFlightRef.current = null;
        }
        lastFetchedKeyRef.current = requestKey;
        onRouteLoadingRef.current(false);

        if (!routes || routes.length === 0) {
          onRouteComputedRef.current(null);
          onRouteErrorRef.current(
            `No ${MODE_LABEL[travelMode]} route found between these points.`
          );
          return;
        }

        const primaryRoute = routes[0];
        const newPolylines = primaryRoute.createPolylines();
        newPolylines.forEach((polyline: google.maps.Polyline) => {
          polyline.setOptions({
            strokeColor,
            strokeWeight: 5,
            strokeOpacity: 0.92,
          });
          polyline.setMap(map);
        });
        polylinesRef.current = newPolylines;

        if (primaryRoute.viewport) {
          map.fitBounds(primaryRoute.viewport, {
            top: 80,
            right: 60,
            bottom: 120,
            left: 60,
          });
        }

        const rawSteps = primaryRoute.legs?.[0]?.steps ?? [];
        const steps: WalkingStepPreview[] = rawSteps
          .slice(0, 6)
          .map((s) => ({
            instruction:
              s.instructions?.trim() || `Continue along ${MODE_LABEL[travelMode]} path`,
            distanceMeters: s.distanceMeters ?? 0,
          }));

        const summary: WalkingRouteSummary = {
          destinationId: destIdRef.current ?? '',
          destinationName: destNameRef.current ?? 'Coffee Shop',
          travelMode,
          distanceMeters: primaryRoute.distanceMeters ?? 0,
          durationMillis: primaryRoute.durationMillis ?? 0,
          steps,
        };

        routeCacheRef.current[requestKey] = { summary, route: primaryRoute };
        onRouteComputedRef.current(summary);
      })
      .catch((err: unknown) => {
        if (cancelled) return;
        if (inFlightRef.current?.key === requestKey) {
          inFlightRef.current = null;
        }
        lastFetchedKeyRef.current = requestKey;
        onRouteLoadingRef.current(false);
        onRouteComputedRef.current(null);
        notifyQuotaIfTriggered(err);
        console.error('Route computation failed:', err);
        onRouteErrorRef.current(
          err instanceof Error
            ? err.message
            : `Unable to calculate ${MODE_LABEL[travelMode]} route.`
        );
      });

    return () => {
      cancelled = true;
    };
  }, [routesLib, map, originKey, destKey, destIdKey, travelMode]);

  useEffect(() => {
    return () => {
      polylinesRef.current.forEach((p) => p.setMap(null));
      polylinesRef.current = [];
    };
  }, []);

  return null;
}
