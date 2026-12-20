import type {
  CoffeeSpot,
  MatchedSpotResult,
  NoiseLabel,
  OutletAvailability,
  PlaceLiveTelemetry,
  PlacePhotoInfo,
  QuizPreferences,
  RoastProfile,
  WorkCategory,
} from '../types/coffee.ts';

export interface NeighborhoodPreset {
  id: string;
  label: string;
  city: string;
  center: { lat: number; lng: number };
}

export const NEIGHBORHOOD_PRESETS: NeighborhoodPreset[] = [
  {
    id: 'soho-nyc',
    label: 'SoHo & Nolita',
    city: 'New York, NY',
    center: { lat: 40.7233, lng: -73.9985 },
  },
  {
    id: 'mission-sf',
    label: 'Mission District',
    city: 'San Francisco, CA',
    center: { lat: 37.7599, lng: -122.4148 },
  },
  {
    id: 'williamsburg',
    label: 'Williamsburg',
    city: 'Brooklyn, NY',
    center: { lat: 40.7145, lng: -73.9565 },
  },
  {
    id: 'silver-lake',
    label: 'Silver Lake',
    city: 'Los Angeles, CA',
    center: { lat: 34.0869, lng: -118.2702 },
  },
];

export const CATEGORY_META: Record<
  WorkCategory,
  {
    label: string;
    shortLabel: string;
    pinBg: string;
    pinBorder: string;
    pinText: string;
    description: string;
  }
> = {
  'deep-focus': {
    label: 'Deep Focus',
    shortLabel: 'Focus',
    pinBg: '#0F172A',
    pinBorder: '#334155',
    pinText: '#FFFFFF',
    description: 'Low noise, abundant outlets, fast Wi-Fi for heads-down blocks',
  },
  'client-calls': {
    label: 'Calls & Meetings',
    shortLabel: 'Calls',
    pinBg: '#0F766E',
    pinBorder: '#115E59',
    pinText: '#FFFFFF',
    description: 'Conversational acoustics, reliable upload speeds, table space',
  },
  'creative-vibe': {
    label: 'Creative Espresso',
    shortLabel: 'Espresso',
    pinBg: '#B45309',
    pinBorder: '#92400E',
    pinText: '#FFFFFF',
    description: 'Specialty roasts, inspiring interiors, balanced ambient energy',
  },
  'patio-pets': {
    label: 'Patio & Pet Friendly',
    shortLabel: 'Patio',
    pinBg: '#15803D',
    pinBorder: '#166534',
    pinText: '#FFFFFF',
    description: 'Outdoor seating or dog-friendly tables for relaxed remote work',
  },
};

