import { NextResponse } from 'next/server';
import { generateDeterministicAdvice } from '@/engine/explainer';
import type {
  AdvisorResponse,
  OptimizationResult,
  SimulationSnapshot,
  TimelineSeriesPoint,
} from '@/engine/types';

interface AdvisorRequestBody {
  question?: string;
  snapshot?: SimulationSnapshot;
  optimization?: OptimizationResult;
  timeline?: TimelineSeriesPoint[];
}

function buildCompactContext(
  snapshot: SimulationSnapshot,
  optimization: OptimizationResult,
  timeline: TimelineSeriesPoint[],
): string {
  const summary = {
    hour: snapshot.hour,
    outdoorTempC: snapshot.outdoorTempC,
    windChillC: snapshot.windChillC,
    snowfallCm: snapshot.snowfallCm,
    maxSafeTravelMinutes: snapshot.maxSafeTravelMinutes,
    closedRoadsCount: snapshot.closedRoadIds.length,
    totals: {
      affectedHouseholds: snapshot.totalAffectedHouseholds,
      demand: snapshot.totalDemand,
      accommodated: snapshot.totalAccommodated,
      unmet: snapshot.totalUnmet,
      coveragePercent: snapshot.coveragePercent,
      capacity: snapshot.totalCapacity,
    },
    neighborhoods: snapshot.neighborhoods.map((n) => ({
      name: n.name,
      outagePercent: n.outagePercent,
      indoorTempC: n.indoorTempC,
      demand: n.demand,
      accommodated: n.accommodated,
      unmet: n.unmet,
      reachableCapacity: n.reachableCapacity,
      disconnected: n.isDisconnected,
      status: n.status,
    })),
    shelters: snapshot.shelters.map((s) => ({
      name: s.name,
      status: s.status,
      occupied: s.occupied,
      capacity: s.capacity,
      baseCapacity: s.baseCapacity,
      poweredByGenerator: s.poweredByGenerator,
    })),
    optimization: {
      evaluatedHour: optimization.evaluatedHour,
      best: optimization.best.deployedShelterNames,
      bestAccommodated: optimization.best.totalAccommodated,
      bestUnmet: optimization.best.totalUnmet,
      improvementOverBaseline: optimization.improvementOverBaseline,
      causalSummary: optimization.causalSummary,
      alternatives: optimization.alternatives.slice(0, 3).map((a) => ({
        shelters: a.deployedShelterNames,
        addedCapacity: a.addedCapacity,
        accommodated: a.totalAccommodated,
        unmet: a.totalUnmet,
        unusedAddedCapacity: a.unusedAddedCapacity,
      })),
    },
    outlookPlus6h: timeline[Math.min(24, snapshot.hour + 6)] ?? null,
  };
  return JSON.stringify(summary);
}

const SYSTEM_PROMPT = `You are Ember AI, the emergency simulation advisor inside EmberGrid (Syracuse, NY winter emergency simulator).
Rules:
1. Cite ONLY numerical values present in the supplied JSON simulation snapshot and optimization output. NEVER invent or estimate numbers.
2. Answer concisely in 2–4 plain sentences tailored to an emergency coordinator.
3. Explain causal relationships clearly (e.g., road closures isolating neighborhoods from larger shelters).
4. Mention briefly that outputs are modeled simulation projections, not operational forecasts.`;

async function callGemini(apiKey: string, question: string, contextJson: string): Promise<string | null> {
  const url = `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent?key=${encodeURIComponent(apiKey)}`;
  const res = await fetch(url, {
    method: 'POST',
    signal: AbortSignal.timeout(10000),
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      systemInstruction: { parts: [{ text: SYSTEM_PROMPT }] },
      contents: [
        {
          role: 'user',
          parts: [{ text: `Simulation data:\n${contextJson}\n\nCoordinator question: ${question}` }],
        },
      ],
      generationConfig: {
        temperature: 0.2,
        maxOutputTokens: 320,
        thinkingConfig: { thinkingBudget: 0 },
      },
    }),
  });
  if (!res.ok) return null;
  const data = (await res.json()) as {
    candidates?: Array<{ content?: { parts?: Array<{ text?: string }> } }>;
  };
  const text = data.candidates?.[0]?.content?.parts?.[0]?.text?.trim();
  return text || null;
}

async function callOpenAI(apiKey: string, question: string, contextJson: string): Promise<string | null> {
  const res = await fetch('https://api.openai.com/v1/chat/completions', {
    method: 'POST',
    signal: AbortSignal.timeout(10000),
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${apiKey}`,
    },
    body: JSON.stringify({
      model: 'gpt-4o-mini',
      temperature: 0.2,
      max_tokens: 320,
      messages: [
        { role: 'system', content: SYSTEM_PROMPT },
        {
          role: 'user',
          content: `Simulation data:\n${contextJson}\n\nCoordinator question: ${question}`,
        },
      ],
    }),
  });
  if (!res.ok) return null;
  const data = (await res.json()) as {
    choices?: Array<{ message?: { content?: string } }>;
  };
  const text = data.choices?.[0]?.message?.content?.trim();
  return text || null;
}

export async function POST(request: Request): Promise<Response> {
  try {
    const body = (await request.json()) as AdvisorRequestBody;
    const question = body.question?.trim() || 'Summarize the current emergency state.';
    if (!body.snapshot || !body.optimization) {
      return NextResponse.json(
        { error: 'Missing simulation snapshot or optimization payload.' },
        { status: 400 },
      );
    }

    const timeline = body.timeline ?? [];
    const deterministic = generateDeterministicAdvice({
      question,
      snapshot: body.snapshot,
      optimization: body.optimization,
      timeline,
    });

    const geminiKey = process.env.GEMINI_API_KEY?.trim();
    const openaiKey = process.env.OPENAI_API_KEY?.trim();
    const contextJson = buildCompactContext(body.snapshot, body.optimization, timeline);

    if (geminiKey) {
      try {
        const text = await callGemini(geminiKey, question, contextJson);
        if (text) {
          const response: AdvisorResponse = {
            answer: text,
            provider: 'gemini',
            highlights: deterministic.highlights,
            recommendedShelterIds: deterministic.recommendedShelterIds,
          };
          return NextResponse.json(response, { status: 200 });
        }
      } catch {
        // Fall through to OpenAI or deterministic fallback
      }
    }

    if (openaiKey) {
      try {
        const text = await callOpenAI(openaiKey, question, contextJson);
        if (text) {
          const response: AdvisorResponse = {
            answer: text,
            provider: 'openai',
            highlights: deterministic.highlights,
            recommendedShelterIds: deterministic.recommendedShelterIds,
          };
          return NextResponse.json(response, { status: 200 });
        }
      } catch {
        // Fall through to deterministic fallback
      }
    }

    return NextResponse.json(deterministic, { status: 200 });
  } catch {
    return NextResponse.json(
      { error: 'Invalid advisor request payload.' },
      { status: 400 },
    );
  }
}
