import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AdvancedMarker,
  AdvancedMarkerAnchorPoint,
  CollisionBehavior,
  InfoWindow,
  Map as GoogleMap,
  useAdvancedMarkerRef,
  useMap,
  useMapsLibrary,
} from '@vis.gl/react-google-maps';
import type { AdvancedMarkerProps } from '@vis.gl/react-google-maps';
import {
  Coffee,
  Headphones,
  Laptop,
  Navigation,
  Star,
  Trees,
  Users,
  Volume2,
  Wifi,
} from 'lucide-react';
import type {
  CoffeeSpot,
  MatchedSpotResult,
  PlaceLiveTelemetry,
  TravelMode,
  WalkingRouteSummary,
  WorkCategory,
} from '../types/coffee.ts';
import {
  buildCoffeeSpotFromPlace,
  CATEGORY_META,
  crowdStatusDescriptor,
} from '../utils/spotEnrichment.ts';
import { notifyQuotaIfTriggered } from '../utils/quota.ts';
import { WalkingRouteOverlay } from './WalkingRouteOverlay.tsx';

interface MapViewportProps {
  searchCenter: { lat: number; lng: number };
  searchTrigger: number;
  spots: CoffeeSpot[];
  rawPlaces: google.maps.places.Place[];
  telemetryByPlaceId: Record<string, PlaceLiveTelemetry>;
  onPlacesDiscovered: (places: google.maps.places.Place[]) => void;
  onPlacesLoading: (loading: boolean) => void;
  onPlacesError: (error: string | null) => void;
  selectedSpotId: string | null;
  hoveredSpotId: string | null;
  onSelectSpot: (spotId: string) => void;
  onHoverSpot: (spotId: string | null) => void;
  onOpenDetail: (spotId: string) => void;
  walkOrigin: { lat: number; lng: number };
  walkTargetSpot: CoffeeSpot | null;
  travelMode: TravelMode;
  onPreviewWalk: (spot: CoffeeSpot) => void;
  onRouteComputed: (summary: WalkingRouteSummary | null) => void;
  onRouteLoading: (loading: boolean) => void;
  onRouteError: (error: string | null) => void;
  matchedResults: MatchedSpotResult[] | null;
  pickingWalkOrigin: boolean;
  onPickWalkOrigin: (coords: { lat: number; lng: number }) => void;
  onBoundsCenterChange: (center: { lat: number; lng: number }) => void;
}

interface SpotMarkerProps extends AdvancedMarkerProps {
  spot: CoffeeSpot;
  isSelected: boolean;
  isHovered: boolean;
  matchRank: number | null;
  onMarkerClick: (
    spotId: string,
    marker: google.maps.marker.AdvancedMarkerElement
  ) => void;
}

function CategoryGlyph({ category }: { category: WorkCategory }) {
  switch (category) {
    case 'deep-focus':
      return <Laptop className="w-3.5 h-3.5" />;
    case 'client-calls':
      return <Headphones className="w-3.5 h-3.5" />;
    case 'patio-pets':
      return <Trees className="w-3.5 h-3.5" />;
    case 'creative-vibe':
    default:
      return <Coffee className="w-3.5 h-3.5" />;
  }
}

