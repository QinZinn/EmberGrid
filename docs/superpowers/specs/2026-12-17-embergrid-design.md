# EmberGrid — Written Design Document

**Date:** 2026-12-17  
**Project:** EmberGrid — *Predict. Prepare. Protect.* (Hackstead Devpost Submission)  
**Scope:** Complete MVP + Should-Build  
**Chosen Approach:** Approach A — Pure Client-Side TypeScript Simulation Engine + Thin Next.js API Routes

---

## 1. Intent and the Why

When a severe winter storm knocks out power, existing weather forecasts only describe the storm—they do not show communities how cascading infrastructure failures unfold or where to deploy scarce emergency resources.

**EmberGrid** is an interactive winter emergency simulation and decision-support platform designed for **emergency coordinators, community planners, and Hackstead hackathon judges**. Its centerpiece is **What-If Intelligence** and **The Last Generator** challenge: letting a user experience a live unfolding winter blackout, choose where to deploy one remaining backup generator, and discover—through transparent map visualization and graph optimization—how road closures and travel isolation can make a smaller, reachable facility (*North Library*) save more people than a larger, unreachable facility (*South Stadium*).

---

## 2. Goals, Non-Goals, and Anti-Goals

### Goals
- **Interactive Winter Emergency Command Center:** Full-screen dark-mode map of **Syracuse, NY** with live KPI strip, color-coded neighborhood risk, interactive road closure toggles, warming center occupancy indicators, and a neighborhood inspector panel.
- **24-Hour Time-Travel Simulation:** Smooth scrubbing (`0h..24h`), Rewind, Play/Pause, `1×`/`2×` playback speed, and synchronized Recharts demand & indoor cooling forecast curves.
- **Genuine 5-System Cascading Engine:** Coupled deterministic models for Electricity, Thermal Heating (Newton's law of cooling), Shelter Demand, Transportation (Dijkstra shortest paths with weather-adjusted travel times & closed roads), and Emergency Resources.
- **Algorithmic Resource Optimization:** Min-Cost Max-Flow solver + combinatorial backup-generator optimizer that maximizes accommodated residents (breaking ties by fewest disconnected neighborhoods and lowest travel time) and recalculates genuinely whenever any input changes.
- **Emergency Strategy Playground (*The Last Generator*):** Interactive human-vs-algorithm challenge with step-by-step evaluation, dramatic side-by-side reveal (`YOUR STRATEGY` vs. `EMBERGRID STRATEGY`), causal explanation, and replayability.
- **Before-and-After Comparison:** Synchronized dual MapLibre maps (pan/zoom locked) + metrics comparison table + visual bar chart.
- **6 Prebuilt Scenarios:** *The Last Generator*, *The Great Blackout*, *Frozen Roads*, *Midnight Freeze*, *Shelter Overload*, and *The Perfect Storm*.
- **Live Weather Intelligence:** Live **Open-Meteo** weather/24h forecast + **US National Weather Service (NWS)** alerts for Syracuse, NY, toggled cleanly against Scenario Mode.
- **Ember AI Emergency Advisor:** Grounded natural-language briefing panel backed by **Gemini** (`GEMINI_API_KEY`) or **OpenAI** (`OPENAI_API_KEY`) via env vars, with a full deterministic explainability fallback when no API key is present.

### Non-Goals
- User accounts, login/authentication, or database persistence (no Supabase).
- 3D city rendering, voice assistant, multiplayer coordination, PDF export, or i18n (all stretch features excluded from this build).
- Operational emergency dispatch certification or real utility/private shelter feeds.

### Anti-Goals (Failure Conditions Even If Technically Working)
- **Hardcoded/scripted optimizer outcomes:** If a judge reopens `I-81 North Viaduct` or warms the temperature, the simulation and optimal generator recommendation MUST genuinely recalculate from the graph and thermal models.
- **LLM hallucinated numbers:** Ember AI must never invent resident counts, percentages, or capacities; all numerical claims come strictly from the deterministic simulation snapshot.
- **Blank or broken map without paid tokens:** The map must render crisply out of the box with zero API keys (CARTO Dark Matter tiles + automatic dark vector fallback if tiles fail).
- **Generic/cluttered dashboard UI:** Every metric on screen must support an emergency decision, following high-contrast dark command-center ergonomics and the `ui-ux-pro-max` design standards.

---

## 3. Constraints

- **Tech Stack:** Next.js (App Router) + TypeScript, Tailwind CSS, Framer Motion, MapLibre GL JS, Recharts, `@phosphor-icons/react` (primary icon family per `ui-ux-pro-max`), Vitest for unit/integration tests, managed with `pnpm`.
- **Frontend Implementation Rule (User Requirement):** All frontend UI/UX implementation, styling, MapLibre visualization, Recharts views, and React page/component authoring (`src/app/globals.css`, `src/app/layout.tsx`, `src/app/page.tsx`, `src/components/**`) MUST be delegated to **Codex CLI** (`codex exec -m gpt-6.3-astra -c model_reasoning_effort="high"`) instructed to apply the local **`ui-ux-pro-max`** skill (`.agents/skills/ui-ux-pro-max/SKILL.md` and its local design/UX/stack datasets). Pure TypeScript engine/data modules (`src/engine/`, `src/data/`), Next.js server routes (`src/app/api/`), and the typed React state provider contract (`src/context/EmberGridContext.tsx`) are authored directly and TDD-verified first so Codex builds against rock-solid typed props/hooks. If `codex` errors or is unavailable during execution, halt and report the error to the user rather than silently bypassing delegation.
- **Color Palette (Locked from Spec):**
  - Midnight navy `#080F1E` (main canvas)
  - Deep slate `#111C30` (elevated panels)
  - Ice blue `#38BDF8` (weather, telemetry, info)
  - Ember orange `#FF783E` (primary actions, brand warmth)
  - Emergency red `#F43F5E` (critical unmet demand, closed roads)
  - Emerald green `#34D399` (demand met / resolved)
  - Snow white `#F1F5F9` (primary text)
- **Accessibility & Data Transparency:**
  - Never rely on color alone: pair colors with icons, badges, and numerical labels.
  - Clearly badge **Live Weather** vs. **Simulated Emergency Conditions** everywhere weather is shown.
  - Include a clear, non-intrusive educational simulation disclaimer stating projections are modeled approximations, not operational emergency instructions.

---

## 4. Approaches Considered

1. **Approach A (Selected) — Pure Client-Side TypeScript Engine + Thin Next.js API Routes:** All 5 simulation systems, Dijkstra, Min-Cost Max-Flow, combinatorial generator search, and deterministic explainer run in-browser in TypeScript with Vitest coverage. Only `/api/weather` and `/api/advisor` live on the server. Chosen for <5ms interactive scrubbing, zero DB/token setup, and instant Vercel deploy.
2. **Approach B — Server-Backed Simulation + Supabase Persistence:** Adds shareable saved runs but adds network latency to timeline scrubbing and DB setup friction. Rejected.
3. **Approach C — Split Two-Milestone Build:** Same architecture as A but split into two separate planning/review passes. Rejected in favor of one cohesive plan covering Full MVP + Should-Build.

---

## 5. System Architecture & Functional Design

### 5.1 Syracuse, NY Synthetic Network (`src/data/syracuse.ts`)
Anchored to real Syracuse coordinates (`43.0481, -76.1474`), using aggregated synthetic population and district polygons:

- **8 Neighborhoods (grouped into North / Central / South operational zones):**
  1. `north-ridge` — **North Ridge** (North, pop `850`, insulation `poor`, `k = 0.085`)
  2. `lakefront-north` — **Lakefront North** (North, pop `620`, insulation `poor`, `k = 0.080`)
  3. `eastwood` — **Eastwood** (North/East, pop `740`, insulation `standard`, `k = 0.055`)
  4. `westside` — **Westside** (Central/West, pop `690`, insulation `poor`, `k = 0.078`)
  5. `central-core` — **Central Core** (Central, pop `580`, insulation `good`, `k = 0.038`)
  6. `university-hill` — **University Hill** (Central/South, pop `910`, insulation `good`, `k = 0.040`)
  7. `south-valley` — **South Valley** (South, pop `780`, insulation `standard`, `k = 0.058`)
  8. `brighton-south` — **Brighton South** (South, pop `640`, insulation `standard`, `k = 0.060`)

- **5 Warming Centers:**
  1. `north-center` — **North Community Center** (`north-ridge`, capacity `40`, initially `active`)
  2. `south-center` — **Southside Rec Center** (`south-valley`, capacity `60`, initially `active`)
  3. `east-hub` — **Eastwood Civic Hub** (`eastwood`, capacity `35`, scenario-configurable `needs-generator` or `active`)
  4. `north-library` — **North Library** (`north-ridge`, capacity `50`, `needs-generator`)
  5. `south-stadium` — **South Stadium** (`south-valley`, capacity `80`, `needs-generator`)

- **18 Road Corridors:** Weighted undirected graph connecting the 8 neighborhoods and 5 shelters, including 3 critical north-south crossings (`i81-north` I-81 North Viaduct, `salina-bridge` Salina St Bridge, `lodi-corridor` Lodi St Corridor) whose closure forces northern neighborhoods onto detours exceeding the blizzard safe-travel threshold.

### 5.2 Five-System Cascading Simulation Engine (`src/engine/`)

1. **Electricity (`outagePercent` per neighborhood):**
   - Scenario defines per-neighborhood outage % (scaled by the user's global `outageMultiplier` slider `0..1.5`, clamped `0..100%`).
   - Affected households = `Math.round((population / 2.4) * (outagePercent / 100))`.
2. **Heating / Thermal Model (`src/engine/thermal.ts`):**
   - Modeled indoor temperature for unpowered homes after `t` hours:
     $$T(t) = T_{\text{outside}} + (T_{\text{initial}} - T_{\text{outside}}) e^{-k_{\text{eff}} t}$$
     where $T_{\text{initial}} = 20^\circ\text{C}$, $k_{\text{eff}} = k_n \cdot (1 + \text{windKmh} / 200)$.
   - When `hourlyTempCurve` is active (Live Weather Mode or *Midnight Freeze*), temperature integrates step-by-step across `0..hour` using each hour's `T_outside(h)`.
   - Wind chill uses the standard North American NWS/Environment Canada formula for `T <= 10°C` and `wind >= 4.8 km/h`.
3. **Shelter Demand (`src/engine/demand.ts`):**
   - Driven by affected population (`population * outagePercent * electricHeatShare`), cold stress rising smoothly as `T(t)` drops below `16°C`, and outage duration ramp.
   - Guarantees `demand = 0` when `outagePercent === 0` or `T(t) >= 16°C`.
4. **Transportation & Reachability (`src/engine/graph.ts`):**
   - Each open road's travel time = `baseMinutes * weatherTravelMultiplier(snowfallCm, windKmh)`.
   - Safe travel threshold = `maxSafeTravelMinutes(snowfallCm, windKmh)` (e.g., `15 min` during `-18°C / 24 cm` storm; relaxes to `22 min` in mild conditions; tightens to `12 min` in `>= 35 cm` whiteout).
   - Dijkstra computes shortest travel time and road path from every neighborhood to every active shelter; pairs with `travelMinutes <= maxSafeTravelMinutes` are reachable. Neighborhoods with 0 reachable active shelters are flagged `isDisconnected = true`.
5. **Resource Allocation & Optimization (`src/engine/maxFlow.ts`, `src/engine/optimizer.ts`):**
   - **Allocation:** Min-Cost Max-Flow (Successive Shortest Augmenting Path / SPFA) on the bipartite graph `SOURCE -> Neighborhood (cap = demand) -> Reachable Active Shelter (cap = demand, cost = travelMinutes * 10) -> SINK (cap = shelter.capacity)`. Strictly maximizes accommodated residents first, then minimizes total resident travel time.
   - **Optimizer:** Given `availableGenerators` ($G \in [0, 3]$) and eligible `needs-generator` shelters ($C$), evaluates every combination of size $k \le \min(G, |C|)$ at the target evaluation hour (`selectedHour`, or automatically the scenario's peak-demand hour if `demand === 0` at `selectedHour`, clearly badged in UI), ranking by:
     1. Highest `totalAccommodated` (lowest `totalUnmet`)
     2. Fewest disconnected neighborhoods
     3. Lowest average travel time
     4. Highest 24-hour cumulative accommodated residents (tie-breaker)
   - **Timeline Persistence:** Once deployed, a generator assignment stays fixed across `0h..24h` so scrubbing and the 24-hour Recharts forecast show the sustained real-world effect of that deployment over time.
   - **Calibration Requirement for *The Last Generator* (Hour 12):**
     - Baseline (0 generators): ~150 total requests across North (~70), Central (~30), South (~50); active capacity = North Community Center (40) + Southside Rec Center (60) = 100 -> **100 accommodated, 50 unmet**.
     - South Stadium (+80 seats): North cannot reach South Stadium due to closed north-south crossings -> **120 accommodated, 30 unmet** (60 stadium seats unused).
     - North Library (+50 seats): North (70) + spillover from Central (20) use North Center (40) + North Library (50); remaining Central (10) + South (50) fit in South Center (60) -> **150 accommodated, 0 unmet (+30 improvement over South Stadium)**.
     - Reopening `I-81 North Viaduct` dynamically unlocks `North -> South` within safe travel time and shifts results immediately.

### 5.3 Prebuilt Scenarios (`src/data/scenarios.ts`)
Each scenario defines `availableGenerators`, `initialHour`, weather parameters, per-neighborhood outage percentages, closed roads, and shelter initial statuses. Every 2-generator scenario has at least 3 `needs-generator` candidate shelters (`north-library`, `south-stadium`, `east-hub`) so Strategy Playground always presents a genuine multi-facility decision.
1. **The Last Generator** *(Default / Featured Playground)* — `-18°C`, `24 cm` snow, `45 km/h` wind, Hour `12` focus, `1` generator, 3 closed north crossings; candidates: `north-library (50)`, `south-stadium (80)`, `east-hub (35)`.
2. **The Great Blackout** — `-15°C`, `18 cm` snow, `35 km/h` wind, Hour `12` focus, citywide 75–90% outage, `2` generators, 1 closed road; 3 standby candidates.
3. **Frozen Roads** — `-14°C`, `36 cm` lake-effect snow, `55 km/h` wind, Hour `12` focus, 5 closed corridors severing neighborhoods, `1` generator; 3 standby candidates.
4. **Midnight Freeze** — Hourly temperature curve plunging from `-8°C` (Hour 0) to `-28°C` (Hour 12..24), `20 cm` snow, `40 km/h` wind, Hour `12` focus, `1` generator; 3 standby candidates.
5. **Shelter Overload** — `-16°C`, `20 cm` snow, `35 km/h` wind, Hour `12` focus, `Southside Rec Center` goes `offline` at Hour `6` (**non-recoverable facility closure**, NOT generator-restorable, forcing re-routing and reallocation of the `1` available generator to a standby candidate).
6. **The Perfect Storm** — `-24°C`, `40 cm` snow, `65 km/h` wind, Hour `12` focus, severe citywide outages + 4 road closures + `2` generators; 3 standby candidates.

### 5.3.1 State Coupling & Live Weather Semantics
- **Live Weather Layering:** Toggling **Live Weather Mode** layers live Open-Meteo current conditions, 24h `hourlyTempCurve`, and active NWS alerts onto the *currently selected scenario's* simulated outages, road closures, and shelters (badged `"LIVE WEATHER • SIMULATED OUTAGE"`). Wind and snowfall use current live readings across `0..24h` so Dijkstra stays fast (`<5ms` scrub). Adjusting any weather slider while in Live Weather Mode cleanly switches to Scenario Mode using the live values as a starting point, allowing instant "what-if" colder overrides even on mild days.
- **Command Center vs. Playground vs. Compare Plans:**
  - **Command Center** allows direct manual generator toggles on standby shelters AND one-click `Find Optimal Allocation` (which applies the optimal placement while preserving both the `0-generator baseline` and the user's last manual deployment).
  - **Strategy Playground** supports any scenario dynamically ($G \in \{1, 2\}$ picks up to `availableGenerators`), starting from a clean unspoiled copy of the chosen scenario so challenges stay fair; includes an `"Explore in Command Center"` handoff button.
  - **Compare Plans** displays Left = `Baseline (0 Generators)` or `Your Manual Plan` (toggleable when a manual plan exists) vs. Right = `EmberGrid Optimal Plan`, both evaluated on the active scenario's current weather and road conditions.
- **Neighborhood Inspector `[Explore Interventions]`:** Opens targeted contextual actions directly inside the inspector—one-click toggles for adjacent closed roads, one-click generator deployment to reachable standby shelters, and a pre-filled Ember AI prompt (*"What interventions help [Neighborhood] most?"*).

### 5.4 Server API Routes
- **`GET /api/weather?lat=43.0481&lon=-76.1474`** (`src/app/api/weather/route.ts`):
  - Queries Open-Meteo (`current` + 24h `hourly` temperature, windspeed, snowfall) and NWS active alerts (`api.weather.gov/alerts/active?point=...` with `User-Agent: EmberGrid-Hackstead/1.0`).
  - Graceful error handling returning `{ ok: false, error }` on upstream timeout/offline so the client never crashes and stays cleanly on Scenario Mode with a non-blocking status pill.
- **`POST /api/advisor`** (`src/app/api/advisor/route.ts`):
  - Accepts `{ question, snapshot, optimization, timeline }`.
  - If `GEMINI_API_KEY` is set -> calls Gemini 2.5 Flash REST API; else if `OPENAI_API_KEY` is set -> calls OpenAI `gpt-4o-mini` REST API; else -> returns `generateDeterministicAdvice()` directly.
  - Also falls back to `generateDeterministicAdvice()` on any upstream LLM error or timeout. Returns `{ answer, highlights, recommendedShelterIds, provider }`.

### 5.5 Frontend Views & UX Architecture (Built via Codex GPT 6.3 Astra + `ui-ux-pro-max`)
- **Top Command Bar:** Brand mark (`EmberGrid`), 4 workspace tabs (`Command Center`, `Strategy Playground`, `Compare Plans`, `Scenarios`), `Live Weather` / `Scenario Mode` toggle pill with clear data-source indicator, current temp + wind chill, and animated KPI strip (`Affected Households`, `Shelter Requests`, `Unmet Demand`, `Reachable Capacity`, `Generators`).
- **Command Center View:**
  - Full-bleed interactive **MapLibre GL JS** map of Syracuse (neighborhood status fills, pulsing outage intensity, clickable road corridors with closed-road dashed red barriers, glowing resident allocation flow lines, warming center markers with occupancy rings and ⚡ generator badges).
  - Left floating glassmorphic **Scenario & Weather Controls** panel (weather sliders, outage severity, generator count, road closure switches, active NWS alerts banner, **Find Optimal Allocation** CTA, Reset).
  - Right floating **Ember AI Advisor** + **Neighborhood Inspector** (auto-switches or tabs cleanly when a neighborhood polygon is clicked, showing exact `T(t)`, outage %, requests, reachable seats, unmet requests, and `[Explore Interventions]`).
  - Bottom **24-Hour Time-Travel Dock** (`0h..24h` scrubber, Rewind, Play/Pause, `1×`/`2×` speed, severity spark-bar, collapsible **Recharts Demand Forecast Chart**).
- **Strategy Playground View (*The Last Generator*):**
  - Dramatic challenge framing + interactive Syracuse map + selectable candidate facility cards (South Stadium 80 seats, North Library 50 seats, Eastwood Civic Hub 35 seats).
  - 3-stage interactive flow: Pick facility -> Evaluate `YOUR STRATEGY` -> Click **Find Better Strategy** -> Animated reveal of `EMBERGRID STRATEGY` with exact `+N` improvement delta, causal explanation of unused isolated capacity, and buttons to open **Compare Plans** or replay.
- **Compare Plans View (Before-and-After Dual Map):**
  - Two camera-synchronized MapLibre maps side by side (`Baseline / Your Plan` vs. `EmberGrid Optimal Plan`) + comparison KPI table + Recharts side-by-side comparison bar chart.
- **Scenarios Library View:**
  - Cards for all 6 scenarios with weather/outage/road previews, difficulty tags, and one-click launch into Command Center or Playground.

---

## 6. Builder Calls (Made on Your Behalf — Check While Reviewing)

1. **Zero-key basemap:** MapLibre uses CARTO Dark Matter (`dark-matter-gl-style`) with an inline dark vector fallback if tiles are unreachable.
2. **Icon family:** Standardized on **Phosphor (`@phosphor-icons/react`)** per the `ui-ux-pro-max` skill (zero emojis as structural UI icons).
3. **Neighborhood calibration in *The Last Generator*:** Neighborhoods are calibrated so the genuine physics + demand formulas yield ~150 total requests (North ~70, Central ~30, South ~50) at Hour 12 under `-18°C / 24 cm / 45 km/h`, with all 8 Syracuse districts active and visible on the map (`east-hub`, `north-library`, and `south-stadium` start in `needs-generator` standby).
4. **Dynamic multi-generator Strategy Playground:** Playground adapts cleanly to any of the 6 scenarios ($G = 1$ or $G = 2$ selections from 3 standby candidates) on an isolated copy of the scenario, with *The Last Generator* featured first.
5. **Live Weather layering & override behavior:** Live Weather overlays real Open-Meteo `hourlyTempCurve`, current wind/snow, and NWS alerts onto the current scenario's simulated outages/roads; touching any weather slider auto-switches to Scenario Mode seeded with those live values so judges can run "what-if" storms even if Syracuse weather is mild.
6. **Command Center / Compare Plans state model:** Users can manually deploy generators in Command Center as well as Playground; `Compare Plans` compares Baseline (or Your Manual Plan, toggleable) on the left vs. EmberGrid Optimal on the right. Generator deployments persist across `0..24h`, and optimizing at an hour with `0` demand automatically targets the scenario's peak-demand hour.
7. **Shelter Overload semantics:** `Southside Rec Center` going `offline` at Hour 6 is a non-recoverable facility closure (not generator-restorable), forcing reallocation to a standby facility.
8. **Inspector `[Explore Interventions]`:** Surfaces contextual adjacent road toggles, nearby standby generator buttons, and a pre-filled Ember AI prompt inside the inspector (no separate per-neighborhood outage schema needed).
9. **Codex delegation boundary:** Engine/data (`src/engine/`, `src/data/`), server routes (`src/app/api/`), and the typed state provider (`src/context/EmberGridContext.tsx`) are built and TDD-verified directly; all frontend UI/UX, styling, MapLibre visualization, charts, and components (`src/app/globals.css`, `src/app/layout.tsx`, `src/app/page.tsx`, `src/components/**`) are delegated to `codex exec -m gpt-6.3-astra -c model_reasoning_effort="high"` using `ui-ux-pro-max`. On any `codex` failure, we stop and notify you rather than bypassing delegation.
10. **LLM REST calls & Vitest:** `/api/advisor` uses native `fetch` against Gemini 2.5 Flash and OpenAI `gpt-4o-mini` (zero heavy SDKs); engine tests use **Vitest**.

---

## 7. Verification Criteria

- `pnpm test` passes all simulation, thermal, Dijkstra isolation, Min-Cost Max-Flow, *The Last Generator* paradox + road-reopen sensitivity, generator-bound, mid-timeline shelter failure, and deterministic explainer tests.
- `pnpm exec tsc --noEmit` and `pnpm run build` exit 0 with zero errors.
- Live browser check verifies Command Center map rendering, clickable road closures, 24h timeline scrubbing, Strategy Playground full flow, synchronized Dual-Map Comparison, Live Weather toggle, Ember AI responses, and all 6 scenarios with zero console errors.
