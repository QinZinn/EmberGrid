import { describe, expect, it } from 'vitest';
import { solveShelterAllocation } from '@/engine/maxFlow';
import {
  createSimulationInputFromScenario,
  simulateHour,
  simulateTimeline,
} from '@/engine/simulation';
import { findOptimalGeneratorAllocation } from '@/engine/optimizer';
import { getScenarioById } from '@/data/scenarios';
import { SYRACUSE_ROADS } from '@/data/syracuse';

describe('Min-Cost Max-Flow, simulation timeline, and generator optimizer', () => {
  it('reports 100% coverage with no NaN when total demand is zero', () => {
    const res = solveShelterAllocation({
      demands: { 'north-ridge': 0, 'central-core': 0 },
      shelters: [{ id: 'north-center', capacity: 40 }],
      reachability: {
        'north-ridge': { 'north-center': { reachable: true, travelMinutes: 4, pathRoadIds: [] } },
        'central-core': { 'north-center': { reachable: true, travelMinutes: 10, pathRoadIds: [] } },
      },
    });
    expect(res.totalDemand).toBe(0);
    expect(res.totalUnmet).toBe(0);
    expect(res.coveragePercent).toBe(100);
    expect(Number.isNaN(res.avgTravelMinutes)).toBe(false);
  });

  it('proves North Library beats South Stadium in The Last Generator at Hour 12', () => {
    const baseInput = createSimulationInputFromScenario(getScenarioById('last-generator'));
    const baseline = simulateHour(baseInput, 12);
    const stadium = simulateHour({ ...baseInput, deployedGeneratorShelterIds: ['south-stadium'] }, 12);
    const library = simulateHour({ ...baseInput, deployedGeneratorShelterIds: ['north-library'] }, 12);
    const opt = findOptimalGeneratorAllocation(baseInput);

    expect(baseline.totalDemand).toBeGreaterThanOrEqual(135);
    expect(baseline.totalDemand).toBeLessThanOrEqual(165);
    expect(baseline.totalUnmet).toBeGreaterThanOrEqual(35);

    expect(stadium.totalUnmet).toBeGreaterThan(0);
    expect(library.totalUnmet).toBeLessThan(stadium.totalUnmet);
    expect(library.totalAccommodated - stadium.totalAccommodated).toBeGreaterThanOrEqual(15);
    expect(opt.best.deployedShelterIds).toEqual(['north-library']);
    expect(opt.improvementOverBaseline).toBeGreaterThan(0);
  });

  it('reopening I-81 North Viaduct changes reachability and allocation dynamically', () => {
    const baseInput = createSimulationInputFromScenario(getScenarioById('last-generator'));
    const openInput = {
      ...baseInput,
      closedRoadIds: baseInput.closedRoadIds.filter((id) => id !== 'i81-north'),
    };
    const stadiumClosed = simulateHour({ ...baseInput, deployedGeneratorShelterIds: ['south-stadium'] }, 12);
    const stadiumOpen = simulateHour({ ...openInput, deployedGeneratorShelterIds: ['south-stadium'] }, 12);
    expect(stadiumOpen.totalAccommodated).toBeGreaterThan(stadiumClosed.totalAccommodated);
  });

  it('respects zero and excess generator count bounds', () => {
    const baseInput = createSimulationInputFromScenario(getScenarioById('last-generator'));
    const zeroOpt = findOptimalGeneratorAllocation({ ...baseInput, availableGenerators: 0 });
    expect(zeroOpt.best.deployedShelterIds).toEqual([]);

    const excessOpt = findOptimalGeneratorAllocation({ ...baseInput, availableGenerators: 10 });
    expect(excessOpt.best.deployedShelterIds.length).toBeLessThanOrEqual(3);
    expect(new Set(excessOpt.best.deployedShelterIds).size).toBe(excessOpt.best.deployedShelterIds.length);
  });

  it('applies Shelter Overload Hour 6 offline event and excludes offline facility from generators', () => {
    const input = createSimulationInputFromScenario(getScenarioById('shelter-overload'));
    const h5 = simulateHour(input, 5);
    const h7 = simulateHour(input, 7);
    expect(h5.shelters.find((s) => s.id === 'south-center')?.status).toBe('active');
    expect(h7.shelters.find((s) => s.id === 'south-center')?.status).toBe('offline');
    expect(h7.shelters.find((s) => s.id === 'south-center')?.capacity).toBe(0);

    const opt = findOptimalGeneratorAllocation({ ...input, selectedHour: 12 });
    expect(opt.best.deployedShelterIds).not.toContain('south-center');

    const series = simulateTimeline(input);
    expect(series).toHaveLength(25);
    expect(series[7].totalCapacity).toBeLessThan(series[5].totalCapacity);
  });

  it('handles isolated neighborhood cleanly in simulation and falls back to peak hour when hour 0 demand is 0', () => {
    const baseInput = createSimulationInputFromScenario(getScenarioById('last-generator'));
    const isolated = simulateHour({ ...baseInput, closedRoadIds: SYRACUSE_ROADS.map((r) => r.id) }, 12);
    const west = isolated.neighborhoods.find((n) => n.id === 'westside')!;
    expect(west.isDisconnected).toBe(true);
    expect(west.reachableCapacity).toBe(0);
    expect(west.unmet).toBe(west.demand);

    const optAtZero = findOptimalGeneratorAllocation({ ...baseInput, selectedHour: 0 });
    expect(optAtZero.evaluatedHour).toBeGreaterThan(0);
    expect(optAtZero.best.deployedShelterIds).toEqual(['north-library']);
  });

  it('does not claim requests are covered when total road isolation blocks every standby shelter', () => {
    const baseInput = createSimulationInputFromScenario(getScenarioById('last-generator'));
    const optIsolated = findOptimalGeneratorAllocation({
      ...baseInput,
      closedRoadIds: SYRACUSE_ROADS.map((r) => r.id),
      selectedHour: 12,
    });
    expect(optIsolated.best.totalUnmet).toBeGreaterThan(0);
    expect(optIsolated.causalSummary.toLowerCase()).not.toContain('already covered');
    expect(optIsolated.causalSummary.toLowerCase()).toContain('road closures');
  });
});
