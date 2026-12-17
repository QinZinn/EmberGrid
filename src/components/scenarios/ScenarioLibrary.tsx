'use client';

import { motion, useReducedMotion } from 'framer-motion';
import {
  Barricade, Buildings, Clock, CloudSnow, Fire, Info, Lightning, MapTrifold,
  MoonStars, Power, Snowflake, Strategy, Thermometer, type Icon,
} from '@phosphor-icons/react';
import { useEmberGrid } from '@/context/EmberGridContext';
import { DEFAULT_SCENARIO_ID, SCENARIOS } from '@/data/scenarios';
import { SYRACUSE_NEIGHBORHOODS, SYRACUSE_SHELTERS } from '@/data/syracuse';
import { cn, formatHourLabel, formatTempC } from '@/lib/utils';

const icons: Record<string, Icon> = {
  'last-generator': Lightning,
  'great-blackout': Power,
  'frozen-roads': Barricade,
  'midnight-freeze': MoonStars,
  'shelter-overload': Buildings,
  'perfect-storm': CloudSnow,
};

const difficulty = {
  Standard: 'text-resolved border-resolved/30',
  Hard: 'text-orange-200 border-warning/30',
  Extreme: 'text-rose-300 border-emergency/40',
};

export function ScenarioLibrary() {
  const { loadScenario, launchPlayground } = useEmberGrid();
  const reduced = useReducedMotion();

  return (
    <div className="mx-auto max-w-[1680px] space-y-5 px-3 py-5 sm:px-6 lg:p-7">
      <header className="space-y-1">
        <p className="eg-caption text-ice"><Snowflake aria-hidden="true" size={16} />Syracuse, NY · Simulated conditions</p>
        <h1 className="text-2xl font-bold tracking-tight sm:text-3xl">Winter emergency scenarios</h1>
        <p className="text-sm text-muted">Play through a winter emergency and see how power outages, falling indoor temperatures and road closures affect shelter access in real time.</p>
      </header>
      <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
        {SCENARIOS.map((s, index) => {
          const featured = s.id === DEFAULT_SCENARIO_ID;
          const Icon = icons[s.id] ?? Snowflake;
          const curve = s.weather.hourlyTempCurve;
          const outages = Object.values(s.neighborhoodOutages);
          return (
            <motion.article key={s.id} initial={reduced ? false : { opacity: 0, y: 6 }}
              animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.2, delay: index * 0.035 }}
              className={cn('ember-panel flex flex-col overflow-hidden', featured && 'border-ember/60 ring-1 ring-ember/20')}>
              <div className={cn('flex flex-1 flex-col gap-3 p-4 2xl:p-5', featured && 'bg-linear-to-br from-ember/10 to-transparent')}>
                <div className="flex flex-wrap items-center gap-2">
                  <span className={cn('rounded-xl border p-2', featured ? 'border-ember/30 bg-ember/10 text-ember' : 'border-ice/20 bg-ice/10 text-ice')}>
                    <Icon size={23} aria-hidden="true" weight="duotone" />
                  </span>
                  {featured && <span className="eg-chip border-ember/40 bg-ember/15 text-orange-200">
                    <Fire aria-hidden="true" size={14} weight="fill" className="text-ember" />Featured Challenge
                  </span>}
                  <span className={cn('eg-chip ml-auto', difficulty[s.difficulty])}>{s.difficulty}</span>
                </div>
                <div>
                  <h2 className="text-xl font-bold tracking-tight">{s.name}</h2>
                  <p className="mt-1 text-sm font-medium text-slate-200">{s.tagline}</p>
                </div>
                <p className="flex-1 text-[13px] leading-relaxed text-muted">{s.description}</p>
                <div className="flex flex-wrap gap-1.5">
                  <span className="eg-chip text-ice">
                    <Thermometer size={14} aria-hidden="true" />
                    {curve ? formatTempC(curve[0]) + ' → ' + formatTempC(curve[s.initialHour]) : formatTempC(s.weather.temperatureC)}
                  </span>
                  <span className="eg-chip"><Snowflake size={14} aria-hidden="true" />{s.weather.snowfallCm} cm snow</span>
                  <span className="eg-chip"><Barricade size={14} aria-hidden="true" />{s.closedRoadIds.length} closed {s.closedRoadIds.length === 1 ? 'road' : 'roads'}</span>
                  <span className="eg-chip text-ember"><Lightning size={14} aria-hidden="true" />{s.availableGenerators} {s.availableGenerators === 1 ? 'generator' : 'generators'}</span>
                  {curve && <span className="eg-chip text-ice"><MoonStars size={14} aria-hidden="true" />Arctic front · {formatHourLabel(s.initialHour)}</span>}
                  {Object.entries(s.offlineShelterOverrides ?? {}).map(([id, event]) => (
                    <span className="eg-chip text-rose-300" key={id}><Clock size={14} aria-hidden="true" />
                      {SYRACUSE_SHELTERS.find(site => site.id === id)?.name} offline · {formatHourLabel(event.offlineAtHour)}
                    </span>
                  ))}
                </div>
                <div className="flex items-center justify-between gap-2 text-xs text-muted">
                  <span>District outages <span className="font-mono text-snow">{Math.min(...outages)}–{Math.max(...outages)}%</span></span>
                  <div className="flex h-6 items-end gap-1">
                    {SYRACUSE_NEIGHBORHOODS.map(n => (
                      <span key={n.id} title={n.name + ' · ' + s.neighborhoodOutages[n.id] + '% outage'}
                        className="w-2 rounded-t-sm bg-ice/70" style={{ height: s.neighborhoodOutages[n.id] + '%' }} />
                    ))}
                  </div>
                </div>
              </div>
              <div className="eg-footer grid grid-cols-2">
                <button className="eg-btn min-h-11 px-2" onClick={() => loadScenario(s.id, 'command')}>
                  <MapTrifold aria-hidden="true" size={17} />Launch Command Center
                </button>
                <button className={cn('min-h-11 px-2', featured ? 'eg-primary' : 'eg-btn border-ember/40 text-orange-200')}
                  onClick={() => launchPlayground(s.id)}>
                  <Strategy aria-hidden="true" size={17} />Play Strategy Challenge
                </button>
              </div>
            </motion.article>
          );
        })}
      </div>
      <p className="flex items-start justify-center gap-2 text-xs text-muted">
        <Info aria-hidden="true" size={16} />These preparedness exercises use synthetic Syracuse conditions and approximate thermal models. They do not provide operational emergency instructions.
      </p>
    </div>
  );
}

export default ScenarioLibrary;
