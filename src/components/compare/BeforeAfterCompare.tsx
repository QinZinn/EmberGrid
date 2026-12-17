'use client';

import dynamic from 'next/dynamic';
import { useState } from 'react';
import { useReducedMotion } from 'framer-motion';
import { Barricade, ChartBar, Columns, Lightning, Link, Snowflake, Thermometer } from '@phosphor-icons/react';
import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import type { MapCameraState } from '@/components/map/EmberMap';
import { useEmberGrid } from '@/context/EmberGridContext';
import type { SimulationSnapshot } from '@/engine/types';
import { cn, formatHourLabel, formatTempC } from '@/lib/utils';

const EmberMap = dynamic(() => import('@/components/map/EmberMap'), { ssr: false });

const metrics = [
  ['Shelter Requests', 'totalDemand', 0, ''],
  ['Residents Accommodated', 'totalAccommodated', 1, ''],
  ['Unmet Requests', 'totalUnmet', -1, ''],
  ['Generators Used', 'generatorsUsed', 0, ''],
  ['Request Coverage', 'coveragePercent', 1, '%'],
  ['Neighborhoods with Unmet Demand', 'unmetNeighborhoodCount', -1, ''],
  ['Disconnected Districts', 'disconnectedNeighborhoodCount', -1, ''],
  ['Avg Travel Time', 'avgTravelMinutes', -1, ' min'],
] as const;

type ComparisonProps = { left: SimulationSnapshot; right: SimulationSnapshot; plan: string };

