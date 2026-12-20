import { useCallback, useEffect, useRef, useState } from 'react';
import {
  ArrowDown,
  ArrowUp,
  CheckCircle2,
  Gauge,
  RotateCcw,
  Save,
  Square,
  Wifi,
} from 'lucide-react';
import type { CoffeeSpot } from '../types/coffee.ts';
import type { SubmitSpeedTestPayload } from '../hooks/useLiveCrowdStream.ts';
import { formatRelativeTime } from '../utils/spotEnrichment.ts';

type TestPhase = 'idle' | 'ping' | 'download' | 'upload' | 'complete';

interface SpeedTestResult {
  downloadMbps: number;
  uploadMbps: number;
  pingMs: number;
  jitterMs: number;
  source: 'local-probe' | 'simulated';
}

interface WifiSpeedTestSectionProps {
  spot: CoffeeSpot;
  testerName: string;
  logging: boolean;
  onLogSpeedTest: (payload: SubmitSpeedTestPayload) => Promise<unknown>;
  onResultReady: (downloadMbps: number) => void;
}

function classifySpeed(downloadMbps: number, uploadMbps: number): {
  label: string;
  toneClass: string;
} {
  if (downloadMbps >= 100 && uploadMbps >= 25) {
    return { label: '4K video & large uploads', toneClass: 'text-emerald-700' };
  }
  if (downloadMbps >= 40 && uploadMbps >= 10) {
    return { label: 'HD video calls ready', toneClass: 'text-amber-700' };
  }
  return { label: 'Best for email & docs', toneClass: 'text-red-700' };
}

function phaseLabel(phase: TestPhase): string {
  switch (phase) {
    case 'ping':
      return 'Measuring latency...';
    case 'download':
      return 'Testing download...';
    case 'upload':
      return 'Testing upload...';
    case 'complete':
      return 'Test complete';
    default:
      return 'Ready to test';
  }
}

