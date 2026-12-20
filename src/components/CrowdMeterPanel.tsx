import { useEffect, useState } from 'react';
import {
  Bike,
  Bookmark,
  Car,
  CheckCircle2,
  Coffee,
  ExternalLink,
  Footprints,
  Plug,
  Plus,
  Send,
  Star,
  Users,
  Volume2,
  Wifi,
  X,
} from 'lucide-react';
import type {
  CoffeeSpot,
  NoiseLabel,
  SavedSpotMeta,
  TravelMode,
} from '../types/coffee.ts';
import type {
  SubmitLiveReportPayload,
  SubmitSpeedTestPayload,
} from '../hooks/useLiveCrowdStream.ts';
import {
  CATEGORY_META,
  crowdStatusDescriptor,
  formatRelativeTime,
  noiseLabelFromDb,
} from '../utils/spotEnrichment.ts';
import { WifiSpeedTestSection } from './WifiSpeedTestSection.tsx';
import { HourlyTrendsChart } from './HourlyTrendsChart.tsx';

type PanelTab = 'overview' | 'live' | 'checkin';

const QUICK_TAGS = [
  'Deep work',
  'Good espresso',
  'Great outlets',
  'Meetings',
  'Quiet corner',
  'Patio seating',
];

const ROUTE_MODES: Array<{
  mode: TravelMode;
  label: string;
  Icon: typeof Footprints;
}> = [
  { mode: 'WALKING', label: 'Walk', Icon: Footprints },
  { mode: 'BICYCLING', label: 'Bike', Icon: Bike },
  { mode: 'DRIVING', label: 'Drive', Icon: Car },
];

interface CrowdMeterPanelProps {
  spot: CoffeeSpot;
  isSaved: boolean;
  travelMode: TravelMode;
  savedMeta?: SavedSpotMeta;
  onClose: () => void;
  onToggleSave: () => void;
  onPreviewRoute: (mode: TravelMode) => void;
  onSaveSpotMeta: (spotId: string, meta: SavedSpotMeta) => void;
  onSubmitReport: (payload: SubmitLiveReportPayload) => Promise<unknown>;
  submitting: boolean;
  onLogSpeedTest: (payload: SubmitSpeedTestPayload) => Promise<unknown>;
  loggingSpeedTest: boolean;
}

