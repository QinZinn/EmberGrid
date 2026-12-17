'use client';

import dynamic from 'next/dynamic';
import { useState } from 'react';
import { motion, useReducedMotion } from 'framer-motion';
import {
  ArrowCounterClockwise, Barricade, CaretDown, CheckCircle, Circle, Columns, Fire,
  Lightning, MapTrifold, Play, Snowflake, Strategy, Thermometer, Trophy,
} from '@phosphor-icons/react';
import { useEmberGrid } from '@/context/EmberGridContext';
import { SCENARIOS } from '@/data/scenarios';
import { SYRACUSE_SHELTERS } from '@/data/syracuse';
import type { SimulationSnapshot } from '@/engine/types';
import { cn, formatHourLabel, formatPercent, formatTempC } from '@/lib/utils';

const EmberMap = dynamic(() => import('@/components/map/EmberMap'), { ssr: false });

function StrategyResult({ snapshot, optimal = false }: { snapshot: SimulationSnapshot; optimal?: boolean }) {
  const deployed = snapshot.shelters.filter(s => s.poweredByGenerator);
  const unused = deployed.reduce((sum, s) => sum + s.available, 0);
  return (
    <section className={cn('flex flex-col gap-2 rounded-xl border bg-midnight/60 p-3',
      optimal ? 'border-resolved/50' : 'border-ice/30')}>
      <h3 className={cn('eg-caption text-[10px]', optimal ? 'text-resolved' : 'text-ice')}>
        {optimal ? 'EMBERGRID STRATEGY' : 'YOUR STRATEGY'}
      </h3>
      <p className="flex-1 text-sm font-semibold">{deployed.map(s => s.name).join(' + ') || 'No deployment'}</p>
      <dl className="space-y-2 text-xs text-muted">
        <div>
          <dt>Accommodated / Total Requests</dt>
          <dd className="font-mono text-base text-snow">{snapshot.totalAccommodated} / {snapshot.totalDemand}</dd>
        </div>
        <div>
          <dt>Unmet Requests</dt>
          <dd className={cn('font-mono text-3xl font-bold', snapshot.totalUnmet ? 'text-emergency' : 'text-resolved')}>
            {snapshot.totalUnmet}
          </dd>
        </div>
        <div className="flex flex-wrap justify-between gap-1">
          <dt>Coverage</dt><dd className="font-mono text-snow">{formatPercent(snapshot.coveragePercent)}</dd>
        </div>
      </dl>
      <div className="h-1.5 overflow-hidden rounded-full bg-divider">
        <div className={cn('h-full', optimal ? 'bg-resolved' : 'bg-ice')} style={{ width: snapshot.coveragePercent + '%' }} />
      </div>
      {unused > 0 && <p className="text-xs text-orange-200">{unused} unused added {unused === 1 ? 'seat' : 'seats'}</p>}
    </section>
  );
}

