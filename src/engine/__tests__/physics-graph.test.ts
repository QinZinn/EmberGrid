import { describe, expect, it } from 'vitest';
import { calculateIndoorTemperature, calculateWindChillC } from '@/engine/thermal';
import { calculateNeighborhoodDemand } from '@/engine/demand';
import { computeReachabilityMatrix, getMaxSafeTravelMinutes } from '@/engine/graph';
import { SYRACUSE_NEIGHBORHOODS, SYRACUSE_ROADS, SYRACUSE_SHELTERS } from '@/data/syracuse';
import { getScenarioById } from '@/data/scenarios';

describe('Thermal, demand, and graph reachability engines', () => {
  it('computes Newton exponential cooling and wind chill accurately', () => {
    const wc = calculateWindChillC(-18, 45);
    expect(wc).toBeLessThan(-28);
    expect(calculateWindChillC(15, 20)).toBe(15);

    const t12 = calculateIndoorTemperature({
      initialTempC: 20,
      outdoorTempC: -18,
      heatLossK: 0.085,
      windKmh: 45,
      outageHours: 12,
      outagePercent: 80,
    });
    expect(t12).toBeLessThan(10);
    expect(t12).toBeGreaterThan(-18);

    const t0 = calculateIndoorTemperature({
      initialTempC: 20,
      outdoorTempC: -18,
      heatLossK: 0.085,
      windKmh: 45,
      outageHours: 0,
      outagePercent: 80,
    });
    expect(t0).toBe(20);
  });

  it('floors demand at zero for zero outage or mild weather', () => {
    const northRidge = SYRACUSE_NEIGHBORHOODS.find((n) => n.id === 'north-ridge')!;
    expect(
      calculateNeighborhoodDemand({
        neighborhood: northRidge,
        indoorTempC: 18,
        outagePercent: 90,
        outageHours: 12,
        outdoorTempC: 18,
      }),
    ).toBe(0);

    expect(
      calculateNeighborhoodDemand({
        neighborhood: northRidge,
        indoorTempC: 4,
        outagePercent: 0,
        outageHours: 12,
        outdoorTempC: -18,
      }),
    ).toBe(0);
  });

  it('blocks North Ridge from South Stadium under Last Generator closures and unlocks when I-81 reopens', () => {
    const scenario = getScenarioById('last-generator');
    const maxSafe = getMaxSafeTravelMinutes(scenario.weather.snowfallCm, scenario.weather.windKmh);
    expect(maxSafe).toBeLessThanOrEqual(16);

    const closedMatrix = computeReachabilityMatrix({
      neighborhoods: SYRACUSE_NEIGHBORHOODS,
      shelters: SYRACUSE_SHELTERS,
      roads: SYRACUSE_ROADS,
      closedRoadIds: scenario.closedRoadIds,
      snowfallCm: scenario.weather.snowfallCm,
      windKmh: scenario.weather.windKmh,
    });
    expect(closedMatrix['north-ridge']['north-library'].reachable).toBe(true);
    expect(closedMatrix['north-ridge']['south-stadium'].reachable).toBe(false);
    expect(closedMatrix['central-core']['north-library'].reachable).toBe(true);
    expect(closedMatrix['central-core']['south-center'].reachable).toBe(true);

    const reopenedMatrix = computeReachabilityMatrix({
      neighborhoods: SYRACUSE_NEIGHBORHOODS,
      shelters: SYRACUSE_SHELTERS,
      roads: SYRACUSE_ROADS,
      closedRoadIds: scenario.closedRoadIds.filter((id) => id !== 'i81-north'),
      snowfallCm: scenario.weather.snowfallCm,
      windKmh: scenario.weather.windKmh,
    });
    expect(reopenedMatrix['north-ridge']['south-stadium'].reachable).toBe(true);
  });

  it('marks fully isolated neighborhood as disconnected with zero reachable shelters', () => {
    const allRoadIds = SYRACUSE_ROADS.map((r) => r.id);
    const matrix = computeReachabilityMatrix({
      neighborhoods: SYRACUSE_NEIGHBORHOODS,
      shelters: SYRACUSE_SHELTERS,
      roads: SYRACUSE_ROADS,
      closedRoadIds: allRoadIds,
      snowfallCm: 24,
      windKmh: 45,
    });
    for (const shelter of SYRACUSE_SHELTERS) {
      expect(matrix['westside'][shelter.id].reachable).toBe(false);
      expect(matrix['westside'][shelter.id].travelMinutes).toBe(Infinity);
    }
  });
});