export function CrowdMeterPanel({
  spot,
  isSaved,
  travelMode,
  savedMeta,
  onClose,
  onToggleSave,
  onPreviewRoute,
  onSaveSpotMeta,
  onSubmitReport,
  submitting,
  onLogSpeedTest,
  loggingSpeedTest,
}: CrowdMeterPanelProps) {
  const [activeTab, setActiveTab] = useState<PanelTab>('overview');
  const [busyness, setBusyness] = useState(spot.liveBusyness);
  const [noiseLabel, setNoiseLabel] = useState<NoiseLabel>(spot.liveNoiseLabel);
  const [availableSeats, setAvailableSeats] = useState(spot.liveAvailableSeats);
  const [wifiInput, setWifiInput] = useState(String(spot.wifiMbps));
  const [reporterName, setReporterName] = useState('');
  const [note, setNote] = useState('');
  const [isCheckIn, setIsCheckIn] = useState(true);
  const [submitSuccess, setSubmitSuccess] = useState<string | null>(null);
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [activePhotoIndex, setActivePhotoIndex] = useState(0);

  // Personal notes & tags state for this spot
  const [personalNote, setPersonalNote] = useState(savedMeta?.note ?? '');
  const [personalTags, setPersonalTags] = useState<string[]>(
    savedMeta?.tags ?? []
  );
  const [customTagInput, setCustomTagInput] = useState('');
  const [metaSavedBanner, setMetaSavedBanner] = useState<string | null>(null);

  useEffect(() => {
    setBusyness(spot.liveBusyness);
    setNoiseLabel(spot.liveNoiseLabel);
    setAvailableSeats(spot.liveAvailableSeats);
    setWifiInput(String(spot.wifiMbps));
    setSubmitSuccess(null);
    setSubmitError(null);
    setActivePhotoIndex(0);
    setPersonalNote(savedMeta?.note ?? '');
    setPersonalTags(savedMeta?.tags ?? []);
    setCustomTagInput('');
    setMetaSavedBanner(null);
  }, [spot.id]);

  useEffect(() => {
    setPersonalNote(savedMeta?.note ?? '');
    setPersonalTags(savedMeta?.tags ?? []);
  }, [savedMeta?.note, savedMeta?.tags]);

  const status = crowdStatusDescriptor(spot.liveBusyness);
  const meta = CATEGORY_META[spot.category];
  const currentPhoto = spot.photos[activePhotoIndex] ?? null;

  const activeRouteMode =
    ROUTE_MODES.find((m) => m.mode === travelMode) ?? ROUTE_MODES[0];

  const noiseDbFromLabel = (label: NoiseLabel): number => {
    if (label === 'Quiet') return 44;
    if (label === 'Moderate') return 58;
    return 71;
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitError(null);
    setSubmitSuccess(null);
    try {
      const noiseDb = noiseDbFromLabel(noiseLabel);
      const parsedWifi = Number(wifiInput);
      await onSubmitReport({
        placeId: spot.id,
        busyness,
        noiseDb,
        noiseLabel: noiseLabelFromDb(noiseDb),
        availableSeats,
        wifiMbps:
          Number.isFinite(parsedWifi) && parsedWifi >= 5 ? parsedWifi : undefined,
        isCheckIn,
        reporterName: reporterName.trim() || 'Remote Worker',
        note: note.trim(),
      });
      setNote('');
      setSubmitSuccess(
        isCheckIn
          ? 'Checked in and updated live crowd meter.'
          : 'Live crowd report published.'
      );
    } catch (err) {
      setSubmitError(
        err instanceof Error ? err.message : 'Unable to publish report.'
      );
    }
  };

  const togglePersonalTag = (tag: string) => {
    setPersonalTags((prev) =>
      prev.includes(tag) ? prev.filter((t) => t !== tag) : [...prev, tag]
    );
    setMetaSavedBanner(null);
  };

  const handleAddCustomTag = () => {
    const cleaned = customTagInput.trim();
    if (!cleaned) return;
    if (!personalTags.some((t) => t.toLowerCase() === cleaned.toLowerCase())) {
      setPersonalTags((prev) => [...prev, cleaned.slice(0, 24)]);
    }
    setCustomTagInput('');
    setMetaSavedBanner(null);
  };

  const handleSaveMeta = () => {
    onSaveSpotMeta(spot.id, {
      note: personalNote.trim(),
      tags: personalTags,
      updatedAt: Date.now(),
    });
    setMetaSavedBanner(
      isSaved
        ? 'Notes and tags saved locally.'
        : 'Saved to your spots with notes and tags.'
    );
  };

  return (
    <aside className="flex flex-col h-full bg-white border-l border-slate-200 overflow-hidden">
      {/* Header */}
      <div className="px-5 pt-4 pb-3 border-b border-slate-200 shrink-0 space-y-3">
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0">
            <div className="text-xs font-medium text-slate-500 flex items-center gap-1.5 flex-wrap">
              <span>{meta.label}</span>
              {spot.rating !== null && (
                <>
                  <span aria-hidden="true">·</span>
                  <span className="inline-flex items-center gap-0.5 font-mono text-slate-800 tabular-nums">
                    <Star className="w-3 h-3 fill-amber-500 text-amber-500" />
                    {spot.rating.toFixed(1)}
                    {spot.userRatingCount !== null && (
                      <span className="text-slate-500">
                        ({spot.userRatingCount})
                      </span>
                    )}
                  </span>
                </>
              )}
            </div>
            <h2 className="font-display text-lg font-bold text-slate-900 leading-snug mt-0.5 truncate">
              {spot.displayName}
            </h2>
            <p className="text-xs text-slate-500 truncate">
              {spot.formattedAddress}
            </p>
          </div>

          <div className="flex items-center gap-1 shrink-0">
            <button
              type="button"
              onClick={onToggleSave}
              aria-label={isSaved ? 'Unsave spot' : 'Save spot'}
              className={`p-2 rounded-lg border transition-colors ${
                isSaved
                  ? 'border-amber-300 bg-amber-50 text-amber-700'
                  : 'border-slate-200 text-slate-500 hover:text-slate-800 hover:bg-slate-50'
              }`}
            >
              <Bookmark
                className={`w-4 h-4 ${isSaved ? 'fill-amber-700' : ''}`}
              />
            </button>
            <button
              type="button"
              onClick={onClose}
              aria-label="Close spot details"
              className="p-2 rounded-lg border border-slate-200 text-slate-500 hover:text-slate-800 hover:bg-slate-50 transition-colors"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Clean Segmented Panel Tabs */}
        <div
          role="tablist"
          aria-label="Spot detail sections"
          className="grid grid-cols-3 gap-1 p-1 bg-slate-100 rounded-lg"
        >
          {(
            [
              { id: 'overview', label: 'Overview' },
              { id: 'live', label: 'Live & Trends' },
              {
                id: 'checkin',
                label:
                  spot.recentReports.length > 0
                    ? `Check In (${spot.recentReports.length})`
                    : 'Check In',
              },
            ] as Array<{ id: PanelTab; label: string }>
          ).map((tab) => (
            <button
              key={tab.id}
              type="button"
              role="tab"
              aria-selected={activeTab === tab.id}
              onClick={() => setActiveTab(tab.id)}
              className={`py-1.5 px-2 rounded-md text-xs font-medium transition-colors whitespace-nowrap ${
                activeTab === tab.id
                  ? 'bg-white text-slate-900 shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>
      </div>

      {/* Scrollable Body */}
      <div className="flex-1 overflow-y-auto clean-scroll p-5 space-y-5">
        {activeTab === 'overview' && (
          <>
            {/* Google Places Photo Showcase + Mandatory Attribution */}
            <div>
              <div className="relative h-48 w-full rounded-xl overflow-hidden bg-slate-100 border border-slate-200">
                {currentPhoto ? (
                  <>
                    <img
                      src={currentPhoto.uri}
                      alt={spot.displayName}
                      referrerPolicy="no-referrer"
                      className="w-full h-full object-cover"
                    />
                    <div className="absolute inset-x-0 bottom-0 h-14 bg-gradient-to-t from-black/80 via-black/35 to-transparent pointer-events-none" />
                    {currentPhoto.authorName && (
                      <div className="absolute bottom-2.5 left-3 right-3 flex items-center justify-between text-[11px] text-white/95">
                        {currentPhoto.authorUri ? (
                          <a
                            href={currentPhoto.authorUri}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="hover:underline truncate"
                          >
                            Photo by {currentPhoto.authorName}
                          </a>
                        ) : (
                          <span className="truncate">
                            Photo by {currentPhoto.authorName}
                          </span>
                        )}
                        <span className="font-mono text-[10px] opacity-85 tabular-nums">
                          {activePhotoIndex + 1}/{spot.photos.length}
                        </span>
                      </div>
                    )}
                  </>
                ) : (
                  <div className="w-full h-full flex flex-col items-center justify-center bg-gradient-to-br from-slate-100 to-slate-200 text-slate-500">
                    <Coffee className="w-8 h-8 mb-1.5 text-slate-600" />
                    <span className="text-xs font-medium text-slate-600">
                      {meta.label}
                    </span>
                  </div>
                )}
              </div>

              {spot.photos.length > 1 && (
                <div className="mt-2 flex gap-2 overflow-x-auto pb-1">
                  {spot.photos.map((photo, idx) => (
                    <button
                      key={`${spot.id}-photo-${idx}`}
                      type="button"
                      onClick={() => setActivePhotoIndex(idx)}
                      className={`relative w-16 h-12 rounded-lg overflow-hidden shrink-0 border transition-all ${
                        idx === activePhotoIndex
                          ? 'border-amber-700 ring-1 ring-amber-700'
                          : 'border-slate-200 opacity-75 hover:opacity-100'
                      }`}
                    >
                      <img
                        src={photo.uri}
                        alt={`${spot.displayName} photo ${idx + 1}`}
                        referrerPolicy="no-referrer"
                        className="w-full h-full object-cover"
                      />
                    </button>
                  ))}
                </div>
              )}

              {spot.editorialSummary && (
                <p className="mt-2.5 text-xs text-slate-600 leading-relaxed">
                  {spot.editorialSummary}
                </p>
              )}
            </div>

            {/* Multi-Mode Route Preview Controls */}
            <div className="space-y-2">
              <div className="flex items-center gap-2">
                <div className="flex-1 grid grid-cols-3 gap-1 p-1 bg-slate-100 rounded-lg">
                  {ROUTE_MODES.map(({ mode, label, Icon }) => (
                    <button
                      key={mode}
                      type="button"
                      onClick={() => onPreviewRoute(mode)}
                      className={`py-1.5 px-2 rounded-md text-xs font-medium transition-colors inline-flex items-center justify-center gap-1 whitespace-nowrap ${
                        travelMode === mode
                          ? 'bg-white text-slate-900 shadow-xs'
                          : 'text-slate-600 hover:text-slate-900'
                      }`}
                    >
                      <Icon className="w-3.5 h-3.5" />
                      {label}
                    </button>
                  ))}
                </div>
                {spot.googleMapsURI && (
                  <a
                    href={spot.googleMapsURI}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="py-2 px-3 rounded-lg border border-slate-200 hover:bg-slate-50 text-slate-700 text-xs font-medium transition-colors inline-flex items-center gap-1 whitespace-nowrap shrink-0"
                  >
                    Maps
                    <ExternalLink className="w-3.5 h-3.5" />
                  </a>
                )}
              </div>
              <button
                type="button"
                onClick={() => onPreviewRoute(travelMode)}
                className="w-full py-2.5 px-4 rounded-lg bg-amber-700 hover:bg-amber-800 text-white text-xs font-semibold transition-colors flex items-center justify-center gap-2 whitespace-nowrap"
              >
                <activeRouteMode.Icon className="w-4 h-4" />
                Preview {activeRouteMode.label} Route
              </button>
            </div>

            {/* Remote-Work Spec Grid with Estimated vs User-Verified Labels */}
            <div className="pt-4 border-t border-slate-200">
              <div className="flex items-center justify-between mb-3">
                <h3 className="text-xs font-semibold text-slate-900">
                  Workspace Profile
                </h3>
                <span className="text-[11px] text-slate-500">
                  {spot.hasUserSpeedTests || spot.hasUserCrowdReports
                    ? 'Mixed verified & estimated'
                    : 'Estimated baselines'}
                </span>
              </div>
              <div className="grid grid-cols-2 gap-x-4 gap-y-3.5 text-xs">
                <div className="flex items-start gap-2">
                  <Wifi className="w-4 h-4 text-slate-500 shrink-0 mt-0.5" />
                  <div>
                    <div className="text-slate-500">Wi-Fi Speed</div>
                    <div className="font-mono font-semibold text-slate-900 tabular-nums">
                      {spot.wifiMbps} Mbps
                    </div>
                    <div className="text-[10px] text-slate-500">
                      {spot.hasUserSpeedTests ? 'User-verified' : 'Estimated'}
                    </div>
                  </div>
                </div>
                <div className="flex items-start gap-2">
                  <Plug className="w-4 h-4 text-slate-500 shrink-0 mt-0.5" />
                  <div>
                    <div className="text-slate-500">Power Outlets</div>
                    <div className="font-semibold text-slate-900">
                      {spot.outletAvailability}
                    </div>
                    <div className="text-[10px] text-slate-500">Estimated</div>
                  </div>
                </div>
                <div className="flex items-start gap-2">
                  <Coffee className="w-4 h-4 text-slate-500 shrink-0 mt-0.5" />
                  <div>
                    <div className="text-slate-500">Coffee Roast</div>
                    <div className="font-semibold text-slate-900">
                      {spot.roastProfile}
                    </div>
                    <div className="text-[10px] text-slate-500">Estimated</div>
                  </div>
                </div>
                <div className="flex items-start gap-2">
                  <Users className="w-4 h-4 text-slate-500 shrink-0 mt-0.5" />
                  <div>
                    <div className="text-slate-500">Amenities</div>
                    <div className="font-semibold text-slate-900">
                      {spot.allowsDogs ? 'Dog-friendly' : 'Indoor cafe'}
                      {spot.hasOutdoorSeating ? ' · Patio' : ''}
                    </div>
                    <div className="text-[10px] text-slate-500">From Maps</div>
                  </div>
                </div>
              </div>
            </div>

            {/* Personal Notes & Tags Editor */}
            <div className="pt-4 border-t border-slate-200 space-y-3">
              <div className="flex items-center justify-between">
                <h3 className="text-xs font-semibold text-slate-900">
                  Personal Notes & Tags
                </h3>
                <span className="text-[11px] text-slate-500">
                  {savedMeta?.updatedAt
                    ? `Saved ${formatRelativeTime(savedMeta.updatedAt)}`
                    : 'Private on this device'}
                </span>
              </div>

              <div className="flex flex-wrap gap-1.5">
                {QUICK_TAGS.map((tag) => {
                  const active = personalTags.includes(tag);
                  return (
                    <button
                      key={tag}
                      type="button"
                      onClick={() => togglePersonalTag(tag)}
                      className={`px-2 py-1 rounded-md text-[11px] font-medium border transition-colors whitespace-nowrap ${
                        active
                          ? 'border-amber-700 bg-amber-50 text-amber-900'
                          : 'border-slate-200 text-slate-600 hover:border-slate-300 hover:text-slate-900'
                      }`}
                    >
                      {active ? `✓ ${tag}` : tag}
                    </button>
                  );
                })}
                {personalTags
                  .filter((tag) => !QUICK_TAGS.includes(tag))
                  .map((tag) => (
                    <button
                      key={tag}
                      type="button"
                      onClick={() => togglePersonalTag(tag)}
                      className="px-2 py-1 rounded-md text-[11px] font-medium border border-amber-700 bg-amber-50 text-amber-900 inline-flex items-center gap-1 whitespace-nowrap"
                    >
                      {tag}
                      <X className="w-3 h-3" />
                    </button>
                  ))}
              </div>

              <div className="flex items-center gap-2">
                <input
                  type="text"
                  value={customTagInput}
                  onChange={(e) => setCustomTagInput(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') {
                      e.preventDefault();
                      handleAddCustomTag();
                    }
                  }}
                  placeholder="Add custom tag..."
                  maxLength={24}
                  className="flex-1 px-2.5 py-1.5 rounded-lg border border-slate-200 text-xs focus:outline-none focus:border-amber-700"
                />
                <button
                  type="button"
                  onClick={handleAddCustomTag}
                  className="px-2.5 py-1.5 rounded-lg border border-slate-200 hover:bg-slate-50 text-xs font-medium text-slate-700 inline-flex items-center gap-1 whitespace-nowrap shrink-0"
                >
                  <Plus className="w-3.5 h-3.5" />
                  Add
                </button>
              </div>

              <textarea
                value={personalNote}
                onChange={(e) => {
                  setPersonalNote(e.target.value);
                  setMetaSavedBanner(null);
                }}
                rows={3}
                maxLength={320}
                placeholder="Jot down favorite seating, Wi-Fi password tips, or call reliability..."
                className="w-full px-3 py-2 rounded-lg border border-slate-200 text-xs leading-relaxed resize-none focus:outline-none focus:border-amber-700"
              />

              {metaSavedBanner && (
                <p className="text-[11px] text-emerald-700 font-medium flex items-center gap-1.5">
                  <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
                  {metaSavedBanner}
                </p>
              )}

              <button
                type="button"
                onClick={handleSaveMeta}
                className="w-full py-2 px-3 rounded-lg bg-slate-900 hover:bg-slate-800 text-white text-xs font-semibold transition-colors whitespace-nowrap"
              >
                {isSaved ? 'Save Notes & Tags' : 'Save Spot with Notes & Tags'}
              </button>
            </div>
          </>
        )}

        {activeTab === 'live' && (
          <>
            {/* Real-Time Crowd Meter */}
            <div>
              <div className="flex items-center justify-between gap-2 mb-3">
                <div>
                  <h3 className="text-xs font-semibold text-slate-900">
                    Real-Time Crowd Meter
                  </h3>
                  <p className="text-[11px] text-slate-500 mt-0.5">
                    {spot.hasUserCrowdReports
                      ? `User-verified · ${spot.recentReports.length} ${spot.recentReports.length === 1 ? 'report' : 'reports'}`
                      : 'Estimated baseline · No check-ins yet'}
                  </p>
                </div>
                <span className="text-[11px] font-mono text-slate-500 tabular-nums shrink-0">
                  {spot.lastUpdatedAt
                    ? `Updated ${formatRelativeTime(spot.lastUpdatedAt)}`
                    : 'Baseline'}
                </span>
              </div>

              <div className="rounded-xl border border-slate-200 bg-slate-50 p-3.5 space-y-3">
                <div className="flex items-center justify-between">
                  <span
                    className={`text-xs font-semibold ${
                      status.tone === 'emerald'
                        ? 'text-emerald-700'
                        : status.tone === 'amber'
                          ? 'text-amber-700'
                          : 'text-red-700'
                    }`}
                  >
                    {status.label}
                  </span>
                  <span className="font-mono text-sm font-bold text-slate-900 tabular-nums">
                    {spot.liveBusyness}%
                  </span>
                </div>

                <div className="h-2 w-full rounded-full bg-slate-200 overflow-hidden">
                  <div
                    className={`h-full rounded-full transition-all duration-300 ${
                      status.tone === 'emerald'
                        ? 'bg-emerald-600'
                        : status.tone === 'amber'
                          ? 'bg-amber-600'
                          : 'bg-red-600'
                    }`}
                    style={{ width: `${spot.liveBusyness}%` }}
                  />
                </div>

                <div className="grid grid-cols-3 gap-2 pt-1 text-center border-t border-slate-200/80">
                  <div>
                    <div className="text-[11px] text-slate-500">Noise</div>
                    <div className="font-mono text-xs font-semibold text-slate-900 tabular-nums">
                      {spot.liveNoiseDb} dB · {spot.liveNoiseLabel}
                    </div>
                  </div>
                  <div>
                    <div className="text-[11px] text-slate-500">Open Seats</div>
                    <div className="font-mono text-xs font-semibold text-slate-900 tabular-nums">
                      {spot.liveAvailableSeats} / {spot.totalSeats}
                    </div>
                  </div>
                  <div>
                    <div className="text-[11px] text-slate-500">Check-Ins</div>
                    <div className="font-mono text-xs font-semibold text-slate-900 tabular-nums">
                      {spot.liveCheckIns} active
                    </div>
                  </div>
                </div>
              </div>
            </div>

            {/* Hourly Busyness & Noise Recharts Line Graph */}
            <HourlyTrendsChart spot={spot} />

            {/* Local Wi-Fi Speed Test & Logger */}
            <WifiSpeedTestSection
              spot={spot}
              testerName={reporterName}
              logging={loggingSpeedTest}
              onLogSpeedTest={onLogSpeedTest}
              onResultReady={(downloadMbps) =>
                setWifiInput(String(downloadMbps))
              }
            />
          </>
        )}

        {activeTab === 'checkin' && (
          <>
            {/* User Check-In & Live Report Form */}
            <form onSubmit={handleSubmit} className="space-y-3.5">
              <div className="flex items-center justify-between">
                <h3 className="text-xs font-semibold text-slate-900">
                  Check In & Report Conditions
                </h3>
                <label className="inline-flex items-center gap-1.5 text-xs text-slate-700 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={isCheckIn}
                    onChange={(e) => setIsCheckIn(e.target.checked)}
                    className="rounded border-slate-300 text-amber-700 focus:ring-amber-700"
                  />
                  <span>Check me in here</span>
                </label>
              </div>

              <div>
                <div className="flex items-center justify-between text-xs mb-1">
                  <label htmlFor="crowd-busyness" className="text-slate-600">
                    Current Busyness
                  </label>
                  <span className="font-mono font-semibold text-slate-900 tabular-nums">
                    {busyness}%
                  </span>
                </div>
                <input
                  id="crowd-busyness"
                  type="range"
                  min={5}
                  max={100}
                  step={5}
                  value={busyness}
                  onChange={(e) => setBusyness(Number(e.target.value))}
                  className="w-full accent-amber-700 cursor-pointer"
                />
              </div>

              <div>
                <div className="text-xs text-slate-600 mb-1.5">
                  Noise Intensity
                </div>
                <div className="grid grid-cols-3 gap-1.5 p-1 bg-slate-100 rounded-lg">
                  {(['Quiet', 'Moderate', 'Buzzing'] as NoiseLabel[]).map(
                    (lvl) => (
                      <button
                        key={lvl}
                        type="button"
                        onClick={() => setNoiseLabel(lvl)}
                        className={`py-1.5 px-2 rounded-md text-xs font-medium transition-colors whitespace-nowrap ${
                          noiseLabel === lvl
                            ? 'bg-white text-slate-900 shadow-sm'
                            : 'text-slate-600 hover:text-slate-900'
                        }`}
                      >
                        {lvl}
                      </button>
                    )
                  )}
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label
                    htmlFor="seats-open"
                    className="block text-xs text-slate-600 mb-1"
                  >
                    Open Seats
                  </label>
                  <input
                    id="seats-open"
                    type="number"
                    min={0}
                    max={spot.totalSeats}
                    value={availableSeats}
                    onChange={(e) =>
                      setAvailableSeats(
                        Math.max(
                          0,
                          Math.min(spot.totalSeats, Number(e.target.value))
                        )
                      )
                    }
                    className="w-full px-2.5 py-1.5 rounded-lg border border-slate-200 text-xs font-mono tabular-nums focus:outline-none focus:border-amber-700"
                  />
                </div>
                <div>
                  <label
                    htmlFor="wifi-speed"
                    className="block text-xs text-slate-600 mb-1"
                  >
                    Wi-Fi Test (Mbps)
                  </label>
                  <input
                    id="wifi-speed"
                    type="number"
                    min={5}
                    max={1000}
                    value={wifiInput}
                    onChange={(e) => setWifiInput(e.target.value)}
                    className="w-full px-2.5 py-1.5 rounded-lg border border-slate-200 text-xs font-mono tabular-nums focus:outline-none focus:border-amber-700"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 gap-2">
                <input
                  type="text"
                  value={reporterName}
                  onChange={(e) => setReporterName(e.target.value)}
                  placeholder="Your first name or handle (optional)"
                  maxLength={32}
                  className="w-full px-3 py-1.5 rounded-lg border border-slate-200 text-xs focus:outline-none focus:border-amber-700"
                />
                <input
                  type="text"
                  value={note}
                  onChange={(e) => setNote(e.target.value)}
                  placeholder="Quick note (e.g., outlets open near window)"
                  maxLength={140}
                  className="w-full px-3 py-1.5 rounded-lg border border-slate-200 text-xs focus:outline-none focus:border-amber-700"
                />
              </div>

              {submitError && (
                <p className="text-xs text-red-700 font-medium">
                  {submitError}
                </p>
              )}
              {submitSuccess && (
                <p className="text-xs text-emerald-700 font-medium flex items-center gap-1.5">
                  <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
                  {submitSuccess}
                </p>
              )}

              <button
                type="submit"
                disabled={submitting}
                className="w-full py-2.5 px-4 rounded-lg bg-slate-900 hover:bg-slate-800 disabled:opacity-60 text-white text-xs font-semibold transition-colors flex items-center justify-center gap-2 whitespace-nowrap"
              >
                <Send className="w-3.5 h-3.5" />
                {submitting
                  ? 'Publishing...'
                  : isCheckIn
                    ? 'Check In & Publish Report'
                    : 'Publish Live Report'}
              </button>
            </form>

            {/* Live Reports Feed */}
            <div className="pt-4 border-t border-slate-200">
              <h3 className="text-xs font-semibold text-slate-900 mb-2.5">
                Recent Live Reports
              </h3>
              {spot.recentReports.length === 0 ? (
                <p className="text-xs text-slate-500">
                  No user reports yet for this location. Check in above to share
                  live seating and noise conditions.
                </p>
              ) : (
                <ul className="space-y-2.5">
                  {spot.recentReports.slice(0, 6).map((rep) => (
                    <li
                      key={rep.id}
                      className="p-2.5 rounded-lg border border-slate-200 bg-slate-50/70 text-xs"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-semibold text-slate-900 truncate">
                          {rep.reporterName}
                          {rep.isCheckIn ? ' · Checked in' : ''}
                        </span>
                        <span className="font-mono text-[11px] text-slate-500 shrink-0 tabular-nums">
                          {formatRelativeTime(rep.createdAt)}
                        </span>
                      </div>
                      <div className="mt-1 text-slate-600 font-mono text-[11px] tabular-nums flex items-center gap-2">
                        <span>{rep.busyness}% busy</span>
                        <span aria-hidden="true">·</span>
                        <span className="inline-flex items-center gap-1">
                          <Volume2 className="w-3 h-3 text-slate-400" />
                          {rep.noiseLabel} ({rep.noiseDb} dB)
                        </span>
                        <span aria-hidden="true">·</span>
                        <span>{rep.availableSeats} seats</span>
                      </div>
                      {rep.note && (
                        <p className="mt-1 text-slate-700 leading-snug">
                          “{rep.note}”
                        </p>
                      )}
                    </li>
                  ))}
                </ul>
              )}
            </div>
          </>
        )}
      </div>
    </aside>
  );
}
