import { describe, expect, it } from 'vitest';
import {
  SYRACUSE_CENTER,
  SYRACUSE_NEIGHBORHOODS,
  SYRACUSE_ROADS,
  SYRACUSE_SHELTERS,
} from '@/data/syracuse';
import { DEFAULT_SCENARIO_ID, SCENARIOS, getScenarioById } from '@/data/scenarios';

describe('Syracuse city dataset and scenarios', () => {
  it('defines 8 neighborhoods, 5 shelters, and 18 valid road corridors anchored to Syracuse NY', () => {
    expect(SYRACUSE_CENTER).toEqual([-76.1474, 43.0481]);
    expect(SYRACUSE_NEIGHBORHOODS).toHaveLength(8);
    expect(SYRACUSE_SHELTERS).toHaveLength(5);
    expect(SYRACUSE_ROADS).toHaveLength(18);

    const nodeIds = new Set([
      ...SYRACUSE_NEIGHBORHOODS.map((n) => n.id),
      ...SYRACUSE_SHELTERS.map((s) => s.id),
    ]);
    for (const road of SYRACUSE_ROADS) {
      expect(nodeIds.has(road.from)).toBe(true);
      expect(nodeIds.has(road.to)).toBe(true);
      expect(road.baseMinutes).toBeGreaterThan(0);
      expect(road.coordinates.length).toBeGreaterThanOrEqual(2);
    }
    for (const n of SYRACUSE_NEIGHBORHOODS) {
      expect(n.polygon.length).toBeGreaterThanOrEqual(4);
    }
  });

  it('defines all 6 scenarios with valid IDs and >= 3 standby candidates for every 2-generator scenario', () => {
    expect(SCENARIOS).toHaveLength(6);
    expect(getScenarioById(DEFAULT_SCENARIO_ID).id).toBe('last-generator');

    const roadIds = new Set(SYRACUSE_ROADS.map((r) => r.id));
    for (const scenario of SCENARIOS) {
      for (const closedId of scenario.closedRoadIds) {
        expect(roadIds.has(closedId)).toBe(true);
      }
      const standbyCount = SYRACUSE_SHELTERS.filter((s) => {
        const status = scenario.shelterStatusOverrides?.[s.id] ?? s.initialStatus;
        return status === 'needs-generator';
      }).length;
      if (scenario.availableGenerators >= 2) {
        expect(standbyCount).toBeGreaterThanOrEqual(3);
      }
    }
  });
});