export function StrategyPlayground() {
  const {
    state: { playground }, playgroundScenario: scenario, playgroundBaseSnapshot: base,
    playgroundUserSnapshot: user, playgroundOptimalSnapshot: optimal, playgroundOptimization,
    togglePlaygroundShelter, evaluatePlayground, revealPlaygroundOptimal, launchPlayground,
    handoffPlaygroundToCommand, setActiveTab, resetPlayground,
  } = useEmberGrid();
  const { selectedShelterIds: picks, hasEvaluated, hasRevealedOptimal: revealed } = playground;
  const [previewOptimal, setPreviewOptimal] = useState(true);
  const reduced = useReducedMotion();
  const showingOptimal = revealed && previewOptimal;
  const snapshot = showingOptimal ? optimal : hasEvaluated ? user : base;
  const candidates = base.shelters.filter(s => s.canAcceptGenerator && s.status !== 'offline');
  const selectedNames = candidates.filter(s => picks.includes(s.id)).map(s => s.name);
  const remaining = scenario.availableGenerators - picks.length;
  const improvement = optimal.totalAccommodated - user.totalAccommodated;
  const bestIds = playgroundOptimization.best.deployedShelterIds;
  const match = picks.length === bestIds.length && bestIds.every(id => picks.includes(id));

  return (
    <div className="mx-auto grid max-w-[1920px] gap-4 p-3 sm:p-4 lg:h-full lg:min-h-[32rem] lg:grid-cols-[minmax(0,1fr)_clamp(26rem,36vw,34rem)] lg:grid-rows-1">
      <div className="ember-panel flex h-[55dvh] min-h-[28rem] flex-col overflow-hidden lg:h-full">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-divider px-4 py-3">
          <h2 className="eg-caption">
            <MapTrifold aria-hidden="true" className="text-ice" size={18} />
            {showingOptimal ? 'EmberGrid strategy' : hasEvaluated ? 'Your strategy' : 'Syracuse, NY'} · {formatHourLabel(base.hour)}
          </h2>
          <span className={cn('eg-chip font-mono', snapshot.totalUnmet ? 'text-rose-300' : 'text-resolved')}>
            {snapshot.totalUnmet} unmet
          </span>
        </div>
        <EmberMap className="min-h-0 flex-1" compactLegend snapshot={snapshot} closedRoadIds={scenario.closedRoadIds}
          highlightShelterIds={showingOptimal ? bestIds : picks} onToggleGenerator={togglePlaygroundShelter} />
        <div className="eg-footer grid min-h-16 grid-cols-2">
          {revealed ? (
            [false, true].map(isOptimal => (
              <button key={String(isOptimal)} aria-pressed={previewOptimal === isOptimal}
                className="eg-btn aria-pressed:border-ice/50 aria-pressed:bg-ice/15 aria-pressed:text-ice"
                onClick={() => setPreviewOptimal(isOptimal)}>
                {isOptimal ? 'View EmberGrid Strategy on Map' : 'View Your Strategy on Map'}
              </button>
            ))
          ) : (
            <p className="col-span-2 flex items-center gap-2 text-xs text-muted" aria-live="polite">
              <Lightning size={18} weight="fill" aria-hidden="true" className={picks.length ? 'text-ember' : 'text-purple-300'} />
              {picks.length ? (hasEvaluated ? 'Deployed at ' : 'Selected for deployment · ') + selectedNames.join(' + ')
                : 'Select a purple lightning marker or choose a facility in the challenge panel.'}
            </p>
          )}
        </div>
      </div>

      <section aria-label="Judge challenge command deck" className="ember-panel flex min-h-0 flex-col text-[13px]">
        <header className="space-y-2 border-b border-divider px-4 py-3">
          <h1 className="eg-caption text-ember"><Strategy size={18} aria-hidden="true" />Emergency Strategy Playground</h1>
          <div className="relative w-fit max-w-full">
            <select aria-label="Challenge scenario" value={scenario.id} onChange={event => launchPlayground(event.target.value)}
              className="max-w-full cursor-pointer appearance-none rounded-full border border-white/15 bg-midnight py-1.5 pr-10 pl-4 text-lg font-bold tracking-tight hover:border-ice">
              {SCENARIOS.map(s => <option key={s.id} value={s.id}>{s.name}</option>)}
            </select>
            <CaretDown aria-hidden="true" className="pointer-events-none absolute top-1/2 right-4 -translate-y-1/2 text-ice" size={16} />
          </div>
          <div className="flex flex-wrap gap-1.5">
            <span className="eg-chip text-ice"><Thermometer aria-hidden="true" size={14} />{formatTempC(base.outdoorTempC)}</span>
            <span className="eg-chip"><Snowflake aria-hidden="true" size={14} />{base.snowfallCm} cm</span>
            <span className="eg-chip text-rose-300"><Barricade aria-hidden="true" size={14} />
              {base.closedRoadIds.length} closed {base.closedRoadIds.length === 1 ? 'road' : 'roads'}
            </span>
            <span className="eg-chip text-ember"><Lightning aria-hidden="true" size={14} weight="fill" />
              {remaining} {remaining === 1 ? 'generator' : 'generators'} left
            </span>
          </div>
        </header>

        <motion.div key={scenario.id + (revealed ? 'optimal' : hasEvaluated ? 'results' : 'select')}
          initial={reduced ? false : { opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.22 }}
          className="space-y-2 p-3 lg:min-h-0 lg:flex-1 lg:overflow-y-auto" aria-live="polite">
          {!hasEvaluated ? (
            <>
              <p className="leading-relaxed text-slate-200">{scenario.challengePrompt}</p>
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h2 className="eg-heading"><span className="font-mono text-ice">01</span> Select {scenario.availableGenerators === 1 ? 'Facility' : 'Facilities'}</h2>
                <span className="eg-chip font-mono">{picks.length} / {scenario.availableGenerators} selected</span>
              </div>
              {candidates.map(s => {
                const district = base.neighborhoods.find(n => n.id === s.neighborhoodId);
                const selected = picks.includes(s.id);
                const Indicator = selected ? CheckCircle : Circle;
                return (
                  <button key={s.id} aria-pressed={selected} onClick={() => togglePlaygroundShelter(s.id)}
                    className="flex w-full items-start gap-2 rounded-xl border border-white/15 bg-midnight/50 p-2.5 text-left hover:border-ice/60 aria-pressed:border-ember aria-pressed:bg-ember/10 aria-pressed:ring-1 aria-pressed:ring-ember">
                    <Indicator size={20} aria-hidden="true" weight={selected ? 'fill' : 'regular'} className={selected ? 'text-ember' : 'text-muted'} />
                    <span className="flex-1">
                      <span className="flex flex-wrap items-center justify-between gap-1 text-sm font-semibold">
                        {s.name}<span className="font-mono text-xs text-ember">+{s.baseCapacity} seats</span>
                      </span>
                      <span className="text-xs text-ice capitalize">{district?.name} · {district?.zone} zone</span>
                      <span className="mt-1 block text-xs text-muted">
                        {SYRACUSE_SHELTERS.find(site => site.id === s.id)?.description}
                      </span>
                    </span>
                  </button>
                );
              })}
            </>
          ) : (
            <>
              <h2 className="eg-heading"><span className="font-mono text-ice">{revealed ? '03' : '02'}</span>
                {revealed ? 'Compare strategies' : 'Simulation results'}
              </h2>
              {revealed && (
                <div className="rounded-xl border border-resolved/40 bg-resolved/10 p-3">
                  <h3 className="eg-caption text-resolved"><Trophy aria-hidden="true" size={18} />IMPROVEMENT</h3>
                  <p className="mt-1 text-lg font-bold tracking-tight">
                    {match ? 'Optimal Match! You beat the bottleneck!' : improvement === 0 ? 'Both plans fulfilled the same number of requests.'
                      : '+' + improvement + ' additional ' + (improvement === 1 ? 'request' : 'requests') + ' fulfilled'}
                  </p>
                </div>
              )}
              <div className={cn('grid gap-2', revealed && 'grid-cols-2')}>
                <StrategyResult snapshot={user} />
                {revealed && <StrategyResult snapshot={optimal} optimal />}
              </div>
              {revealed && (
                <section className="rounded-xl border border-ember/30 bg-ember/10 p-3">
                  <h3 className="eg-heading text-orange-200"><Fire aria-hidden="true" weight="fill" size={18} />Why This Works</h3>
                  <p className="mt-1 leading-relaxed">{playgroundOptimization.causalSummary}</p>
                </section>
              )}
            </>
          )}
        </motion.div>
        <div className="eg-footer rounded-b-2xl">
          {!hasEvaluated ? (
            <button className="eg-primary min-h-11 w-full" disabled={!picks.length} onClick={evaluatePlayground}>
              <Play weight="fill" size={17} aria-hidden="true" />Run Simulation
            </button>
          ) : (
            <>
              {revealed ? (
                <>
                  <button className="eg-primary min-h-11 w-full" onClick={() => {
                    handoffPlaygroundToCommand(false);
                    setActiveTab('compare');
                  }}><Columns size={18} aria-hidden="true" />Compare Side-by-Side</button>
                  <button className="eg-btn flex-auto" onClick={() => handoffPlaygroundToCommand(true)}>
                    <MapTrifold size={16} aria-hidden="true" />Explore in Command Center
                  </button>
                </>
              ) : (
                <button className="eg-primary min-h-11 flex-auto" onClick={() => {
                  setPreviewOptimal(true);
                  revealPlaygroundOptimal();
                }}><Strategy size={18} aria-hidden="true" />Find Better Strategy</button>
              )}
              <button className="eg-btn flex-auto" onClick={resetPlayground}>
                <ArrowCounterClockwise size={16} aria-hidden="true" />Replay Challenge
              </button>
            </>
          )}
        </div>
      </section>
    </div>
  );
}

export default StrategyPlayground;
