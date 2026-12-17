'use client';

import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useReducer,
  useState,
} from 'react';
import { DEFAULT_SCENARIO_ID, getScenarioById } from '@/data/scenarios';
import { generateDeterministicAdvice } from '@/engine/explainer';
import { findOptimalGeneratorAllocation } from '@/engine/optimizer';
import {
  createSimulationInputFromScenario,
  simulateHour,
  simulateTimeline,
} from '@/engine/simulation';
import type {
  AdvisorResponse,
  LiveWeatherPayload,
  OptimizationResult,
  ScenarioConfig,
  ShelterStatus,
  SimulationInput,
  SimulationSnapshot,
  TimelineSeriesPoint,
  WeatherAlert,
} from '@/engine/types';
import { clamp } from '@/lib/utils';

export type WorkspaceTab = 'command' | 'playground' | 'compare' | 'scenarios';

export interface PlaygroundState {
  scenarioId: string;
  selectedShelterIds: string[];
  hasEvaluated: boolean;
  hasRevealedOptimal: boolean;
}

export interface AdvisorMessage {
  id: string;
  role: 'user' | 'assistant';
  content: string;
  provider?: 'gemini' | 'openai' | 'deterministic';
  highlights?: string[];
  recommendedShelterIds?: string[];
  timestamp: string;
}

export interface EmberGridState {
  activeTab: WorkspaceTab;
  scenarioId: string;
  weatherMode: 'scenario' | 'live';
  temperatureC: number;
  windKmh: number;
  snowfallCm: number;
  hourlyTempCurve?: number[];
  alerts: WeatherAlert[];
  liveWeatherFetchedAt: string | null;
  outageMultiplier: number;
  neighborhoodOutages: Record<string, number>;
  closedRoadIds: string[];
  availableGenerators: number;
  deployedGeneratorShelterIds: string[];
  lastManualGeneratorShelterIds: string[];
  shelterStatusOverrides?: Record<string, ShelterStatus>;
  offlineShelterOverrides?: Record<string, { offlineAtHour: number }>;
  selectedHour: number;
  isPlaying: boolean;
  playbackSpeed: 1 | 2;
  selectedNeighborhoodId: string | null;
  selectedShelterId: string | null;
  compareLeftMode: 'baseline' | 'manual';
  showForecastChart: boolean;
  playground: PlaygroundState;
}

export type EmberGridAction =
  | { type: 'SET_TAB'; tab: WorkspaceTab }
  | { type: 'LOAD_SCENARIO'; scenarioId: string; openTab?: WorkspaceTab }
  | { type: 'RESET_SCENARIO' }
  | { type: 'SET_HOUR'; hour: number }
  | { type: 'STEP_HOUR' }
  | { type: 'SET_PLAYING'; isPlaying: boolean }
  | { type: 'SET_SPEED'; speed: 1 | 2 }
  | { type: 'SET_TEMPERATURE'; value: number }
  | { type: 'SET_WIND'; value: number }
  | { type: 'SET_SNOWFALL'; value: number }
  | { type: 'SET_OUTAGE_MULTIPLIER'; value: number }
  | { type: 'SET_GENERATORS'; value: number }
  | { type: 'TOGGLE_ROAD'; roadId: string }
  | { type: 'TOGGLE_GENERATOR'; shelterId: string }
  | { type: 'APPLY_OPTIMAL_ALLOCATION'; shelterIds: string[] }
  | { type: 'CLEAR_GENERATORS' }
  | { type: 'SELECT_NEIGHBORHOOD'; neighborhoodId: string | null }
  | { type: 'SELECT_SHELTER'; shelterId: string | null }
  | { type: 'SET_COMPARE_LEFT_MODE'; mode: 'baseline' | 'manual' }
  | { type: 'TOGGLE_FORECAST_CHART' }
  | { type: 'APPLY_LIVE_WEATHER'; payload: LiveWeatherPayload }
  | { type: 'SET_SCENARIO_MODE' }
  | { type: 'LAUNCH_PLAYGROUND'; scenarioId?: string }
  | { type: 'PLAYGROUND_TOGGLE_SHELTER'; shelterId: string; maxGenerators: number }
  | { type: 'PLAYGROUND_EVALUATE' }
  | { type: 'PLAYGROUND_REVEAL_OPTIMAL' }
  | { type: 'PLAYGROUND_RESET' }
  | { type: 'HANDOFF_PLAYGROUND_TO_COMMAND'; deployedShelterIds: string[] };

