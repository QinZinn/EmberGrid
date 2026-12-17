import { afterEach, describe, expect, it, vi } from 'vitest';
import { generateDeterministicAdvice } from '@/engine/explainer';
import {
  createSimulationInputFromScenario,
  simulateHour,
  simulateTimeline,
} from '@/engine/simulation';
import { findOptimalGeneratorAllocation } from '@/engine/optimizer';
import { getScenarioById } from '@/data/scenarios';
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
});
