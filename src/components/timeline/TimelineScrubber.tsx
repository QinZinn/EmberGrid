'use client';

import dynamic from 'next/dynamic';
import { AnimatePresence, motion, useReducedMotion } from 'framer-motion';
import type { CSSProperties } from 'react';
import { ChartLineUp, Columns, Pause, Play, Rewind, Thermometer } from '@phosphor-icons/react';
import { useEmberGrid } from '@/context/EmberGridContext';
import { cn, formatHourLabel, formatTempC } from '@/lib/utils';

const DemandForecastChart = dynamic(() => import('@/components/charts/DemandForecastChart'), {
  ssr: false, loading: () => <div className="ember-panel p-4 text-sm" role="status">Loading forecast…</div>,
});

const milestones = [0, 3, 6, 9, 12, 18, 24];

export function TimelineScrubber() {
  const {
    state, timeline, snapshot, rewindTimeline, togglePlaying, setPlaybackSpeed,
    setHour, toggleForecastChart, setActiveTab,
  } = useEmberGrid();
  const reduced = useReducedMotion();
  const PlaybackIcon = state.isPlaying ? Pause : Play;
  const nextSpeed = state.playbackSpeed === 1 ? 2 : 1;
  const peak = Math.max(1, ...timeline.map(point => point.totalUnmet));
  const hour = state.selectedHour;

  return (
    <section aria-label="Simulation timeline" className="relative isolate w-full">
      <AnimatePresence>
        {state.showForecastChart && (
          <motion.div className="absolute inset-x-0 bottom-full mb-2 max-h-[55dvh] overflow-auto rounded-2xl"
            initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: 8 }}
            transition={{ duration: reduced ? 0 : 0.18 }}>
            <DemandForecastChart />
          </motion.div>
        )}
      </AnimatePresence>
      <div className="ember-panel flex flex-wrap items-center justify-between gap-x-4 gap-y-2 p-3 md:px-4">
        <div className="flex items-center gap-2">
          <button className="eg-btn px-2" onClick={rewindTimeline} aria-label="Rewind to 0 hours">
            <Rewind aria-hidden="true" size={18} weight="fill" />
          </button>
          <button className="eg-primary size-10 rounded-full" onClick={togglePlaying}
            aria-label={state.isPlaying ? 'Pause timeline' : 'Play timeline'}>
            <PlaybackIcon aria-hidden="true" size={19} weight="fill" />
          </button>
          <button className="eg-btn px-2 font-mono" onClick={() => setPlaybackSpeed(nextSpeed)}
            aria-label={`Playback speed ${state.playbackSpeed}×, switch to ${nextSpeed}×`}>{state.playbackSpeed}×</button>
        </div>
        <div className="flex flex-wrap items-center gap-2 font-mono">
          <span className="w-[4ch] text-xl font-semibold">{formatHourLabel(hour)}</span>
          <span className="eg-chip flex-wrap">
            <Thermometer size={15} aria-hidden="true" className="text-ice" />{formatTempC(snapshot.outdoorTempC)}
            <span className={cn('ml-1 border-l border-divider pl-2', snapshot.totalUnmet ? 'text-rose-300' : 'text-resolved')}>
              {snapshot.totalUnmet} unmet
            </span>
          </span>
        </div>
        <div className="order-last w-full min-w-0 xl:order-none xl:w-auto xl:min-w-72 xl:flex-1">
          <div className="flex h-4 items-end gap-0.5" aria-label="Hourly unmet requests">
            {timeline.map(point => {
              const fraction = point.totalUnmet / peak;
              return (
                <button key={point.hour} onClick={() => setHour(point.hour)} tabIndex={-1}
                  aria-label={point.label + ', ' + point.totalUnmet + ' unmet'}
                  title={point.label + ' · ' + point.totalUnmet + ' unmet'}
                  className="flex h-full min-w-0 flex-1 items-end">
                  <span style={{ height: 4 + fraction * 12 }} className={cn('w-full rounded-sm',
                    !point.totalUnmet ? 'bg-resolved' : fraction < 0.3 ? 'bg-pressure' : fraction < 0.65 ? 'bg-warning' : 'bg-emergency',
                    point.hour === hour && 'ring-1 ring-snow')} />
                </button>
              );
            })}
          </div>
          <input className="eg-range block" type="range" min={0} max={24} step={1} value={hour}
            aria-label="Simulation hour" aria-valuetext={`${hour} hours, ${snapshot.totalUnmet} unmet requests`}
            onChange={event => setHour(event.target.valueAsNumber)}
            style={{ '--progress': hour / 24 * 100 + '%', '--accent': 'var(--color-ember)' } as CSSProperties} />
          <div className="relative mx-[7px] h-5 font-mono text-[11px] text-muted">
            {milestones.map(tick => (
              <button key={tick} onClick={() => setHour(tick)} className="absolute -translate-x-1/2 rounded first:translate-x-0 last:-translate-x-full hover:text-ice aria-current:text-ember"
                aria-current={tick === hour ? 'time' : undefined} style={{ left: tick / 24 * 100 + '%' }}>
                {formatHourLabel(tick)}
              </button>
            ))}
          </div>
        </div>
        <div className="flex flex-wrap gap-2">
          <button className="eg-btn aria-expanded:border-ice/50 aria-expanded:text-ice"
            aria-expanded={state.showForecastChart} onClick={toggleForecastChart}>
            <ChartLineUp size={16} aria-hidden="true" />Forecast Chart
          </button>
          <button className="eg-btn" onClick={() => setActiveTab('compare')}>
            <Columns size={16} aria-hidden="true" />Compare Plans
          </button>
        </div>
      </div>
    </section>
  );
}

export default TimelineScrubber;