export function createInitialState(scenarioId: string = DEFAULT_SCENARIO_ID): EmberGridState {
  const scenario = getScenarioById(scenarioId);
  return {
    activeTab: 'command',
    scenarioId: scenario.id,
    weatherMode: 'scenario',
    temperatureC: scenario.weather.temperatureC,
    windKmh: scenario.weather.windKmh,
    snowfallCm: scenario.weather.snowfallCm,
    hourlyTempCurve: scenario.weather.hourlyTempCurve
      ? [...scenario.weather.hourlyTempCurve]
      : undefined,
    alerts: [...scenario.weather.alerts],
    liveWeatherFetchedAt: null,
    outageMultiplier: scenario.outageMultiplier,
    neighborhoodOutages: { ...scenario.neighborhoodOutages },
    closedRoadIds: [...scenario.closedRoadIds],
    availableGenerators: scenario.availableGenerators,
    deployedGeneratorShelterIds: [],
    lastManualGeneratorShelterIds: [],
    shelterStatusOverrides: scenario.shelterStatusOverrides
      ? { ...scenario.shelterStatusOverrides }
      : undefined,
    offlineShelterOverrides: scenario.offlineShelterOverrides
      ? { ...scenario.offlineShelterOverrides }
      : undefined,
    selectedHour: scenario.initialHour,
    isPlaying: false,
    playbackSpeed: 1,
    selectedNeighborhoodId: null,
    selectedShelterId: null,
    compareLeftMode: 'baseline',
    showForecastChart: false,
    playground: {
      scenarioId: scenario.id,
      selectedShelterIds: [],
      hasEvaluated: false,
      hasRevealedOptimal: false,
    },
  };
}