function SpotMarker({
  spot,
  isSelected,
  isHovered,
  matchRank,
  onMarkerClick,
  ...markerProps
}: SpotMarkerProps) {
  const [markerRef, marker] = useAdvancedMarkerRef();
  const meta = CATEGORY_META[spot.category];
  const crowdTone = crowdStatusDescriptor(spot.liveBusyness).tone;

  const toneRingClass =
    crowdTone === 'emerald'
      ? 'ring-emerald-500'
      : crowdTone === 'amber'
        ? 'ring-amber-500'
        : 'ring-red-500';

  return (
    <AdvancedMarker
      ref={markerRef}
      anchorPoint={AdvancedMarkerAnchorPoint.BOTTOM}
      collisionBehavior={
        isSelected || matchRank !== null
          ? CollisionBehavior.REQUIRED
          : CollisionBehavior.OPTIONAL_AND_HIDES_LOWER_PRIORITY
      }
      onClick={() => {
        if (marker) {
          onMarkerClick(spot.id, marker);
        }
      }}
      {...markerProps}
    >
      <div
        className={`group relative flex flex-col items-center cursor-pointer transition-transform duration-150 ${
          isSelected
            ? 'scale-110'
            : isHovered
              ? 'scale-105'
              : 'hover:scale-105'
        }`}
      >
        {matchRank !== null && (
          <div className="mb-1 px-1.5 py-0.5 bg-amber-700 text-white text-[10px] font-mono font-semibold rounded shadow-sm whitespace-nowrap">
            Top #{matchRank}
          </div>
        )}
        <div
          className={`flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl border text-xs font-medium shadow-md transition-all ${
            isSelected
              ? 'bg-slate-900 text-white border-amber-400 ring-2 ring-amber-400/60'
              : `bg-white text-slate-900 border-slate-300 ring-2 ${toneRingClass}/35`
          }`}
        >
          <span
            className="flex items-center justify-center w-5 h-5 rounded-md shrink-0"
            style={{
              backgroundColor: isSelected ? '#D97706' : meta.pinBg,
              color: '#FFFFFF',
            }}
          >
            <CategoryGlyph category={spot.category} />
          </span>
          <span className="max-w-[110px] truncate font-semibold tracking-tight">
            {spot.displayName}
          </span>
          <span
            className={`font-mono text-[10px] tabular-nums pl-1 border-l ${
              isSelected
                ? 'border-slate-700 text-amber-300'
                : 'border-slate-200 text-slate-600'
            }`}
          >
            {spot.liveBusyness}%
          </span>
        </div>
        <div
          className={`w-2.5 h-2.5 rotate-45 -mt-1.5 border-r border-b ${
            isSelected
              ? 'bg-slate-900 border-amber-400'
              : 'bg-white border-slate-300'
          }`}
        />
      </div>
    </AdvancedMarker>
  );
}

