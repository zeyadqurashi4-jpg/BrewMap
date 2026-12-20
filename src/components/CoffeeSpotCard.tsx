import { useState } from 'react';
import {
  Bookmark,
  Coffee,
  Footprints,
  Plug,
  Scale,
  Star,
  Users,
  Volume2,
  Wifi,
} from 'lucide-react';
import type { CoffeeSpot, SavedSpotMeta } from '../types/coffee.ts';
import {
  CATEGORY_META,
  crowdStatusDescriptor,
} from '../utils/spotEnrichment.ts';

interface CoffeeSpotCardProps {
  spot: CoffeeSpot;
  isSelected: boolean;
  isSaved: boolean;
  isComparing: boolean;
  compareDisabled: boolean;
  savedMeta?: SavedSpotMeta;
  matchRank?: number | null;
  matchScore?: number | null;
  onSelect: () => void;
  onHover: (hovering: boolean) => void;
  onPreviewWalk: () => void;
  onToggleSave: () => void;
  onToggleCompare: () => void;
}

export function CoffeeSpotCard({
  spot,
  isSelected,
  isSaved,
  isComparing,
  compareDisabled,
  savedMeta,
  matchRank = null,
  matchScore = null,
  onSelect,
  onHover,
  onPreviewWalk,
  onToggleSave,
  onToggleCompare,
}: CoffeeSpotCardProps) {
  const [imgFailed, setImgFailed] = useState(false);
  const primaryPhoto = spot.photos[0] ?? null;
  const status = crowdStatusDescriptor(spot.liveBusyness);
  const categoryMeta = CATEGORY_META[spot.category];

  const barColorClass =
    status.tone === 'emerald'
      ? 'bg-emerald-600'
      : status.tone === 'amber'
        ? 'bg-amber-600'
        : 'bg-red-600';

  const statusTextClass =
    status.tone === 'emerald'
      ? 'text-emerald-700'
      : status.tone === 'amber'
        ? 'text-amber-700'
        : 'text-red-700';

  return (
    <article
      onMouseEnter={() => onHover(true)}
      onMouseLeave={() => onHover(false)}
      className={`group rounded-xl border bg-white transition-colors duration-150 overflow-hidden ${
        isSelected
          ? 'border-amber-600 ring-1 ring-amber-600/30'
          : 'border-slate-200 hover:border-slate-300'
      }`}
    >
      <div className="p-3.5">
        <div className="flex gap-3.5">
          {/* Photo Thumbnail with Zero-Broken-Image Fallback + Attribution */}
          <button
            type="button"
            onClick={onSelect}
            className="relative w-24 h-24 rounded-lg overflow-hidden shrink-0 bg-slate-100 text-left focus-visible:outline-2 focus-visible:outline-amber-700"
            aria-label={`Open details for ${spot.displayName}`}
          >
            {primaryPhoto && !imgFailed ? (
              <>
                <img
                  src={primaryPhoto.uri}
                  alt={`${spot.displayName} interior`}
                  referrerPolicy="no-referrer"
                  onError={() => setImgFailed(true)}
                  className="w-full h-full object-cover transition-transform duration-200 group-hover:scale-105"
                />
                <div className="absolute inset-x-0 bottom-0 h-8 bg-gradient-to-t from-black/75 to-transparent pointer-events-none" />
                {primaryPhoto.authorName && (
                  <span className="absolute bottom-1 left-1.5 right-1.5 truncate text-[9px] text-white/90">
                    {primaryPhoto.authorName}
                  </span>
                )}
              </>
            ) : (
              <div className="w-full h-full flex flex-col items-center justify-center bg-gradient-to-br from-slate-100 to-slate-200 text-slate-500 p-2">
                <Coffee className="w-6 h-6 mb-1 text-slate-600" />
                <span className="text-[10px] font-medium text-center leading-tight text-slate-600 line-clamp-2">
                  {categoryMeta.shortLabel}
                </span>
              </div>
            )}
          </button>

          {/* Primary Info */}
          <div className="flex-1 min-w-0">
            <div className="flex items-start justify-between gap-2">
              <button
                type="button"
                onClick={onSelect}
                className="text-left min-w-0 focus-visible:outline-2 focus-visible:outline-amber-700"
              >
                {matchRank !== null && (
                  <div className="text-[11px] font-mono font-semibold text-amber-700 mb-0.5 tabular-nums">
                    Match #{matchRank} · {matchScore}% fit
                  </div>
                )}
                <h3 className="font-display text-sm font-semibold text-slate-900 truncate leading-snug">
                  {spot.displayName}
                </h3>
              </button>

              <div className="flex items-center gap-1.5 shrink-0">
                {spot.rating !== null && (
                  <span className="inline-flex items-center gap-0.5 text-xs font-mono font-semibold text-slate-800 tabular-nums">
                    <Star className="w-3.5 h-3.5 fill-amber-500 text-amber-500" />
                    {spot.rating.toFixed(1)}
                  </span>
                )}
                <button
                  type="button"
                  onClick={onToggleSave}
                  aria-label={isSaved ? 'Remove from saved spots' : 'Save spot'}
                  className={`p-1 rounded-md transition-colors ${
                    isSaved
                      ? 'text-amber-700 bg-amber-50'
                      : 'text-slate-400 hover:text-slate-700 hover:bg-slate-100'
                  }`}
                >
                  <Bookmark
                    className={`w-4 h-4 ${isSaved ? 'fill-amber-700' : ''}`}
                  />
                </button>
              </div>
            </div>

            <p className="text-xs text-slate-500 truncate mt-0.5">
              {spot.formattedAddress}
            </p>

            {/* Unboxed Metadata Row (Zero-Pill Discipline) */}
            <div className="mt-2 flex items-center flex-wrap gap-x-2 gap-y-1 text-xs text-slate-600">
              <span className="font-medium text-slate-800">
                {categoryMeta.label}
              </span>
              <span aria-hidden="true">·</span>
              <span className="inline-flex items-center gap-1 font-mono tabular-nums">
                <Wifi className="w-3 h-3 text-slate-400" />
                {spot.wifiMbps} Mbps
              </span>
              <span aria-hidden="true">·</span>
              <span className="inline-flex items-center gap-1 font-mono tabular-nums">
                <Volume2 className="w-3 h-3 text-slate-400" />
                {spot.liveNoiseDb} dB
              </span>
              <span aria-hidden="true">·</span>
              <span className="inline-flex items-center gap-1">
                <Plug className="w-3 h-3 text-slate-400" />
                {spot.outletAvailability}
              </span>
            </div>

            <div className="mt-1 text-[11px] text-slate-500 flex items-center gap-1.5 flex-wrap">
              <span>{spot.roastProfile}</span>
              {spot.allowsDogs && (
                <>
                  <span aria-hidden="true">·</span>
                  <span>Dog-friendly</span>
                </>
              )}
              {spot.hasOutdoorSeating && (
                <>
                  <span aria-hidden="true">·</span>
                  <span>Patio</span>
                </>
              )}
            </div>
          </div>
        </div>

        {/* Real-Time Crowd Meter Strip */}
        <div className="mt-3 pt-2.5 border-t border-slate-100">
          <div className="flex items-center justify-between text-xs mb-1.5 gap-2">
            <span className="truncate">
              <span className={`font-medium ${statusTextClass}`}>
                {status.label}
              </span>
              <span className="text-slate-400"> · </span>
              <span className="text-[11px] text-slate-500">
                {spot.hasUserCrowdReports ? 'User-verified' : 'Estimated'}
              </span>
            </span>
            <span className="font-mono text-[11px] text-slate-600 tabular-nums shrink-0">
              {spot.liveBusyness}% · {spot.liveAvailableSeats} seats ·{' '}
              {spot.liveCheckIns} in
            </span>
          </div>
          <div className="h-1.5 w-full rounded-full bg-slate-100 overflow-hidden">
            <div
              className={`h-full rounded-full transition-all duration-300 ${barColorClass}`}
              style={{ width: `${spot.liveBusyness}%` }}
            />
          </div>
        </div>

        {/* Saved Personal Tags & Note Snippet */}
        {savedMeta &&
          (savedMeta.tags.length > 0 || savedMeta.note.trim().length > 0) && (
            <div className="mt-2.5 pt-2 border-t border-slate-100 text-[11px] text-slate-600 space-y-0.5">
              {savedMeta.tags.length > 0 && (
                <div className="font-medium text-amber-800 truncate">
                  {savedMeta.tags.join(' · ')}
                </div>
              )}
              {savedMeta.note.trim() && (
                <p className="text-slate-600 line-clamp-1">
                  {savedMeta.note}
                </p>
              )}
            </div>
          )}

        {/* Card Action Footer */}
        <div className="mt-3 flex items-center justify-between gap-2">
          <button
            type="button"
            onClick={onSelect}
            className="flex-1 py-1.5 px-2.5 rounded-lg border border-slate-200 hover:border-slate-300 hover:bg-slate-50 text-xs font-medium text-slate-800 transition-colors flex items-center justify-center gap-1.5 whitespace-nowrap"
          >
            <Users className="w-3.5 h-3.5 text-slate-500" />
            Details
          </button>
          <button
            type="button"
            onClick={onToggleCompare}
            disabled={compareDisabled && !isComparing}
            title={
              compareDisabled && !isComparing
                ? 'Compare up to 3 spots at a time'
                : isComparing
                  ? 'Remove from comparison'
                  : 'Add to side-by-side comparison'
            }
            className={`py-1.5 px-2.5 rounded-lg border text-xs font-medium transition-colors flex items-center justify-center gap-1 whitespace-nowrap disabled:opacity-45 disabled:cursor-not-allowed ${
              isComparing
                ? 'border-amber-700 bg-amber-50 text-amber-900'
                : 'border-slate-200 hover:border-slate-300 hover:bg-slate-50 text-slate-700'
            }`}
          >
            <Scale className="w-3.5 h-3.5" />
            {isComparing ? 'Added' : 'Compare'}
          </button>
          <button
            type="button"
            onClick={onPreviewWalk}
            className="py-1.5 px-2.5 rounded-lg bg-amber-700 hover:bg-amber-800 text-xs font-medium text-white transition-colors flex items-center justify-center gap-1.5 whitespace-nowrap"
          >
            <Footprints className="w-3.5 h-3.5" />
            Route
          </button>
        </div>
      </div>
    </article>
  );
}