export function WifiSpeedTestSection({
  spot,
  testerName,
  logging,
  onLogSpeedTest,
  onResultReady,
}: WifiSpeedTestSectionProps) {
  const [phase, setPhase] = useState<TestPhase>('idle');
  const [progress, setProgress] = useState(0);
  const [liveDownload, setLiveDownload] = useState(0);
  const [liveUpload, setLiveUpload] = useState(0);
  const [livePing, setLivePing] = useState<number | null>(null);
  const [liveJitter, setLiveJitter] = useState<number | null>(null);
  const [source, setSource] = useState<'local-probe' | 'simulated'>('simulated');
  const [result, setResult] = useState<SpeedTestResult | null>(null);
  const [loggedId, setLoggedId] = useState(false);
  const [logError, setLogError] = useState<string | null>(null);

  const runTokenRef = useRef(0);
  const rafRef = useRef<number | null>(null);

  const cancelRun = useCallback(() => {
    runTokenRef.current += 1;
    if (rafRef.current !== null) {
      cancelAnimationFrame(rafRef.current);
      rafRef.current = null;
    }
    setPhase('idle');
    setProgress(0);
    setLiveDownload(0);
    setLiveUpload(0);
    setLivePing(null);
    setLiveJitter(null);
  }, []);

  // Reset state cleanly when switching coffee shops or unmounting
  useEffect(() => {
    cancelRun();
    setResult(null);
    setLoggedId(false);
    setLogError(null);
    return () => {
      runTokenRef.current += 1;
      if (rafRef.current !== null) {
        cancelAnimationFrame(rafRef.current);
        rafRef.current = null;
      }
    };
  }, [spot.id, cancelRun]);

  const animatePhase = useCallback(
    (
      token: number,
      durationMs: number,
      onTick: (t: number) => void
    ): Promise<boolean> => {
      return new Promise((resolve) => {
        const start = performance.now();
        const step = (now: number) => {
          if (runTokenRef.current !== token) {
            resolve(false);
            return;
          }
          const t = Math.min(1, (now - start) / durationMs);
          onTick(t);
          if (t < 1) {
            rafRef.current = requestAnimationFrame(step);
          } else {
            rafRef.current = null;
            resolve(true);
          }
        };
        rafRef.current = requestAnimationFrame(step);
      });
    },
    []
  );

  const measureLocalPing = useCallback(async (token: number) => {
    const samples: number[] = [];
    for (let i = 0; i < 3; i++) {
      if (runTokenRef.current !== token) return null;
      try {
        const t0 = performance.now();
        const res = await fetch(`/api/speedtest/ping?i=${i}&t=${Date.now()}`, {
          cache: 'no-store',
        });
        if (!res.ok) throw new Error('Ping failed');
        const elapsed = performance.now() - t0;
        samples.push(Math.max(4, Math.min(180, Math.round(elapsed))));
      } catch {
        return null;
      }
    }
    if (samples.length === 0) return null;
    const avg = Math.round(samples.reduce((a, b) => a + b, 0) / samples.length);
    const maxDiff = Math.max(...samples) - Math.min(...samples);
    return { pingMs: avg, jitterMs: Math.max(1, Math.round(maxDiff / 2)) };
  }, []);

  const handleStartTest = useCallback(async () => {
    const token = runTokenRef.current + 1;
    runTokenRef.current = token;
    if (rafRef.current !== null) {
      cancelAnimationFrame(rafRef.current);
      rafRef.current = null;
    }

    setResult(null);
    setLoggedId(false);
    setLogError(null);
    setLiveDownload(0);
    setLiveUpload(0);
    setLivePing(null);
    setLiveJitter(null);
    setPhase('ping');
    setProgress(8);

    // Phase 1: Real local ping probe against server (falls back to simulated latency)
    const probe = await measureLocalPing(token);
    if (runTokenRef.current !== token) return;

    const pingMs = probe?.pingMs ?? 16 + Math.floor(Math.random() * 28);
    const jitterMs = probe?.jitterMs ?? 2 + Math.floor(Math.random() * 8);
    const measuredSource: 'local-probe' | 'simulated' = probe
      ? 'local-probe'
      : 'simulated';

    setSource(measuredSource);
    setLivePing(pingMs);
    setLiveJitter(jitterMs);
    setProgress(22);

    // Calibrate realistic cafe throughput simulation around spot baseline + crowd load
    const crowdPenalty = Math.max(0.72, 1 - (spot.liveBusyness - 40) * 0.004);
    const jitterFactor = 0.86 + Math.random() * 0.28;
    const targetDown = Math.max(
      12,
      Math.round(spot.wifiMbps * crowdPenalty * jitterFactor)
    );
    const uploadRatio = 0.28 + Math.random() * 0.22;
    const targetUp = Math.max(5, Math.round(targetDown * uploadRatio));

    // Phase 2: Download throughput ramp-up simulation
    setPhase('download');
    const downOk = await animatePhase(token, 1750, (t) => {
      const eased = 1 - Math.pow(1 - t, 2.4);
      const wave =
        Math.sin(t * Math.PI * 6) * (targetDown * 0.045) * (1 - t * 0.65);
      setLiveDownload(Math.max(1, Math.round(targetDown * eased + wave)));
      setProgress(22 + Math.round(t * 43));
    });
    if (!downOk) return;
    setLiveDownload(targetDown);

    // Phase 3: Upload throughput ramp-up simulation
    setPhase('upload');
    const upOk = await animatePhase(token, 1450, (t) => {
      const eased = 1 - Math.pow(1 - t, 2.1);
      const wave =
        Math.cos(t * Math.PI * 5) * (targetUp * 0.05) * (1 - t * 0.7);
      setLiveUpload(Math.max(1, Math.round(targetUp * eased + wave)));
      setProgress(65 + Math.round(t * 35));
    });
    if (!upOk) return;

    setLiveUpload(targetUp);
    setProgress(100);
    setPhase('complete');

    const finalResult: SpeedTestResult = {
      downloadMbps: targetDown,
      uploadMbps: targetUp,
      pingMs,
      jitterMs,
      source: measuredSource,
    };
    setResult(finalResult);
    onResultReady(targetDown);
  }, [animatePhase, measureLocalPing, onResultReady, spot.liveBusyness, spot.wifiMbps]);

  const handleLogResult = async () => {
    if (!result || logging || loggedId) return;
    setLogError(null);
    try {
      await onLogSpeedTest({
        placeId: spot.id,
        downloadMbps: result.downloadMbps,
        uploadMbps: result.uploadMbps,
        pingMs: result.pingMs,
        jitterMs: result.jitterMs,
        testedBy: testerName.trim() || 'Remote Worker',
        source: result.source,
      });
      setLoggedId(true);
    } catch (err) {
      setLogError(
        err instanceof Error ? err.message : 'Unable to log speed test.'
      );
    }
  };

  const isRunning = phase === 'ping' || phase === 'download' || phase === 'upload';
  const latestLogged = spot.recentSpeedTests[0] ?? null;
  const displayedDown =
    phase === 'idle' ? (latestLogged?.downloadMbps ?? spot.wifiMbps) : liveDownload;
  const displayedUp =
    phase === 'idle' ? (latestLogged?.uploadMbps ?? null) : liveUpload;
  const displayedPing =
    phase === 'idle' ? (latestLogged?.pingMs ?? null) : livePing;
  const displayedJitter =
    phase === 'idle' ? (latestLogged?.jitterMs ?? null) : liveJitter;

  const verdict = result
    ? classifySpeed(result.downloadMbps, result.uploadMbps)
    : latestLogged
      ? classifySpeed(latestLogged.downloadMbps, latestLogged.uploadMbps)
      : null;

  return (
    <div className="pt-4 border-t border-slate-200 space-y-3">
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-1.5">
          <Wifi className="w-3.5 h-3.5 text-slate-600" />
          <h3 className="text-xs font-semibold text-slate-900">
            Local Wi-Fi Speed Test
          </h3>
        </div>
        <span className="text-[11px] font-mono text-slate-500 tabular-nums">
          {spot.recentSpeedTests.length > 0
            ? `${spot.recentSpeedTests.length} logged`
            : 'Simulated probe'}
        </span>
      </div>

      <div className="rounded-xl border border-slate-200 bg-slate-50 p-3.5 space-y-3">
        {/* Readout Metrics */}
        <div className="grid grid-cols-3 gap-2 text-center">
          <div>
            <div className="text-[11px] text-slate-500 inline-flex items-center gap-1">
              <ArrowDown className="w-3 h-3 text-emerald-700" />
              Down
            </div>
            <div className="font-mono text-sm font-bold text-slate-900 tabular-nums mt-0.5">
              {displayedDown}{' '}
              <span className="text-[10px] font-normal text-slate-500">Mbps</span>
            </div>
          </div>
          <div>
            <div className="text-[11px] text-slate-500 inline-flex items-center gap-1">
              <ArrowUp className="w-3 h-3 text-amber-700" />
              Up
            </div>
            <div className="font-mono text-sm font-bold text-slate-900 tabular-nums mt-0.5">
              {displayedUp !== null ? (
                <>
                  {displayedUp}{' '}
                  <span className="text-[10px] font-normal text-slate-500">Mbps</span>
                </>
              ) : (
                '—'
              )}
            </div>
          </div>
          <div>
            <div className="text-[11px] text-slate-500">Ping</div>
            <div className="font-mono text-sm font-bold text-slate-900 tabular-nums mt-0.5">
              {displayedPing !== null ? (
                <>
                  {displayedPing}{' '}
                  <span className="text-[10px] font-normal text-slate-500">ms</span>
                </>
              ) : (
                '—'
              )}
            </div>
          </div>
        </div>

        {/* Progress Bar */}
        <div>
          <div className="flex items-center justify-between text-[11px] mb-1">
            <span
              className={
                verdict && phase !== 'download' && phase !== 'upload' && phase !== 'ping'
                  ? `font-medium ${verdict.toneClass}`
                  : 'text-slate-600'
              }
            >
              {isRunning
                ? phaseLabel(phase)
                : phase === 'complete' && verdict
                  ? verdict.label
                  : latestLogged && verdict
                    ? verdict.label
                    : 'Run a test to measure speed here'}
            </span>
            <span className="font-mono text-slate-500 tabular-nums">
              {isRunning
                ? `${progress}%`
                : displayedJitter !== null
                  ? `±${displayedJitter} ms jitter`
                  : ''}
            </span>
          </div>
          <div className="h-1.5 w-full rounded-full bg-slate-200 overflow-hidden">
            <div
              className={`h-full rounded-full transition-all duration-150 ${
                phase === 'upload'
                  ? 'bg-amber-600'
                  : phase === 'complete'
                    ? 'bg-emerald-600'
                    : 'bg-slate-800'
              }`}
              style={{
                width: `${
                  phase === 'idle'
                    ? latestLogged
                      ? Math.min(100, Math.round((latestLogged.downloadMbps / 200) * 100))
                      : 0
                    : progress
                }%`,
              }}
            />
          </div>
        </div>

        {/* Controls */}
        <div className="flex items-center gap-2">
          {isRunning ? (
            <button
              type="button"
              onClick={cancelRun}
              className="flex-1 py-2 px-3 rounded-lg border border-slate-300 bg-white hover:bg-slate-100 text-slate-800 text-xs font-semibold transition-colors inline-flex items-center justify-center gap-1.5 whitespace-nowrap"
            >
              <Square className="w-3 h-3 fill-slate-700" />
              Stop Test
            </button>
          ) : (
            <button
              type="button"
              onClick={() => void handleStartTest()}
              className="flex-1 py-2 px-3 rounded-lg border border-slate-300 bg-white hover:bg-slate-100 text-slate-900 text-xs font-semibold transition-colors inline-flex items-center justify-center gap-1.5 whitespace-nowrap"
            >
              {phase === 'complete' ? (
                <>
                  <RotateCcw className="w-3.5 h-3.5 text-slate-600" />
                  Run Again
                </>
              ) : (
                <>
                  <Gauge className="w-3.5 h-3.5 text-amber-700" />
                  Run Speed Test
                </>
              )}
            </button>
          )}

          {result && (
            <button
              type="button"
              onClick={() => void handleLogResult()}
              disabled={logging || loggedId}
              className="flex-1 py-2 px-3 rounded-lg bg-amber-700 hover:bg-amber-800 disabled:bg-emerald-700 disabled:opacity-95 text-white text-xs font-semibold transition-colors inline-flex items-center justify-center gap-1.5 whitespace-nowrap"
            >
              {loggedId ? (
                <>
                  <CheckCircle2 className="w-3.5 h-3.5" />
                  Logged
                </>
              ) : logging ? (
                'Saving...'
              ) : (
                <>
                  <Save className="w-3.5 h-3.5" />
                  Log Speed
                </>
              )}
            </button>
          )}
        </div>

        {result && (
          <p className="text-[11px] text-slate-500">
            {source === 'local-probe'
              ? 'Ping measured against local server; throughput simulated from shop baseline.'
              : 'Simulated latency and throughput based on current crowd load.'}
          </p>
        )}

        {logError && (
          <p className="text-xs text-red-700 font-medium">{logError}</p>
        )}
      </div>

      {/* Logged Speed Test History */}
      {spot.recentSpeedTests.length > 0 && (
        <ul className="space-y-1.5">
          {spot.recentSpeedTests.slice(0, 4).map((entry) => (
            <li
              key={entry.id}
              className="px-2.5 py-2 rounded-lg border border-slate-200 bg-white flex items-center justify-between gap-2 text-[11px]"
            >
              <div className="min-w-0 truncate">
                <span className="font-mono font-semibold text-slate-900 tabular-nums">
                  {entry.downloadMbps} ↓ / {entry.uploadMbps} ↑ Mbps
                </span>
                <span className="text-slate-400 mx-1.5" aria-hidden="true">
                  ·
                </span>
                <span className="font-mono text-slate-600 tabular-nums">
                  {entry.pingMs} ms
                </span>
              </div>
              <span className="text-slate-500 shrink-0 truncate max-w-[115px] font-mono tabular-nums">
                {entry.testedBy} · {formatRelativeTime(entry.createdAt)}
              </span>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