export function emberGridReducer(state: EmberGridState, action: EmberGridAction): EmberGridState {
  switch (action.type) {
    case 'SET_TAB':
      return { ...state, activeTab: action.tab, isPlaying: false };

    case 'LOAD_SCENARIO': {
      const next = createInitialState(action.scenarioId);
      return {
        ...next,
        activeTab: action.openTab ?? state.activeTab,
        playground: state.playground,
      };
    }

    case 'RESET_SCENARIO': {
      const reset = createInitialState(state.scenarioId);
      return {
        ...reset,
        activeTab: state.activeTab,
        showForecastChart: state.showForecastChart,
        playground: state.playground,
      };
    }

    case 'SET_HOUR':
      return { ...state, selectedHour: clamp(Math.round(action.hour), 0, 24) };

    case 'STEP_HOUR':
      if (state.selectedHour >= 24) {
        return { ...state, isPlaying: false };
      }
      return { ...state, selectedHour: state.selectedHour + 1 };

    case 'SET_PLAYING':
      if (action.isPlaying && state.selectedHour >= 24) {
        return { ...state, selectedHour: 0, isPlaying: true };
      }
      return { ...state, isPlaying: action.isPlaying };

    case 'SET_SPEED':
      return { ...state, playbackSpeed: action.speed };

    case 'SET_TEMPERATURE':
      return {
        ...state,
        weatherMode: 'scenario',
        temperatureC: clamp(action.value, -35, 25),
        hourlyTempCurve: undefined,
      };

    case 'SET_WIND':
      return {
        ...state,
        weatherMode: 'scenario',
        windKmh: clamp(action.value, 0, 90),
      };

    case 'SET_SNOWFALL':
      return {
        ...state,
        weatherMode: 'scenario',
        snowfallCm: clamp(action.value, 0, 60),
      };

    case 'SET_OUTAGE_MULTIPLIER':
      return {
        ...state,
        outageMultiplier: clamp(action.value, 0, 1.5),
      };

    case 'SET_GENERATORS': {
      const nextCount = clamp(Math.round(action.value), 0, 3);
      const trimmedDeployed = state.deployedGeneratorShelterIds.slice(0, nextCount);
      const trimmedManual = state.lastManualGeneratorShelterIds.slice(0, nextCount);
      return {
        ...state,
        availableGenerators: nextCount,
        deployedGeneratorShelterIds: trimmedDeployed,
        lastManualGeneratorShelterIds: trimmedManual,
      };
    }

    case 'TOGGLE_ROAD': {
      const exists = state.closedRoadIds.includes(action.roadId);
      const closedRoadIds = exists
        ? state.closedRoadIds.filter((id) => id !== action.roadId)
        : [...state.closedRoadIds, action.roadId];
      return { ...state, closedRoadIds };
    }

    case 'TOGGLE_GENERATOR': {
      const exists = state.deployedGeneratorShelterIds.includes(action.shelterId);
      let nextDeployed: string[];
      if (exists) {
        nextDeployed = state.deployedGeneratorShelterIds.filter((id) => id !== action.shelterId);
      } else if (state.availableGenerators <= 0) {
        return state;
      } else if (state.deployedGeneratorShelterIds.length >= state.availableGenerators) {
        nextDeployed = [
          ...state.deployedGeneratorShelterIds.slice(1),
          action.shelterId,
        ];
      } else {
        nextDeployed = [...state.deployedGeneratorShelterIds, action.shelterId];
      }
      return {
        ...state,
        deployedGeneratorShelterIds: nextDeployed,
        lastManualGeneratorShelterIds: nextDeployed,
        compareLeftMode: nextDeployed.length > 0 ? 'manual' : 'baseline',
      };
    }

    case 'APPLY_OPTIMAL_ALLOCATION':
      return {
        ...state,
        deployedGeneratorShelterIds: [...action.shelterIds],
      };

    case 'CLEAR_GENERATORS':
      return {
        ...state,
        deployedGeneratorShelterIds: [],
        lastManualGeneratorShelterIds: [],
        compareLeftMode: 'baseline',
      };

    case 'SELECT_NEIGHBORHOOD':
      return {
        ...state,
        selectedNeighborhoodId: action.neighborhoodId,
        selectedShelterId: null,
      };

    case 'SELECT_SHELTER':
      return {
        ...state,
        selectedShelterId: action.shelterId,
      };

    case 'SET_COMPARE_LEFT_MODE':
      return {
        ...state,
        compareLeftMode: action.mode,
      };

    case 'TOGGLE_FORECAST_CHART':
      return {
        ...state,
        showForecastChart: !state.showForecastChart,
      };

    case 'APPLY_LIVE_WEATHER': {
      if (!action.payload.ok || typeof action.payload.temperatureC !== 'number') {
        return state;
      }
      return {
        ...state,
        weatherMode: 'live',
        temperatureC: action.payload.temperatureC,
        windKmh: action.payload.windKmh ?? state.windKmh,
        snowfallCm: action.payload.snowfallCm ?? 0,
        hourlyTempCurve: action.payload.hourlyTempCurve
          ? [...action.payload.hourlyTempCurve]
          : undefined,
        alerts: [...action.payload.alerts],
        liveWeatherFetchedAt: action.payload.fetchedAt ?? new Date().toISOString(),
      };
    }

    case 'SET_SCENARIO_MODE': {
      const scenario = getScenarioById(state.scenarioId);
      return {
        ...state,
        weatherMode: 'scenario',
        temperatureC: scenario.weather.temperatureC,
        windKmh: scenario.weather.windKmh,
        snowfallCm: scenario.weather.snowfallCm,
        hourlyTempCurve: scenario.weather.hourlyTempCurve
          ? [...scenario.weather.hourlyTempCurve]
          : undefined,
        alerts: [...scenario.weather.alerts],
      };
    }

    case 'LAUNCH_PLAYGROUND': {
      const targetScenarioId = action.scenarioId ?? state.playground.scenarioId ?? DEFAULT_SCENARIO_ID;
      return {
        ...state,
        activeTab: 'playground',
        isPlaying: false,
        playground: {
          scenarioId: targetScenarioId,
          selectedShelterIds: [],
          hasEvaluated: false,
          hasRevealedOptimal: false,
        },
      };
    }

    case 'PLAYGROUND_TOGGLE_SHELTER': {
      const current = state.playground.selectedShelterIds;
      const exists = current.includes(action.shelterId);
      let next: string[];
      if (exists) {
        next = current.filter((id) => id !== action.shelterId);
      } else if (action.maxGenerators <= 0) {
        return state;
      } else if (current.length >= action.maxGenerators) {
        next = [...current.slice(1), action.shelterId];
      } else {
        next = [...current, action.shelterId];
      }
      return {
        ...state,
        playground: {
          ...state.playground,
          selectedShelterIds: next,
          hasEvaluated: false,
          hasRevealedOptimal: false,
        },
      };
    }

    case 'PLAYGROUND_EVALUATE':
      return {
        ...state,
        playground: {
          ...state.playground,
          hasEvaluated: true,
        },
      };

    case 'PLAYGROUND_REVEAL_OPTIMAL':
      return {
        ...state,
        playground: {
          ...state.playground,
          hasEvaluated: true,
          hasRevealedOptimal: true,
        },
      };

    case 'PLAYGROUND_RESET':
      return {
        ...state,
        playground: {
          ...state.playground,
          selectedShelterIds: [],
          hasEvaluated: false,
          hasRevealedOptimal: false,
        },
      };

    case 'HANDOFF_PLAYGROUND_TO_COMMAND': {
      const base = createInitialState(state.playground.scenarioId);
      return {
        ...base,
        activeTab: 'command',
        deployedGeneratorShelterIds: [...action.deployedShelterIds],
        lastManualGeneratorShelterIds: [...state.playground.selectedShelterIds],
        compareLeftMode: state.playground.selectedShelterIds.length > 0 ? 'manual' : 'baseline',
        playground: state.playground,
      };
    }

    default:
      return state;
  }
}