function PlacesDiscoveryController({
  searchCenter,
  searchTrigger,
  onPlacesDiscovered,
  onPlacesLoading,
  onPlacesError,
  matchedResults,
  selectedSpot,
  onBoundsCenterChange,
}: {
  searchCenter: { lat: number; lng: number };
  searchTrigger: number;
  onPlacesDiscovered: (places: google.maps.places.Place[]) => void;
  onPlacesLoading: (loading: boolean) => void;
  onPlacesError: (error: string | null) => void;
  matchedResults: MatchedSpotResult[] | null;
  selectedSpot: CoffeeSpot | null;
  onBoundsCenterChange: (center: { lat: number; lng: number }) => void;
}) {
  const map = useMap();
  const placesLib = useMapsLibrary('places');
  const coreLib = useMapsLibrary('core');

  const lastSearchKeyRef = useRef<string | null>(null);
  const inFlightRef = useRef<{
    key: string;
    promise: Promise<{ places: google.maps.places.Place[] }>;
  } | null>(null);

  const onDiscoveredRef = useRef(onPlacesDiscovered);
  const onLoadingRef = useRef(onPlacesLoading);
  const onErrorRef = useRef(onPlacesError);
  const onBoundsCenterRef = useRef(onBoundsCenterChange);

  useEffect(() => {
    onDiscoveredRef.current = onPlacesDiscovered;
    onLoadingRef.current = onPlacesLoading;
    onErrorRef.current = onPlacesError;
    onBoundsCenterRef.current = onBoundsCenterChange;
  });

  const latKey = searchCenter.lat.toFixed(4);
  const lngKey = searchCenter.lng.toFixed(4);

  // Pan map when searchCenter changes
  useEffect(() => {
    if (!map) return;
    map.panTo({ lat: Number(latKey), lng: Number(lngKey) });
  }, [map, latKey, lngKey]);

  // Listen to map idle to track visible center for "Search this area"
  useEffect(() => {
    if (!map) return;
    const listener = map.addListener('idle', () => {
      const c = map.getCenter();
      if (c) {
        onBoundsCenterRef.current({ lat: c.lat(), lng: c.lng() });
      }
    });
    return () => {
      listener.remove();
    };
  }, [map]);

  // Fit bounds to top 3 matched spots when Smart Matcher returns results
  useEffect(() => {
    if (!map || !coreLib || !matchedResults || matchedResults.length === 0) {
      return;
    }
    const bounds = new coreLib.LatLngBounds();
    matchedResults.forEach((m) => bounds.extend(m.spot.location));
    map.fitBounds(bounds, { top: 90, right: 80, bottom: 110, left: 80 });
  }, [map, coreLib, matchedResults]);

  // Pan softly to selected spot
  const selectedId = selectedSpot?.id ?? null;
  const selectedLat = selectedSpot?.location.lat ?? null;
  const selectedLng = selectedSpot?.location.lng ?? null;
  useEffect(() => {
    if (!map || !selectedId || selectedLat === null || selectedLng === null) {
      return;
    }
    map.panTo({ lat: selectedLat, lng: selectedLng });
  }, [map, selectedId, selectedLat, selectedLng]);

  useEffect(() => {
    if (!placesLib) return;

    const searchKey = `${latKey},${lngKey}#${searchTrigger}`;
    if (lastSearchKeyRef.current === searchKey) return;

    let cancelled = false;
    let activePromise: Promise<{ places: google.maps.places.Place[] }>;

    if (inFlightRef.current?.key === searchKey) {
      activePromise = inFlightRef.current.promise;
    } else {
      const request: google.maps.places.SearchNearbyRequest = {
        fields: [
          'id',
          'displayName',
          'formattedAddress',
          'location',
          'businessStatus',
          'rating',
          'userRatingCount',
          'photos',
          'editorialSummary',
          'allowsDogs',
          'hasOutdoorSeating',
          'isGoodForGroups',
          'googleMapsURI',
        ],
        locationRestriction: {
          center: { lat: Number(latKey), lng: Number(lngKey) },
          radius: 1400,
        },
        includedPrimaryTypes: ['cafe', 'coffee_shop'],
        maxResultCount: 15,
        rankPreference: placesLib.SearchNearbyRankPreference.POPULARITY,
      };

      activePromise = placesLib.Place.searchNearby(request);
      inFlightRef.current = { key: searchKey, promise: activePromise };
    }

    onErrorRef.current(null);
    onLoadingRef.current(true);

    activePromise
      .then(({ places }) => {
        if (cancelled) return;
        if (inFlightRef.current?.key === searchKey) {
          inFlightRef.current = null;
        }
        lastSearchKeyRef.current = searchKey;
        onLoadingRef.current(false);
        onDiscoveredRef.current(places ?? []);
      })
      .catch((err: unknown) => {
        if (cancelled) return;
        if (inFlightRef.current?.key === searchKey) {
          inFlightRef.current = null;
        }
        lastSearchKeyRef.current = searchKey;
        onLoadingRef.current(false);
        notifyQuotaIfTriggered(err);
        console.error('Nearby coffee search failed:', err);
        onErrorRef.current(
          err instanceof Error
            ? err.message
            : 'Unable to load neighborhood coffee shops.'
        );
      });

    return () => {
      cancelled = true;
    };
  }, [placesLib, latKey, lngKey, searchTrigger]);

  return null;
}

