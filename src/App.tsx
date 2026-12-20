import { useCallback, useEffect, useMemo, useState } from 'react';
import { APIProvider } from '@vis.gl/react-google-maps';
import {
  Bike,
  Car,
  Crosshair,
  Footprints,
  Loader2,
  MapPin,
  RefreshCw,
  Scale,
  SlidersHorizontal,
  Sparkles,
  X,
} from 'lucide-react';
import type {
  CoffeeSpot,
  MatchedSpotResult,
  SavedSpotMeta,
  TravelMode,
  WalkingRouteSummary,
  WorkCategory,
} from './types/coffee.ts';
import {
  buildCoffeeSpotFromPlace,
  CATEGORY_META,
  formatDistance,
  formatDurationMinutes,
  NEIGHBORHOOD_PRESETS,
} from './utils/spotEnrichment.ts';
import { useLiveCrowdStream } from './hooks/useLiveCrowdStream.ts';
import { MapViewport } from './components/MapViewport.tsx';
import { CoffeeSpotCard } from './components/CoffeeSpotCard.tsx';
import { CrowdMeterPanel } from './components/CrowdMeterPanel.tsx';
import { SmartMatcherModal } from './components/SmartMatcherModal.tsx';
import { NeighborhoodSearch } from './components/NeighborhoodSearch.tsx';
import { CompareSpotsModal } from './components/CompareSpotsModal.tsx';

type NavMode = 'explore' | 'crowd' | 'saved';
type CategoryFilter = 'all' | WorkCategory;

const SAVED_STORAGE_KEY = 'roastdesk_saved_place_ids_v1';
const SAVED_META_STORAGE_KEY = 'roastdesk_saved_meta_v1';

const ROUTE_MODE_UI: Record<
  TravelMode,
  { label: string; short: string; loadingText: string; badgeBg: string; Icon: typeof Footprints }
> = {
  WALKING: {
    label: 'Walking Route Preview',
    short: 'walk',
    loadingText: 'Computing pedestrian path...',
    badgeBg: 'bg-amber-700',
    Icon: Footprints,
  },
  BICYCLING: {
    label: 'Biking Route Preview',
    short: 'bike',
    loadingText: 'Computing cycling route...',
    badgeBg: 'bg-teal-700',
    Icon: Bike,
  },
  DRIVING: {
    label: 'Driving Route Preview',
    short: 'drive',
    loadingText: 'Computing driving route...',
    badgeBg: 'bg-slate-800',
    Icon: Car,
  },
};

function loadSavedIds(): string[] {
  try {
    const raw = localStorage.getItem(SAVED_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw) as unknown;
    return Array.isArray(parsed)
      ? parsed.filter((id): id is string => typeof id === 'string')
      : [];
  } catch {
    return [];
  }
}

function loadSavedMeta(): Record<string, SavedSpotMeta> {
  try {
    const raw = localStorage.getItem(SAVED_META_STORAGE_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw) as unknown;
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
      return {};
    }
    const clean: Record<string, SavedSpotMeta> = {};
    for (const [k, v] of Object.entries(parsed)) {
      if (v && typeof v === 'object') {
        const obj = v as Partial<SavedSpotMeta>;
        clean[k] = {
          note: typeof obj.note === 'string' ? obj.note : '',
          tags: Array.isArray(obj.tags)
            ? obj.tags.filter((t): t is string => typeof t === 'string')
            : [],
          updatedAt: typeof obj.updatedAt === 'number' ? obj.updatedAt : Date.now(),
        };
      }
    }
    return clean;
  } catch {
    return {};
  }
}

