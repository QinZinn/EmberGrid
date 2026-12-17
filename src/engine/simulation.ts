import { SYRACUSE_NEIGHBORHOODS, SYRACUSE_ROADS, SYRACUSE_SHELTERS } from '@/data/syracuse';
import { calculateAffectedHouseholds, calculateNeighborhoodDemand } from '@/engine/demand';
import {
  computeReachabilityMatrix,
  getMaxSafeTravelMinutes,
  getWeatherTravelMultiplier,
} from '@/engine/graph';
import { solveShelterAllocation } from '@/engine/maxFlow';
import {
  calculateIndoorTemperature,
  calculateWindChillC,
  getOutdoorTempAtHour,
} from '@/engine/thermal';
import type {
  NeighborhoodResult,
  NeighborhoodStatus,
  ScenarioConfig,
  ShelterResult,
  ShelterStatus,
  SimulationInput,
  SimulationSnapshot,
  TimelineSeriesPoint,
} from '@/engine/types';
import { clamp, formatHourLabel } from '@/lib/utils';

export function createSimulationInputFromScenario(scenario: ScenarioConfig): SimulationInput {
  return {
    scenarioId: scenario.id,
    temperatureC: scenario.weather.temperatureC,
    windKmh: scenario.weather.windKmh,
    snowfallCm: scenario.weather.snowfallCm,
    hourlyTempCurve: scenario.weather.hourlyTempCurve,
    outageMultiplier: scenario.outageMultiplier,
    neighborhoodOutages: { ...scenario.neighborhoodOutages },
    closedRoadIds: [...scenario.closedRoadIds],
    availableGenerators: scenario.availableGenerators,
    deployedGeneratorShelterIds: [],
    selectedHour: scenario.initialHour,
    shelterStatusOverrides: scenario.shelterStatusOverrides
      ? { ...scenario.shelterStatusOverrides }
      : undefined,
    offlineShelterOverrides: scenario.offlineShelterOverrides
      ? { ...scenario.offlineShelterOverrides }
      : undefined,
  };
}

export function resolveShelterStatusAtHour(
  shelterId: string,
  initialStatus: ShelterStatus,
  hour: number,
  input: SimulationInput,
): { status: ShelterStatus; poweredByGenerator: boolean; canAcceptGenerator: boolean } {
  const offlineRule = input.offlineShelterOverrides?.[shelterId];
  if (offlineRule && hour >= offlineRule.offlineAtHour) {
    return { status: 'offline', poweredByGenerator: false, canAcceptGenerator: false };
  }

  const baseStatus = input.shelterStatusOverrides?.[shelterId] ?? initialStatus;
  if (baseStatus === 'offline') {
    return { status: 'offline', poweredByGenerator: false, canAcceptGenerator: false };
  }
  if (baseStatus === 'active') {
    return { status: 'active', poweredByGenerator: false, canAcceptGenerator: false };
  }

  const deployed = input.deployedGeneratorShelterIds.includes(shelterId);
  if (deployed) {
    return { status: 'active', poweredByGenerator: true, canAcceptGenerator: true };
  }
  return { status: 'needs-generator', poweredByGenerator: false, canAcceptGenerator: true };
}

