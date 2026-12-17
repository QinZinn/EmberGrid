'use client';

import type { CSSProperties, ReactNode } from 'react';
import {
  ArrowCounterClockwise, Barricade, CheckCircle, Lightning, Path, SlidersHorizontal,
  Snowflake, Thermometer, Warning, Wind, Power, Clock, type Icon,
} from '@phosphor-icons/react';
import { useEmberGrid } from '@/context/EmberGridContext';
import { SYRACUSE_ROADS } from '@/data/syracuse';
import { cn, formatHourLabel, formatTempC } from '@/lib/utils';

function Slider({ icon: Icon, label, min = 0, max, value, display, onChange }: {
  icon: Icon;
  label: string;
  min?: number;
  max: number;
  value: number;
  display: string;
  onChange: (value: number) => void;
}) {
  return (
    <label className="block">
      <span className="flex items-center gap-2">
        <Icon aria-hidden="true" size={16} className="text-muted" />{label}
        <span className="ml-auto font-mono font-semibold text-ice">{display}</span>
      </span>
      <input type="range" className="eg-range block" min={min} max={max} value={value}
        aria-label={label} aria-valuetext={display} onChange={event => onChange(event.target.valueAsNumber)}
        style={{ '--progress': Math.max(0, Math.min(100, (value - min) / (max - min) * 100)) + '%' } as CSSProperties} />
    </label>
  );
}

function SwitchRow({ children, name, checked, disabled, onClick, road = false }: {
  children: ReactNode;
  name: string;
  checked: boolean;
  disabled?: boolean;
  onClick: () => void;
  road?: boolean;
}) {
  const Icon = road ? (checked ? CheckCircle : Barricade) : Lightning;
  return (
    <button role="switch" aria-label={name} aria-checked={checked} disabled={disabled} onClick={onClick}
      className="flex min-h-10 w-full items-center gap-2 rounded-lg px-1 text-left enabled:hover:bg-white/5">
      <Icon aria-hidden="true" size={16} className={checked ? 'text-resolved' : road ? 'text-rose-300' : 'text-purple-300'} />
      <span className="flex-1 text-xs">{children}</span>
      <span className={cn('text-[11px] font-medium', checked ? 'text-resolved' : road ? 'text-rose-300' : 'text-purple-300')}>
        {road ? (checked ? 'Open' : 'Closed') : (checked ? 'Active' : 'Standby')}
      </span>
      <span aria-hidden="true" className={cn('w-8 shrink-0 rounded-full p-0.5 transition-colors', checked ? 'bg-resolved' : 'bg-slate-500')}>
        <span className={cn('block size-3.5 rounded-full transition-transform', checked ? 'translate-x-3.5 bg-midnight' : 'bg-snow')} />
      </span>
    </button>
  );
}

