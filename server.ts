import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import dotenv from 'dotenv';
import express from 'express';
import type { Request, Response } from 'express';

dotenv.config();

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const PORT = Number(process.env.PORT || 3000);
const DATA_DIR = path.resolve(__dirname, '.data');
const REPORTS_FILE = path.join(DATA_DIR, 'crowd-reports.json');

export type NoiseLabel = 'Quiet' | 'Moderate' | 'Buzzing';

export interface LiveReportRecord {
  id: string;
  placeId: string;
  busyness: number; // 0-100
  noiseDb: number; // 35-82 dB
  noiseLabel: NoiseLabel;
  availableSeats: number;
  wifiMbps?: number;
  isCheckIn: boolean;
  reporterName: string;
  note: string;
  createdAt: number;
}

export interface SpeedTestRecord {
  id: string;
  placeId: string;
  downloadMbps: number;
  uploadMbps: number;
  pingMs: number;
  jitterMs: number;
  testedBy: string;
  source: 'local-probe' | 'simulated';
  createdAt: number;
}

export interface PlaceLiveTelemetry {
  placeId: string;
  activeCheckIns: number;
  reports: LiveReportRecord[];
  speedTests?: SpeedTestRecord[];
  updatedAt: number;
}

function ensureDataDir(): void {
  if (!fs.existsSync(DATA_DIR)) {
    fs.mkdirSync(DATA_DIR, { recursive: true });
  }
}

function loadStore(): Record<string, PlaceLiveTelemetry> {
  try {
    ensureDataDir();
    if (!fs.existsSync(REPORTS_FILE)) {
      return {};
    }
    const raw = fs.readFileSync(REPORTS_FILE, 'utf-8');
    const parsed = JSON.parse(raw) as Record<string, PlaceLiveTelemetry>;
    return parsed && typeof parsed === 'object' ? parsed : {};
  } catch {
    return {};
  }
}

function saveStore(store: Record<string, PlaceLiveTelemetry>): void {
  try {
    ensureDataDir();
    fs.writeFileSync(REPORTS_FILE, JSON.stringify(store, null, 2), 'utf-8');
  } catch (err) {
    console.error('Failed to persist crowd reports:', err);
  }
}

const telemetryStore: Record<string, PlaceLiveTelemetry> = loadStore();
const sseClients = new Set<Response>();

function broadcastUpdate(payload: PlaceLiveTelemetry): void {
  const data = `event: crowd-update\ndata: ${JSON.stringify(payload)}\n\n`;
  for (const client of sseClients) {
    try {
      client.write(data);
    } catch {
      sseClients.delete(client);
    }
  }
}

function clampNumber(val: unknown, min: number, max: number, fallback: number): number {
  const num = Number(val);
  if (!Number.isFinite(num)) return fallback;
  return Math.max(min, Math.min(max, Math.round(num)));
}

function sanitizeNoiseLabel(val: unknown, noiseDb: number): NoiseLabel {
  if (val === 'Quiet' || val === 'Moderate' || val === 'Buzzing') {
    return val;
  }
  if (noiseDb <= 52) return 'Quiet';
  if (noiseDb <= 65) return 'Moderate';
  return 'Buzzing';
}