function hashString(input: string): number {
  let hash = 2166136261;
  for (let i = 0; i < input.length; i++) {
    hash ^= input.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  return hash >>> 0;
}

export function noiseLabelFromDb(db: number): NoiseLabel {
  if (db <= 52) return 'Quiet';
  if (db <= 64) return 'Moderate';
  return 'Buzzing';
}

export function crowdStatusDescriptor(busyness: number): {
  label: string;
  tone: 'emerald' | 'amber' | 'red';
} {
  if (busyness <= 45) {
    return { label: 'Quiet · Plenty of room', tone: 'emerald' };
  }
  if (busyness <= 74) {
    return { label: 'Steady · Moderate seats', tone: 'amber' };
  }
  return { label: 'Busy · Limited seats', tone: 'red' };
}

export function buildCoffeeSpotFromPlace(
  place: google.maps.places.Place,
  telemetry?: PlaceLiveTelemetry
): CoffeeSpot | null {
  if (!place.location || !place.id) return null;

  const lat =
    typeof place.location.lat === 'function'
      ? place.location.lat()
      : Number(place.location.lat);
  const lng =
    typeof place.location.lng === 'function'
      ? place.location.lng()
      : Number(place.location.lng);

  if (!Number.isFinite(lat) || !Number.isFinite(lng)) return null;

  const seed = hashString(place.id);
  const allowsDogs = Boolean(place.allowsDogs) || seed % 5 === 0;
  const hasOutdoorSeating = Boolean(place.hasOutdoorSeating) || seed % 3 === 0;
  const isGoodForGroups = Boolean(place.isGoodForGroups);

  let category: WorkCategory = 'creative-vibe';
  if (allowsDogs && hasOutdoorSeating) {
    category = 'patio-pets';
  } else if (seed % 4 === 0) {
    category = 'deep-focus';
  } else if (isGoodForGroups || seed % 4 === 1) {
    category = 'client-calls';
  } else if (hasOutdoorSeating && seed % 4 === 2) {
    category = 'patio-pets';
  }

  const wifiBase =
    category === 'deep-focus'
      ? 110 + (seed % 140)
      : category === 'client-calls'
        ? 95 + (seed % 115)
        : 65 + (seed % 95);

  const outletOptions: OutletAvailability[] = ['Abundant', 'Wall Tables', 'Limited'];
  const outletAvailability: OutletAvailability =
    category === 'deep-focus'
      ? seed % 3 === 0
        ? 'Wall Tables'
        : 'Abundant'
      : outletOptions[seed % 3];

  const roastOptions: RoastProfile[] = [
    'Light Single-Origin',
    'Balanced Medium',
    'Dark Espresso',
  ];
  const roastProfile: RoastProfile = roastOptions[(seed >>> 3) % 3];

  const totalSeats = 18 + (seed % 26);

  // Subtle hour-of-day baseline curve
  const hour = new Date().getHours();
  const peakFactor =
    hour >= 9 && hour <= 14 ? 14 : hour >= 15 && hour <= 17 ? 6 : -8;

  const baseBusynessRaw =
    category === 'deep-focus'
      ? 32 + (seed % 28) + peakFactor
      : category === 'client-calls'
        ? 44 + (seed % 30) + peakFactor
        : 38 + (seed % 34) + peakFactor;
  const baseBusyness = Math.max(15, Math.min(88, baseBusynessRaw));

  const baseNoiseDb =
    category === 'deep-focus'
      ? 42 + (seed % 10)
      : category === 'client-calls'
        ? 54 + (seed % 12)
        : 50 + (seed % 16);

  const baseActiveCheckIns = 1 + (seed % 5);

  const photos: PlacePhotoInfo[] = [];
  if (place.photos && place.photos.length > 0) {
    const slice = place.photos.slice(0, 4);
    for (const p of slice) {
      try {
        const uri = p.getURI({ maxWidth: 640 });
        const firstAttr = p.authorAttributions?.[0];
        photos.push({
          uri,
          authorName: firstAttr?.displayName ?? null,
          authorUri: firstAttr?.uri ?? null,
        });
      } catch {
        // Skip unreadable photo entry
      }
    }
  }

  let isOpenNow: boolean | null = null;
  if (place.businessStatus === 'OPERATIONAL') {
    isOpenNow = true;
  }

  const baseSpot: CoffeeSpot = {
    id: place.id,
    displayName: place.displayName || 'Neighborhood Cafe',
    formattedAddress: place.formattedAddress || 'Address unavailable',
    location: { lat, lng },
    rating: typeof place.rating === 'number' ? place.rating : null,
    userRatingCount:
      typeof place.userRatingCount === 'number' ? place.userRatingCount : null,
    isOpenNow,
    allowsDogs,
    hasOutdoorSeating,
    isGoodForGroups,
    editorialSummary: place.editorialSummary ?? null,
    googleMapsURI: place.googleMapsURI ?? null,
    photos,
    category,
    wifiMbps: wifiBase,
    outletAvailability,
    roastProfile,
    totalSeats,
    baseBusyness,
    baseNoiseDb,
    baseActiveCheckIns,
    liveBusyness: baseBusyness,
    liveNoiseDb: baseNoiseDb,
    liveNoiseLabel: noiseLabelFromDb(baseNoiseDb),
    liveAvailableSeats: Math.max(
      1,
      Math.round(totalSeats * (1 - baseBusyness / 100))
    ),
    liveCheckIns: baseActiveCheckIns,
    recentReports: [],
    recentSpeedTests: [],
    hasUserCrowdReports: false,
    hasUserSpeedTests: false,
    lastUpdatedAt: null,
  };

  return applyTelemetryToSpot(baseSpot, telemetry);
}

export function applyTelemetryToSpot(
  spot: CoffeeSpot,
  telemetry?: PlaceLiveTelemetry
): CoffeeSpot {
  const speedTests = telemetry?.speedTests ?? [];
  const hasReports = Boolean(telemetry && telemetry.reports.length > 0);
  const hasSpeedTests = speedTests.length > 0;

  if (!telemetry || (!hasReports && !hasSpeedTests)) {
    return {
      ...spot,
      liveBusyness: spot.baseBusyness,
      liveNoiseDb: spot.baseNoiseDb,
      liveNoiseLabel: noiseLabelFromDb(spot.baseNoiseDb),
      liveAvailableSeats: Math.max(
        1,
        Math.round(spot.totalSeats * (1 - spot.baseBusyness / 100))
      ),
      liveCheckIns: spot.baseActiveCheckIns,
      recentReports: [],
      recentSpeedTests: [],
      hasUserCrowdReports: false,
      hasUserSpeedTests: false,
      lastUpdatedAt: null,
    };
  }

  const latestSpeedTest = speedTests[0];

  if (!hasReports) {
    return {
      ...spot,
      wifiMbps: latestSpeedTest?.downloadMbps ?? spot.wifiMbps,
      liveBusyness: spot.baseBusyness,
      liveNoiseDb: spot.baseNoiseDb,
      liveNoiseLabel: noiseLabelFromDb(spot.baseNoiseDb),
      liveAvailableSeats: Math.max(
        1,
        Math.round(spot.totalSeats * (1 - spot.baseBusyness / 100))
      ),
      liveCheckIns: spot.baseActiveCheckIns + telemetry.activeCheckIns,
      recentReports: [],
      recentSpeedTests: speedTests,
      hasUserCrowdReports: false,
      hasUserSpeedTests: true,
      lastUpdatedAt: telemetry.updatedAt,
    };
  }

  const latest = telemetry.reports[0];
  const recentWindow = telemetry.reports.slice(0, 4);
  const avgBusyness = Math.round(
    recentWindow.reduce((sum, r) => sum + r.busyness, 0) / recentWindow.length
  );
  const avgNoiseDb = Math.round(
    recentWindow.reduce((sum, r) => sum + r.noiseDb, 0) / recentWindow.length
  );

  // Prefer whichever Wi-Fi measurement is newer: speed test log or crowd report
  const latestReportWithWifi = recentWindow.find(
    (r) => typeof r.wifiMbps === 'number'
  );
  let resolvedWifi = spot.wifiMbps;
  if (latestSpeedTest && latestReportWithWifi?.wifiMbps !== undefined) {
    resolvedWifi =
      latestSpeedTest.createdAt >= latestReportWithWifi.createdAt
        ? latestSpeedTest.downloadMbps
        : latestReportWithWifi.wifiMbps;
  } else if (latestSpeedTest) {
    resolvedWifi = latestSpeedTest.downloadMbps;
  } else if (latestReportWithWifi?.wifiMbps !== undefined) {
    resolvedWifi = latestReportWithWifi.wifiMbps;
  }

  return {
    ...spot,
    wifiMbps: resolvedWifi,
    liveBusyness: avgBusyness,
    liveNoiseDb: avgNoiseDb,
    liveNoiseLabel: latest.noiseLabel || noiseLabelFromDb(avgNoiseDb),
    liveAvailableSeats: latest.availableSeats,
    liveCheckIns: spot.baseActiveCheckIns + telemetry.activeCheckIns,
    recentReports: telemetry.reports,
    recentSpeedTests: speedTests,
    hasUserCrowdReports: true,
    hasUserSpeedTests: hasSpeedTests,
    lastUpdatedAt: telemetry.updatedAt,
  };
}

export function scoreSpotsForQuiz(
  spots: CoffeeSpot[],
  prefs: QuizPreferences
): MatchedSpotResult[] {
  const scored = spots.map((spot) => {
    let score = 50;
    const reasons: string[] = [];

    // 1. Noise & work mode
    if (prefs.noisePreference === 'quiet') {
      if (spot.liveNoiseDb <= 50) {
        score += 22;
        reasons.push(`Quiet room (${spot.liveNoiseDb} dB)`);
      } else if (spot.liveNoiseDb <= 58) {
        score += 10;
        reasons.push(`Low ambient hum (${spot.liveNoiseDb} dB)`);
      } else {
        score -= 10;
      }
    } else if (prefs.noisePreference === 'moderate') {
      if (spot.liveNoiseDb >= 46 && spot.liveNoiseDb <= 62) {
        score += 16;
        reasons.push(`Balanced energy (${spot.liveNoiseDb} dB)`);
      }
    } else if (prefs.noisePreference === 'calls') {
      if (spot.category === 'client-calls' || spot.isGoodForGroups) {
        score += 20;
        reasons.push('Call-friendly layout');
      }
    }

    // 2. Outlets
    if (prefs.outletNeed === 'essential') {
      if (spot.outletAvailability === 'Abundant') {
        score += 20;
        reasons.push('Abundant power outlets');
      } else if (spot.outletAvailability === 'Wall Tables') {
        score += 8;
        reasons.push('Wall-side outlets');
      } else {
        score -= 15;
      }
    } else if (prefs.outletNeed === 'nice') {
      if (spot.outletAvailability !== 'Limited') {
        score += 8;
      }
    }

    // 3. Wi-Fi speed
    if (prefs.wifiNeed === 'fast') {
      if (spot.wifiMbps >= 100) {
        score += 16;
        reasons.push(`${spot.wifiMbps} Mbps fiber Wi-Fi`);
      } else if (spot.wifiMbps >= 75) {
        score += 8;
        reasons.push(`${spot.wifiMbps} Mbps Wi-Fi`);
      } else {
        score -= 8;
      }
    } else {
      score += Math.min(8, Math.round(spot.wifiMbps / 25));
    }

    // 4. Pet friendliness
    if (prefs.petFriendly === 'required') {
      if (spot.allowsDogs) {
        score += 22;
        reasons.push('Dog-friendly space');
      } else {
        score -= 25;
      }
    } else if (prefs.petFriendly === 'nice' && spot.allowsDogs) {
      score += 8;
      reasons.push('Welcomes dogs');
    }

    // 5. Coffee roast profile
    if (prefs.roastType !== 'any') {
      if (spot.roastProfile === prefs.roastType) {
        score += 16;
        reasons.push(`${spot.roastProfile} beans`);
      }
    }

    // 6. Seating type
    if (prefs.seatingType === 'outdoor') {
      if (spot.hasOutdoorSeating) {
        score += 15;
        reasons.push('Outdoor patio seating');
      } else {
        score -= 12;
      }
    } else if (prefs.seatingType === 'indoor' && spot.category === 'deep-focus') {
      score += 10;
    }

    // 7. Real-time availability bonus
    if (spot.liveAvailableSeats >= 8) {
      score += 10;
      reasons.push(`${spot.liveAvailableSeats} seats open now`);
    } else if (spot.liveAvailableSeats <= 2) {
      score -= 10;
    }

    // 8. Quality tiebreaker
    if (spot.rating) {
      score += Math.round((spot.rating - 4) * 6);
    }

    const normalizedScore = Math.max(42, Math.min(99, score));
    const uniqueReasons = Array.from(new Set(reasons)).slice(0, 3);
    if (uniqueReasons.length === 0) {
      uniqueReasons.push(`${spot.wifiMbps} Mbps Wi-Fi`, `${spot.liveAvailableSeats} seats open`);
    }

    return {
      spot,
      score: normalizedScore,
      reasons: uniqueReasons,
    };
  });

  return scored.sort((a, b) => b.score - a.score).slice(0, 3);
}

export function formatDistance(meters: number): string {
  if (meters < 1000) {
    return `${Math.round(meters)} m`;
  }
  return `${(meters / 1000).toFixed(1)} km`;
}

export function formatDurationMinutes(millis: number): string {
  const mins = Math.max(1, Math.round(millis / 60000));
  return `${mins} min`;
}

export function formatRelativeTime(timestamp: number): string {
  const diffSec = Math.max(1, Math.floor((Date.now() - timestamp) / 1000));
  if (diffSec < 60) return 'Just now';
  const diffMin = Math.floor(diffSec / 60);
  if (diffMin < 60) return `${diffMin}m ago`;
  const diffHr = Math.floor(diffMin / 60);
  return `${diffHr}h ago`;
}

export interface HourlyTrendPoint {
  hour: number;
  label: string;
  busyness: number;
  noiseDb: number;
  reportCount: number;
  isCurrentHour: boolean;
}

function formatHourShort(hour: number): string {
  if (hour === 12) return '12p';
  return hour > 12 ? `${hour - 12}p` : `${hour}a`;
}

export function buildHourlyTrends(spot: CoffeeSpot): HourlyTrendPoint[] {
  const seed = hashString(`${spot.id}:hourly`);
  const currentHour = new Date().getHours();

  // Diurnal cafe busyness curve multipliers (7 AM through 8 PM)
  const baseCurve: Record<number, number> = {
    7: 0.42,
    8: 0.72,
    9: 0.94,
    10: 1.05,
    11: 0.98,
    12: 1.08,
    13: 0.92,
    14: 0.84,
    15: 0.78,
    16: 0.68,
    17: 0.56,
    18: 0.46,
    19: 0.36,
    20: 0.28,
  };

  // Group any live user reports by hour-of-day
  const reportsByHour: Record<number, Array<{ busyness: number; noiseDb: number }>> = {};
  for (const rep of spot.recentReports) {
    const h = new Date(rep.createdAt).getHours();
    if (!reportsByHour[h]) reportsByHour[h] = [];
    reportsByHour[h].push({ busyness: rep.busyness, noiseDb: rep.noiseDb });
  }

  const hours = Object.keys(baseCurve)
    .map(Number)
    .sort((a, b) => a - b);

  return hours.map((hour) => {
    const mult = baseCurve[hour];
    const jitter = (((seed >>> (hour % 16)) & 7) - 3) * 2;
    const categoryShift =
      spot.category === 'deep-focus'
        ? -6
        : spot.category === 'client-calls'
          ? 5
          : 0;

    let busyness = Math.max(
      12,
      Math.min(96, Math.round(spot.baseBusyness * mult + jitter + categoryShift))
    );
    let noiseDb = Math.max(
      38,
      Math.min(
        78,
        Math.round(spot.baseNoiseDb + (mult - 0.7) * 14 + jitter * 0.4)
      )
    );

    const bucket = reportsByHour[hour];
    const reportCount = bucket?.length ?? 0;

    if (bucket && bucket.length > 0) {
      const avgRepBusy =
        bucket.reduce((sum, r) => sum + r.busyness, 0) / bucket.length;
      const avgRepNoise =
        bucket.reduce((sum, r) => sum + r.noiseDb, 0) / bucket.length;
      // Blend live reports heavily with baseline so user reports visibly move the graph
      const weight = Math.min(0.85, 0.55 + bucket.length * 0.1);
      busyness = Math.round(busyness * (1 - weight) + avgRepBusy * weight);
      noiseDb = Math.round(noiseDb * (1 - weight) + avgRepNoise * weight);
    } else if (hour === currentHour) {
      busyness = spot.liveBusyness;
      noiseDb = spot.liveNoiseDb;
    }

    return {
      hour,
      label: formatHourShort(hour),
      busyness,
      noiseDb,
      reportCount,
      isCurrentHour: hour === currentHour,
    };
  });
}