export interface EmberGridContextValue {
  state: EmberGridState;
  scenario: ScenarioConfig;
  simulationInput: SimulationInput;
  snapshot: SimulationSnapshot;
  baselineSnapshot: SimulationSnapshot;
  manualSnapshot: SimulationSnapshot;
  optimalSnapshot: SimulationSnapshot;
  optimization: OptimizationResult;
  timeline: TimelineSeriesPoint[];
  baselineTimeline: TimelineSeriesPoint[];
  optimalTimeline: TimelineSeriesPoint[];
  // Isolated Strategy Playground computed state
  playgroundScenario: ScenarioConfig;
  playgroundBaseInput: SimulationInput;
  playgroundBaseSnapshot: SimulationSnapshot;
  playgroundUserSnapshot: SimulationSnapshot;
  playgroundOptimization: OptimizationResult;
  playgroundOptimalSnapshot: SimulationSnapshot;
  // Live Weather async state
  liveWeatherStatus: 'idle' | 'loading' | 'ready' | 'error';
  liveWeatherError: string | null;
  fetchLiveWeather: () => Promise<void>;
  switchToScenarioMode: () => void;
  // Ember AI Advisor async state
  advisorMessages: AdvisorMessage[];
  advisorLoading: boolean;
  advisorProvider: 'gemini' | 'openai' | 'deterministic';
  askAdvisor: (question: string) => Promise<void>;
  clearAdvisorMessages: () => void;
  // Actions
  setActiveTab: (tab: WorkspaceTab) => void;
  loadScenario: (scenarioId: string, openTab?: WorkspaceTab) => void;
  resetScenario: () => void;
  setHour: (hour: number) => void;
  togglePlaying: () => void;
  rewindTimeline: () => void;
  setPlaybackSpeed: (speed: 1 | 2) => void;
  setTemperatureC: (value: number) => void;
  setWindKmh: (value: number) => void;
  setSnowfallCm: (value: number) => void;
  setOutageMultiplier: (value: number) => void;
  setAvailableGenerators: (value: number) => void;
  toggleRoad: (roadId: string) => void;
  toggleGenerator: (shelterId: string) => void;
  applyOptimalAllocation: () => void;
  clearGenerators: () => void;
  selectNeighborhood: (neighborhoodId: string | null) => void;
  selectShelter: (shelterId: string | null) => void;
  setCompareLeftMode: (mode: 'baseline' | 'manual') => void;
  toggleForecastChart: () => void;
  launchPlayground: (scenarioId?: string) => void;
  togglePlaygroundShelter: (shelterId: string) => void;
  evaluatePlayground: () => void;
  revealPlaygroundOptimal: () => void;
  resetPlayground: () => void;
  handoffPlaygroundToCommand: (useOptimal?: boolean) => void;
}

const EmberGridContext = createContext<EmberGridContextValue | null>(null);

