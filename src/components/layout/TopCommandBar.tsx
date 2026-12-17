'use client';

import { motion, useReducedMotion } from 'framer-motion';
import {
  Broadcast, Buildings, CheckCircle, CircleNotch, Fire, HouseLine, Lightning,
  MapTrifold, Snowflake, SquaresFour, Strategy, UsersThree, Warning, Wind, Columns,
} from '@phosphor-icons/react';
import { useEmberGrid } from '@/context/EmberGridContext';
import { cn, formatPercent, formatTempC } from '@/lib/utils';

const tabs = [
  ['command', 'Command Center', MapTrifold],
  ['playground', 'Strategy Playground', Strategy],
  ['compare', 'Compare Plans', Columns],
  ['scenarios', 'Scenarios', SquaresFour],
] as const;

function Counter({ value }: { value: number }) {
  const reduced = useReducedMotion();
  return (
    <motion.span key={value} className="inline-block font-mono font-semibold tabular-nums"
      initial={reduced ? false : { opacity: 0.65, y: 3 }}
      animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.16 }}>
      {value.toLocaleString('en-US')}
    </motion.span>
  );
}

export function TopCommandBar() {
  const grid = useEmberGrid();
  const { state, liveWeatherError, liveWeatherStatus, setActiveTab, launchPlayground } = grid;
  const challenge = state.activeTab === 'playground';
  const scenario = challenge ? grid.playgroundScenario : grid.scenario;
  const snapshot = challenge
    ? (state.playground.hasEvaluated ? grid.playgroundUserSnapshot : grid.playgroundBaseSnapshot)
    : grid.snapshot;
  const live = !challenge && state.weatherMode === 'live';
  const loading = !challenge && liveWeatherStatus === 'loading';
  const WeatherIcon = loading ? CircleNotch : live ? Broadcast : Snowflake;
  const unmet = snapshot.totalUnmet > 0;
  const metrics = [
    ['Affected Households', HouseLine, snapshot.totalAffectedHouseholds, 'text-snow', ''],
    ['Shelter Requests', UsersThree, snapshot.totalDemand, 'text-ice', ''],
    ['Unmet Demand', unmet ? Warning : CheckCircle, snapshot.totalUnmet,
      unmet ? 'text-emergency eg-pulse' : 'text-resolved', unmet ? 'unmet' : 'resolved'],
    ['Reachable Capacity', Buildings, snapshot.totalAccommodated, 'text-resolved',
      <>/ <Counter value={snapshot.totalCapacity} /> · {formatPercent(snapshot.coveragePercent)} covered</>],
    ['Generators', Lightning, snapshot.generatorsAvailable, 'text-ember',
      <>ready / <Counter value={challenge ? scenario.availableGenerators : state.availableGenerators} /></>],
  ] as const;

  return (
    <header className="relative z-20 border-b border-divider bg-midnight/95 shadow-xl backdrop-blur-xl">
      <div className="flex flex-wrap items-center justify-between gap-2 px-4 py-2.5 xl:flex-nowrap xl:px-5">
        <div className="flex items-center gap-2">
          <span className="relative">
            <Fire aria-hidden="true" weight="fill" size={37} className="text-ember drop-shadow-[0_0_10px_#ff783e55]" />
            <Snowflake aria-hidden="true" weight="bold" size={17} className="absolute bottom-1 left-2.5 text-midnight" />
          </span>
          <div>
            <div className="text-lg leading-tight font-bold tracking-tight">Ember<span className="text-ember">Grid</span></div>
            <span className="mt-0.5 inline-block rounded-full bg-ember/10 px-2 text-[11px] font-medium text-orange-200">{scenario.name}</span>
          </div>
        </div>
        <nav aria-label="Workspace" className="order-last grid w-full grid-cols-2 gap-1 rounded-xl border border-white/10 bg-panel/60 p-1 sm:flex sm:justify-center xl:order-none xl:w-auto">
          {tabs.map(([id, title, Icon]) => (
            <button key={id} aria-current={state.activeTab === id ? 'page' : undefined}
              onClick={() => {
                if (state.activeTab === id) return;
                if (id === 'playground') launchPlayground(state.scenarioId);
                else setActiveTab(id);
              }}
              className="flex min-h-9 items-center justify-center gap-1.5 rounded-lg px-2 text-xs font-medium text-muted hover:bg-white/5 hover:text-snow aria-[current=page]:bg-ember/15 aria-[current=page]:text-ember aria-[current=page]:ring-1 aria-[current=page]:ring-inset aria-[current=page]:ring-ember/35 2xl:px-4">
              <Icon aria-hidden="true" size={17} />{title}
            </button>
          ))}
        </nav>
        <div className="flex flex-wrap items-center gap-3">
          <div className="group relative">
            <button role="switch" aria-checked={live} aria-label="Live Weather" disabled={loading || challenge}
              title={challenge ? 'Playground uses the original scenario weather' : live ? 'Switch to Scenario Mode' : 'Use Live Weather'}
              onClick={live ? grid.switchToScenarioMode : grid.fetchLiveWeather}
              className="flex min-h-9 items-center gap-2 rounded-full border border-ice/30 bg-ice/10 px-3 text-[10px] font-bold tracking-wide text-ice enabled:hover:bg-ice/20">
              <WeatherIcon size={16} aria-hidden="true" className={cn(loading && 'animate-spin')} />
              {loading ? 'FETCHING WEATHER' : live ? 'LIVE WEATHER • SIMULATED OUTAGE' : 'SCENARIO MODE'}
              {!challenge && <span aria-hidden="true" className={cn('flex w-7 rounded-full p-0.5', live ? 'justify-end bg-ice/50' : 'bg-slate-600')}>
                <span className="size-3 rounded-full bg-snow" />
              </span>}
              {!challenge && !loading && !live && <span className="text-slate-200">Live Weather</span>}
              {liveWeatherError && !challenge && <Warning aria-hidden="true" className="text-warning" size={15} />}
            </button>
            {liveWeatherError && !challenge && (
              <span role="status" className="ember-panel pointer-events-none absolute top-full left-0 z-10 mt-1 w-48 p-3 text-xs text-orange-200 opacity-0 group-focus-within:opacity-100 group-hover:opacity-100">{liveWeatherError}</span>
            )}
          </div>
          <div className="font-mono text-sm font-semibold text-ice">
            {formatTempC(snapshot.outdoorTempC)}
            <div className="flex items-center gap-1 text-[11px] font-normal text-muted">
              <Wind aria-hidden="true" size={14} />Chill {formatTempC(snapshot.windChillC)}
            </div>
          </div>
        </div>
      </div>
      <dl className="grid grid-cols-2 divide-white/10 border-t border-white/10 bg-panel/70 sm:grid-cols-3 lg:grid-cols-[1fr_1fr_1fr_1.4fr_1fr] lg:divide-x">
        {metrics.map(([title, Icon, value, tone, detail]) => (
          <div key={title} className={cn('flex items-center gap-3 px-4 py-2 lg:justify-center', title === 'Reachable Capacity' && 'order-last col-span-2 sm:order-none sm:col-span-1')}>
            <Icon aria-hidden="true" size={22} className={cn('hidden xl:block', tone)} />
            <div>
              <dt className="text-[11px] font-medium text-muted">{title}</dt>
              <dd className={cn('flex flex-wrap items-baseline gap-x-1.5 text-xl leading-tight', tone)}>
                <Counter value={value} />
                <span className="font-mono text-[11px] text-slate-300">{detail}</span>
              </dd>
            </div>
          </div>
        ))}
      </dl>
    </header>
  );
}

export default TopCommandBar;
