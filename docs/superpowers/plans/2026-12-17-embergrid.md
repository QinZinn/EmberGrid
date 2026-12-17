# EmberGrid Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Build **EmberGrid**, an interactive winter emergency simulation and resource-allocation web application anchored to Syracuse, NY, featuring a 5-system cascading engine, Min-Cost Max-Flow generator optimizer, 24-hour time-travel map, *The Last Generator* Strategy Playground, synchronized dual-map comparison, live Open-Meteo + US NWS weather, and Ember AI advisor.

**Architecture:** Pure client-side TypeScript simulation and optimization engine (`src/engine/`, `src/data/`) paired with two thin Next.js App Router API routes (`/api/weather`, `/api/advisor`) and a centralized typed React state provider (`src/context/EmberGridContext.tsx`). All frontend UI/UX, styling, MapLibre visualization, Recharts graphs, and interactive views (`src/app/globals.css`, `src/app/layout.tsx`, `src/app/page.tsx`, `src/components/**`) are delegated to **Codex CLI** (`codex exec -m gpt-6.3-astra -c model_reasoning_effort="high"`) instructed with the local **`ui-ux-pro-max`** skill.

**Tech Stack:** Next.js (App Router), React 19, TypeScript, Tailwind CSS, MapLibre GL JS, Recharts, Framer Motion, `@phosphor-icons/react`, Vitest, `pnpm`.

**Spec:** `docs/superpowers/specs/2026-12-17-embergrid-design.md`

## Global Constraints

- **Zero-key basemap:** MapLibre GL JS uses free CARTO Dark Matter tiles (`https://basemaps.cartocdn.com/gl/dark-matter-gl-style/style.json`) with an inline dark vector fallback if tiles fail to load.
- **Color tokens (verbatim from spec):** Midnight navy `#080F1E`, Deep slate `#111C30`, Ice blue `#38BDF8`, Ember orange `#FF783E`, Emergency red `#F43F5E`, Emerald green `#34D399`, Snow white `#F1F5F9`.
- **Icons & accessibility:** Use `@phosphor-icons/react` (no emojis as structural UI icons); never communicate state with color alone; clearly badge **Live Weather** vs. **Simulated Emergency Conditions**; include a subtle educational-simulation disclaimer.
- **Credibility pipeline:** All numbers are computed deterministically by `src/engine/`; `/api/advisor` strictly formats those numbers (Gemini 2.5 Flash via `GEMINI_API_KEY`, OpenAI `gpt-4o-mini` via `OPENAI_API_KEY`, or deterministic fallback).
- **Frontend delegation rule:** All files under `src/app/globals.css`, `src/app/layout.tsx`, `src/app/page.tsx`, and `src/components/**` MUST be built via `codex exec -m gpt-6.3-astra -c model_reasoning_effort="high"` applying `.agents/skills/ui-ux-pro-max/SKILL.md`. If Codex errors or is unavailable, stop and report to the user rather than bypassing delegation.
- **Windows shell rule:** All terminal commands use Windows PowerShell 5.1 syntax (`;` instead of `&&`).

## Review Focus

1. **Total neighborhood isolation (all roads closed):** Closing every edge connected to a neighborhood must produce `reachableCapacity === 0`, `isDisconnected === true`, `unmet === demand`, and never loop or throw in Dijkstra or Max-Flow. *(Pinned in Task 2: `marks fully isolated neighborhood as disconnected with zero reachable shelters` & Task 3: `handles isolated neighborhood cleanly in simulation`)*
2. **Zero outage or mild outdoor temperature (`T_outside >= 16°C`):** Demand must floor cleanly at `0` and request coverage must report `100` (never `NaN` or negative). *(Pinned in Task 2: `floors demand at zero for zero outage or mild weather` & Task 3: `reports 100% coverage with no NaN when total demand is zero`)*
3. **Generator count bounds (`0` generators or `availableGenerators > candidates.length`):** Optimizer must return baseline when `0`, cap at available candidates when exceeding count, and never duplicate a shelter ID. *(Pinned in Task 3: `respects zero and excess generator count bounds`)*
4. **Mid-timeline non-recoverable shelter closure & road toggles:** In *Shelter Overload*, `south-center` goes offline at Hour 6 (excluded from generator candidates), updating Hours `6..24` deterministically; toggling `i81-north` open recalculates reachability across the timeline. *(Pinned in Task 3: `applies Shelter Overload Hour 6 offline event and excludes offline facility from generators` & `reopening I-81 North Viaduct changes reachability and allocation`)*
5. **External API failure / missing LLM keys:** Offline Open-Meteo/NWS responses must return `{ ok: false, error }` without throwing; missing `GEMINI_API_KEY`/`OPENAI_API_KEY` or upstream HTTP errors must fall back cleanly to `provider: 'deterministic'`. *(Pinned in Task 4: `returns graceful error payload when weather APIs fail` & `falls back to deterministic advisor when API keys are missing or upstream fails`)*

