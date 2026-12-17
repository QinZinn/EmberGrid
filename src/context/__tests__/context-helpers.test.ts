import { describe, expect, it } from 'vitest';
import { createInitialState, emberGridReducer } from '@/context/EmberGridContext';

describe('EmberGrid state transitions', () => {
  it('switches from Live Weather to Scenario Mode cleanly when a weather slider changes', () => {
    const initial = createInitialState('last-generator');
    const withLive = emberGridReducer(initial, {
      type: 'APPLY_LIVE_WEATHER',
      payload: {
        ok: true,
        locationName: 'Syracuse, NY',
        temperatureC: -4,
        windKmh: 22,
        snowfallCm: 5,
        hourlyTempCurve: Array(25).fill(-4),
        alerts: [],
        fetchedAt: '2026-12-17T12:00:00Z',
      },
    });
    expect(withLive.weatherMode).toBe('live');
    expect(withLive.temperatureC).toBe(-4);

    const overridden = emberGridReducer(withLive, { type: 'SET_TEMPERATURE', value: -20 });
    expect(overridden.weatherMode).toBe('scenario');
    expect(overridden.temperatureC).toBe(-20);
  });

  it('tracks manual deployments separately from optimal plan and keeps Playground isolated', () => {
    const initial = createInitialState('last-generator');
    const manual = emberGridReducer(initial, { type: 'TOGGLE_GENERATOR', shelterId: 'south-stadium' });
    expect(manual.deployedGeneratorShelterIds).toEqual(['south-stadium']);
    expect(manual.lastManualGeneratorShelterIds).toEqual(['south-stadium']);

    const playground = emberGridReducer(manual, {
      type: 'LAUNCH_PLAYGROUND',
      scenarioId: 'last-generator',
    });
    expect(playground.activeTab).toBe('playground');
    expect(playground.playground.selectedShelterIds).toEqual([]);
    expect(playground.playground.hasEvaluated).toBe(false);
    expect(playground.playground.hasRevealedOptimal).toBe(false);
  });

  it('allows warming outdoor temperature above the 16C comfort threshold', () => {
    const initial = createInitialState('last-generator');
    const warm = emberGridReducer(initial, { type: 'SET_TEMPERATURE', value: 20 });
    expect(warm.temperatureC).toBe(20);
  });
});
