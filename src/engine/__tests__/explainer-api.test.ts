import { afterEach, describe, expect, it, vi } from 'vitest';
import { generateDeterministicAdvice } from '@/engine/explainer';
import {
  createSimulationInputFromScenario,
  simulateHour,
  simulateTimeline,
} from '@/engine/simulation';
import { findOptimalGeneratorAllocation } from '@/engine/optimizer';
import { getScenarioById } from '@/data/scenarios';
import { SYRACUSE_ROADS } from '@/data/syracuse';
import { GET as getWeather } from '@/app/api/weather/route';
import { POST as postAdvisor } from '@/app/api/advisor/route';

describe('Deterministic explainer and API routes', () => {
  afterEach(() => {
    vi.restoreAllMocks();
    vi.unstubAllEnvs();
  });

  it('grounds deterministic advice in exact simulation and optimization numbers', () => {
    const input = createSimulationInputFromScenario(getScenarioById('last-generator'));
    const snapshot = simulateHour(input, 12);
    const optimization = findOptimalGeneratorAllocation(input);
    const timeline = simulateTimeline(input);

    const whyRes = generateDeterministicAdvice({
      question: 'Why is North Library the best generator location?',
      snapshot,
      optimization,
      timeline,
    });
    expect(whyRes.provider).toBe('deterministic');
    expect(whyRes.answer).toContain('North Library');
    expect(whyRes.recommendedShelterIds).toEqual(['north-library']);
    expect(whyRes.highlights.length).toBeGreaterThanOrEqual(2);
  });

  it('returns graceful error payload when weather APIs fail', async () => {
    vi.spyOn(globalThis, 'fetch').mockRejectedValue(new Error('network offline'));
    const req = new Request('http://localhost:3000/api/weather?lat=43.0481&lon=-76.1474');
    const res = await getWeather(req);
    const body = await res.json();
    expect(res.status).toBe(200);
    expect(body.ok).toBe(false);
    expect(typeof body.error).toBe('string');
  });

  it('falls back to deterministic advisor when API keys are missing or upstream fails', async () => {
    vi.stubEnv('GEMINI_API_KEY', '');
    vi.stubEnv('OPENAI_API_KEY', '');

    const input = createSimulationInputFromScenario(getScenarioById('last-generator'));
    const snapshot = simulateHour(input, 12);
    const optimization = findOptimalGeneratorAllocation(input);
    const timeline = simulateTimeline(input);

    const req = new Request('http://localhost:3000/api/advisor', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        question: 'Summarize the next six hours.',
        snapshot,
        optimization,
        timeline,
      }),
    });
    const res = await postAdvisor(req);
    const body = await res.json();
    expect(res.status).toBe(200);
    expect(body.provider).toBe('deterministic');
    expect(body.answer.length).toBeGreaterThan(20);
  });

  it('uses forecast_hours=25 and guards null hourly temperatures in /api/weather', async () => {
    const fetchSpy = vi.spyOn(globalThis, 'fetch').mockImplementation(async (url) => {
      const u = String(url);
      if (u.includes('open-meteo.com')) {
        return new Response(
          JSON.stringify({
            current: { temperature_2m: -12.4, wind_speed_10m: 30, snowfall: 2.5 },
            hourly: {
              temperature_2m: [null, -13, -14, -15],
              snowfall: [1.0, null, 2.0],
            },
          }),
          { status: 200 },
        );
      }
      return new Response(JSON.stringify({ features: [] }), { status: 200 });
    });

    const req = new Request('http://localhost:3000/api/weather?lat=43.0481&lon=-76.1474');
    const res = await getWeather(req);
    const body = await res.json();

    expect(body.ok).toBe(true);
    expect(String(fetchSpy.mock.calls[0][0])).toContain('forecast_hours=25');
    expect(body.hourlyTempCurve).toHaveLength(25);
    expect(body.hourlyTempCurve[0]).toBe(-12.4);
    expect(body.hourlyTempCurve[1]).toBe(-13);
  });

  it('sets thinkingBudget: 0 when calling Gemini 2.5 Flash in /api/advisor', async () => {
    vi.stubEnv('GEMINI_API_KEY', 'test-gemini-key');
    vi.stubEnv('OPENAI_API_KEY', '');

    let capturedBody: Record<string, unknown> | null = null;
    vi.spyOn(globalThis, 'fetch').mockImplementation(async (_url, init) => {
      capturedBody = JSON.parse(String(init?.body ?? '{}'));
      return new Response(
        JSON.stringify({
          candidates: [{ content: { parts: [{ text: 'Grounded Gemini response.' }] } }],
        }),
        { status: 200 },
      );
    });

    const input = createSimulationInputFromScenario(getScenarioById('last-generator'));
    const snapshot = simulateHour(input, 12);
    const optimization = findOptimalGeneratorAllocation(input);
    const timeline = simulateTimeline(input);

    const req = new Request('http://localhost:3000/api/advisor', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ question: 'Brief me.', snapshot, optimization, timeline }),
    });
    const res = await postAdvisor(req);
    const body = await res.json();

    expect(body.provider).toBe('gemini');
    expect(body.answer).toBe('Grounded Gemini response.');
    const genCfg = (capturedBody as { generationConfig?: { thinkingConfig?: { thinkingBudget?: number } } } | null)
      ?.generationConfig;
    expect(genCfg?.thinkingConfig?.thinkingBudget).toBe(0);
  });

  it('reports road-blocked unmet demand in deterministic highlights when isolated', () => {
    const baseInput = createSimulationInputFromScenario(getScenarioById('last-generator'));
    const isolatedInput = { ...baseInput, closedRoadIds: SYRACUSE_ROADS.map((r) => r.id) };
    const snapshot = simulateHour(isolatedInput, 12);
    const optimization = findOptimalGeneratorAllocation(isolatedInput);
    const timeline = simulateTimeline(isolatedInput);

    const advice = generateDeterministicAdvice({
      question: 'Summarize the situation',
      snapshot,
      optimization,
      timeline,
    });
    expect(advice.highlights.join(' ').toLowerCase()).not.toContain('no extra generator deployment needed');
    expect(advice.highlights.join(' ').toLowerCase()).toContain('unmet');
  });
});