---

## File Structure

- `package.json`, `tsconfig.json`, `next.config.ts`, `postcss.config.mjs`, `vitest.config.ts`, `.gitignore`, `.env.example` — Project configuration
- `src/lib/utils.ts` — `cn()` class helper and telemetry formatters
- `src/engine/types.ts` — Shared TypeScript domain interfaces
- `src/data/syracuse.ts` — 8 Syracuse neighborhoods (polygons + thermal params), 5 warming centers, 18 road corridors
- `src/data/scenarios.ts` — All 6 prebuilt winter emergency scenarios
- `src/engine/thermal.ts` — Wind chill and Newton exponential indoor cooling (static + hourly curve)
- `src/engine/demand.ts` — Coupled outage + indoor temperature + vulnerability shelter demand model
- `src/engine/graph.ts` — Weather travel delay, safe travel threshold, Dijkstra reachability matrix
- `src/engine/maxFlow.ts` — Min-Cost Max-Flow (Successive Shortest Augmenting Path / SPFA)
- `src/engine/simulation.ts` — Single-hour 5-system snapshot (`simulateHour`) and 0..24h timeline (`simulateTimeline`)
- `src/engine/optimizer.ts` — Combinatorial backup generator search & causal delta builder
- `src/engine/explainer.ts` — Grounded deterministic coordinator advisor
- `src/app/api/weather/route.ts` — Open-Meteo + US NWS alerts proxy with graceful fallback
- `src/app/api/advisor/route.ts` — Gemini / OpenAI REST advisor with deterministic fallback
- `src/context/EmberGridContext.tsx` — Typed application state, Playground state, Compare Plans selectors, playback loop
- `src/app/globals.css`, `src/app/layout.tsx`, `src/app/page.tsx` — Theme tokens, fonts, application shell *(Codex)*
- `src/components/map/EmberMap.tsx` — Interactive & syncable MapLibre GL JS Syracuse map *(Codex)*
- `src/components/layout/TopCommandBar.tsx` — Navigation, weather mode toggle, animated KPI strip *(Codex)*
- `src/components/panels/ScenarioControlPanel.tsx` — Sliders, road closure toggles, generator controls, NWS alerts *(Codex)*
- `src/components/panels/NeighborhoodInspector.tsx` — District telemetry + `[Explore Interventions]` contextual actions *(Codex)*
- `src/components/panels/EmberAdvisorPanel.tsx` — Ember AI chat, quick prompts, apply-strategy CTA *(Codex)*
- `src/components/timeline/TimelineScrubber.tsx` — 0h..24h scrubber, rewind/play/2x, severity spark-bar *(Codex)*
- `src/components/charts/DemandForecastChart.tsx` — Recharts 24h demand/capacity/cooling chart *(Codex)*
- `src/components/playground/StrategyPlayground.tsx` — Dynamic human-vs-algorithm *Last Generator* challenge *(Codex)*
- `src/components/compare/BeforeAfterCompare.tsx` — Synchronized dual maps + metrics delta table + bar chart *(Codex)*
- `src/components/scenarios/ScenarioLibrary.tsx` — All 6 scenario cards with launch actions *(Codex)*

---

### Task 1: Project Scaffolding, Core Types & Syracuse City Dataset

**Files:**
- Create: `package.json`, `tsconfig.json`, `next.config.ts`, `postcss.config.mjs`, `vitest.config.ts`, `.gitignore`, `.env.example`
- Create: `src/lib/utils.ts`
- Create: `src/engine/types.ts`
- Create: `src/data/syracuse.ts`
- Create: `src/data/scenarios.ts`
- Test: `src/data/__tests__/syracuse.test.ts`

**Interfaces:**
- Consumes: none (root foundation)
- Produces:
  - `src/engine/types.ts`: `InsulationClass`, `NeighborhoodZone`, `Neighborhood`, `ShelterStatus`, `Shelter`, `RoadEdge`, `WeatherAlert`, `WeatherState`, `ScenarioConfig`, `SimulationInput`, `ReachabilityEntry`, `ReachabilityMatrix`, `AllocationFlow`, `NeighborhoodStatus`, `NeighborhoodResult`, `ShelterResult`, `SimulationSnapshot`, `TimelineSeriesPoint`, `GeneratorStrategyEvaluation`, `OptimizationResult`, `AdvisorResponse`, `LiveWeatherPayload`
  - `src/data/syracuse.ts`: `SYRACUSE_CENTER: [number, number]`, `SYRACUSE_NEIGHBORHOODS: Neighborhood[]`, `SYRACUSE_SHELTERS: Shelter[]`, `SYRACUSE_ROADS: RoadEdge[]`
  - `src/data/scenarios.ts`: `SCENARIOS: ScenarioConfig[]`, `DEFAULT_SCENARIO_ID: string`, `getScenarioById(id: string): ScenarioConfig`
  - `src/lib/utils.ts`: `cn(...inputs: ClassValue[]): string`, `formatTempC(c: number): string`, `formatPercent(value: number): string`, `formatHourLabel(hour: number): string`

