export type WorkCategory =
  | 'deep-focus'
  | 'client-calls'
  | 'creative-vibe'
  | 'patio-pets';

export type NoiseLabel = 'Quiet' | 'Moderate' | 'Buzzing';

export type RoastProfile = 'Light Single-Origin' | 'Balanced Medium' | 'Dark Espresso';

export type OutletAvailability = 'Abundant' | 'Wall Tables' | 'Limited';

export interface LiveReportRecord {
  id: string;
  placeId: string;
  busyness: number;
  noiseDb: number;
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

export interface PlacePhotoInfo {
  uri: string;
  authorName: string | null;
  authorUri: string | null;
}

export type TravelMode = 'WALKING' | 'BICYCLING' | 'DRIVING';

export interface SavedSpotMeta {
  note: string;
  tags: string[];
  updatedAt: number;
}

export interface CoffeeSpot {
  id: string;
  displayName: string;
  formattedAddress: string;
  location: { lat: number; lng: number };
  rating: number | null;
  userRatingCount: number | null;
  isOpenNow: boolean | null;
  allowsDogs: boolean;
  hasOutdoorSeating: boolean;
  isGoodForGroups: boolean;
  editorialSummary: string | null;
  googleMapsURI: string | null;
  photos: PlacePhotoInfo[];
  // Work & coffee profile derived from Places signals + deterministic spot profile
  category: WorkCategory;
  wifiMbps: number;
  outletAvailability: OutletAvailability;
  roastProfile: RoastProfile;
  totalSeats: number;
  // Base baseline crowd estimates before live user reports
  baseBusyness: number;
  baseNoiseDb: number;
  baseActiveCheckIns: number;
  // Live merged crowd meter values
  liveBusyness: number;
  liveNoiseDb: number;
  liveNoiseLabel: NoiseLabel;
  liveAvailableSeats: number;
  liveCheckIns: number;
  recentReports: LiveReportRecord[];
  recentSpeedTests: SpeedTestRecord[];
  hasUserCrowdReports: boolean;
  hasUserSpeedTests: boolean;
  lastUpdatedAt: number | null;
}

export interface QuizPreferences {
  noisePreference: 'quiet' | 'moderate' | 'calls';
  outletNeed: 'essential' | 'nice' | 'none';
  wifiNeed: 'fast' | 'standard';
  petFriendly: 'required' | 'nice' | 'none';
  roastType: RoastProfile | 'any';
  seatingType: 'indoor' | 'outdoor' | 'any';
}

export interface MatchedSpotResult {
  spot: CoffeeSpot;
  score: number;
  reasons: string[];
}

export interface WalkingStepPreview {
  instruction: string;
  distanceMeters: number;
}

export interface WalkingRouteSummary {
  destinationId: string;
  destinationName: string;
  travelMode: TravelMode;
  distanceMeters: number;
  durationMillis: number;
  steps: WalkingStepPreview[];
}