export function ScenarioControlPanel() {
  const grid = useEmberGrid();
  const { state, snapshot, optimization, timeline, liveWeatherStatus } = grid;
  const { evaluatedHour, best, fallbackToPeakHour } = optimization;
  const improvement = best.totalAccommodated - timeline[evaluatedHour].totalAccommodated;
  const roads = SYRACUSE_ROADS.filter(r => r.isCriticalBridge || state.closedRoadIds.includes(r.id));
  const live = state.weatherMode === 'live';
  const nextRecall = snapshot.shelters.find(s => s.id === state.deployedGeneratorShelterIds[0]);
  // Weather edits can retain NWS alerts in the reducer even after leaving live mode.
  const nws = live || (state.liveWeatherFetchedAt && state.alerts.some(a => !a.id.startsWith('sim-')));

  return (
    <aside aria-label="Scenario controls" className="ember-panel eg-rail">
      <div className="eg-scroll">
        <h2 className="eg-heading">
          <SlidersHorizontal size={19} aria-hidden="true" className="text-ice" />Scenario controls
          <span className="eg-chip ml-auto text-ice">{live ? 'Live weather' : 'Scenario mode'}</span>
        </h2>
        <section aria-label="Active weather alerts" aria-live="polite" className="space-y-2">
          {state.alerts.map(alert => (
            <div key={alert.id} className="rounded-xl border border-warning/30 bg-warning/10 p-3 text-xs leading-relaxed">
              <h3 className="flex items-start gap-2 font-semibold text-orange-200">
                <Warning aria-hidden="true" size={17} />{nws ? 'NWS · ' : ''}{alert.event}
              </h3>
              <p className="mt-1 text-slate-200">{alert.headline}</p>
            </div>
          ))}
          {!state.alerts.length && <p className="text-xs text-muted">No active weather alerts.</p>}
        </section>
        <fieldset className="space-y-1.5" disabled={liveWeatherStatus === 'loading'}>
          <legend className="sr-only">Weather conditions</legend>
          <Slider icon={Thermometer} label="Outdoor Temperature" min={-30} max={20}
            value={snapshot.outdoorTempC} display={formatTempC(snapshot.outdoorTempC)} onChange={grid.setTemperatureC} />
          <Slider icon={Snowflake} label="Snowfall" max={50} value={state.snowfallCm}
            display={state.snowfallCm + ' cm'} onChange={grid.setSnowfallCm} />
          <Slider icon={Wind} label="Wind Speed" max={80} value={state.windKmh}
            display={state.windKmh + ' km/h'} onChange={grid.setWindKmh} />
          {live && <p className="text-xs text-muted">Editing weather switches to scenario mode.</p>}
        </fieldset>
        <Slider icon={Power} label="Power Outage Severity" max={150} value={Math.round(state.outageMultiplier * 100)}
          display={Math.round(state.outageMultiplier * 100) + '%'} onChange={value => grid.setOutageMultiplier(value / 100)} />
        <section className="border-t border-divider pt-3">
          <h3 className="eg-caption"><Lightning aria-hidden="true" size={16} className="text-ember" />Backup Generator Deployment</h3>
          <fieldset className="my-2">
            <legend className="mb-2 text-xs">Available Backup Generators</legend>
            <div className="grid grid-cols-4 gap-1 rounded-xl bg-midnight/70 p-1">
              {[0, 1, 2, 3].map(count => (
                <button key={count} aria-pressed={state.availableGenerators === count} onClick={() => grid.setAvailableGenerators(count)}
                  className="h-8 rounded-lg font-mono hover:bg-white/10 aria-pressed:bg-ice/20 aria-pressed:text-ice aria-pressed:ring-1 aria-pressed:ring-ice/50">
                  {count}
                </button>
              ))}
            </div>
          </fieldset>
          {snapshot.shelters.filter(s => s.canAcceptGenerator).map(s => (
            <SwitchRow key={s.id} name={s.name + ' generator'} checked={s.poweredByGenerator}
              disabled={!state.availableGenerators} onClick={() => grid.toggleGenerator(s.id)}>
              {s.name} <span className="font-mono text-muted">+{s.baseCapacity} seats</span>
            </SwitchRow>
          ))}
          {!snapshot.generatorsAvailable && nextRecall && snapshot.shelters.some(s => s.status === 'needs-generator') &&
            <p className="text-xs text-orange-200">Deploying again moves the generator from {nextRecall.name}.</p>}
        </section>
        <section className="border-t border-divider pt-3">
          <h3 className="eg-caption"><Barricade aria-hidden="true" size={16} />Critical Road Corridors</h3>
          <p className="my-2 flex items-center gap-2 text-xs text-muted">
            <Clock aria-hidden="true" size={15} />Safe travel radius
            <span className="ml-auto font-mono text-ice">{snapshot.maxSafeTravelMinutes} min</span>
          </p>
          {roads.map(r => (
            <SwitchRow key={r.id} name={r.name + ' open'} road checked={!state.closedRoadIds.includes(r.id)}
              onClick={() => grid.toggleRoad(r.id)}>{r.name}</SwitchRow>
          ))}
        </section>
      </div>
      <div className="eg-footer">
        {fallbackToPeakHour && <span className="eg-chip text-ice">Peak demand · {formatHourLabel(evaluatedHour)}</span>}
        <button className="eg-primary w-full flex-wrap" onClick={grid.applyOptimalAllocation}>
          <Path aria-hidden="true" size={18} />Find Optimal Allocation
          <span className="rounded bg-midnight/10 px-1.5 py-1 font-mono text-[11px]">+{improvement} residents</span>
        </button>
        <button className="eg-btn w-full" onClick={grid.resetScenario}>
          <ArrowCounterClockwise aria-hidden="true" size={16} />Reset Scenario
        </button>
      </div>
    </aside>
  );
}

export default ScenarioControlPanel;