- [ ] **Step 1: Initialize git repo, scaffold Next.js + Vitest config, and install dependencies**
  Create `package.json` with Next.js 15/16, React 19, TypeScript, Tailwind CSS v4 (`@tailwindcss/postcss`, `tailwindcss`), `maplibre-gl`, `recharts`, `framer-motion`, `@phosphor-icons/react`, `clsx`, `tailwind-merge`, and dev dependencies `vitest`, `@types/node`, `@types/react`, `@types/react-dom`. Create `tsconfig.json` (`@/* -> ./src/*`), `next.config.ts`, `postcss.config.mjs`, `vitest.config.ts`, `.gitignore`, `.env.example` (`GEMINI_API_KEY=`, `OPENAI_API_KEY=`). Initialize git (`git init`) and install packages with `pnpm install`.

- [ ] **Step 2: Write the failing dataset integrity test in `src/data/__tests__/syracuse.test.ts`**

```ts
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
```

- [ ] **Step 3: Run test to verify it fails**
  Run: `pnpm test -- src/data/__tests__/syracuse.test.ts`
  Expected: FAIL with module resolution error (`@/data/syracuse` not found).

- [ ] **Step 4: Implement `src/lib/utils.ts`, `src/engine/types.ts`, `src/data/syracuse.ts`, and `src/data/scenarios.ts`**
  - Implement all domain types in `src/engine/types.ts`.
  - Author `src/data/syracuse.ts` with real Syracuse district polygons (closed rings `[lng, lat][]`), thermal loss constants `k` (`0.038..0.085`), 5 warming centers (`north-center` 40, `south-center` 60, `east-hub` 35, `north-library` 50, `south-stadium` 80), and 18 road edges including the 3 critical north-south crossings (`i81-north`, `salina-bridge`, `lodi-corridor`) and local connector edges calibrated so:
    - With the 3 critical crossings closed at `24 cm` snow / `45 km/h` wind (`safeTravel <= 15 min`), northern neighborhoods (`north-ridge`, `lakefront-north`) reach `north-center` and `north-library` (and `eastwood`/`east-hub` only if connected via open northern east-west corridor at >15 min or dedicated eastern hub), CANNOT reach `south-center` or `south-stadium` (`> 18 min`), while `central-core` reaches both northern and southern hubs (`<= 14 min`), and southern districts (`south-valley`, `brighton-south`, `university-hill`) reach `south-center` and `south-stadium`.
    - Reopening `i81-north` drops `north-ridge -> south-stadium` below `15 min`.
  - Author all 6 scenarios in `src/data/scenarios.ts`: `last-generator`, `great-blackout`, `frozen-roads`, `midnight-freeze` (with 25-point `hourlyTempCurve` from `-8°C` to `-28°C`), `shelter-overload` (`south-center` `offlineAtHour: 6`), and `perfect-storm`.

- [ ] **Step 5: Run tests and typecheck to verify pass**
  Run: `pnpm test -- src/data/__tests__/syracuse.test.ts; pnpm exec tsc --noEmit`
  Expected: PASS (2 tests passed, 0 TS errors).

- [ ] **Step 6: Commit**
  Run: `git add -A; git commit -m "feat: scaffold EmberGrid project, core types, and Syracuse dataset"`

---

### Task 2: Thermal Cooling, Shelter Demand & Road Reachability Graph Engine

**Files:**
- Create: `src/engine/thermal.ts`
- Create: `src/engine/demand.ts`
- Create: `src/engine/graph.ts`
- Test: `src/engine/__tests__/physics-graph.test.ts`

**Interfaces:**
- Consumes: `Neighborhood`, `Shelter`, `RoadEdge`, `ReachabilityMatrix`, `ReachabilityEntry` from `src/engine/types.ts`; `SYRACUSE_*` from `src/data/syracuse.ts`; `getScenarioById` from `src/data/scenarios.ts`
- Produces:
  - `src/engine/thermal.ts`:
    - `calculateWindChillC(tempC: number, windKmh: number): number`
    - `calculateIndoorTemperature(params: { initialTempC?: number; outdoorTempC: number; hourlyTempCurve?: number[]; heatLossK: number; windKmh: number; outageHours: number; outagePercent: number }): number`
  - `src/engine/demand.ts`:
    - `calculateAffectedHouseholds(population: number, outagePercent: number): number`
    - `calculateNeighborhoodDemand(params: { neighborhood: Neighborhood; indoorTempC: number; outagePercent: number; outageHours: number; outdoorTempC: number }): number`
  - `src/engine/graph.ts`:
    - `getWeatherTravelMultiplier(snowfallCm: number, windKmh: number): number`
    - `getMaxSafeTravelMinutes(snowfallCm: number, windKmh: number): number`
    - `computeReachabilityMatrix(params: { neighborhoods: Neighborhood[]; shelters: Shelter[]; roads: RoadEdge[]; closedRoadIds: string[]; snowfallCm: number; windKmh: number }): ReachabilityMatrix`