async function startServer(): Promise<void> {
  const app = express();
  app.use(express.json({ limit: '64kb' }));

  app.get('/api/health', (_req: Request, res: Response) => {
    res.json({ ok: true });
  });

  app.get('/api/live-status', (_req: Request, res: Response) => {
    res.json({ places: telemetryStore });
  });

  app.get('/api/live-stream', (req: Request, res: Response) => {
    res.setHeader('Content-Type', 'text/event-stream');
    res.setHeader('Cache-Control', 'no-cache');
    res.setHeader('Connection', 'keep-alive');
    res.flushHeaders?.();

    res.write(`event: snapshot\ndata: ${JSON.stringify({ places: telemetryStore })}\n\n`);
    sseClients.add(res);

    const heartbeat = setInterval(() => {
      try {
        res.write(': keep-alive\n\n');
      } catch {
        clearInterval(heartbeat);
        sseClients.delete(res);
      }
    }, 25000);

    req.on('close', () => {
      clearInterval(heartbeat);
      sseClients.delete(res);
    });
  });

  app.post('/api/reports', (req: Request, res: Response) => {
    const body = req.body as Record<string, unknown> | undefined;
    if (!body || typeof body.placeId !== 'string' || body.placeId.trim().length < 4) {
      res.status(400).json({ error: 'Valid placeId is required.' });
      return;
    }

    const placeId = body.placeId.trim().slice(0, 180);
    const busyness = clampNumber(body.busyness, 5, 100, 45);
    const noiseDb = clampNumber(body.noiseDb, 34, 85, 52);
    const noiseLabel = sanitizeNoiseLabel(body.noiseLabel, noiseDb);
    const availableSeats = clampNumber(body.availableSeats, 0, 80, 6);
    const wifiMbps =
      body.wifiMbps !== undefined && body.wifiMbps !== null && body.wifiMbps !== ''
        ? clampNumber(body.wifiMbps, 5, 1000, 80)
        : undefined;
    const isCheckIn = Boolean(body.isCheckIn);
    const reporterName =
      typeof body.reporterName === 'string' && body.reporterName.trim()
        ? body.reporterName.trim().slice(0, 32)
        : 'Remote Worker';
    const note =
      typeof body.note === 'string' ? body.note.trim().slice(0, 160) : '';

    const report: LiveReportRecord = {
      id: `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
      placeId,
      busyness,
      noiseDb,
      noiseLabel,
      availableSeats,
      ...(wifiMbps !== undefined ? { wifiMbps } : {}),
      isCheckIn,
      reporterName,
      note,
      createdAt: Date.now(),
    };

    const existing = telemetryStore[placeId] ?? {
      placeId,
      activeCheckIns: 0,
      reports: [],
      updatedAt: Date.now(),
    };

    const nextReports = [report, ...existing.reports].slice(0, 25);
    const nextTelemetry: PlaceLiveTelemetry = {
      placeId,
      activeCheckIns: existing.activeCheckIns + (isCheckIn ? 1 : 0),
      reports: nextReports,
      speedTests: existing.speedTests ?? [],
      updatedAt: Date.now(),
    };

    telemetryStore[placeId] = nextTelemetry;
    saveStore(telemetryStore);
    broadcastUpdate(nextTelemetry);

    res.status(201).json({ telemetry: nextTelemetry, report });
  });

  // Lightweight ping probe for measuring real local RTT latency
  app.get('/api/speedtest/ping', (_req: Request, res: Response) => {
    res.setHeader('Cache-Control', 'no-store');
    res.json({ t: Date.now() });
  });

  // Log a completed Wi-Fi speed test result and broadcast via SSE
  app.post('/api/speedtests', (req: Request, res: Response) => {
    const body = req.body as Record<string, unknown> | undefined;
    if (!body || typeof body.placeId !== 'string' || body.placeId.trim().length < 4) {
      res.status(400).json({ error: 'Valid placeId is required.' });
      return;
    }

    const placeId = body.placeId.trim().slice(0, 180);
    const downloadMbps = clampNumber(body.downloadMbps, 1, 2000, 50);
    const uploadMbps = clampNumber(body.uploadMbps, 1, 2000, 20);
    const pingMs = clampNumber(body.pingMs, 1, 999, 24);
    const jitterMs = clampNumber(body.jitterMs, 0, 500, 4);
    const source = body.source === 'local-probe' ? 'local-probe' : 'simulated';
    const testedBy =
      typeof body.testedBy === 'string' && body.testedBy.trim()
        ? body.testedBy.trim().slice(0, 32)
        : 'Remote Worker';

    const record: SpeedTestRecord = {
      id: `st-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
      placeId,
      downloadMbps,
      uploadMbps,
      pingMs,
      jitterMs,
      testedBy,
      source,
      createdAt: Date.now(),
    };

    const existing = telemetryStore[placeId] ?? {
      placeId,
      activeCheckIns: 0,
      reports: [],
      speedTests: [],
      updatedAt: Date.now(),
    };

    const nextSpeedTests = [record, ...(existing.speedTests ?? [])].slice(0, 20);
    const nextTelemetry: PlaceLiveTelemetry = {
      placeId,
      activeCheckIns: existing.activeCheckIns,
      reports: existing.reports,
      speedTests: nextSpeedTests,
      updatedAt: Date.now(),
    };

    telemetryStore[placeId] = nextTelemetry;
    saveStore(telemetryStore);
    broadcastUpdate(nextTelemetry);

    res.status(201).json({ telemetry: nextTelemetry, speedTest: record });
  });

  if (process.env.NODE_ENV !== 'production') {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.resolve(__dirname, 'dist');
    app.use(express.static(distPath));
    app.get('*', (_req: Request, res: Response) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`RoastDesk server listening on http://localhost:${PORT}`);
  });
}

void startServer();