export function MapViewport({
  searchCenter,
  searchTrigger,
  spots,
  rawPlaces,
  telemetryByPlaceId,
  onPlacesDiscovered,
  onPlacesLoading,
  onPlacesError,
  selectedSpotId,
  hoveredSpotId,
  onSelectSpot,
  onHoverSpot,
  onOpenDetail,
  walkOrigin,
  walkTargetSpot,
  travelMode,
  onPreviewWalk,
  onRouteComputed,
  onRouteLoading,
  onRouteError,
  matchedResults,
  pickingWalkOrigin,
  onPickWalkOrigin,
  onBoundsCenterChange,
}: MapViewportProps) {
  const [infoMarker, setInfoMarker] =
    useState<google.maps.marker.AdvancedMarkerElement | null>(null);
  const [infoSpotId, setInfoSpotId] = useState<string | null>(null);

  const matchRankMap = useMemo(() => {
    const mapObj: Record<string, number> = {};
    if (matchedResults) {
      matchedResults.forEach((m, idx) => {
        mapObj[m.spot.id] = idx + 1;
      });
    }
    return mapObj;
  }, [matchedResults]);

  const sortedSpots = useMemo(() => {
    return [...spots].sort((a, b) => b.location.lat - a.location.lat);
  }, [spots]);

  const selectedSpot = useMemo(
    () => spots.find((s) => s.id === selectedSpotId) ?? null,
    [spots, selectedSpotId]
  );

  const infoSpot = useMemo(() => {
    if (!infoSpotId) return null;
    const found = spots.find((s) => s.id === infoSpotId);
    if (found) return found;
    const raw = rawPlaces.find((p) => p.id === infoSpotId);
    return raw ? buildCoffeeSpotFromPlace(raw, telemetryByPlaceId[infoSpotId]) : null;
  }, [infoSpotId, spots, rawPlaces, telemetryByPlaceId]);

  const handleMarkerClick = useCallback(
    (spotId: string, marker: google.maps.marker.AdvancedMarkerElement) => {
      onSelectSpot(spotId);
      setInfoSpotId(spotId);
      setInfoMarker(marker);
    },
    [onSelectSpot]
  );

  return (
    <div className="relative w-full h-full">
      <GoogleMap
        mapId="DEMO_MAP_ID"
        defaultCenter={searchCenter}
        defaultZoom={15}
        gestureHandling="greedy"
        mapTypeControl={false}
        streetViewControl={false}
        fullscreenControl={false}
        internalUsageAttributionIds={['gmp_mcp_codeassist_v1_aistudio']}
        onClick={(ev) => {
          if (pickingWalkOrigin && ev.detail.latLng) {
            onPickWalkOrigin({
              lat: ev.detail.latLng.lat,
              lng: ev.detail.latLng.lng,
            });
          } else {
            setInfoSpotId(null);
            setInfoMarker(null);
          }
        }}
        className="w-full h-full"
      >
        <PlacesDiscoveryController
          searchCenter={searchCenter}
          searchTrigger={searchTrigger}
          onPlacesDiscovered={onPlacesDiscovered}
          onPlacesLoading={onPlacesLoading}
          onPlacesError={onPlacesError}
          matchedResults={matchedResults}
          selectedSpot={selectedSpot}
          onBoundsCenterChange={onBoundsCenterChange}
        />

        <WalkingRouteOverlay
          origin={walkTargetSpot ? walkOrigin : null}
          destination={walkTargetSpot ? walkTargetSpot.location : null}
          destinationId={walkTargetSpot?.id ?? null}
          destinationName={walkTargetSpot?.displayName ?? null}
          travelMode={travelMode}
          onRouteComputed={onRouteComputed}
          onRouteLoading={onRouteLoading}
          onRouteError={onRouteError}
        />

        {/* Walk Origin Pin */}
        <AdvancedMarker
          position={walkOrigin}
          zIndex={900}
          title="Walking Route Start"
        >
          <div className="flex items-center gap-1.5 px-2 py-1 rounded-lg bg-slate-900 text-white text-[11px] font-medium shadow-md border border-white/80">
            <Navigation className="w-3 h-3 text-amber-400" />
            <span>Start</span>
          </div>
        </AdvancedMarker>

        {/* Custom Category Pins */}
        {sortedSpots.map((spot, idx) => {
          const isSelected = spot.id === selectedSpotId;
          const isHovered = spot.id === hoveredSpotId;
          const rank = matchRankMap[spot.id] ?? null;

          let zIndex = idx;
          if (rank !== null) zIndex = 960 + (4 - rank);
          if (isHovered) zIndex = 980;
          if (isSelected) zIndex = 1000;

          return (
            <SpotMarker
              key={spot.id}
              spot={spot}
              position={spot.location}
              zIndex={zIndex}
              isSelected={isSelected}
              isHovered={isHovered}
              matchRank={rank}
              onMarkerClick={handleMarkerClick}
              onMouseEnter={() => onHoverSpot(spot.id)}
              onMouseLeave={() => onHoverSpot(null)}
            />
          );
        })}

        {infoSpot && infoMarker && (
          <InfoWindow
            anchor={infoMarker}
            pixelOffset={[0, -44]}
            onCloseClick={() => {
              setInfoSpotId(null);
              setInfoMarker(null);
            }}
          >
            <div className="w-64 p-1 font-sans text-slate-900">
              {infoSpot.photos[0] && (
                <div className="relative mb-2 h-28 w-full overflow-hidden rounded-lg bg-slate-100">
                  <img
                    src={infoSpot.photos[0].uri}
                    alt={infoSpot.displayName}
                    referrerPolicy="no-referrer"
                    className="h-full w-full object-cover"
                  />
                  {infoSpot.photos[0].authorName && (
                    <span className="absolute bottom-1 right-1 bg-black/70 px-1.5 py-0.5 text-[10px] text-white rounded">
                      Photo: {infoSpot.photos[0].authorName}
                    </span>
                  )}
                </div>
              )}

              <div className="flex items-start justify-between gap-2">
                <h4 className="font-display text-sm font-bold text-slate-900 leading-snug">
                  {infoSpot.displayName}
                </h4>
                {infoSpot.rating !== null && (
                  <span className="inline-flex items-center gap-0.5 text-xs font-mono font-semibold text-slate-800 shrink-0 tabular-nums">
                    <Star className="w-3 h-3 fill-amber-500 text-amber-500" />
                    {infoSpot.rating.toFixed(1)}
                  </span>
                )}
              </div>

              <div className="mt-1 text-xs text-slate-600 flex items-center gap-1.5 flex-wrap">
                <span>{CATEGORY_META[infoSpot.category].shortLabel}</span>
                <span aria-hidden="true">·</span>
                <span className="inline-flex items-center gap-1 font-mono tabular-nums">
                  <Wifi className="w-3 h-3 text-slate-500" />
                  {infoSpot.wifiMbps} Mbps
                </span>
                <span aria-hidden="true">·</span>
                <span className="inline-flex items-center gap-1 font-mono tabular-nums">
                  <Volume2 className="w-3 h-3 text-slate-500" />
                  {infoSpot.liveNoiseDb} dB
                </span>
              </div>

              <div className="mt-2 pt-2 border-t border-slate-200 flex items-center justify-between text-xs">
                <span className="inline-flex items-center gap-1 text-slate-700 font-medium tabular-nums">
                  <Users className="w-3.5 h-3.5 text-slate-500" />
                  {infoSpot.liveBusyness}% busy · {infoSpot.liveAvailableSeats} seats
                </span>
              </div>

              <div className="mt-2.5 flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => onPreviewWalk(infoSpot)}
                  className="flex-1 px-2.5 py-1.5 rounded-lg bg-amber-700 hover:bg-amber-800 text-white text-xs font-semibold transition-colors whitespace-nowrap"
                >
                  Preview Walk
                </button>
                <button
                  type="button"
                  onClick={() => onOpenDetail(infoSpot.id)}
                  className="flex-1 px-2.5 py-1.5 rounded-lg border border-slate-300 hover:bg-slate-50 text-slate-800 text-xs font-semibold transition-colors whitespace-nowrap"
                >
                  Crowd & Info
                </button>
              </div>
            </div>
          </InfoWindow>
        )}
      </GoogleMap>
    </div>
  );
}
