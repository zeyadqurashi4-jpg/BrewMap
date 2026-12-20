import {
  Bike,
  Car,
  Coffee,
  Footprints,
  Plug,
  Star,
  Volume2,
  Wifi,
  X,
} from 'lucide-react';
import type { CoffeeSpot, SavedSpotMeta, TravelMode } from '../types/coffee.ts';
import {
  CATEGORY_META,
  crowdStatusDescriptor,
} from '../utils/spotEnrichment.ts';

interface CompareSpotsModalProps {
  spots: CoffeeSpot[];
  savedMetaById: Record<string, SavedSpotMeta>;
  travelMode: TravelMode;
  onClose: () => void;
  onRemoveSpot: (spotId: string) => void;
  onOpenDetail: (spotId: string) => void;
  onPreviewRoute: (spot: CoffeeSpot, mode: TravelMode) => void;
}

export function CompareSpotsModal({
  spots,
  savedMetaById,
  travelMode,
  onClose,
  onRemoveSpot,
  onOpenDetail,
  onPreviewRoute,
}: CompareSpotsModalProps) {
  const RouteIcon =
    travelMode === 'BICYCLING'
      ? Bike
      : travelMode === 'DRIVING'
        ? Car
        : Footprints;

  const routeShortLabel =
    travelMode === 'BICYCLING'
      ? 'Bike'
      : travelMode === 'DRIVING'
        ? 'Drive'
        : 'Walk';

  const fastestWifi = Math.max(...spots.map((s) => s.wifiMbps));
  const quietestDb = Math.min(...spots.map((s) => s.liveNoiseDb));
  const leastBusy = Math.min(...spots.map((s) => s.liveBusyness));
  const mostOpenSeats = Math.max(...spots.map((s) => s.liveAvailableSeats));

  return (
    <div
      className="fixed inset-0 z-50 bg-slate-900/45 backdrop-blur-xs flex items-center justify-center p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="compare-modal-title"
      onClick={onClose}
    >
      <div
        className="w-full max-w-4xl max-h-[88vh] flex flex-col rounded-2xl border border-slate-200 bg-white shadow-2xl overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between gap-4 shrink-0">
          <div>
            <h2
              id="compare-modal-title"
              className="font-display text-lg font-bold text-slate-900"
            >
              Side-by-Side Comparison
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Comparing {spots.length} neighborhood{' '}
              {spots.length === 1 ? 'spot' : 'spots'} · Live reports and
              estimated baselines clearly labeled
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close comparison"
            className="p-2 rounded-lg border border-slate-200 text-slate-500 hover:text-slate-900 hover:bg-slate-50 transition-colors"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Comparison Grid */}
        <div className="flex-1 overflow-auto clean-scroll p-6">
          <div className="min-w-[600px]">
            <table className="w-full border-separate border-spacing-x-3 border-spacing-y-0">
              <thead>
                <tr>
                  <th className="w-36 align-bottom pb-4 text-left text-xs font-semibold text-slate-500 uppercase tracking-wide">
                    Metric
                  </th>
                  {spots.map((spot) => {
                    const photo = spot.photos[0] ?? null;
                    const meta = CATEGORY_META[spot.category];
                    return (
                      <th key={spot.id} className="align-top pb-4 text-left">
                        <div className="rounded-xl border border-slate-200 bg-slate-50/70 overflow-hidden">
                          <div className="relative h-28 w-full bg-slate-100">
                            {photo ? (
                              <>
                                <img
                                  src={photo.uri}
                                  alt={spot.displayName}
                                  referrerPolicy="no-referrer"
                                  className="w-full h-full object-cover"
                                />
                                <div className="absolute inset-x-0 bottom-0 h-10 bg-gradient-to-t from-black/75 to-transparent pointer-events-none" />
                                {photo.authorName && (
                                  <span className="absolute bottom-1.5 left-2 right-2 truncate text-[10px] text-white/90 font-normal">
                                    Photo by {photo.authorName}
                                  </span>
                                )}
                              </>
                            ) : (
                              <div className="w-full h-full flex flex-col items-center justify-center text-slate-500">
                                <Coffee className="w-6 h-6 mb-1" />
                                <span className="text-[10px] font-medium">
                                  {meta.shortLabel}
                                </span>
                              </div>
                            )}
                            <button
                              type="button"
                              onClick={() => onRemoveSpot(spot.id)}
                              aria-label={`Remove ${spot.displayName} from comparison`}
                              className="absolute top-2 right-2 p-1 rounded-md bg-white/90 hover:bg-white text-slate-600 hover:text-slate-900 shadow-xs transition-colors"
                            >
                              <X className="w-3.5 h-3.5" />
                            </button>
                          </div>
                          <div className="p-3">
                            <div className="text-[11px] font-medium text-slate-500">
                              {meta.label}
                            </div>
                            <div className="font-display text-sm font-bold text-slate-900 truncate mt-0.5">
                              {spot.displayName}
                            </div>
                            <div className="mt-1 flex items-center gap-1.5 text-xs text-slate-600 font-normal">
                              {spot.rating !== null ? (
                                <span className="inline-flex items-center gap-0.5 font-mono font-semibold text-slate-900 tabular-nums">
                                  <Star className="w-3 h-3 fill-amber-500 text-amber-500" />
                                  {spot.rating.toFixed(1)}
                                </span>
                              ) : (
                                <span className="text-slate-400">Unrated</span>
                              )}
                              {spot.userRatingCount !== null && (
                                <span className="font-mono text-[11px] text-slate-500 tabular-nums">
                                  ({spot.userRatingCount})
                                </span>
                              )}
                            </div>
                          </div>
                        </div>
                      </th>
                    );
                  })}
                </tr>
              </thead>

              <tbody className="text-xs">
                {/* Busyness */}
                <tr className="border-t border-slate-100">
                  <td className="py-3 border-t border-slate-100 font-medium text-slate-600">
                    Busyness
                  </td>
                  {spots.map((spot) => {
                    const status = crowdStatusDescriptor(spot.liveBusyness);
                    const isBest =
                      spots.length > 1 && spot.liveBusyness === leastBusy;
                    return (
                      <td
                        key={spot.id}
                        className="py-3 px-2 border-t border-slate-100"
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span
                            className={`font-mono font-semibold tabular-nums ${
                              isBest ? 'text-emerald-700' : 'text-slate-900'
                            }`}
                          >
                            {spot.liveBusyness}% · {status.label}
                          </span>
                        </div>
                        <div className="mt-1 h-1.5 w-full rounded-full bg-slate-100 overflow-hidden">
                          <div
                            className={`h-full rounded-full ${
                              status.tone === 'emerald'
                                ? 'bg-emerald-600'
                                : status.tone === 'amber'
                                  ? 'bg-amber-600'
                                  : 'bg-red-600'
                            }`}
                            style={{ width: `${spot.liveBusyness}%` }}
                          />
                        </div>
                        <div className="mt-1 text-[11px] text-slate-500">
                          {spot.hasUserCrowdReports
                            ? `User-verified · ${spot.recentReports.length} ${spot.recentReports.length === 1 ? 'report' : 'reports'}`
                            : 'Estimated baseline'}
                        </div>
                      </td>
                    );
                  })}
                </tr>

                {/* Open Seats */}
                <tr>
                  <td className="py-3 border-t border-slate-100 font-medium text-slate-600">
                    Open Seats
                  </td>
                  {spots.map((spot) => {
                    const isBest =
                      spots.length > 1 &&
                      spot.liveAvailableSeats === mostOpenSeats;
                    return (
                      <td
                        key={spot.id}
                        className="py-3 px-2 border-t border-slate-100 font-mono tabular-nums"
                      >
                        <span
                          className={`font-semibold ${
                            isBest ? 'text-emerald-700' : 'text-slate-900'
                          }`}
                        >
                          {spot.liveAvailableSeats}
                        </span>{' '}
                        <span className="text-slate-500">
                          / {spot.totalSeats} est. total
                        </span>
                      </td>
                    );
                  })}
                </tr>

                {/* Noise */}
                <tr>
                  <td className="py-3 border-t border-slate-100 font-medium text-slate-600">
                    <span className="inline-flex items-center gap-1.5">
                      <Volume2 className="w-3.5 h-3.5 text-slate-400" />
                      Noise Level
                    </span>
                  </td>
                  {spots.map((spot) => {
                    const isBest =
                      spots.length > 1 && spot.liveNoiseDb === quietestDb;
                    return (
                      <td
                        key={spot.id}
                        className="py-3 px-2 border-t border-slate-100"
                      >
                        <span
                          className={`font-mono font-semibold tabular-nums ${
                            isBest ? 'text-emerald-700' : 'text-slate-900'
                          }`}
                        >
                          {spot.liveNoiseDb} dB · {spot.liveNoiseLabel}
                        </span>
                      </td>
                    );
                  })}
                </tr>

                {/* Wi-Fi */}
                <tr>
                  <td className="py-3 border-t border-slate-100 font-medium text-slate-600">
                    <span className="inline-flex items-center gap-1.5">
                      <Wifi className="w-3.5 h-3.5 text-slate-400" />
                      Wi-Fi Speed
                    </span>
                  </td>
                  {spots.map((spot) => {
                    const isBest =
                      spots.length > 1 && spot.wifiMbps === fastestWifi;
                    return (
                      <td
                        key={spot.id}
                        className="py-3 px-2 border-t border-slate-100"
                      >
                        <div
                          className={`font-mono font-semibold tabular-nums ${
                            isBest ? 'text-emerald-700' : 'text-slate-900'
                          }`}
                        >
                          {spot.wifiMbps} Mbps
                        </div>
                        <div className="text-[11px] text-slate-500">
                          {spot.hasUserSpeedTests
                            ? 'User-verified speed test'
                            : 'Estimated baseline'}
                        </div>
                      </td>
                    );
                  })}
                </tr>

                {/* Power Outlets */}
                <tr>
                  <td className="py-3 border-t border-slate-100 font-medium text-slate-600">
                    <span className="inline-flex items-center gap-1.5">
                      <Plug className="w-3.5 h-3.5 text-slate-400" />
                      Power Outlets
                    </span>
                  </td>
                  {spots.map((spot) => (
                    <td
                      key={spot.id}
                      className="py-3 px-2 border-t border-slate-100"
                    >
                      <div className="font-semibold text-slate-900">
                        {spot.outletAvailability}
                      </div>
                      <div className="text-[11px] text-slate-500">Estimated</div>
                    </td>
                  ))}
                </tr>

                {/* Roast */}
                <tr>
                  <td className="py-3 border-t border-slate-100 font-medium text-slate-600">
                    <span className="inline-flex items-center gap-1.5">
                      <Coffee className="w-3.5 h-3.5 text-slate-400" />
                      Roast Profile
                    </span>
                  </td>
                  {spots.map((spot) => (
                    <td
                      key={spot.id}
                      className="py-3 px-2 border-t border-slate-100"
                    >
                      <div className="font-semibold text-slate-900">
                        {spot.roastProfile}
                      </div>
                      <div className="text-[11px] text-slate-500">Estimated</div>
                    </td>
                  ))}
                </tr>

                {/* Patio & Dogs */}
                <tr>
                  <td className="py-3 border-t border-slate-100 font-medium text-slate-600">
                    Patio & Pets
                  </td>
                  {spots.map((spot) => (
                    <td
                      key={spot.id}
                      className="py-3 px-2 border-t border-slate-100 text-slate-800"
                    >
                      {spot.hasOutdoorSeating ? 'Outdoor patio' : 'Indoor only'}
                      {' · '}
                      {spot.allowsDogs ? 'Dog-friendly' : 'No pets listed'}
                    </td>
                  ))}
                </tr>

                {/* Personal Notes & Tags */}
                <tr>
                  <td className="py-3 border-t border-slate-100 font-medium text-slate-600 align-top">
                    Your Notes
                  </td>
                  {spots.map((spot) => {
                    const meta = savedMetaById[spot.id];
                    const hasContent =
                      meta && (meta.tags.length > 0 || meta.note.trim().length > 0);
                    return (
                      <td
                        key={spot.id}
                        className="py-3 px-2 border-t border-slate-100 align-top"
                      >
                        {hasContent ? (
                          <div className="space-y-1">
                            {meta.tags.length > 0 && (
                              <div className="text-[11px] font-medium text-amber-800">
                                {meta.tags.join(' · ')}
                              </div>
                            )}
                            {meta.note.trim() && (
                              <p className="text-xs text-slate-700 leading-snug line-clamp-2">
                                {meta.note}
                              </p>
                            )}
                          </div>
                        ) : (
                          <span className="text-slate-400">No notes yet</span>
                        )}
                      </td>
                    );
                  })}
                </tr>

                {/* Actions */}
                <tr>
                  <td className="pt-4 border-t border-slate-200" />
                  {spots.map((spot) => (
                    <td
                      key={spot.id}
                      className="pt-4 px-2 border-t border-slate-200"
                    >
                      <div className="flex flex-col gap-2">
                        <button
                          type="button"
                          onClick={() => {
                            onPreviewRoute(spot, travelMode);
                            onClose();
                          }}
                          className="w-full py-2 px-3 rounded-lg bg-amber-700 hover:bg-amber-800 text-white text-xs font-semibold transition-colors inline-flex items-center justify-center gap-1.5 whitespace-nowrap"
                        >
                          <RouteIcon className="w-3.5 h-3.5" />
                          Preview {routeShortLabel} Route
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            onOpenDetail(spot.id);
                            onClose();
                          }}
                          className="w-full py-2 px-3 rounded-lg border border-slate-200 hover:bg-slate-50 text-slate-800 text-xs font-medium transition-colors whitespace-nowrap"
                        >
                          Open Details
                        </button>
                      </div>
                    </td>
                  ))}
                </tr>
              </tbody>
            </table>
          </div>
        </div>
      </div>
    </div>
  );
}
