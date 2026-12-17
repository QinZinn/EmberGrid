import { SYRACUSE_SHELTERS } from '@/data/syracuse';
import {
  resolveShelterStatusAtHour,
  simulateHour,
  simulateTimeline,
} from '@/engine/simulation';
import type {
  GeneratorStrategyEvaluation,
  OptimizationResult,
  SimulationInput,
} from '@/engine/types';

function generateCombinations<T>(items: T[], maxSize: number): T[][] {
  const results: T[][] = [[]];
  const limit = Math.min(items.length, Math.max(0, maxSize));

  const helper = (start: number, current: T[]) => {
    if (current.length > 0) {
      results.push([...current]);
    }
    if (current.length === limit) return;
    for (let i = start; i < items.length; i++) {
      current.push(items[i]);
      helper(i + 1, current);
      current.pop();
    }
  };

  helper(0, []);
  return results;
}

function evaluateCombination(
  baseInput: SimulationInput,
  shelterIds: string[],
  evaluatedHour: number,
  baselineAccommodated: number,
): GeneratorStrategyEvaluation {
  const candidateInput: SimulationInput = {
    ...baseInput,
    deployedGeneratorShelterIds: shelterIds,
  };
  const snap = simulateHour(candidateInput, evaluatedHour);
  const timeline = simulateTimeline(candidateInput);
  const cumulative24hAccommodated = timeline.reduce((sum, pt) => sum + pt.totalAccommodated, 0);

  const deployedShelters = SYRACUSE_SHELTERS.filter((s) => shelterIds.includes(s.id));
  const addedCapacity = deployedShelters.reduce((sum, s) => sum + s.capacity, 0);
  const usedAddedCapacity = snap.shelters
    .filter((s) => shelterIds.includes(s.id))
    .reduce((sum, s) => sum + s.occupied, 0);

  return {
    deployedShelterIds: shelterIds,
    deployedShelterNames: deployedShelters.map((s) => s.name),
    addedCapacity,
    totalDemand: snap.totalDemand,
    totalAccommodated: snap.totalAccommodated,
    totalUnmet: snap.totalUnmet,
    coveragePercent: snap.coveragePercent,
    disconnectedCount: snap.disconnectedNeighborhoodCount,
    avgTravelMinutes: snap.avgTravelMinutes,
    cumulative24hAccommodated,
    unusedAddedCapacity: Math.max(0, addedCapacity - usedAddedCapacity),
    improvementOverBaseline: snap.totalAccommodated - baselineAccommodated,
  };
}

function compareStrategies(a: GeneratorStrategyEvaluation, b: GeneratorStrategyEvaluation): number {
  if (b.totalAccommodated !== a.totalAccommodated) {
    return b.totalAccommodated - a.totalAccommodated;
  }
  if (a.disconnectedCount !== b.disconnectedCount) {
    return a.disconnectedCount - b.disconnectedCount;
  }
  if (a.avgTravelMinutes !== b.avgTravelMinutes) {
    return a.avgTravelMinutes - b.avgTravelMinutes;
  }
  if (b.cumulative24hAccommodated !== a.cumulative24hAccommodated) {
    return b.cumulative24hAccommodated - a.cumulative24hAccommodated;
  }
  return a.deployedShelterIds.length - b.deployedShelterIds.length;
}

export function findOptimalGeneratorAllocation(input: SimulationInput): OptimizationResult {
  const baselineInput: SimulationInput = {
    ...input,
    deployedGeneratorShelterIds: [],
  };

  let evaluatedHour = input.selectedHour;
  let fallbackToPeakHour = false;

  const initialSnap = simulateHour(baselineInput, evaluatedHour);
  if (initialSnap.totalDemand === 0) {
    const timeline = simulateTimeline(baselineInput);
    let peakHour = evaluatedHour;
    let peakDemand = 0;
    for (const pt of timeline) {
      if (pt.totalDemand > peakDemand) {
        peakDemand = pt.totalDemand;
        peakHour = pt.hour;
      }
    }
    if (peakDemand > 0) {
      evaluatedHour = peakHour;
      fallbackToPeakHour = true;
    }
  }

  const baselineSnap = simulateHour(baselineInput, evaluatedHour);
  const baselineEval = evaluateCombination(
    baselineInput,
    [],
    evaluatedHour,
    baselineSnap.totalAccommodated,
  );

  const eligibleCandidates = SYRACUSE_SHELTERS.filter((s) => {
    const resolved = resolveShelterStatusAtHour(s.id, s.initialStatus, evaluatedHour, baselineInput);
    return resolved.status === 'needs-generator' && resolved.canAcceptGenerator;
  }).map((s) => s.id);

  const maxGenerators = Math.max(0, Math.min(input.availableGenerators, eligibleCandidates.length));

  if (maxGenerators === 0 || eligibleCandidates.length === 0) {
    return {
      evaluatedHour,
      fallbackToPeakHour,
      baseline: baselineEval,
      best: baselineEval,
      alternatives: [],
      improvementOverBaseline: 0,
      causalSummary:
        input.availableGenerators === 0
          ? 'No backup generators are available to deploy.'
          : 'No standby warming centers are eligible for generator deployment at this hour.',
    };
  }

  const combos = generateCombinations(eligibleCandidates, maxGenerators);
  const evaluations = combos.map((ids) =>
    ids.length === 0
      ? baselineEval
      : evaluateCombination(baselineInput, ids, evaluatedHour, baselineSnap.totalAccommodated),
  );

  const sorted = [...evaluations].sort(compareStrategies);
  const best = sorted[0];
  const alternatives = sorted.filter(
    (e) =>
      e.deployedShelterIds.length > 0 &&
      e.deployedShelterIds.join(',') !== best.deployedShelterIds.join(','),
  );

  let causalSummary: string;
  if (best.deployedShelterIds.length === 0 || best.improvementOverBaseline <= 0) {
    if (best.totalUnmet === 0) {
      causalSummary = `All ${best.totalDemand} shelter requests at +${evaluatedHour}H are already covered by active warming centers without deploying additional generators.`;
    } else {
      causalSummary = `Road closures prevent any standby generator from adding reachable shelter capacity, leaving ${best.totalUnmet}/${best.totalDemand} requests unmet at +${evaluatedHour}H. Reopen a blocked corridor to restore access.`;
    }
  } else {
    const bestNames = best.deployedShelterNames.join(' + ');
    const largerAlternative = alternatives.find(
      (alt) => alt.addedCapacity > best.addedCapacity && alt.totalAccommodated < best.totalAccommodated,
    );

    if (largerAlternative) {
      const altNames = largerAlternative.deployedShelterNames.join(' + ');
      const gainOverAlt = best.totalAccommodated - largerAlternative.totalAccommodated;
      causalSummary = `Deploying to ${bestNames} (+${best.addedCapacity} seats) accommodates ${best.totalAccommodated}/${best.totalDemand} residents (${best.totalUnmet} unmet)—helping ${gainOverAlt} more residents than ${altNames} (+${largerAlternative.addedCapacity} seats), where road closures leave ${largerAlternative.unusedAddedCapacity} seats unreachable.`;
    } else {
      causalSummary = `Deploying to ${bestNames} (+${best.addedCapacity} seats) fulfills ${best.improvementOverBaseline} additional shelter requests at +${evaluatedHour}H, raising coverage from ${baselineEval.coveragePercent}% to ${best.coveragePercent}%.`;
    }
  }

  return {
    evaluatedHour,
    fallbackToPeakHour,
    baseline: baselineEval,
    best,
    alternatives,
    improvementOverBaseline: best.improvementOverBaseline,
    causalSummary,
  };
}