function ImpactTable({ left, right, plan }: ComparisonProps) {
  return (
    <div className="ember-panel min-w-0 p-3 sm:p-4">
      <table className="w-full table-fixed text-right text-[11px] sm:text-xs">
        <caption className="pb-3 text-left text-sm font-semibold">Plan impact</caption>
        <thead className="text-muted [&_th]:pb-2 [&_th+th]:pl-1">
          <tr>
            <th scope="col" className="w-[35%] text-left">Metric</th>
            <th scope="col">{plan}</th>
            <th scope="col" className="text-resolved">EmberGrid Optimal</th>
            <th scope="col">Impact Delta</th>
          </tr>
        </thead>
        <tbody>
          {metrics.map(([name, key, direction, unit]) => {
            const change = Math.round((right[key] - left[key]) * 10) / 10;
            const travel = key === 'avgTravelMinutes';
            const comparable = !travel || (left.totalAccommodated > 0 && right.totalAccommodated > 0);
            const value = (s: SimulationSnapshot) => travel && !s.totalAccommodated ? '—' : s[key] + unit;
            return (
              <tr key={key} className="border-t border-white/10 font-mono">
                <th scope="row" className="py-2.5 pr-1 text-left font-sans font-medium text-slate-200">{name}</th>
                <td>{value(left)}</td>
                <td>{value(right)}</td>
                <td>
                  <span className={cn('inline-block rounded-full px-1.5 py-1 text-[10px] sm:px-2 sm:text-[11px]',
                    !comparable || !change ? 'bg-white/5 text-muted' : change * direction > 0 ? 'bg-resolved/15 text-resolved'
                      : direction ? 'bg-emergency/15 text-rose-300' : 'bg-ice/10 text-ice')}>
                    {!comparable ? '—' : (change > 0 ? '+' : '') + change + (unit === '%' ? ' pp' : unit)}
                  </span>
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
      <p className="mt-2 text-[11px] text-muted">Coverage change is in percentage points (pp). Travel time covers accommodated residents.</p>
    </div>
  );
}

const tick = { fill: '#ACBDD3', fontSize: 11 };

function NeighborhoodChart({ left, right, plan }: ComparisonProps) {
  const reduced = useReducedMotion();
  const data = left.neighborhoods.map(n => ({
    name: n.name, original: n.unmet, optimal: right.neighborhoods.find(d => d.id === n.id)!.unmet,
  })).sort((a, b) => b.original - a.original || b.optimal - a.optimal);

  return (
    <section className="ember-panel min-w-0 space-y-3 p-4">
      <h2 className="eg-heading"><ChartBar size={18} aria-hidden="true" className="text-ice" />Unmet requests by neighborhood</h2>
      <div className="flex flex-wrap gap-4 text-xs">
        <span className="flex items-center gap-1.5"><span className="size-2.5 rounded-sm bg-emergency" />{plan}</span>
        <span className="flex items-center gap-1.5"><span className="size-2.5 rounded-sm bg-resolved" />EmberGrid Optimal</span>
      </div>
      <div className="h-80 font-mono">
        <ResponsiveContainer width="100%" height="100%">
          <BarChart data={data} layout="vertical" accessibilityLayer barGap={3} margin={{ right: 28 }}>
            <CartesianGrid horizontal={false} stroke="#33445D" strokeDasharray="3 5" />
            <XAxis type="number" tick={tick} allowDecimals={false} tickLine={false} axisLine={false} />
            <YAxis type="category" dataKey="name" tick={tick} width={112} tickLine={false} axisLine={false} />
            <Tooltip cursor={{ fill: '#38BDF810' }} isAnimationActive={false}
              contentStyle={{ background: '#111C30', border: '1px solid #33445D', borderRadius: 12, fontSize: 12 }} />
            <Bar dataKey="original" name={plan} fill="#F43F5E" barSize={10} radius={[0, 4, 4, 0]}
              isAnimationActive={!reduced} animationDuration={350} label={{ position: 'right', fill: '#F1F5F9', fontSize: 11 }} />
            <Bar dataKey="optimal" name="EmberGrid Optimal" fill="#34D399" barSize={10} radius={[0, 4, 4, 0]}
              isAnimationActive={!reduced} animationDuration={350} label={{ position: 'right', fill: '#F1F5F9', fontSize: 11 }} />
          </BarChart>
        </ResponsiveContainer>
      </div>
      <table className="sr-only block">
        <caption>Unmet requests by neighborhood</caption>
        <thead><tr><th>Neighborhood</th><th>{plan}</th><th>EmberGrid Optimal</th></tr></thead>
        <tbody>{data.map(row => <tr key={row.name}><th>{row.name}</th><td>{row.original}</td><td>{row.optimal}</td></tr>)}</tbody>
      </table>
    </section>
  );
}

export function BeforeAfterCompare() {
  const {
    state, scenario, baselineSnapshot, manualSnapshot, optimalSnapshot, optimization,
    setCompareLeftMode, applyOptimalAllocation, setActiveTab,
  } = useEmberGrid();
  // Both maps fit the same bounds on mount. Share the camera from the first gesture onward.
  const [camera, setCamera] = useState<MapCameraState>();
  const manualCount = state.lastManualGeneratorShelterIds.length;
  const manual = manualCount > 0 && state.compareLeftMode === 'manual';
  const left = manual ? manualSnapshot : baselineSnapshot;
  const plan = manual ? 'Your Plan' : 'Original Plan';
  const comparison = { left, right: optimalSnapshot, plan };

  return (
    <div className="mx-auto max-w-[1800px] space-y-4 p-3 sm:p-5">
      <header className="flex flex-wrap items-center justify-between gap-3">
        <div className="space-y-2">
          <h1 className="flex items-center gap-2 text-xl font-bold tracking-tight">
            <Columns size={24} className="text-ice" aria-hidden="true" />{scenario.name}
            <span className="eg-chip font-mono text-ice">{formatHourLabel(state.selectedHour)}</span>
          </h1>
          <div className="flex flex-wrap gap-1.5">
            <span className="eg-chip text-ice"><Thermometer aria-hidden="true" size={14} />{formatTempC(left.outdoorTempC)}</span>
            <span className="eg-chip"><Snowflake aria-hidden="true" size={14} />{left.snowfallCm} cm</span>
            <span className="eg-chip"><Barricade aria-hidden="true" size={14} />{state.closedRoadIds.length} closed {state.closedRoadIds.length === 1 ? 'road' : 'roads'}</span>
            <span className="eg-chip text-muted"><Link size={14} aria-hidden="true" />Pan and zoom linked</span>
            {optimization.fallbackToPeakHour && <span className="eg-chip text-orange-200">
              Optimized for peak demand at {formatHourLabel(optimization.evaluatedHour)}
            </span>}
          </div>
        </div>
        <div role="group" aria-label="Left map plan" className="flex rounded-full border border-divider bg-panel/70 p-1">
          {(['baseline', 'manual'] as const).map(mode => (
            <button key={mode} aria-pressed={manual === (mode === 'manual')} disabled={mode === 'manual' && !manualCount}
              onClick={() => setCompareLeftMode(mode)}
              className="flex min-h-9 items-center gap-2 rounded-full px-3 text-xs font-semibold enabled:hover:bg-white/10 disabled:text-muted aria-pressed:bg-ice/15 aria-pressed:text-ice">
              {mode === 'baseline' ? 'Baseline (0 Generators)' : 'Your Manual Plan'}
              {mode === 'manual' && manualCount > 0 && <span className="eg-chip text-ember"><Lightning size={12} aria-hidden="true" />{manualCount}</span>}
            </button>
          ))}
        </div>
        <button className="eg-primary min-h-11" onClick={() => {
          applyOptimalAllocation();
          setActiveTab('command');
        }}><Lightning weight="fill" size={17} aria-hidden="true" />Apply Optimal to Command Center</button>
      </header>
      <div className="grid gap-3 md:grid-cols-2">
        {[left, optimalSnapshot].map((snapshot, i) => (
          <section key={i} className={cn('ember-panel flex flex-col overflow-hidden', i && 'border-resolved/40')}>
            <div className="flex flex-1 flex-wrap items-center justify-between gap-1 border-b border-divider px-4 py-2">
              <h2 className="eg-caption text-snow">{i ? 'EmberGrid Optimal' : plan} —
                <span className={snapshot.totalUnmet ? 'text-rose-300' : 'text-resolved'}>{snapshot.totalUnmet} unmet</span>
              </h2>
              <span className="flex items-center gap-1 text-xs text-muted">
                <Lightning aria-hidden="true" size={14} className="text-ember" />
                {snapshot.shelters.filter(s => s.poweredByGenerator).map(s => s.name).join(' + ') || 'No generators'}
              </span>
            </div>
            <EmberMap snapshot={snapshot} closedRoadIds={state.closedRoadIds} interactive={false} compactLegend
              className="h-[clamp(25rem,51dvh,42rem)]" cameraState={camera} onCameraMove={setCamera}
              highlightShelterIds={i ? optimization.best.deployedShelterIds : manual ? state.lastManualGeneratorShelterIds : undefined} />
          </section>
        ))}
      </div>
      <div className="grid gap-4 lg:grid-cols-2">
        <ImpactTable {...comparison} />
        <NeighborhoodChart {...comparison} />
      </div>
    </div>
  );
}

export default BeforeAfterCompare;
