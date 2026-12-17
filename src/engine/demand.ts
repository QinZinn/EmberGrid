import type { Neighborhood } from '@/engine/types';
import { clamp } from '@/lib/utils';

const AVERAGE_HOUSEHOLD_SIZE = 2.4;
const COMFORT_THRESHOLD_C = 16;
const SHELTER_SEEK_RATE = 0.073;

export function calculateAffectedHouseholds(population: number, outagePercent: number): number {
  const clampedOutage = clamp(outagePercent, 0, 100);
  if (clampedOutage <= 0 || population <= 0) return 0;
  return Math.round((population / AVERAGE_HOUSEHOLD_SIZE) * (clampedOutage / 100));
}

export function calculateNeighborhoodDemand(params: {
  neighborhood: Neighborhood;
  indoorTempC: number;
  outagePercent: number;
  outageHours: number;
  outdoorTempC: number;
}): number {
  const outagePercent = clamp(params.outagePercent, 0, 100);
  if (outagePercent <= 0 || params.outageHours < 0) {
    return 0;
  }

  // No heating-driven shelter demand while indoor temperature stays comfortable
  if (params.indoorTempC >= COMFORT_THRESHOLD_C) {
    return 0;
  }

  const affectedResidents =
    params.neighborhood.population *
    (outagePercent / 100) *
    params.neighborhood.electricHeatShare;

  const coldStress = clamp((COMFORT_THRESHOLD_C - params.indoorTempC) / 22, 0, 1);
  const outdoorPenalty = params.outdoorTempC < -20 ? 1 + Math.min(0.2, (-20 - params.outdoorTempC) * 0.015) : 1;
  const durationRamp = 0.35 + 0.65 * clamp(params.outageHours / 12, 0, 1);

  const rawDemand = affectedResidents * coldStress * durationRamp * outdoorPenalty * SHELTER_SEEK_RATE;
  return Math.max(0, Math.round(rawDemand));
}
