import { useMemo, useState } from 'react';
import {
  CartesianGrid,
  Line,
  LineChart,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import type { CoffeeSpot } from '../types/coffee.ts';
import {
  buildHourlyTrends,
  noiseLabelFromDb,
  type HourlyTrendPoint,
} from '../utils/spotEnrichment.ts';

interface HourlyTrendsChartProps {
  spot: CoffeeSpot;
}

interface CustomTooltipProps {
  active?: boolean;
  payload?: Array<{
    dataKey?: string;
    value?: number;
    payload?: HourlyTrendPoint;
  }>;
}

function formatHourFull(hour: number): string {
  if (hour === 12) return '12:00 PM';
  return hour > 12 ? `${hour - 12}:00 PM` : `${hour}:00 AM`;
}

function TrendTooltip({ active, payload }: CustomTooltipProps) {
  if (!active || !payload || payload.length === 0) return null;
  const point = payload[0]?.payload;
  if (!point) return null;

  return (
    <div className="rounded-lg border border-slate-200 bg-white px-3 py-2 shadow-md text-xs space-y-1">
      <div className="font-semibold text-slate-900 flex items-center justify-between gap-3">
        <span>{formatHourFull(point.hour)}</span>
        {point.isCurrentHour && (
          <span className="font-mono text-[10px] font-medium text-amber-700">
            Now
          </span>
        )}
      </div>
      <div className="flex items-center justify-between gap-4 font-mono tabular-nums text-[11px]">
        <span className="text-amber-700 font-medium">Busyness</span>
        <span className="text-slate-900 font-semibold">{point.busyness}%</span>
      </div>
      <div className="flex items-center justify-between gap-4 font-mono tabular-nums text-[11px]">
        <span className="text-teal-700 font-medium">Noise</span>
        <span className="text-slate-900 font-semibold">
          {point.noiseDb} dB · {noiseLabelFromDb(point.noiseDb)}
        </span>
      </div>
      {point.reportCount > 0 && (
        <div className="pt-1 border-t border-slate-100 text-[10px] text-slate-500 font-mono tabular-nums">
          Includes {point.reportCount} live report
          {point.reportCount === 1 ? '' : 's'}
        </div>
      )}
    </div>
  );
}

export function HourlyTrendsChart({ spot }: HourlyTrendsChartProps) {
  const [showBusyness, setShowBusyness] = useState(true);
  const [showNoise, setShowNoise] = useState(true);

  const data = useMemo(() => buildHourlyTrends(spot), [spot]);
  const currentPoint = data.find((d) => d.isCurrentHour) ?? null;

  const quietest = useMemo(() => {
    return [...data].sort(
      (a, b) => a.busyness + a.noiseDb - (b.busyness + b.noiseDb)
    )[0];
  }, [data]);

  return (
    <div className="pt-4 border-t border-slate-200 space-y-3">
      <div className="flex items-center justify-between gap-2">
        <div>
          <h3 className="text-xs font-semibold text-slate-900">
            Hourly Busyness & Noise
          </h3>
          {quietest && (
            <p className="text-[11px] text-slate-500 mt-0.5">
              Best focus window:{' '}
              <span className="font-mono font-medium text-slate-700 tabular-nums">
                {formatHourFull(quietest.hour)}
              </span>
            </p>
          )}
        </div>

        {/* Interactive Legend Toggles */}
        <div className="flex items-center gap-1 p-0.5 bg-slate-100 rounded-md shrink-0">
          <button
            type="button"
            onClick={() =>
              setShowBusyness((prev) => (prev && !showNoise ? prev : !prev))
            }
            className={`px-2 py-1 rounded text-[11px] font-medium transition-colors whitespace-nowrap ${
              showBusyness
                ? 'bg-white text-amber-800 shadow-xs'
                : 'text-slate-500 hover:text-slate-800'
            }`}
          >
            Busy %
          </button>
          <button
            type="button"
            onClick={() =>
              setShowNoise((prev) => (prev && !showBusyness ? prev : !prev))
            }
            className={`px-2 py-1 rounded text-[11px] font-medium transition-colors whitespace-nowrap ${
              showNoise
                ? 'bg-white text-teal-800 shadow-xs'
                : 'text-slate-500 hover:text-slate-800'
            }`}
          >
            Noise dB
          </button>
        </div>
      </div>

      <div className="rounded-xl border border-slate-200 bg-white pt-3 pr-2 pb-1 pl-1">
        <div className="h-44 w-full">
          <ResponsiveContainer width="100%" height="100%">
            <LineChart
              data={data}
              margin={{ top: 6, right: 6, left: -18, bottom: 2 }}
            >
              <CartesianGrid
                strokeDasharray="3 3"
                vertical={false}
                stroke="#e2e8f0"
              />
              <XAxis
                dataKey="label"
                tick={{ fontSize: 10, fill: '#64748b', fontFamily: 'JetBrains Mono, monospace' }}
                tickLine={false}
                axisLine={{ stroke: '#e2e8f0' }}
                interval={1}
              />
              <YAxis
                yAxisId="busyness"
                domain={[0, 100]}
                ticks={[0, 25, 50, 75, 100]}
                tickFormatter={(v: number) => `${v}%`}
                tick={{ fontSize: 10, fill: '#b45309', fontFamily: 'JetBrains Mono, monospace' }}
                tickLine={false}
                axisLine={false}
                hide={!showBusyness}
              />
              <YAxis
                yAxisId="noise"
                orientation="right"
                domain={[35, 80]}
                ticks={[40, 55, 70]}
                tickFormatter={(v: number) => `${v}`}
                tick={{ fontSize: 10, fill: '#0f766e', fontFamily: 'JetBrains Mono, monospace' }}
                tickLine={false}
                axisLine={false}
                width={32}
                hide={!showNoise}
              />
              <Tooltip content={<TrendTooltip />} />
              {currentPoint && (
                <ReferenceLine
                  x={currentPoint.label}
                  yAxisId={showBusyness ? 'busyness' : 'noise'}
                  stroke="#94a3b8"
                  strokeDasharray="4 3"
                  label={{
                    value: 'Now',
                    position: 'top',
                    fill: '#475569',
                    fontSize: 9,
                    fontFamily: 'JetBrains Mono, monospace',
                  }}
                />
              )}
              {showBusyness && (
                <Line
                  yAxisId="busyness"
                  type="monotone"
                  dataKey="busyness"
                  name="Busyness"
                  stroke="#b45309"
                  strokeWidth={2}
                  dot={false}
                  activeDot={{ r: 4, fill: '#b45309', stroke: '#ffffff', strokeWidth: 2 }}
                  isAnimationActive={false}
                />
              )}
              {showNoise && (
                <Line
                  yAxisId="noise"
                  type="monotone"
                  dataKey="noiseDb"
                  name="Noise (dB)"
                  stroke="#0f766e"
                  strokeWidth={2}
                  strokeDasharray="4 2"
                  dot={false}
                  activeDot={{ r: 4, fill: '#0f766e', stroke: '#ffffff', strokeWidth: 2 }}
                  isAnimationActive={false}
                />
              )}
            </LineChart>
          </ResponsiveContainer>
        </div>
      </div>

      <div className="flex items-center justify-between text-[11px] text-slate-500">
        <span>
          {spot.hasUserCrowdReports
            ? `Estimated curve · Blended with ${spot.recentReports.length} live ${spot.recentReports.length === 1 ? 'report' : 'reports'}`
            : 'Estimated baseline curve · No user reports yet'}
        </span>
        <span className="font-mono tabular-nums">7a – 8p</span>
      </div>
    </div>
  );
}