- [ ] **Step 1: Write failing tests in `src/engine/__tests__/physics-graph.test.ts`**

```ts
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
```

- [ ] **Step 2: Run test to verify it fails**
  Run: `pnpm test -- src/engine/__tests__/physics-graph.test.ts`
  Expected: FAIL (`@/engine/thermal` not found).

- [ ] **Step 3: Implement `src/engine/thermal.ts`, `src/engine/demand.ts`, and `src/engine/graph.ts`**
  - `thermal.ts`: NWS wind chill formula ($13.12 + 0.6215T - 11.37V^{0.16} + 0.3965TV^{0.16}$); Newton cooling with $k_{\text{eff}} = k \cdot (1 + \text{windKmh} / 200)$; when `hourlyTempCurve` is provided, step iteratively 1 hour at a time across `0..outageHours`. When `outagePercent <= 0`, return `initialTempC` (`20`).
  - `demand.ts`: Computes affected population `population * (outagePercent / 100) * electricHeatShare`, cold stress `clamp((16 - indoorTempC) / 22, 0, 1)`, and duration urgency ramp, yielding clean integer shelter requests (`0` if `outagePercent <= 0` or `indoorTempC >= 16`).
  - `graph.ts`: Undirected Dijkstra over open roads weighted by `baseMinutes * getWeatherTravelMultiplier(snowfallCm, windKmh)`. Record shortest `travelMinutes`, `pathRoadIds`, and `reachable = travelMinutes <= getMaxSafeTravelMinutes(snowfallCm, windKmh)`. Note: shelters located directly inside a neighborhood are linked by short local access road edges in `SYRACUSE_ROADS` (or if every road is closed, a neighborhood only loses access to shelters reached via closed edges — ensure `westside` has no co-located shelter so closing all roads cleanly isolates it!).

- [ ] **Step 4: Run tests to verify pass**
  Run: `pnpm test -- src/engine/__tests__/physics-graph.test.ts`
  Expected: PASS (4 tests passed).

- [ ] **Step 5: Commit**
  Run: `git add src/engine/thermal.ts src/engine/demand.ts src/engine/graph.ts src/engine/__tests__/physics-graph.test.ts; git commit -m "feat: add thermal cooling, demand, and Dijkstra reachability engine"`

---

### Task 3: Min-Cost Max-Flow Solver, 24-Hour Simulation & Combinatorial Generator Optimizer

**Files:**
- Create: `src/engine/maxFlow.ts`
- Create: `src/engine/simulation.ts`
- Create: `src/engine/optimizer.ts`
- Test: `src/engine/__tests__/allocation-optimizer.test.ts`

**Interfaces:**
- Consumes: `thermal.ts`, `demand.ts`, `graph.ts`, `types.ts`, `syracuse.ts`, `scenarios.ts`
- Produces:
  - `src/engine/maxFlow.ts`: `solveShelterAllocation(params: { demands: Record<string, number>; shelters: Array<{ id: string; capacity: number }>; reachability: ReachabilityMatrix }): { flows: AllocationFlow[]; accommodatedByNeighborhood: Record<string, number>; occupiedByShelter: Record<string, number>; totalDemand: number; totalAccommodated: number; totalUnmet: number; coveragePercent: number; avgTravelMinutes: number }`
  - `src/engine/simulation.ts`:
    - `createSimulationInputFromScenario(scenario: ScenarioConfig): SimulationInput`
    - `simulateHour(input: SimulationInput, hour: number): SimulationSnapshot`
    - `simulateTimeline(input: SimulationInput): TimelineSeriesPoint[]`
  - `src/engine/optimizer.ts`: `findOptimalGeneratorAllocation(input: SimulationInput): OptimizationResult`

- [ ] **Step 1: Write failing tests in `src/engine/__tests__/allocation-optimizer.test.ts`**

```ts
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
});
```

- [ ] **Step 2: Run test to verify it fails**
  Run: `pnpm test -- src/engine/__tests__/allocation-optimizer.test.ts`
  Expected: FAIL (`@/engine/maxFlow` not found).

