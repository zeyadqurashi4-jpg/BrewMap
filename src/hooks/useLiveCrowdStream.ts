import { useCallback, useEffect, useState } from 'react';
import type { NoiseLabel, PlaceLiveTelemetry } from '../types/coffee.ts';

export interface SubmitLiveReportPayload {
  placeId: string;
  busyness: number;
  noiseDb: number;
  noiseLabel: NoiseLabel;
  availableSeats: number;
  wifiMbps?: number;
  isCheckIn: boolean;
  reporterName?: string;
  note?: string;
}

export interface SubmitSpeedTestPayload {
  placeId: string;
  downloadMbps: number;
  uploadMbps: number;
  pingMs: number;
  jitterMs: number;
  testedBy?: string;
  source: 'local-probe' | 'simulated';
}

export function useLiveCrowdStream() {
  const [telemetryByPlaceId, setTelemetryByPlaceId] = useState<
    Record<string, PlaceLiveTelemetry>
  >({});
  const [submitting, setSubmitting] = useState(false);
  const [loggingSpeedTest, setLoggingSpeedTest] = useState(false);

  useEffect(() => {
    let active = true;

    fetch('/api/live-status')
      .then((res) => (res.ok ? res.json() : null))
      .then((data: { places?: Record<string, PlaceLiveTelemetry> } | null) => {
        if (!active || !data?.places) return;
        setTelemetryByPlaceId(data.places);
      })
      .catch((err) => {
        console.error('Failed to load initial crowd status:', err);
      });

    const source = new EventSource('/api/live-stream');

    source.addEventListener('snapshot', (event) => {
      try {
        const parsed = JSON.parse((event as MessageEvent).data) as {
          places?: Record<string, PlaceLiveTelemetry>;
        };
        if (active && parsed.places) {
          setTelemetryByPlaceId(parsed.places);
        }
      } catch {
        // Ignore malformed SSE payload
      }
    });

    source.addEventListener('crowd-update', (event) => {
      try {
        const updated = JSON.parse(
          (event as MessageEvent).data
        ) as PlaceLiveTelemetry;
        if (active && updated.placeId) {
          setTelemetryByPlaceId((prev) => ({
            ...prev,
            [updated.placeId]: updated,
          }));
        }
      } catch {
        // Ignore malformed SSE payload
      }
    });

    return () => {
      active = false;
      source.close();
    };
  }, []);

  const submitLiveReport = useCallback(
    async (payload: SubmitLiveReportPayload): Promise<PlaceLiveTelemetry> => {
      setSubmitting(true);
      try {
        const response = await fetch('/api/reports', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(payload),
        });
        if (!response.ok) {
          throw new Error('Failed to submit live report');
        }
        const data = (await response.json()) as { telemetry: PlaceLiveTelemetry };
        setTelemetryByPlaceId((prev) => ({
          ...prev,
          [data.telemetry.placeId]: data.telemetry,
        }));
        return data.telemetry;
      } finally {
        setSubmitting(false);
      }
    },
    []
  );

  const submitSpeedTest = useCallback(
    async (payload: SubmitSpeedTestPayload): Promise<PlaceLiveTelemetry> => {
      setLoggingSpeedTest(true);
      try {
        const response = await fetch('/api/speedtests', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(payload),
        });
        if (!response.ok) {
          throw new Error('Failed to log speed test');
        }
        const data = (await response.json()) as { telemetry: PlaceLiveTelemetry };
        setTelemetryByPlaceId((prev) => ({
          ...prev,
          [data.telemetry.placeId]: data.telemetry,
        }));
        return data.telemetry;
      } finally {
        setLoggingSpeedTest(false);
      }
    },
    []
  );

  return {
    telemetryByPlaceId,
    submitLiveReport,
    submitting,
    submitSpeedTest,
    loggingSpeedTest,
  };
}