export default function App() {
  const apiKey = import.meta.env.VITE_GOOGLE_MAPS_API_KEY || '';

  const [quotaExceeded, setQuotaExceeded] = useState(false);
  const [navMode, setNavMode] = useState<NavMode>('explore');
  const [categoryFilter, setCategoryFilter] = useState<CategoryFilter>('all');
  const [quietOnly, setQuietOnly] = useState(false);
  const [fastWifiOnly, setFastWifiOnly] = useState(false);
  const [petFriendlyOnly, setPetFriendlyOnly] = useState(false);

  const [activeNeighborhoodLabel, setActiveNeighborhoodLabel] = useState(
    NEIGHBORHOOD_PRESETS[0].label
  );
  const [searchCenter, setSearchCenter] = useState(
    NEIGHBORHOOD_PRESETS[0].center
  );
  const [mapBoundsCenter, setMapBoundsCenter] = useState(
    NEIGHBORHOOD_PRESETS[0].center
  );
  const [searchTrigger, setSearchTrigger] = useState(0);

  const [rawPlaces, setRawPlaces] = useState<google.maps.places.Place[]>([]);
  const [placesLoading, setPlacesLoading] = useState(false);
  const [placesError, setPlacesError] = useState<string | null>(null);

  const [selectedSpotId, setSelectedSpotId] = useState<string | null>(null);
  const [detailOpenId, setDetailOpenId] = useState<string | null>(null);
  const [hoveredSpotId, setHoveredSpotId] = useState<string | null>(null);

  const [walkOrigin, setWalkOrigin] = useState(NEIGHBORHOOD_PRESETS[0].center);
  const [walkTargetId, setWalkTargetId] = useState<string | null>(null);
  const [travelMode, setTravelMode] = useState<TravelMode>('WALKING');
  const [walkSummary, setWalkSummary] = useState<WalkingRouteSummary | null>(
    null
  );
  const [walkLoading, setWalkLoading] = useState(false);
  const [walkError, setWalkError] = useState<string | null>(null);
  const [pickingWalkOrigin, setPickingWalkOrigin] = useState(false);
  const [geoNotice, setGeoNotice] = useState<string | null>(null);

  const [matcherOpen, setMatcherOpen] = useState(false);
  const [matchedResults, setMatchedResults] = useState<
    MatchedSpotResult[] | null
  >(null);

  const [savedIds, setSavedIds] = useState<string[]>(() => loadSavedIds());
  const [savedMetaById, setSavedMetaById] = useState<
    Record<string, SavedSpotMeta>
  >(() => loadSavedMeta());
  const [savedTagFilter, setSavedTagFilter] = useState<string | null>(null);

  const [compareIds, setCompareIds] = useState<string[]>([]);
  const [compareOpen, setCompareOpen] = useState(false);

  const {
    telemetryByPlaceId,
    submitLiveReport,
    submitting,
    submitSpeedTest,
    loggingSpeedTest,
  } = useLiveCrowdStream();

  // Tier 1 & Tier 2 Google Maps Demo Key Quota Banner listener
  useEffect(() => {
    const handler = () => setQuotaExceeded(true);
    window.addEventListener('gmp-quota-exceeded', handler);
    return () => window.removeEventListener('gmp-quota-exceeded', handler);
  }, []);

  useEffect(() => {
    try {
      localStorage.setItem(SAVED_STORAGE_KEY, JSON.stringify(savedIds));
    } catch {
      // Ignore storage quota errors
    }
  }, [savedIds]);

  useEffect(() => {
    try {
      localStorage.setItem(
        SAVED_META_STORAGE_KEY,
        JSON.stringify(savedMetaById)
      );
    } catch {
      // Ignore storage quota errors
    }
  }, [savedMetaById]);

  const allSpots = useMemo(() => {
    const built: CoffeeSpot[] = [];
    for (const p of rawPlaces) {
      const spot = buildCoffeeSpotFromPlace(p, telemetryByPlaceId[p.id]);
      if (spot) built.push(spot);
    }
    return built;
  }, [rawPlaces, telemetryByPlaceId]);

  const matchMetaById = useMemo(() => {
    const mapObj: Record<string, { rank: number; score: number }> = {};
    if (matchedResults) {
      matchedResults.forEach((m, idx) => {
        mapObj[m.spot.id] = { rank: idx + 1, score: m.score };
      });
    }
    return mapObj;
  }, [matchedResults]);

  const availableSavedTags = useMemo(() => {
    const tagSet = new Set<string>();
    for (const id of savedIds) {
      const meta = savedMetaById[id];
      if (meta) {
        meta.tags.forEach((t) => tagSet.add(t));
      }
    }
    return Array.from(tagSet).sort();
  }, [savedIds, savedMetaById]);

  const filteredSpots = useMemo(() => {
    let list = allSpots.filter((spot) => {
      if (navMode === 'saved') {
        if (!savedIds.includes(spot.id)) return false;
        if (savedTagFilter) {
          const tags = savedMetaById[spot.id]?.tags ?? [];
          if (!tags.includes(savedTagFilter)) return false;
        }
      }
      if (categoryFilter !== 'all' && spot.category !== categoryFilter) {
        return false;
      }
      if (quietOnly && spot.liveNoiseDb > 52) return false;
      if (fastWifiOnly && spot.wifiMbps < 100) return false;
      if (petFriendlyOnly && !spot.allowsDogs) return false;
      return true;
    });

    if (navMode === 'crowd') {
      list = [...list].sort((a, b) => a.liveBusyness - b.liveBusyness);
    } else if (matchedResults && matchedResults.length > 0) {
      list = [...list].sort((a, b) => {
        const ra = matchMetaById[a.id]?.rank ?? 99;
        const rb = matchMetaById[b.id]?.rank ?? 99;
        return ra - rb;
      });
    }

    return list;
  }, [
    allSpots,
    navMode,
    savedIds,
    savedMetaById,
    savedTagFilter,
    categoryFilter,
    quietOnly,
    fastWifiOnly,
    petFriendlyOnly,
    matchedResults,
    matchMetaById,
  ]);

  const compareSpots = useMemo(
    () =>
      compareIds
        .map((id) => allSpots.find((s) => s.id === id))
        .filter((s): s is CoffeeSpot => Boolean(s)),
    [compareIds, allSpots]
  );

  const detailSpot = useMemo(
    () => allSpots.find((s) => s.id === detailOpenId) ?? null,
    [allSpots, detailOpenId]
  );

  const walkTargetSpot = useMemo(
    () => allSpots.find((s) => s.id === walkTargetId) ?? null,
    [allSpots, walkTargetId]
  );

  const mapMovedFar = useMemo(() => {
    const dLat = Math.abs(mapBoundsCenter.lat - searchCenter.lat);
    const dLng = Math.abs(mapBoundsCenter.lng - searchCenter.lng);
    return dLat > 0.005 || dLng > 0.005;
  }, [mapBoundsCenter, searchCenter]);

  const handleSelectNeighborhood = useCallback(
    (coords: { lat: number; lng: number }, label: string) => {
      setActiveNeighborhoodLabel(label);
      setSearchCenter(coords);
      setWalkOrigin(coords);
      setWalkTargetId(null);
      setWalkSummary(null);
      setMatchedResults(null);
      setDetailOpenId(null);
      setSelectedSpotId(null);
      setSearchTrigger((n) => n + 1);
    },
    []
  );

  const handleUseMyLocation = useCallback(() => {
    if (!navigator.geolocation) {
      setGeoNotice('Geolocation is not supported in this browser.');
      return;
    }
    setGeoNotice('Locating...');
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        const coords = {
          lat: pos.coords.latitude,
          lng: pos.coords.longitude,
        };
        setGeoNotice(null);
        setWalkOrigin(coords);
        setActiveNeighborhoodLabel('Near Your Location');
        setSearchCenter(coords);
        setMatchedResults(null);
        setSearchTrigger((n) => n + 1);
      },
      () => {
        setGeoNotice('Location permission unavailable. Click map to set start.');
      },
      { enableHighAccuracy: true, timeout: 8000 }
    );
  }, []);

  const toggleSave = useCallback((spotId: string) => {
    setSavedIds((prev) =>
      prev.includes(spotId)
        ? prev.filter((id) => id !== spotId)
        : [...prev, spotId]
    );
  }, []);

  const handleSaveSpotMeta = useCallback(
    (spotId: string, meta: SavedSpotMeta) => {
      setSavedMetaById((prev) => ({ ...prev, [spotId]: meta }));
      setSavedIds((prev) => (prev.includes(spotId) ? prev : [...prev, spotId]));
    },
    []
  );

  const handleToggleCompare = useCallback((spotId: string) => {
    setCompareIds((prev) => {
      if (prev.includes(spotId)) {
        return prev.filter((id) => id !== spotId);
      }
      if (prev.length >= 3) return prev;
      return [...prev, spotId];
    });
  }, []);

  const handlePreviewRoute = useCallback(
    (spot: CoffeeSpot, mode?: TravelMode) => {
      setSelectedSpotId(spot.id);
      setWalkTargetId(spot.id);
      if (mode) {
        setTravelMode(mode);
      }
    },
    []
  );

  const routeUi = ROUTE_MODE_UI[travelMode];
  const RouteModeIcon = routeUi.Icon;

  return (
    <div className="min-h-screen h-screen flex flex-col bg-slate-50 text-slate-900 overflow-hidden">
      {/* Required Google Maps Demo Key Quota Banner */}
      {quotaExceeded && (
        <div className="bg-amber-50 border-b border-amber-200 text-amber-900 px-4 py-2.5 text-xs md:text-sm text-center sticky top-0 z-50 shadow-sm shrink-0">
          <span>
            Google Maps Platform quota reached. If you are the app owner, visit{' '}
            <a
              href="https://developers.google.com/maps/ai/ai-studio?utm_campaign=gmp_mcp_codeassist_v1_aistudio#quota_exceeded_errors"
              target="_blank"
              rel="noopener noreferrer"
              className="underline font-semibold text-amber-950 hover:text-amber-800"
            >
              maps developer site
            </a>{' '}
            for instructions to update your account.
          </span>
        </div>
      )}

      {/* Top Bar Contract: 3 zones separated by gap-8 */}
      <header className="h-16 px-6 border-b border-slate-200 bg-white flex items-center justify-between gap-8 shrink-0">
        {/* Zone 1: Single-line wordmark */}
        <button
          type="button"
          onClick={() => {
            setNavMode('explore');
            setDetailOpenId(null);
          }}
          className="font-display text-lg font-bold tracking-tight text-slate-900 whitespace-nowrap shrink-0"
        >
          RoastDesk
        </button>

        {/* Zone 2: 4 concise single-line nav links */}
        <nav
          aria-label="Primary navigation"
          className="hidden md:flex items-center gap-6 text-sm font-medium text-slate-600"
        >
          <button
            type="button"
            onClick={() => setNavMode('explore')}
            className={`whitespace-nowrap shrink-0 transition-colors hover:text-slate-900 ${
              navMode === 'explore'
                ? 'text-slate-900 underline underline-offset-8 decoration-2 decoration-amber-700'
                : ''
            }`}
          >
            Explore Map
          </button>
          <button
            type="button"
            onClick={() => setMatcherOpen(true)}
            className="whitespace-nowrap shrink-0 transition-colors hover:text-slate-900"
          >
            Smart Matcher
          </button>
          <button
            type="button"
            onClick={() => setNavMode('crowd')}
            className={`whitespace-nowrap shrink-0 transition-colors hover:text-slate-900 ${
              navMode === 'crowd'
                ? 'text-slate-900 underline underline-offset-8 decoration-2 decoration-amber-700'
                : ''
            }`}
          >
            Live Crowd
          </button>
          <button
            type="button"
            onClick={() => setNavMode('saved')}
            className={`whitespace-nowrap shrink-0 transition-colors hover:text-slate-900 ${
              navMode === 'saved'
                ? 'text-slate-900 underline underline-offset-8 decoration-2 decoration-amber-700'
                : ''
            }`}
          >
            Saved Spots
          </button>
        </nav>

        {/* Zone 3: 1 primary CTA */}
        <div className="flex items-center shrink-0">
          <button
            type="button"
            onClick={() => setMatcherOpen(true)}
            className="px-4 py-2 rounded-lg bg-amber-700 hover:bg-amber-800 text-white text-xs font-semibold transition-colors inline-flex items-center gap-1.5 whitespace-nowrap shrink-0"
          >
            <Sparkles className="w-3.5 h-3.5" />
            Find My Spot
          </button>
        </div>
      </header>

      {!apiKey ? (
        <main className="flex-1 flex items-center justify-center p-8">
          <div className="max-w-md rounded-xl border border-slate-200 bg-white p-6 text-center space-y-2">
            <h1 className="font-display text-lg font-bold text-slate-900">
              Google Maps API Key Required
            </h1>
            <p className="text-sm text-slate-600">
              Set <span className="font-mono">VITE_GOOGLE_MAPS_API_KEY</span> in
              your environment secrets to load neighborhood coffee shops and
              walking routes.
            </p>
          </div>
        </main>
      ) : (
        <APIProvider
          apiKey={apiKey}
          language="en"
          region="US"
          libraries={['places', 'routes', 'marker']}
        >
          <main className="flex-1 min-h-0 flex flex-col lg:flex-row">
            {/* Left Explorer Rail */}
            <section
              aria-label="Neighborhood coffee shop directory"
              className="w-full lg:w-[440px] xl:w-[470px] h-[46vh] lg:h-full border-b lg:border-b-0 lg:border-r border-slate-200 bg-slate-50 flex flex-col shrink-0"
            >
              {/* Search & Filters Header */}
              <div className="p-4 bg-white border-b border-slate-200 space-y-3 shrink-0">
                <div className="flex items-center justify-between gap-2">
                  <div className="min-w-0">
                    <h1 className="font-display text-base font-bold text-slate-900 truncate">
                      {activeNeighborhoodLabel}
                    </h1>
                    <p className="text-xs text-slate-500 font-mono tabular-nums">
                      {filteredSpots.length} remote-work spots
                      {navMode === 'crowd' ? ' · Sorted quietest first' : ''}
                    </p>
                  </div>

                  <button
                    type="button"
                    onClick={handleUseMyLocation}
                    className="px-2.5 py-1.5 rounded-lg border border-slate-200 hover:bg-slate-50 text-xs font-medium text-slate-700 inline-flex items-center gap-1.5 whitespace-nowrap shrink-0"
                  >
                    <Crosshair className="w-3.5 h-3.5 text-amber-700" />
                    Near Me
                  </button>
                </div>

                {geoNotice && (
                  <p className="text-[11px] text-amber-800">{geoNotice}</p>
                )}

                <NeighborhoodSearch
                  biasCenter={searchCenter}
                  onSelectLocation={handleSelectNeighborhood}
                />

                {/* Neighborhood Presets */}
                <div className="flex items-center gap-1.5 overflow-x-auto pb-0.5">
                  {NEIGHBORHOOD_PRESETS.map((preset) => (
                    <button
                      key={preset.id}
                      type="button"
                      onClick={() =>
                        handleSelectNeighborhood(preset.center, preset.label)
                      }
                      className={`px-2.5 py-1 rounded-md text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                        activeNeighborhoodLabel === preset.label
                          ? 'bg-slate-900 text-white'
                          : 'bg-slate-100 text-slate-600 hover:text-slate-900'
                      }`}
                    >
                      {preset.label}
                    </button>
                  ))}
                </div>

                {/* Category Filter Segmented Bar */}
                <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-lg overflow-x-auto">
                  <button
                    type="button"
                    onClick={() => setCategoryFilter('all')}
                    className={`px-2.5 py-1.5 rounded-md text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                      categoryFilter === 'all'
                        ? 'bg-white text-slate-900 shadow-sm'
                        : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    All
                  </button>
                  {(Object.keys(CATEGORY_META) as WorkCategory[]).map((cat) => (
                    <button
                      key={cat}
                      type="button"
                      onClick={() => setCategoryFilter(cat)}
                      className={`px-2.5 py-1.5 rounded-md text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                        categoryFilter === cat
                          ? 'bg-white text-slate-900 shadow-sm'
                          : 'text-slate-600 hover:text-slate-900'
                      }`}
                    >
                      {CATEGORY_META[cat].shortLabel}
                    </button>
                  ))}
                </div>

                {/* Work Attribute Toggles */}
                <div className="flex items-center gap-2 flex-wrap text-xs">
                  <span className="inline-flex items-center gap-1 text-slate-500">
                    <SlidersHorizontal className="w-3.5 h-3.5" />
                  </span>
                  <button
                    type="button"
                    onClick={() => setQuietOnly((v) => !v)}
                    className={`px-2.5 py-1 rounded-md border text-xs font-medium transition-colors whitespace-nowrap ${
                      quietOnly
                        ? 'border-amber-700 bg-amber-50 text-amber-900'
                        : 'border-slate-200 text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    Quiet ≤52 dB
                  </button>
                  <button
                    type="button"
                    onClick={() => setFastWifiOnly((v) => !v)}
                    className={`px-2.5 py-1 rounded-md border text-xs font-medium transition-colors whitespace-nowrap ${
                      fastWifiOnly
                        ? 'border-amber-700 bg-amber-50 text-amber-900'
                        : 'border-slate-200 text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    100+ Mbps Wi-Fi
                  </button>
                  <button
                    type="button"
                    onClick={() => setPetFriendlyOnly((v) => !v)}
                    className={`px-2.5 py-1 rounded-md border text-xs font-medium transition-colors whitespace-nowrap ${
                      petFriendlyOnly
                        ? 'border-amber-700 bg-amber-50 text-amber-900'
                        : 'border-slate-200 text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    Dog-Friendly
                  </button>

                  {matchedResults && matchedResults.length > 0 && (
                    <button
                      type="button"
                      onClick={() => setMatchedResults(null)}
                      className="ml-auto text-xs font-medium text-amber-700 hover:underline whitespace-nowrap"
                    >
                      Clear Quiz Ranks
                    </button>
                  )}
                </div>

                {/* Personal Tag Filter when viewing Saved Spots */}
                {navMode === 'saved' && availableSavedTags.length > 0 && (
                  <div className="flex items-center gap-1.5 overflow-x-auto pt-1 border-t border-slate-100">
                    <span className="text-[11px] font-medium text-slate-500 shrink-0">
                      Tags:
                    </span>
                    <button
                      type="button"
                      onClick={() => setSavedTagFilter(null)}
                      className={`px-2 py-0.5 rounded text-[11px] font-medium transition-colors whitespace-nowrap shrink-0 ${
                        savedTagFilter === null
                          ? 'bg-slate-900 text-white'
                          : 'bg-slate-100 text-slate-600 hover:text-slate-900'
                      }`}
                    >
                      All saved
                    </button>
                    {availableSavedTags.map((tag) => (
                      <button
                        key={tag}
                        type="button"
                        onClick={() =>
                          setSavedTagFilter((cur) => (cur === tag ? null : tag))
                        }
                        className={`px-2 py-0.5 rounded text-[11px] font-medium transition-colors whitespace-nowrap shrink-0 ${
                          savedTagFilter === tag
                            ? 'bg-amber-700 text-white'
                            : 'bg-slate-100 text-slate-600 hover:text-slate-900'
                        }`}
                      >
                        {tag}
                      </button>
                    ))}
                  </div>
                )}
              </div>

              {/* Spot Photo Cards List */}
              <div className="flex-1 overflow-y-auto clean-scroll p-4 space-y-3">
                {placesLoading && allSpots.length === 0 ? (
                  <div className="space-y-3">
                    {[1, 2, 3, 4].map((n) => (
                      <div
                        key={n}
                        className="h-40 rounded-xl border border-slate-200 bg-white p-4 animate-pulse"
                      >
                        <div className="flex gap-3">
                          <div className="w-24 h-24 rounded-lg bg-slate-200" />
                          <div className="flex-1 space-y-2">
                            <div className="h-4 w-2/3 bg-slate-200 rounded" />
                            <div className="h-3 w-1/2 bg-slate-100 rounded" />
                            <div className="h-3 w-full bg-slate-100 rounded" />
                          </div>
                        </div>
                      </div>
                    ))}
                  </div>
                ) : placesError ? (
                  <div className="p-5 rounded-xl border border-red-200 bg-white text-center space-y-2">
                    <p className="text-xs font-medium text-red-700">
                      {placesError}
                    </p>
                    <button
                      type="button"
                      onClick={() => setSearchTrigger((n) => n + 1)}
                      className="px-3 py-1.5 rounded-lg bg-slate-900 text-white text-xs font-semibold"
                    >
                      Retry Area Search
                    </button>
                  </div>
                ) : filteredSpots.length === 0 ? (
                  <div className="p-6 rounded-xl border border-slate-200 bg-white text-center space-y-2">
                    <p className="text-sm font-semibold text-slate-900">
                      No matching coffee spots
                    </p>
                    <p className="text-xs text-slate-500">
                      {navMode === 'saved'
                        ? 'Bookmark coffee shops to build your personal remote-work shortlist.'
                        : 'Try clearing one of your Wi-Fi, noise, or category filters.'}
                    </p>
                    <button
                      type="button"
                      onClick={() => {
                        setNavMode('explore');
                        setCategoryFilter('all');
                        setQuietOnly(false);
                        setFastWifiOnly(false);
                        setPetFriendlyOnly(false);
                      }}
                      className="px-3.5 py-1.5 rounded-lg bg-amber-700 text-white text-xs font-semibold"
                    >
                      Reset Filters
                    </button>
                  </div>
                ) : (
                  filteredSpots.map((spot) => {
                    const m = matchMetaById[spot.id];
                    return (
                      <CoffeeSpotCard
                        key={spot.id}
                        spot={spot}
                        isSelected={spot.id === selectedSpotId}
                        isSaved={savedIds.includes(spot.id)}
                        isComparing={compareIds.includes(spot.id)}
                        compareDisabled={compareIds.length >= 3}
                        savedMeta={savedMetaById[spot.id]}
                        matchRank={m?.rank ?? null}
                        matchScore={m?.score ?? null}
                        onSelect={() => {
                          setSelectedSpotId(spot.id);
                          setDetailOpenId(spot.id);
                        }}
                        onHover={(hovering) =>
                          setHoveredSpotId(hovering ? spot.id : null)
                        }
                        onPreviewWalk={() => handlePreviewRoute(spot)}
                        onToggleSave={() => toggleSave(spot.id)}
                        onToggleCompare={() => handleToggleCompare(spot.id)}
                      />
                    );
                  })
                )}
              </div>
            </section>

            {/* Right Interactive Map + Optional Slide-Over Detail Panel */}
            <section
              aria-label="Interactive Google Map"
              className="relative flex-1 min-h-0 flex"
            >
              <div className="relative flex-1 h-full">
                <MapViewport
                  searchCenter={searchCenter}
                  searchTrigger={searchTrigger}
                  spots={filteredSpots}
                  rawPlaces={rawPlaces}
                  telemetryByPlaceId={telemetryByPlaceId}
                  onPlacesDiscovered={setRawPlaces}
                  onPlacesLoading={setPlacesLoading}
                  onPlacesError={setPlacesError}
                  selectedSpotId={selectedSpotId}
                  hoveredSpotId={hoveredSpotId}
                  onSelectSpot={(id) => {
                    setSelectedSpotId(id);
                  }}
                  onHoverSpot={setHoveredSpotId}
                  onOpenDetail={(id) => {
                    setSelectedSpotId(id);
                    setDetailOpenId(id);
                  }}
                  walkOrigin={walkOrigin}
                  walkTargetSpot={walkTargetSpot}
                  travelMode={travelMode}
                  onPreviewWalk={handlePreviewRoute}
                  onRouteComputed={setWalkSummary}
                  onRouteLoading={setWalkLoading}
                  onRouteError={setWalkError}
                  matchedResults={matchedResults}
                  pickingWalkOrigin={pickingWalkOrigin}
                  onPickWalkOrigin={(coords) => {
                    setWalkOrigin(coords);
                    setPickingWalkOrigin(false);
                  }}
                  onBoundsCenterChange={setMapBoundsCenter}
                />

                {/* Top Map Controls Overlay */}
                <div className="absolute top-3 left-3 right-3 flex items-center justify-between gap-2 pointer-events-none">
                  <div className="flex items-center gap-2 pointer-events-auto">
                    {mapMovedFar && (
                      <button
                        type="button"
                        onClick={() => {
                          setSearchCenter(mapBoundsCenter);
                          setActiveNeighborhoodLabel('Map Area');
                          setMatchedResults(null);
                          setSearchTrigger((n) => n + 1);
                        }}
                        className="px-3.5 py-2 rounded-lg bg-white border border-slate-200 shadow-md text-xs font-semibold text-slate-900 hover:bg-slate-50 transition-colors inline-flex items-center gap-1.5 whitespace-nowrap"
                      >
                        <RefreshCw className="w-3.5 h-3.5 text-amber-700" />
                        Search This Area
                      </button>
                    )}

                    <button
                      type="button"
                      onClick={() => setPickingWalkOrigin((v) => !v)}
                      className={`px-3 py-2 rounded-lg border shadow-md text-xs font-semibold transition-colors inline-flex items-center gap-1.5 whitespace-nowrap ${
                        pickingWalkOrigin
                          ? 'bg-slate-900 text-white border-slate-900'
                          : 'bg-white text-slate-800 border-slate-200 hover:bg-slate-50'
                      }`}
                    >
                      <MapPin className="w-3.5 h-3.5 text-amber-600" />
                      {pickingWalkOrigin
                        ? 'Click Map for Start Pin...'
                        : 'Set Walk Start'}
                    </button>
                  </div>

                  {matchedResults && matchedResults.length > 0 && (
                    <button
                      type="button"
                      onClick={() => setMatcherOpen(true)}
                      className="pointer-events-auto px-3 py-2 rounded-lg bg-amber-700 text-white shadow-md text-xs font-semibold hover:bg-amber-800 transition-colors inline-flex items-center gap-1.5 whitespace-nowrap"
                    >
                      <Sparkles className="w-3.5 h-3.5" />
                      Top 3 Quiz Matches Active
                    </button>
                  )}
                </div>

                {/* Multi-Mode Route Preview Card (Bottom-Left Map Overlay) */}
                {(walkLoading || walkError || walkSummary) && (
                  <div className="absolute bottom-4 left-4 right-4 sm:right-auto sm:w-88 z-20 rounded-xl border border-slate-200 bg-white/95 backdrop-blur-xs shadow-lg p-3.5">
                    <div className="flex items-start justify-between gap-2">
                      <div className="flex items-center gap-2 min-w-0">
                        <span
                          className={`w-7 h-7 rounded-lg ${routeUi.badgeBg} text-white flex items-center justify-center shrink-0`}
                        >
                          <RouteModeIcon className="w-4 h-4" />
                        </span>
                        <div className="min-w-0">
                          <div className="text-[11px] font-medium text-slate-500">
                            {routeUi.label}
                          </div>
                          <div className="font-display text-sm font-bold text-slate-900 truncate">
                            {walkSummary?.destinationName ||
                              walkTargetSpot?.displayName ||
                              'Coffee Shop'}
                          </div>
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={() => {
                          setWalkTargetId(null);
                          setWalkSummary(null);
                          setWalkError(null);
                        }}
                        aria-label="Clear route preview"
                        className="p-1 rounded-md text-slate-400 hover:text-slate-800 hover:bg-slate-100"
                      >
                        <X className="w-4 h-4" />
                      </button>
                    </div>

                    {/* Walk / Bike / Drive Mode Switcher */}
                    <div className="mt-2.5 grid grid-cols-3 gap-1 p-1 bg-slate-100 rounded-lg">
                      {(
                        [
                          { mode: 'WALKING', label: 'Walk', Icon: Footprints },
                          { mode: 'BICYCLING', label: 'Bike', Icon: Bike },
                          { mode: 'DRIVING', label: 'Drive', Icon: Car },
                        ] as const
                      ).map(({ mode, label, Icon }) => (
                        <button
                          key={mode}
                          type="button"
                          onClick={() => setTravelMode(mode)}
                          className={`py-1 px-2 rounded-md text-[11px] font-medium transition-colors inline-flex items-center justify-center gap-1 whitespace-nowrap ${
                            travelMode === mode
                              ? 'bg-white text-slate-900 shadow-xs'
                              : 'text-slate-600 hover:text-slate-900'
                          }`}
                        >
                          <Icon className="w-3 h-3" />
                          {label}
                        </button>
                      ))}
                    </div>

                    {walkLoading && (
                      <div className="mt-2.5 flex items-center gap-2 text-xs text-slate-600">
                        <Loader2 className="w-3.5 h-3.5 animate-spin text-amber-700" />
                        {routeUi.loadingText}
                      </div>
                    )}

                    {walkError && (
                      <p className="mt-2 text-xs text-red-700">{walkError}</p>
                    )}

                    {walkSummary && !walkLoading && (
                      <div className="mt-2.5 space-y-2">
                        <div className="flex items-center gap-3 text-xs font-mono font-semibold text-slate-900 tabular-nums">
                          <span>
                            {formatDurationMinutes(walkSummary.durationMillis)}{' '}
                            {routeUi.short}
                          </span>
                          <span aria-hidden="true">·</span>
                          <span>
                            {formatDistance(walkSummary.distanceMeters)}
                          </span>
                        </div>

                        {walkSummary.steps.length > 0 && (
                          <ol className="pt-2 border-t border-slate-100 space-y-1 max-h-28 overflow-y-auto clean-scroll text-[11px] text-slate-600">
                            {walkSummary.steps.map((step, i) => (
                              <li
                                key={i}
                                className="flex items-start justify-between gap-2"
                              >
                                <span className="leading-snug">
                                  {i + 1}. {step.instruction}
                                </span>
                                <span className="font-mono text-slate-400 shrink-0 tabular-nums">
                                  {formatDistance(step.distanceMeters)}
                                </span>
                              </li>
                            ))}
                          </ol>
                        )}
                      </div>
                    )}
                  </div>
                )}

                {/* Floating Side-by-Side Comparison Tray */}
                {compareSpots.length > 0 && (
                  <div className="absolute bottom-4 right-4 z-20 flex items-center gap-2 rounded-xl border border-slate-200 bg-white/95 backdrop-blur-xs shadow-lg px-3 py-2">
                    <span className="text-xs font-medium text-slate-700 font-mono tabular-nums whitespace-nowrap">
                      {compareSpots.length}/3 selected
                    </span>
                    <button
                      type="button"
                      onClick={() => setCompareIds([])}
                      className="px-2 py-1 rounded-md text-xs text-slate-500 hover:text-slate-900 hover:bg-slate-100 transition-colors"
                    >
                      Clear
                    </button>
                    <button
                      type="button"
                      disabled={compareSpots.length < 2}
                      onClick={() => setCompareOpen(true)}
                      className="px-3 py-1.5 rounded-lg bg-slate-900 hover:bg-slate-800 disabled:opacity-45 disabled:cursor-not-allowed text-white text-xs font-semibold inline-flex items-center gap-1.5 whitespace-nowrap transition-colors"
                    >
                      <Scale className="w-3.5 h-3.5" />
                      Compare
                    </button>
                  </div>
                )}
              </div>

              {/* Spot Detail & Live Crowd Meter Drawer */}
              {detailSpot && (
                <div className="fixed inset-y-16 right-0 w-full sm:w-96 z-30 lg:static lg:h-full lg:w-[390px] shrink-0 shadow-xl lg:shadow-none">
                  <CrowdMeterPanel
                    spot={detailSpot}
                    isSaved={savedIds.includes(detailSpot.id)}
                    travelMode={travelMode}
                    savedMeta={savedMetaById[detailSpot.id]}
                    onClose={() => setDetailOpenId(null)}
                    onToggleSave={() => toggleSave(detailSpot.id)}
                    onPreviewRoute={(mode) =>
                      handlePreviewRoute(detailSpot, mode)
                    }
                    onSaveSpotMeta={handleSaveSpotMeta}
                    onSubmitReport={submitLiveReport}
                    submitting={submitting}
                    onLogSpeedTest={submitSpeedTest}
                    loggingSpeedTest={loggingSpeedTest}
                  />
                </div>
              )}
            </section>
          </main>
        </APIProvider>
      )}

      {/* Smart Coffee Matcher Quiz Modal */}
      {matcherOpen && (
        <SmartMatcherModal
          spots={allSpots}
          onClose={() => setMatcherOpen(false)}
          onApplyMatches={(results) => {
            setMatchedResults(results.length > 0 ? results : null);
            if (results[0]) {
              setSelectedSpotId(results[0].spot.id);
            }
          }}
          onSelectMatchedSpot={(spot, previewWalk) => {
            setSelectedSpotId(spot.id);
            setDetailOpenId(spot.id);
            if (previewWalk) {
              setWalkTargetId(spot.id);
            }
          }}
          activeMatches={matchedResults}
        />
      )}

      {/* Side-by-Side Comparison Modal */}
      {compareOpen && compareSpots.length > 0 && (
        <CompareSpotsModal
          spots={compareSpots}
          savedMetaById={savedMetaById}
          travelMode={travelMode}
          onClose={() => setCompareOpen(false)}
          onRemoveSpot={(id) =>
            setCompareIds((prev) => prev.filter((item) => item !== id))
          }
          onOpenDetail={(id) => {
            setSelectedSpotId(id);
            setDetailOpenId(id);
          }}
          onPreviewRoute={(spot, mode) => handlePreviewRoute(spot, mode)}
        />
      )}
    </div>
  );
}