- [ ] **Step 3: Implement `src/engine/maxFlow.ts`, `src/engine/simulation.ts`, and `src/engine/optimizer.ts`**
  - `maxFlow.ts`: Successive Shortest Augmenting Path (SPFA over residual graph with unit-integer capacities and integer cost `Math.round(travelMinutes * 10)`). Return exact flows, coverage (`totalDemand === 0 ? 100 : ...`), and `avgTravelMinutes` (`0` when `totalAccommodated === 0`).
  - `simulation.ts`: Computes effective shelter status at `hour` (`offlineAtHour !== undefined && hour >= offlineAtHour` -> `'offline'` with `0` capacity; deployed generators activate `'needs-generator'` shelters only), runs thermal + demand + reachability + maxFlow, assigns neighborhood status (`critical` if `unmet > 0`, `warning` if `isDisconnected` or reachable headroom < 15% of demand, `pressure` if reachable utilization >= 75%, else `met`). `simulateTimeline` runs `0..24`.
  - `optimizer.ts`: Determines `evaluatedHour` (`input.selectedHour`, or if `baseline.totalDemand === 0`, the highest-demand hour in `1..24`). Generates all $k$-combinations ($0 \le k \le \min(G, |\text{eligibleCandidates}|)$) excluding offline/already-active shelters. Ranks by `(totalAccommodated desc, disconnectedCount asc, avgTravelMinutes asc, cumulative24hAccommodated desc)`. Builds human-readable `causalSummary` highlighting unused capacity on runner-up strategies (e.g., South Stadium's unreachable seats).
  - Tune `src/data/syracuse.ts` / `src/data/scenarios.ts` demand/outage weights if needed so *The Last Generator* Hour 12 naturally lands right around `~150` requests (`~100` baseline, `~120` South Stadium, `~150` North Library).

- [ ] **Step 4: Run all engine tests to verify pass**
  Run: `pnpm test`
  Expected: PASS (all tests across Tasks 1–3 green).

- [ ] **Step 5: Commit**
  Run: `git add src/engine/ src/data/; git commit -m "feat: implement Min-Cost Max-Flow solver, 24h simulation, and generator optimizer"`

---

### Task 4: Deterministic Explainer & Next.js API Routes (`/api/weather`, `/api/advisor`)

**Files:**
- Create: `src/engine/explainer.ts`
- Create: `src/app/api/weather/route.ts`
- Create: `src/app/api/advisor/route.ts`
- Test: `src/engine/__tests__/explainer-api.test.ts`

**Interfaces:**
- Consumes: `SimulationSnapshot`, `OptimizationResult`, `TimelineSeriesPoint`, `AdvisorResponse`, `LiveWeatherPayload` from `src/engine/types.ts`
- Produces:
  - `src/engine/explainer.ts`: `generateDeterministicAdvice(params: { question: string; snapshot: SimulationSnapshot; optimization: OptimizationResult; timeline: TimelineSeriesPoint[] }): AdvisorResponse`
  - `src/app/api/weather/route.ts`: `GET(request: Request): Promise<Response>`
  - `src/app/api/advisor/route.ts`: `POST(request: Request): Promise<Response>`

- [ ] **Step 1: Write failing tests in `src/engine/__tests__/explainer-api.test.ts`**

```ts
import { afterEach, describe, expect, it, vi } from 'vitest';
import { generateDeterministicAdvice } from '@/engine/explainer';
import { createSimulationInputFromScenario, simulateHour, simulateTimeline } from '@/engine/simulation';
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
```

- [ ] **Step 2: Run test to verify it fails**
  Run: `pnpm test -- src/engine/__tests__/explainer-api.test.ts`
  Expected: FAIL (`@/engine/explainer` not found).

- [ ] **Step 3: Implement `src/engine/explainer.ts`, `src/app/api/weather/route.ts`, and `src/app/api/advisor/route.ts`**
  - `explainer.ts`: Classifies intent (urgent neighborhood, why optimal shelter wins, 6-hour outlook, shelter saturation order, delayed restoration, compare current vs. optimal, or general briefing) and formats crisp coordinator prose citing exact `snapshot` and `optimization` values plus an educational-simulation disclaimer line.
  - `/api/weather`: Fetches Open-Meteo `current=temperature_2m,wind_speed_10m,snowfall&hourly=temperature_2m&forecast_days=2` and NWS `https://api.weather.gov/alerts/active?point=${lat},${lon}` with `User-Agent: EmberGrid-Hackstead/1.0`. Normalizes into `LiveWeatherPayload` (`ok: true`, `temperatureC`, `windKmh`, `snowfallCm`, `hourlyTempCurve` length 25, `alerts`, `fetchedAt`); if Open-Meteo fails, returns `{ ok: false, error }` with HTTP 200 so the UI shows a non-crashing status pill.
  - `/api/advisor`: Builds a compact JSON summary of `snapshot`, `optimization`, and `timeline` and calls Gemini (`https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent`) when `GEMINI_API_KEY` is non-empty, else OpenAI (`https://api.openai.com/v1/chat/completions`, `gpt-4o-mini`) when `OPENAI_API_KEY` is non-empty, with a 10s `AbortSignal.timeout`. On missing key or any fetch/parse error, returns `generateDeterministicAdvice()`.

- [ ] **Step 4: Run all tests to verify pass**
  Run: `pnpm test`
  Expected: PASS.

- [ ] **Step 5: Commit**
  Run: `git add src/engine/explainer.ts src/app/api/ src/engine/__tests__/explainer-api.test.ts; git commit -m "feat: add deterministic advisor explainer, /api/weather, and /api/advisor routes"`

---

### Task 5: Typed Application State Provider (`EmberGridContext`)

**Files:**
- Create: `src/context/EmberGridContext.tsx`
- Test: `src/context/__tests__/context-helpers.test.ts`

**Interfaces:**
- Consumes: `src/engine/types.ts`, `src/data/syracuse.ts`, `src/data/scenarios.ts`, `src/engine/simulation.ts`, `src/engine/optimizer.ts`, `src/engine/explainer.ts`
- Produces:
  - `src/context/EmberGridContext.tsx`:
    - `WorkspaceTab = 'command' | 'playground' | 'compare' | 'scenarios'`
    - `EmberGridState` and `EmberGridContextValue`
    - `EmberGridProvider` component and `useEmberGrid()` hook
    - Exported pure reducer `emberGridReducer(state, action)` and `createInitialState(scenarioId?: string)` for unit testing without DOM overhead

- [ ] **Step 1: Write failing state-reducer tests in `src/context/__tests__/context-helpers.test.ts`**

```ts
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

    const playground = emberGridReducer(manual, { type: 'LAUNCH_PLAYGROUND', scenarioId: 'last-generator' });
    expect(playground.activeTab).toBe('playground');
    expect(playground.playground.selectedShelterIds).toEqual([]);
    expect(playground.playground.hasEvaluated).toBe(false);
    expect(playground.playground.hasRevealedOptimal).toBe(false);
  });
});
```

- [ ] **Step 2: Run test to verify it fails**
  Run: `pnpm test -- src/context/__tests__/context-helpers.test.ts`
  Expected: FAIL (`@/context/EmberGridContext` not found).

- [ ] **Step 3: Implement `src/context/EmberGridContext.tsx`**
  - Define clean, exhaustive actions for: `SET_TAB`, `LOAD_SCENARIO`, `RESET_SCENARIO`, `SET_HOUR`, `SET_PLAYING`, `SET_SPEED`, `SET_TEMPERATURE`, `SET_WIND`, `SET_SNOWFALL`, `SET_OUTAGE_MULTIPLIER`, `SET_GENERATORS`, `TOGGLE_ROAD`, `TOGGLE_GENERATOR`, `APPLY_OPTIMAL_ALLOCATION`, `SELECT_NEIGHBORHOOD`, `SELECT_SHELTER`, `APPLY_LIVE_WEATHER`, `SET_SCENARIO_MODE`, `LAUNCH_PLAYGROUND`, `PLAYGROUND_TOGGLE_SHELTER`, `PLAYGROUND_EVALUATE`, `PLAYGROUND_REVEAL_OPTIMAL`, `PLAYGROUND_RESET`, `QUEUE_ADVISOR_PROMPT`.
  - Memoize and expose in `useEmberGrid()`:
    - Live `snapshot`, `baselineSnapshot` (`deployedGeneratorShelterIds: []`), `manualSnapshot` (from `lastManualGeneratorShelterIds`), `optimalSnapshot`, `optimization`, `timeline`, `baselineTimeline`, `optimalTimeline`
    - Isolated Playground computed snapshots (`playgroundBaseSnapshot`, `playgroundUserSnapshot`, `playgroundOptimization`, `playgroundOptimalSnapshot`)
    - Async helpers `fetchLiveWeather()` and `askAdvisor(question: string)` (maintaining advisor message history + loading state + provider badge).
    - Playback `useEffect` interval advancing `selectedHour` (`0 -> 24`, pausing at `24`, respecting `1×` = 900ms / `2×` = 450ms).

- [ ] **Step 4: Run tests and typecheck to verify pass**
  Run: `pnpm test; pnpm exec tsc --noEmit`
  Expected: PASS.

- [ ] **Step 5: Commit**
  Run: `git add src/context/; git commit -m "feat: add EmberGridContext state management and memoized simulation selectors"`

---

### Task 6: Frontend Core — Design System, MapLibre Map, Command Center, Inspector, Advisor & Timeline (via Codex `gpt-6.3-astra` High + `ui-ux-pro-max`)

**Files:**
- Create: `src/app/globals.css`, `src/app/layout.tsx`
- Create: `src/components/map/EmberMap.tsx`
- Create: `src/components/layout/TopCommandBar.tsx`
- Create: `src/components/panels/ScenarioControlPanel.tsx`
- Create: `src/components/panels/NeighborhoodInspector.tsx`
- Create: `src/components/panels/EmberAdvisorPanel.tsx`
- Create: `src/components/timeline/TimelineScrubber.tsx`
- Create: `src/components/charts/DemandForecastChart.tsx`

**Interfaces:**
- Consumes: `useEmberGrid()` from `src/context/EmberGridContext.tsx`; `SYRACUSE_*` from `src/data/syracuse.ts`; `SimulationSnapshot`, `NeighborhoodResult`, `ShelterResult` from `src/engine/types.ts`; `cn`, `formatTempC`, `formatPercent`, `formatHourLabel` from `src/lib/utils.ts`
- Produces: Complete Command Center UI components + reusable camera-syncable `EmberMap` component (`snapshot`, `closedRoadIds`, `selectedNeighborhoodId`, `onSelectNeighborhood`, `onToggleRoad`, `onToggleGenerator`, `interactive`, `cameraState`, `onCameraMove`, `highlightShelterIds`, `compactLegend`).

- [ ] **Step 1: Delegate Frontend Core creation to Codex (`gpt-6.3-astra`, effort `high`, `ui-ux-pro-max`)**
  Invoke:
  ```powershell
  codex exec -m gpt-6.3-astra -c model_reasoning_effort="high" -s workspace-write -C "c:\Users\admin\Projects\EmberGrid" "<detailed prompt>"
  ```
  The Codex prompt MUST instruct Codex to:
  1. Read `.agents/skills/ui-ux-pro-max/SKILL.md` and consult relevant local data in `.agents/skills/ui-ux-pro-max/data/` (`styles.csv`, `ux-guidelines.csv`, `charts.csv`, `react-performance.csv`, `stacks/nextjs.csv`, `stacks/html-tailwind.csv`) before authoring UI code.
  2. Read `docs/superpowers/specs/2026-12-17-embergrid-design.md`, `src/engine/types.ts`, `src/data/syracuse.ts`, and `src/context/EmberGridContext.tsx` so every prop and selector matches the exact TypeScript contract.
  3. Implement all 9 files listed above with:
     - Exact EmberGrid dark winter operations center aesthetic (`#080F1E`, `#111C30`, `#38BDF8`, `#FF783E`, `#F43F5E`, `#34D399`, `#F1F5F9`), `Inter` + `JetBrains Mono` fonts, glassmorphic telemetry panels, Framer Motion animated numeric transitions, and `@phosphor-icons/react` icons (zero structural emojis).
     - `EmberMap.tsx`: Full MapLibre GL JS client component using CARTO Dark Matter style with graceful automatic fallback to an inline dark vector style if remote tiles fail; renders neighborhood polygons colored by status + outage intensity, clickable road corridors with crimson dashed closed-road barriers, glowing resident-allocation flow lines, interactive shelter markers with live occupancy rings and ⚡ generator status, legend overlay, and optional camera sync (`cameraState` / `onCameraMove`) for dual-map mode.
     - `TopCommandBar.tsx`: Brand mark, 4 workspace tabs, Live Weather vs. Scenario Mode toggle with explicit `"LIVE WEATHER • SIMULATED OUTAGE"` vs `"SCENARIO MODE"` badge, temp/wind-chill readout, and animated KPI strip.
     - `ScenarioControlPanel.tsx`: Weather/outage/generator sliders, active NWS alerts card, road-closure quick toggles, standby shelter generator switches, **Find Optimal Allocation** ember-orange CTA, Reset button.
     - `NeighborhoodInspector.tsx`: Selected district telemetry (`T(t)`, outage %, requests, reachable seats, unmet requests, status badge, reachable/blocked shelters) + `[Explore Interventions]` contextual panel (toggle adjacent closed roads, deploy generator to reachable standby shelter, one-click Ember AI prompt).
     - `EmberAdvisorPanel.tsx`: Provider badge (`Gemini`, `OpenAI`, or `Deterministic Engine`), quick-prompt chips, message thread, structured highlights, input bar, and `[Apply Recommended Strategy]` CTA.
     - `TimelineScrubber.tsx` & `DemandForecastChart.tsx`: 0h..24h scrubber, rewind/play/pause/`1×`/`2×`, severity spark-bar, and collapsible Recharts area/line forecast chart synced to `selectedHour`.

- [ ] **Step 2: Verify TypeScript compilation and review Codex output**
  Run: `pnpm exec tsc --noEmit`
  Expected: Exit code `0` (zero TypeScript errors). Review generated components against Global Constraints (exact palette, Phosphor icons, accessible labels, no hardcoded simulation numbers).

- [ ] **Step 3: Commit**
  Run: `git add src/app/globals.css src/app/layout.tsx src/components/; git commit -m "feat(ui): build EmberGrid Command Center, MapLibre map, inspector, advisor, and timeline"`

---

### Task 7: Frontend Flagship Views — Strategy Playground, Dual-Map Compare, Scenario Library & App Shell (via Codex `gpt-6.3-astra` High + `ui-ux-pro-max`) + Full Verification

**Files:**
- Create: `src/components/playground/StrategyPlayground.tsx`
- Create: `src/components/compare/BeforeAfterCompare.tsx`
- Create: `src/components/scenarios/ScenarioLibrary.tsx`
- Create: `src/app/page.tsx`

**Interfaces:**
- Consumes: `useEmberGrid()`, `EmberMap`, `TopCommandBar`, `ScenarioControlPanel`, `NeighborhoodInspector`, `EmberAdvisorPanel`, `TimelineScrubber`, `DemandForecastChart`, `SCENARIOS`
- Produces: Complete multi-view EmberGrid Next.js application at `/`

- [ ] **Step 1: Delegate Flagship Views & Main Page assembly to Codex (`gpt-6.3-astra`, effort `high`, `ui-ux-pro-max`)**
  Invoke:
  ```powershell
  codex exec -m gpt-6.3-astra -c model_reasoning_effort="high" -s workspace-write -C "c:\Users\admin\Projects\EmberGrid" "<detailed prompt>"
  ```
  The Codex prompt MUST instruct Codex to:
  1. Follow `.agents/skills/ui-ux-pro-max/SKILL.md` and match the exact design system already established in `src/app/globals.css` and `src/components/`.
  2. Implement:
     - `StrategyPlayground.tsx`: Dramatic challenge view supporting any scenario's `availableGenerators` ($G = 1$ or $2$, featuring *The Last Generator* by default). Interactive facility cards showing capacity, location, and reachability warning hints; live Syracuse `EmberMap`; 3-stage judge flow (`Select Facility -> Run Simulation -> Find Better Strategy`); side-by-side animated comparison (`YOUR STRATEGY` vs. `EMBERGRID STRATEGY`, exact `+N additional requests fulfilled`), causal explanation callout, `"Compare Side-by-Side"` button, `"Explore in Command Center"` handoff, and `"Replay Challenge"` button.
     - `BeforeAfterCompare.tsx`: Synchronized dual `EmberMap` layout (pan/zoom one syncs both!) comparing Left (`Baseline (0 Generators)` or `Your Manual Plan` via pill toggle) vs. Right (`EmberGrid Optimal Plan`), plus full comparison table (Shelter Requests, Residents Accommodated, Unmet Requests, Generators Used, Request Coverage %, Neighborhoods with Unmet Demand), delta badges, and a Recharts grouped bar comparison chart.
     - `ScenarioLibrary.tsx`: 6 rich scenario cards showing weather severity, outage profile, road closures, generators, difficulty badge, and two launch buttons (`Open Command Center` and `Play Challenge`).
     - `src/app/page.tsx`: Wraps everything in `EmberGridProvider`, renders `TopCommandBar`, animates workspace tab transitions smoothly, pins `TimelineScrubber` in Command Center, includes a concise educational-simulation disclaimer footer, and avoids SSR hydration issues (`EmberMap` dynamically loaded with `ssr: false` if needed).

- [ ] **Step 2: Run full automated test, typecheck, and production build suite**
  Run: `pnpm test; pnpm exec tsc --noEmit; pnpm run build`
  Expected: All Vitest tests PASS, `tsc --noEmit` exits 0, `next build` succeeds cleanly.

- [ ] **Step 3: Live browser visual & functional verification**
  Start Next.js dev server (`pnpm dev`), open `http://localhost:3000` in the browser subagent, and verify:
  - Zero console errors or unhandled rejections.
  - Command Center loads Syracuse map, neighborhood risk polygons, road corridors, warming center markers, KPI strip, controls, Ember AI, and 24h timeline.
  - Scrubbing the timeline (`0h -> 12h -> 24h`) and clicking a road corridor updates map colors and metrics live.
  - Opening **Strategy Playground (*The Last Generator*)**, picking **South Stadium**, running simulation, then clicking **Find Better Strategy** reveals **North Library** winning with exact improvement delta.
  - Opening **Compare Plans** displays synchronized dual maps and metrics table.
  - Toggling **Live Weather** fetches Syracuse conditions cleanly (or degrades gracefully with badge) and **Scenarios** launches all 6 scenarios cleanly.
  - If any visual/functional defects appear, fix (using Codex for frontend fixes!) and re-verify before finishing.

- [ ] **Step 4: Final commit**
  Run: `git add -A; git commit -m "feat: complete Strategy Playground, Dual-Map Compare, Scenario Library, and full EmberGrid app"`
