import type {
  AdvisorResponse,
  OptimizationResult,
  SimulationSnapshot,
  TimelineSeriesPoint,
} from '@/engine/types';
import { formatTempC } from '@/lib/utils';

export function generateDeterministicAdvice(params: {
  question: string;
  snapshot: SimulationSnapshot;
  optimization: OptimizationResult;
  timeline: TimelineSeriesPoint[];
}): AdvisorResponse {
  const { question, snapshot, optimization, timeline } = params;
  const q = question.toLowerCase();

  const sortedByUnmet = [...snapshot.neighborhoods].sort(
    (a, b) => b.unmet - a.unmet || b.demand - a.demand,
  );
  const topUrgent = sortedByUnmet[0];
  const activeShelters = snapshot.shelters
    .filter((s) => s.status === 'active' && s.capacity > 0)
    .sort((a, b) => b.utilizationPercent - a.utilizationPercent);

  const bestNames =
    optimization.best.deployedShelterNames.length > 0
      ? optimization.best.deployedShelterNames.join(' + ')
      : 'current active shelters';
  const recommendedShelterIds = optimization.best.deployedShelterIds;

  const highlights: string[] = [
    `${snapshot.totalAccommodated}/${snapshot.totalDemand} requests covered (${snapshot.coveragePercent}%), ${snapshot.totalUnmet} unmet at +${snapshot.hour}H`,
    optimization.best.deployedShelterIds.length > 0
      ? `Recommended: ${bestNames} (+${optimization.best.addedCapacity} seats -> ${optimization.best.totalUnmet} unmet at +${optimization.evaluatedHour}H)`
      : optimization.best.totalUnmet > 0
        ? `Road closures block all standby generators (${optimization.best.totalUnmet} unmet at +${optimization.evaluatedHour}H)`
        : `No extra generator deployment needed at +${optimization.evaluatedHour}H`,
    `${snapshot.closedRoadIds.length} road closures active; safe travel radius ${snapshot.maxSafeTravelMinutes} min`,
  ];

  let answer = '';

  if (q.includes('why') || q.includes('best') || q.includes('library') || q.includes('generator')) {
    answer = `${optimization.causalSummary} Current outdoor conditions are ${formatTempC(snapshot.outdoorTempC)} (wind chill ${formatTempC(snapshot.windChillC)}) with ${snapshot.closedRoadIds.length} closed road corridors limiting safe travel to ${snapshot.maxSafeTravelMinutes} minutes. Modeled simulation estimate only.`;
  } else if (q.includes('which neighborhood') || q.includes('most assistance') || q.includes('help most')) {
    if (topUrgent && topUrgent.unmet > 0) {
      answer = `${topUrgent.name} requires the most urgent assistance at +${snapshot.hour}H: ${topUrgent.unmet} of ${topUrgent.demand} shelter requests are unmet (${topUrgent.outagePercent}% outage, modeled indoor temperature ${formatTempC(topUrgent.indoorTempC)}). Primary bottleneck: ${topUrgent.mainConcern}. ${optimization.causalSummary}`;
    } else if (topUrgent) {
      answer = `No neighborhoods currently have unmet demand at +${snapshot.hour}H. ${topUrgent.name} carries the highest request volume (${topUrgent.demand} requests, indoor ${formatTempC(topUrgent.indoorTempC)}), which is currently covered by reachable warming centers.`;
    } else {
      answer = 'All simulated neighborhoods are currently stable with zero unmet requests.';
    }
  } else if (q.includes('next 6') || q.includes('next six') || q.includes('summarize') || q.includes('delay')) {
    const targetHour = Math.min(24, snapshot.hour + 6);
    const futurePt = timeline[targetHour] ?? timeline[timeline.length - 1];
    const demandDelta = futurePt ? futurePt.totalDemand - snapshot.totalDemand : 0;
    const unmetFuture = futurePt ? futurePt.totalUnmet : snapshot.totalUnmet;
    answer = `Emergency outlook (+${snapshot.hour}H to +${targetHour}H): Shelter demand is projected to change by ${demandDelta >= 0 ? `+${demandDelta}` : demandDelta} to ${futurePt?.totalDemand ?? snapshot.totalDemand} requests as average unpowered indoor temperatures reach ${formatTempC(futurePt?.avgIndoorTempC ?? snapshot.outdoorTempC)}. Without changes, ${unmetFuture} residents are projected to remain unaccommodated at +${targetHour}H. ${optimization.causalSummary}`;
  } else if (q.includes('shelter') && (q.includes('first') || q.includes('capacity') || q.includes('full'))) {
    const firstFull = activeShelters[0];
    if (firstFull) {
      answer = `${firstFull.name} is under the highest load at +${snapshot.hour}H (${firstFull.occupied}/${firstFull.capacity} seats occupied, ${firstFull.utilizationPercent}%). ${
        activeShelters.length > 1
          ? `Next highest is ${activeShelters[1].name} (${activeShelters[1].occupied}/${activeShelters[1].capacity}, ${activeShelters[1].utilizationPercent}%).`
          : ''
      } ${optimization.causalSummary}`;
    } else {
      answer = 'No warming centers are currently active. Deploy a backup generator to a standby facility immediately.';
    }
  } else if (q.includes('compare') || q.includes('strategy') || q.includes('plan')) {
    const diff = optimization.best.totalAccommodated - snapshot.totalAccommodated;
    answer =
      diff > 0
        ? `Your current configuration accommodates ${snapshot.totalAccommodated}/${snapshot.totalDemand} requests (${snapshot.totalUnmet} unmet). Switching to ${bestNames} accommodates ${optimization.best.totalAccommodated}/${optimization.best.totalDemand} (+${diff} additional residents served, ${optimization.best.coveragePercent}% coverage).`
        : `Your current strategy (${snapshot.totalAccommodated}/${snapshot.totalDemand} accommodated, ${snapshot.coveragePercent}% coverage) already matches the optimal modeled allocation at +${snapshot.hour}H.`;
  } else {
    answer = `At +${snapshot.hour}H (${formatTempC(snapshot.outdoorTempC)}, ${snapshot.snowfallCm} cm snow), ${snapshot.totalAffectedHouseholds} simulated households are without power and ${snapshot.totalDemand} residents request shelter (${snapshot.totalUnmet} unmet). ${
      topUrgent && topUrgent.unmet > 0
        ? `${topUrgent.name} is the highest-priority district (${topUrgent.unmet} unmet). `
        : ''
    }${optimization.causalSummary}`;
  }

  return {
    answer,
    provider: 'deterministic',
    highlights,
    recommendedShelterIds,
  };
}
