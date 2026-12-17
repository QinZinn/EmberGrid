export type InsulationClass = 'poor' | 'standard' | 'good';

export type NeighborhoodZone = 'north' | 'central' | 'south';

export interface Neighborhood {
  id: string;
  name: string;
  zone: NeighborhoodZone;
  population: number;
  electricHeatShare: number;
  insulation: InsulationClass;
  heatLossK: number;
  /** [longitude, latitude] */
  center: [number, number];
  /** Closed polygon ring [[lng, lat], ...] */
  polygon: [number, number][];
  baseOutagePercent: number;
  description: string;
}

export type ShelterStatus = 'active' | 'needs-generator' | 'offline';

export interface Shelter {
  id: string;
  name: string;
  neighborhoodId: string;
  /** [longitude, latitude] */
  coordinates: [number, number];
  capacity: number;
  initialStatus: ShelterStatus;
  description: string;
}

export interface RoadEdge {
  id: string;
  name: string;
  from: string;
  to: string;
  baseMinutes: number;
  /** Polyline coordinates [[lng, lat], ...] */
  coordinates: [number, number][];
  isCriticalBridge?: boolean;
}

export interface WeatherAlert {
  id: string;
  event: string;
  severity: 'Extreme' | 'Severe' | 'Moderate' | 'Minor' | 'Unknown';
  headline: string;
  expires?: string;
}

export interface WeatherState {
  mode: 'scenario' | 'live';
  temperatureC: number;
  windKmh: number;
  snowfallCm: number;
  /** Optional 25-point hourly temperature curve (hours 0..24) */
  hourlyTempCurve?: number[];
  alerts: WeatherAlert[];
  fetchedAt?: string;
  locationName: string;
}

export interface LiveWeatherPayload {
  ok: boolean;
  locationName: string;
  temperatureC?: number;
  windKmh?: number;
  snowfallCm?: number;
  hourlyTempCurve?: number[];
  alerts: WeatherAlert[];
  fetchedAt?: string;
  error?: string;
}

export interface ScenarioConfig {
  id: string;
  name: string;
  tagline: string;
  difficulty: 'Standard' | 'Hard' | 'Extreme';
  description: string;
  challengePrompt: string;
  initialHour: number;
  weather: WeatherState;
  availableGenerators: number;
  outageMultiplier: number;
  neighborhoodOutages: Record<string, number>;
  closedRoadIds: string[];
  shelterStatusOverrides?: Record<string, ShelterStatus>;
  offlineShelterOverrides?: Record<string, { offlineAtHour: number }>;
}

export interface SimulationInput {
  scenarioId: string;
  temperatureC: number;
  windKmh: number;
  snowfallCm: number;
  hourlyTempCurve?: number[];
  outageMultiplier: number;
  neighborhoodOutages: Record<string, number>;
  closedRoadIds: string[];
  availableGenerators: number;
  deployedGeneratorShelterIds: string[];
  selectedHour: number;
  shelterStatusOverrides?: Record<string, ShelterStatus>;
  offlineShelterOverrides?: Record<string, { offlineAtHour: number }>;
}

export interface ReachabilityEntry {
  reachable: boolean;
  travelMinutes: number;
  pathRoadIds: string[];
}

export type ReachabilityMatrix = Record<string, Record<string, ReachabilityEntry>>;

export interface AllocationFlow {
  neighborhoodId: string;
  shelterId: string;
  residents: number;
  travelMinutes: number;
}

export type NeighborhoodStatus = 'met' | 'pressure' | 'warning' | 'critical';

export interface NeighborhoodResult {
  id: string;
  name: string;
  zone: NeighborhoodZone;
  population: number;
  outagePercent: number;
  affectedHouseholds: number;
  indoorTempC: number;
  demand: number;
  accommodated: number;
  unmet: number;
  reachableCapacity: number;
  reachableShelterIds: string[];
  blockedShelterIds: string[];
  isDisconnected: boolean;
  status: NeighborhoodStatus;
  mainConcern: string;
}

export interface ShelterResult {
  id: string;
  name: string;
  neighborhoodId: string;
  coordinates: [number, number];
  baseCapacity: number;
  capacity: number;
  occupied: number;
  available: number;
  utilizationPercent: number;
  status: ShelterStatus;
  poweredByGenerator: boolean;
  canAcceptGenerator: boolean;
}

export interface SimulationSnapshot {
  hour: number;
  outdoorTempC: number;
  windChillC: number;
  windKmh: number;
  snowfallCm: number;
  maxSafeTravelMinutes: number;
  weatherTravelMultiplier: number;
  totalAffectedHouseholds: number;
  totalDemand: number;
  totalAccommodated: number;
  totalUnmet: number;
  totalCapacity: number;
  coveragePercent: number;
  avgTravelMinutes: number;
  disconnectedNeighborhoodCount: number;
  unmetNeighborhoodCount: number;
  generatorsUsed: number;
  generatorsAvailable: number;
  neighborhoods: NeighborhoodResult[];
  shelters: ShelterResult[];
  flows: AllocationFlow[];
  closedRoadIds: string[];
}

export interface TimelineSeriesPoint {
  hour: number;
  label: string;
  outdoorTempC: number;
  avgIndoorTempC: number;
  totalDemand: number;
  totalAccommodated: number;
  totalUnmet: number;
  totalCapacity: number;
  occupancyPercent: number;
  disconnectedCount: number;
}

export interface GeneratorStrategyEvaluation {
  deployedShelterIds: string[];
  deployedShelterNames: string[];
  addedCapacity: number;
  totalDemand: number;
  totalAccommodated: number;
  totalUnmet: number;
  coveragePercent: number;
  disconnectedCount: number;
  avgTravelMinutes: number;
  cumulative24hAccommodated: number;
  unusedAddedCapacity: number;
  improvementOverBaseline: number;
}

export interface OptimizationResult {
  evaluatedHour: number;
  fallbackToPeakHour: boolean;
  baseline: GeneratorStrategyEvaluation;
  best: GeneratorStrategyEvaluation;
  alternatives: GeneratorStrategyEvaluation[];
  improvementOverBaseline: number;
  causalSummary: string;
}

export interface AdvisorResponse {
  answer: string;
  provider: 'gemini' | 'openai' | 'deterministic';
  highlights: string[];
  recommendedShelterIds: string[];
}
