import { useMemo, useState } from 'react';
import {
  Check,
  Coffee,
  Footprints,
  RotateCcw,
  Sparkles,
  Volume2,
  Wifi,
  X,
} from 'lucide-react';
import type {
  CoffeeSpot,
  MatchedSpotResult,
  QuizPreferences,
  RoastProfile,
} from '../types/coffee.ts';
import { scoreSpotsForQuiz } from '../utils/spotEnrichment.ts';

interface SmartMatcherModalProps {
  spots: CoffeeSpot[];
  onClose: () => void;
  onApplyMatches: (results: MatchedSpotResult[]) => void;
  onSelectMatchedSpot: (spot: CoffeeSpot, previewWalk: boolean) => void;
  activeMatches: MatchedSpotResult[] | null;
}

const DEFAULT_PREFS: QuizPreferences = {
  noisePreference: 'quiet',
  outletNeed: 'essential',
  wifiNeed: 'fast',
  petFriendly: 'nice',
  roastType: 'any',
  seatingType: 'any',
};

export function SmartMatcherModal({
  spots,
  onClose,
  onApplyMatches,
  onSelectMatchedSpot,
  activeMatches,
}: SmartMatcherModalProps) {
  const [prefs, setPrefs] = useState<QuizPreferences>(DEFAULT_PREFS);
  const [showResults, setShowResults] = useState(
    Boolean(activeMatches && activeMatches.length > 0)
  );

  const previewMatches = useMemo(
    () => scoreSpotsForQuiz(spots, prefs),
    [spots, prefs]
  );

  const handleFindMatches = () => {
    onApplyMatches(previewMatches);
    setShowResults(true);
  };

  const handleReset = () => {
    setPrefs(DEFAULT_PREFS);
    setShowResults(false);
    onApplyMatches([]);
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/45 backdrop-blur-xs p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="smart-matcher-title"
    >
      <div className="w-full max-w-2xl max-h-[90vh] flex flex-col rounded-2xl bg-white border border-slate-200 shadow-2xl overflow-hidden">
        {/* Modal Header */}
        <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between gap-4 shrink-0">
          <div>
            <h2
              id="smart-matcher-title"
              className="font-display text-lg font-bold text-slate-900"
            >
              Smart Coffee Matcher
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Answer your remote-work preferences to rank the top 3 matching
              neighborhood spots on the map.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close matcher quiz"
            className="p-2 rounded-lg border border-slate-200 text-slate-500 hover:text-slate-900 hover:bg-slate-50 transition-colors"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto clean-scroll p-6 space-y-5">
          {!showResults ? (
            <>
              {/* 1. Noise & Work Mode */}
              <div>
                <div className="text-xs font-semibold text-slate-900 mb-2">
                  1. Acoustics & Work Mode
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                  {(
                    [
                      {
                        id: 'quiet',
                        title: 'Deep Focus',
                        desc: 'Quiet room under 50 dB',
                      },
                      {
                        id: 'moderate',
                        title: 'Ambient Hum',
                        desc: 'Light cafe buzz is fine',
                      },
                      {
                        id: 'calls',
                        title: 'Client Calls',
                        desc: 'Video meetings welcome',
                      },
                    ] as const
                  ).map((opt) => (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() =>
                        setPrefs((p) => ({ ...p, noisePreference: opt.id }))
                      }
                      className={`p-3 rounded-xl border text-left transition-colors ${
                        prefs.noisePreference === opt.id
                          ? 'border-amber-700 bg-amber-50/60 text-slate-900'
                          : 'border-slate-200 hover:border-slate-300 text-slate-700'
                      }`}
                    >
                      <div className="text-xs font-semibold">{opt.title}</div>
                      <div className="text-[11px] text-slate-500 mt-0.5">
                        {opt.desc}
                      </div>
                    </button>
                  ))}
                </div>
              </div>

              {/* 2. Power Outlets & Wi-Fi */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <div className="text-xs font-semibold text-slate-900 mb-2">
                    2. Power Outlet Availability
                  </div>
                  <div className="grid grid-cols-3 gap-1.5 p-1 bg-slate-100 rounded-lg">
                    {(
                      [
                        { id: 'essential', label: 'Essential' },
                        { id: 'nice', label: 'Helpful' },
                        { id: 'none', label: 'Charged' },
                      ] as const
                    ).map((opt) => (
                      <button
                        key={opt.id}
                        type="button"
                        onClick={() =>
                          setPrefs((p) => ({ ...p, outletNeed: opt.id }))
                        }
                        className={`py-2 px-2 rounded-md text-xs font-medium transition-colors whitespace-nowrap ${
                          prefs.outletNeed === opt.id
                            ? 'bg-white text-slate-900 shadow-sm'
                            : 'text-slate-600 hover:text-slate-900'
                        }`}
                      >
                        {opt.label}
                      </button>
                    ))}
                  </div>
                </div>

                <div>
                  <div className="text-xs font-semibold text-slate-900 mb-2">
                    3. Wi-Fi Speed Target
                  </div>
                  <div className="grid grid-cols-2 gap-1.5 p-1 bg-slate-100 rounded-lg">
                    {(
                      [
                        { id: 'fast', label: '100+ Mbps Fiber' },
                        { id: 'standard', label: 'Standard Speed' },
                      ] as const
                    ).map((opt) => (
                      <button
                        key={opt.id}
                        type="button"
                        onClick={() =>
                          setPrefs((p) => ({ ...p, wifiNeed: opt.id }))
                        }
                        className={`py-2 px-2 rounded-md text-xs font-medium transition-colors whitespace-nowrap ${
                          prefs.wifiNeed === opt.id
                            ? 'bg-white text-slate-900 shadow-sm'
                            : 'text-slate-600 hover:text-slate-900'
                        }`}
                      >
                        {opt.label}
                      </button>
                    ))}
                  </div>
                </div>
              </div>

              {/* 4. Pet Friendliness & Seating */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <div className="text-xs font-semibold text-slate-900 mb-2">
                    4. Pet Friendliness
                  </div>
                  <div className="grid grid-cols-3 gap-1.5 p-1 bg-slate-100 rounded-lg">
                    {(
                      [
                        { id: 'required', label: 'Dog Friendly' },
                        { id: 'nice', label: 'Bonus' },
                        { id: 'none', label: 'Any' },
                      ] as const
                    ).map((opt) => (
                      <button
                        key={opt.id}
                        type="button"
                        onClick={() =>
                          setPrefs((p) => ({ ...p, petFriendly: opt.id }))
                        }
                        className={`py-2 px-2 rounded-md text-xs font-medium transition-colors whitespace-nowrap ${
                          prefs.petFriendly === opt.id
                            ? 'bg-white text-slate-900 shadow-sm'
                            : 'text-slate-600 hover:text-slate-900'
                        }`}
                      >
                        {opt.label}
                      </button>
                    ))}
                  </div>
                </div>

                <div>
                  <div className="text-xs font-semibold text-slate-900 mb-2">
                    5. Seating Environment
                  </div>
                  <div className="grid grid-cols-3 gap-1.5 p-1 bg-slate-100 rounded-lg">
                    {(
                      [
                        { id: 'indoor', label: 'Indoor Desk' },
                        { id: 'outdoor', label: 'Patio' },
                        { id: 'any', label: 'Either' },
                      ] as const
                    ).map((opt) => (
                      <button
                        key={opt.id}
                        type="button"
                        onClick={() =>
                          setPrefs((p) => ({ ...p, seatingType: opt.id }))
                        }
                        className={`py-2 px-2 rounded-md text-xs font-medium transition-colors whitespace-nowrap ${
                          prefs.seatingType === opt.id
                            ? 'bg-white text-slate-900 shadow-sm'
                            : 'text-slate-600 hover:text-slate-900'
                        }`}
                      >
                        {opt.label}
                      </button>
                    ))}
                  </div>
                </div>
              </div>

              {/* 6. Coffee Roast Type */}
              <div>
                <div className="text-xs font-semibold text-slate-900 mb-2">
                  6. Coffee Roast Profile
                </div>
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                  {(
                    [
                      'any',
                      'Light Single-Origin',
                      'Balanced Medium',
                      'Dark Espresso',
                    ] as Array<RoastProfile | 'any'>
                  ).map((roast) => (
                    <button
                      key={roast}
                      type="button"
                      onClick={() => setPrefs((p) => ({ ...p, roastType: roast }))}
                      className={`py-2 px-3 rounded-lg border text-xs font-medium transition-colors whitespace-nowrap ${
                        prefs.roastType === roast
                          ? 'border-amber-700 bg-amber-50/70 text-slate-900'
                          : 'border-slate-200 hover:border-slate-300 text-slate-700'
                      }`}
                    >
                      {roast === 'any' ? 'Any Roast' : roast}
                    </button>
                  ))}
                </div>
              </div>
            </>
          ) : (
            <div className="space-y-3.5">
              <div className="flex items-center justify-between">
                <div className="text-xs font-semibold text-slate-900">
                  Top 3 Neighborhood Recommendations
                </div>
                <button
                  type="button"
                  onClick={() => setShowResults(false)}
                  className="text-xs font-medium text-amber-700 hover:underline"
                >
                  Adjust Preferences
                </button>
              </div>

              {previewMatches.length === 0 ? (
                <div className="p-6 rounded-xl border border-slate-200 text-center text-xs text-slate-600">
                  No coffee shops loaded in this area yet. Pan to a neighborhood
                  and search first.
                </div>
              ) : (
                <div className="space-y-3">
                  {previewMatches.map((match, idx) => (
                    <div
                      key={match.spot.id}
                      className="p-4 rounded-xl border border-slate-200 bg-slate-50/60 flex flex-col sm:flex-row sm:items-center justify-between gap-4"
                    >
                      <div className="min-w-0">
                        <div className="flex items-center gap-2 text-xs">
                          <span className="font-mono font-bold text-amber-700 tabular-nums">
                            #{idx + 1} · {match.score}% match
                          </span>
                          <span aria-hidden="true">·</span>
                          <span className="font-mono text-slate-600 tabular-nums">
                            {match.spot.liveBusyness}% busy ·{' '}
                            {match.spot.liveAvailableSeats} seats
                          </span>
                        </div>
                        <h3 className="font-display text-base font-bold text-slate-900 mt-0.5 truncate">
                          {match.spot.displayName}
                        </h3>
                        <p className="text-xs text-slate-500 truncate">
                          {match.spot.formattedAddress}
                        </p>

                        <div className="mt-2 flex items-center flex-wrap gap-x-3 gap-y-1 text-xs text-slate-700">
                          {match.reasons.map((reason) => (
                            <span
                              key={reason}
                              className="inline-flex items-center gap-1"
                            >
                              <Check className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
                              {reason}
                            </span>
                          ))}
                        </div>

                        <div className="mt-2 flex items-center gap-3 text-[11px] font-mono text-slate-500 tabular-nums">
                          <span className="inline-flex items-center gap-1">
                            <Wifi className="w-3 h-3" />
                            {match.spot.wifiMbps} Mbps
                          </span>
                          <span className="inline-flex items-center gap-1">
                            <Volume2 className="w-3 h-3" />
                            {match.spot.liveNoiseDb} dB
                          </span>
                          <span className="inline-flex items-center gap-1">
                            <Coffee className="w-3 h-3" />
                            {match.spot.roastProfile}
                          </span>
                        </div>
                      </div>

                      <div className="flex sm:flex-col gap-2 shrink-0">
                        <button
                          type="button"
                          onClick={() => {
                            onSelectMatchedSpot(match.spot, true);
                            onClose();
                          }}
                          className="px-3.5 py-2 rounded-lg bg-amber-700 hover:bg-amber-800 text-white text-xs font-semibold transition-colors inline-flex items-center justify-center gap-1.5 whitespace-nowrap"
                        >
                          <Footprints className="w-3.5 h-3.5" />
                          Preview Walk
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            onSelectMatchedSpot(match.spot, false);
                            onClose();
                          }}
                          className="px-3.5 py-2 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 text-slate-800 text-xs font-semibold transition-colors whitespace-nowrap"
                        >
                          View on Map
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="px-6 py-4 border-t border-slate-200 bg-slate-50 flex items-center justify-between gap-3 shrink-0">
          <button
            type="button"
            onClick={handleReset}
            className="px-3 py-2 rounded-lg text-xs font-medium text-slate-600 hover:text-slate-900 hover:bg-slate-200/60 transition-colors inline-flex items-center gap-1.5 whitespace-nowrap"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            Reset Quiz
          </button>

          {!showResults ? (
            <button
              type="button"
              onClick={handleFindMatches}
              disabled={spots.length === 0}
              className="px-5 py-2.5 rounded-lg bg-amber-700 hover:bg-amber-800 disabled:opacity-50 text-white text-xs font-semibold transition-colors inline-flex items-center gap-2 whitespace-nowrap"
            >
              <Sparkles className="w-4 h-4" />
              Show Top 3 Matches on Map
            </button>
          ) : (
            <button
              type="button"
              onClick={onClose}
              className="px-5 py-2.5 rounded-lg bg-slate-900 hover:bg-slate-800 text-white text-xs font-semibold transition-colors whitespace-nowrap"
            >
              Explore Matched Pins
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