export function simulateHour(input: SimulationInput, rawHour: number): SimulationSnapshot {
  const hour = clamp(Math.round(rawHour), 0, 24);
  const outdoorTempC = getOutdoorTempAtHour(input.temperatureC, hour, input.hourlyTempCurve);
  const windChillC = calculateWindChillC(outdoorTempC, input.windKmh);
  const maxSafeTravelMinutes = getMaxSafeTravelMinutes(input.snowfallCm, input.windKmh);
  const weatherTravelMultiplier = getWeatherTravelMultiplier(input.snowfallCm, input.windKmh);

  const reachability = computeReachabilityMatrix({
    neighborhoods: SYRACUSE_NEIGHBORHOODS,
    shelters: SYRACUSE_SHELTERS,
    roads: SYRACUSE_ROADS,
    closedRoadIds: input.closedRoadIds,
    snowfallCm: input.snowfallCm,
    windKmh: input.windKmh,
  });

  // Resolve effective shelter states at this hour
  const resolvedShelters = SYRACUSE_SHELTERS.map((shelter) => {
    const resolved = resolveShelterStatusAtHour(shelter.id, shelter.initialStatus, hour, input);
    const capacity = resolved.status === 'active' ? shelter.capacity : 0;
    return {
      shelter,
      ...resolved,
      capacity,
    };
  });

  const activeShelterCaps = resolvedShelters
    .filter((s) => s.status === 'active' && s.capacity > 0)
    .map((s) => ({ id: s.shelter.id, capacity: s.capacity }));

  const demands: Record<string, number> = {};
  const perNeighborhoodPre = SYRACUSE_NEIGHBORHOODS.map((n) => {
    const baseOutage = input.neighborhoodOutages[n.id] ?? n.baseOutagePercent;
    const outagePercent = Math.round(clamp(baseOutage * input.outageMultiplier, 0, 100));
    const indoorTempC = calculateIndoorTemperature({
      outdoorTempC,
      hourlyTempCurve: input.hourlyTempCurve,
      heatLossK: n.heatLossK,
      windKmh: input.windKmh,
      outageHours: hour,
      outagePercent,
    });
    const affectedHouseholds = calculateAffectedHouseholds(n.population, outagePercent);
    const demand = calculateNeighborhoodDemand({
      neighborhood: n,
      indoorTempC,
      outagePercent,
      outageHours: hour,
      outdoorTempC,
    });
    demands[n.id] = demand;
    return { neighborhood: n, outagePercent, indoorTempC, affectedHouseholds, demand };
  });

  const allocation = solveShelterAllocation({
    demands,
    shelters: activeShelterCaps,
    reachability,
  });

  const activeShelterMap = new Map(
    resolvedShelters.filter((s) => s.status === 'active').map((s) => [s.shelter.id, s.capacity]),
  );

  const neighborhoods: NeighborhoodResult[] = perNeighborhoodPre.map(
    ({ neighborhood, outagePercent, indoorTempC, affectedHouseholds, demand }) => {
      const accommodated = allocation.accommodatedByNeighborhood[neighborhood.id] ?? 0;
      const unmet = Math.max(0, demand - accommodated);

      const reachableShelterIds: string[] = [];
      const blockedShelterIds: string[] = [];
      let reachableCapacity = 0;

      for (const rs of resolvedShelters) {
        const entry = reachability[neighborhood.id]?.[rs.shelter.id];
        if (rs.status === 'active' && entry?.reachable) {
          reachableShelterIds.push(rs.shelter.id);
          reachableCapacity += activeShelterMap.get(rs.shelter.id) ?? 0;
        } else if (rs.status === 'active') {
          blockedShelterIds.push(rs.shelter.id);
        }
      }

      const isDisconnected = reachableShelterIds.length === 0;

      let status: NeighborhoodStatus = 'met';
      let mainConcern = 'Demand met within safe travel radius';

      if (unmet > 0) {
        status = 'critical';
        mainConcern = isDisconnected
          ? 'Isolated by road closures — no reachable active shelter'
          : 'Limited accessible warming capacity';
      } else if (isDisconnected && outagePercent > 0) {
        status = 'warning';
        mainConcern = 'Disconnected from active shelters by road closures';
      } else if (demand > 0 && reachableCapacity < demand * 1.2) {
        status = 'warning';
        mainConcern = 'Reachable shelters nearing saturation';
      } else if (demand > 0 && (reachableCapacity < demand * 1.6 || indoorTempC <= 8)) {
        status = 'pressure';
        mainConcern = 'Rising heating stress as outage lengthens';
      }

      return {
        id: neighborhood.id,
        name: neighborhood.name,
        zone: neighborhood.zone,
        population: neighborhood.population,
        outagePercent,
        affectedHouseholds,
        indoorTempC,
        demand,
        accommodated,
        unmet,
        reachableCapacity,
        reachableShelterIds,
        blockedShelterIds,
        isDisconnected,
        status,
        mainConcern,
      };
    },
  );

  const shelters: ShelterResult[] = resolvedShelters.map((rs) => {
    const occupied = allocation.occupiedByShelter[rs.shelter.id] ?? 0;
    const available = Math.max(0, rs.capacity - occupied);
    const utilizationPercent =
      rs.capacity === 0 ? 0 : Math.round((occupied / rs.capacity) * 1000) / 10;

    return {
      id: rs.shelter.id,
      name: rs.shelter.name,
      neighborhoodId: rs.shelter.neighborhoodId,
      coordinates: rs.shelter.coordinates,
      baseCapacity: rs.shelter.capacity,
      capacity: rs.capacity,
      occupied,
      available,
      utilizationPercent,
      status: rs.status,
      poweredByGenerator: rs.poweredByGenerator,
      canAcceptGenerator: rs.canAcceptGenerator,
    };
  });

  const totalAffectedHouseholds = neighborhoods.reduce((sum, n) => sum + n.affectedHouseholds, 0);
  const totalCapacity = shelters.reduce((sum, s) => sum + s.capacity, 0);
  const disconnectedNeighborhoodCount = neighborhoods.filter((n) => n.isDisconnected).length;
  const unmetNeighborhoodCount = neighborhoods.filter((n) => n.unmet > 0).length;
  const generatorsUsed = shelters.filter((s) => s.poweredByGenerator).length;

  return {
    hour,
    outdoorTempC,
    windChillC,
    windKmh: input.windKmh,
    snowfallCm: input.snowfallCm,
    maxSafeTravelMinutes,
    weatherTravelMultiplier,
    totalAffectedHouseholds,
    totalDemand: allocation.totalDemand,
    totalAccommodated: allocation.totalAccommodated,
    totalUnmet: allocation.totalUnmet,
    totalCapacity,
    coveragePercent: allocation.coveragePercent,
    avgTravelMinutes: allocation.avgTravelMinutes,
    disconnectedNeighborhoodCount,
    unmetNeighborhoodCount,
    generatorsUsed,
    generatorsAvailable: Math.max(0, input.availableGenerators - generatorsUsed),
    neighborhoods,
    shelters,
    flows: allocation.flows,
    closedRoadIds: [...input.closedRoadIds],
  };
}

export function simulateTimeline(input: SimulationInput): TimelineSeriesPoint[] {
  const points: TimelineSeriesPoint[] = [];
  for (let hour = 0; hour <= 24; hour++) {
    const snap = simulateHour(input, hour);
    const avgIndoorTempC =
      Math.round(
        (snap.neighborhoods.reduce((sum, n) => sum + n.indoorTempC, 0) /
          Math.max(1, snap.neighborhoods.length)) *
          10,
      ) / 10;
    const occupancyPercent =
      snap.totalCapacity === 0
        ? 0
        : Math.round((snap.totalAccommodated / snap.totalCapacity) * 1000) / 10;

    points.push({
      hour,
      label: formatHourLabel(hour),
      outdoorTempC: snap.outdoorTempC,
      avgIndoorTempC,
      totalDemand: snap.totalDemand,
      totalAccommodated: snap.totalAccommodated,
      totalUnmet: snap.totalUnmet,
      totalCapacity: snap.totalCapacity,
      occupancyPercent,
      disconnectedCount: snap.disconnectedNeighborhoodCount,
    });
  }
  return points;
}