export function EmberGridProvider({ children }: { children: React.ReactNode }) {
  const [state, dispatch] = useReducer(emberGridReducer, DEFAULT_SCENARIO_ID, createInitialState);
  const [liveWeatherStatus, setLiveWeatherStatus] = useState<'idle' | 'loading' | 'ready' | 'error'>('idle');
  const [liveWeatherError, setLiveWeatherError] = useState<string | null>(null);
  const [advisorMessages, setAdvisorMessages] = useState<AdvisorMessage[]>([]);
  const [advisorLoading, setAdvisorLoading] = useState(false);
  const [advisorProvider, setAdvisorProvider] = useState<'gemini' | 'openai' | 'deterministic'>('deterministic');

  const scenario = useMemo(() => getScenarioById(state.scenarioId), [state.scenarioId]);

  // Core simulation parameters independent of UI-only state, selectedHour, and generator placements
  const baselineInput = useMemo<SimulationInput>(
    () => ({
      scenarioId: state.scenarioId,
      temperatureC: state.temperatureC,
      windKmh: state.windKmh,
      snowfallCm: state.snowfallCm,
      hourlyTempCurve: state.hourlyTempCurve,
      outageMultiplier: state.outageMultiplier,
      neighborhoodOutages: state.neighborhoodOutages,
      closedRoadIds: state.closedRoadIds,
      availableGenerators: state.availableGenerators,
      deployedGeneratorShelterIds: [],
      selectedHour: 12,
      shelterStatusOverrides: state.shelterStatusOverrides,
      offlineShelterOverrides: state.offlineShelterOverrides,
    }),
    [
      state.scenarioId,
      state.temperatureC,
      state.windKmh,
      state.snowfallCm,
      state.hourlyTempCurve,
      state.outageMultiplier,
      state.neighborhoodOutages,
      state.closedRoadIds,
      state.availableGenerators,
      state.shelterStatusOverrides,
      state.offlineShelterOverrides,
    ],
  );

  const activeDeploymentInput = useMemo<SimulationInput>(
    () => ({
      ...baselineInput,
      deployedGeneratorShelterIds: state.deployedGeneratorShelterIds,
    }),
    [baselineInput, state.deployedGeneratorShelterIds],
  );

  const simulationInput = useMemo<SimulationInput>(
    () => ({
      ...activeDeploymentInput,
      selectedHour: state.selectedHour,
    }),
    [activeDeploymentInput, state.selectedHour],
  );

  const snapshot = useMemo(
    () => simulateHour(activeDeploymentInput, state.selectedHour),
    [activeDeploymentInput, state.selectedHour],
  );

  const baselineSnapshot = useMemo(
    () => simulateHour(baselineInput, state.selectedHour),
    [baselineInput, state.selectedHour],
  );

  const manualSnapshot = useMemo(
    () =>
      simulateHour(
        {
          ...baselineInput,
          deployedGeneratorShelterIds: state.lastManualGeneratorShelterIds,
        },
        state.selectedHour,
      ),
    [baselineInput, state.lastManualGeneratorShelterIds, state.selectedHour],
  );

  const optimization = useMemo(
    () =>
      findOptimalGeneratorAllocation({
        ...baselineInput,
        selectedHour: state.selectedHour,
      }),
    [baselineInput, state.selectedHour],
  );

  const optimalInput = useMemo<SimulationInput>(
    () => ({
      ...baselineInput,
      deployedGeneratorShelterIds: optimization.best.deployedShelterIds,
    }),
    [baselineInput, optimization.best.deployedShelterIds],
  );

  const optimalSnapshot = useMemo(
    () => simulateHour(optimalInput, state.selectedHour),
    [optimalInput, state.selectedHour],
  );

  const timeline = useMemo(() => simulateTimeline(activeDeploymentInput), [activeDeploymentInput]);
  const baselineTimeline = useMemo(() => simulateTimeline(baselineInput), [baselineInput]);
  const optimalTimeline = useMemo(() => simulateTimeline(optimalInput), [optimalInput]);

  // Isolated Strategy Playground memos
  const playgroundScenario = useMemo(
    () => getScenarioById(state.playground.scenarioId),
    [state.playground.scenarioId],
  );

  const playgroundBaseInput = useMemo(
    () => createSimulationInputFromScenario(playgroundScenario),
    [playgroundScenario],
  );

  const playgroundBaseSnapshot = useMemo(
    () => simulateHour(playgroundBaseInput, playgroundScenario.initialHour),
    [playgroundBaseInput, playgroundScenario.initialHour],
  );

  const playgroundUserSnapshot = useMemo(
    () =>
      simulateHour(
        {
          ...playgroundBaseInput,
          deployedGeneratorShelterIds: state.playground.selectedShelterIds,
        },
        playgroundScenario.initialHour,
      ),
    [playgroundBaseInput, state.playground.selectedShelterIds, playgroundScenario.initialHour],
  );

  const playgroundOptimization = useMemo(
    () => findOptimalGeneratorAllocation(playgroundBaseInput),
    [playgroundBaseInput],
  );

  const playgroundOptimalSnapshot = useMemo(
    () =>
      simulateHour(
        {
          ...playgroundBaseInput,
          deployedGeneratorShelterIds: playgroundOptimization.best.deployedShelterIds,
        },
        playgroundScenario.initialHour,
      ),
    [
      playgroundBaseInput,
      playgroundOptimization.best.deployedShelterIds,
      playgroundScenario.initialHour,
    ],
  );

  // Playback interval
  useEffect(() => {
    if (!state.isPlaying) return;
    const ms = state.playbackSpeed === 2 ? 450 : 900;
    const timer = window.setInterval(() => {
      dispatch({ type: 'STEP_HOUR' });
    }, ms);
    return () => window.clearInterval(timer);
  }, [state.isPlaying, state.playbackSpeed]);

  const fetchLiveWeather = useCallback(async () => {
    setLiveWeatherStatus('loading');
    setLiveWeatherError(null);
    try {
      const res = await fetch('/api/weather?lat=43.0481&lon=-76.1474&name=Syracuse%2C%20NY');
      const payload = (await res.json()) as LiveWeatherPayload;
      if (!payload.ok) {
        setLiveWeatherStatus('error');
        setLiveWeatherError(payload.error ?? 'Weather service unavailable.');
        return;
      }
      dispatch({ type: 'APPLY_LIVE_WEATHER', payload });
      setLiveWeatherStatus('ready');
    } catch {
      setLiveWeatherStatus('error');
      setLiveWeatherError('Unable to reach live weather feed. Staying in Scenario Mode.');
    }
  }, []);

  const askAdvisor = useCallback(
    async (question: string) => {
      const trimmed = question.trim();
      if (!trimmed) return;

      const userMsg: AdvisorMessage = {
        id: `u-${Date.now()}`,
        role: 'user',
        content: trimmed,
        timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
      };
      setAdvisorMessages((prev) => [...prev, userMsg]);
      setAdvisorLoading(true);

      try {
        const res = await fetch('/api/advisor', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            question: trimmed,
            snapshot,
            optimization,
            timeline,
          }),
        });
        if (!res.ok) throw new Error('Advisor request failed');
        const data = (await res.json()) as AdvisorResponse;
        setAdvisorProvider(data.provider);
        setAdvisorMessages((prev) => [
          ...prev,
          {
            id: `a-${Date.now()}`,
            role: 'assistant',
            content: data.answer,
            provider: data.provider,
            highlights: data.highlights,
            recommendedShelterIds: data.recommendedShelterIds,
            timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
          },
        ]);
      } catch {
        const fallback = generateDeterministicAdvice({
          question: trimmed,
          snapshot,
          optimization,
          timeline,
        });
        setAdvisorProvider('deterministic');
        setAdvisorMessages((prev) => [
          ...prev,
          {
            id: `a-${Date.now()}`,
            role: 'assistant',
            content: fallback.answer,
            provider: 'deterministic',
            highlights: fallback.highlights,
            recommendedShelterIds: fallback.recommendedShelterIds,
            timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
          },
        ]);
      } finally {
        setAdvisorLoading(false);
      }
    },
    [snapshot, optimization, timeline],
  );

  const value = useMemo<EmberGridContextValue>(
    () => ({
      state,
      scenario,
      simulationInput,
      snapshot,
      baselineSnapshot,
      manualSnapshot,
      optimalSnapshot,
      optimization,
      timeline,
      baselineTimeline,
      optimalTimeline,
      playgroundScenario,
      playgroundBaseInput,
      playgroundBaseSnapshot,
      playgroundUserSnapshot,
      playgroundOptimization,
      playgroundOptimalSnapshot,
      liveWeatherStatus,
      liveWeatherError,
      fetchLiveWeather,
      switchToScenarioMode: () => {
        setLiveWeatherError(null);
        dispatch({ type: 'SET_SCENARIO_MODE' });
      },
      advisorMessages,
      advisorLoading,
      advisorProvider,
      askAdvisor,
      clearAdvisorMessages: () => setAdvisorMessages([]),
      setActiveTab: (tab) => dispatch({ type: 'SET_TAB', tab }),
      loadScenario: (scenarioId, openTab) =>
        dispatch({ type: 'LOAD_SCENARIO', scenarioId, openTab }),
      resetScenario: () => dispatch({ type: 'RESET_SCENARIO' }),
      setHour: (hour) => dispatch({ type: 'SET_HOUR', hour }),
      togglePlaying: () => dispatch({ type: 'SET_PLAYING', isPlaying: !state.isPlaying }),
      rewindTimeline: () => {
        dispatch({ type: 'SET_PLAYING', isPlaying: false });
        dispatch({ type: 'SET_HOUR', hour: 0 });
      },
      setPlaybackSpeed: (speed) => dispatch({ type: 'SET_SPEED', speed }),
      setTemperatureC: (val) => dispatch({ type: 'SET_TEMPERATURE', value: val }),
      setWindKmh: (val) => dispatch({ type: 'SET_WIND', value: val }),
      setSnowfallCm: (val) => dispatch({ type: 'SET_SNOWFALL', value: val }),
      setOutageMultiplier: (val) => dispatch({ type: 'SET_OUTAGE_MULTIPLIER', value: val }),
      setAvailableGenerators: (val) => dispatch({ type: 'SET_GENERATORS', value: val }),
      toggleRoad: (roadId) => dispatch({ type: 'TOGGLE_ROAD', roadId }),
      toggleGenerator: (shelterId) => dispatch({ type: 'TOGGLE_GENERATOR', shelterId }),
      applyOptimalAllocation: () =>
        dispatch({
          type: 'APPLY_OPTIMAL_ALLOCATION',
          shelterIds: optimization.best.deployedShelterIds,
        }),
      clearGenerators: () => dispatch({ type: 'CLEAR_GENERATORS' }),
      selectNeighborhood: (neighborhoodId) =>
        dispatch({ type: 'SELECT_NEIGHBORHOOD', neighborhoodId }),
      selectShelter: (shelterId) => dispatch({ type: 'SELECT_SHELTER', shelterId }),
      setCompareLeftMode: (mode) => dispatch({ type: 'SET_COMPARE_LEFT_MODE', mode }),
      toggleForecastChart: () => dispatch({ type: 'TOGGLE_FORECAST_CHART' }),
      launchPlayground: (scenarioId) => dispatch({ type: 'LAUNCH_PLAYGROUND', scenarioId }),
      togglePlaygroundShelter: (shelterId) =>
        dispatch({
          type: 'PLAYGROUND_TOGGLE_SHELTER',
          shelterId,
          maxGenerators: playgroundScenario.availableGenerators,
        }),
      evaluatePlayground: () => dispatch({ type: 'PLAYGROUND_EVALUATE' }),
      revealPlaygroundOptimal: () => dispatch({ type: 'PLAYGROUND_REVEAL_OPTIMAL' }),
      resetPlayground: () => dispatch({ type: 'PLAYGROUND_RESET' }),
      handoffPlaygroundToCommand: (useOptimal = true) =>
        dispatch({
          type: 'HANDOFF_PLAYGROUND_TO_COMMAND',
          deployedShelterIds: useOptimal
            ? playgroundOptimization.best.deployedShelterIds
            : state.playground.selectedShelterIds,
        }),
    }),
    [
      state,
      scenario,
      simulationInput,
      snapshot,
      baselineSnapshot,
      manualSnapshot,
      optimalSnapshot,
      optimization,
      timeline,
      baselineTimeline,
      optimalTimeline,
      playgroundScenario,
      playgroundBaseInput,
      playgroundBaseSnapshot,
      playgroundUserSnapshot,
      playgroundOptimization,
      playgroundOptimalSnapshot,
      liveWeatherStatus,
      liveWeatherError,
      fetchLiveWeather,
      advisorMessages,
      advisorLoading,
      advisorProvider,
      askAdvisor,
    ],
  );

  return <EmberGridContext.Provider value={value}>{children}</EmberGridContext.Provider>;
}

export function useEmberGrid(): EmberGridContextValue {
  const ctx = useContext(EmberGridContext);
  if (!ctx) {
    throw new Error('useEmberGrid must be used within an EmberGridProvider');
  }
  return ctx;
}
