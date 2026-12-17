'use client';

import dynamic from 'next/dynamic';
import { useState } from 'react';
import { motion, useReducedMotion } from 'framer-motion';
import { ArrowLeft, Fire, Info, MapPin, SlidersHorizontal } from '@phosphor-icons/react';
import TopCommandBar from '@/components/layout/TopCommandBar';
import ScenarioControlPanel from '@/components/panels/ScenarioControlPanel';
import EmberAdvisorPanel from '@/components/panels/EmberAdvisorPanel';
import NeighborhoodInspector from '@/components/panels/NeighborhoodInspector';
import TimelineScrubber from '@/components/timeline/TimelineScrubber';
import { EmberGridProvider, useEmberGrid } from '@/context/EmberGridContext';
import { cn } from '@/lib/utils';

const EmberMap = dynamic(() => import('@/components/map/EmberMap'), { ssr: false });
const StrategyPlayground = dynamic(() => import('@/components/playground/StrategyPlayground'));
const BeforeAfterCompare = dynamic(() => import('@/components/compare/BeforeAfterCompare'));
const ScenarioLibrary = dynamic(() => import('@/components/scenarios/ScenarioLibrary'));

type Rail = 'controls' | 'advisor';

function CommandCenter() {
  const { state, snapshot, selectNeighborhood, toggleGenerator, toggleRoad, toggleForecastChart } = useEmberGrid();
  const [rail, setRail] = useState<Rail | null>(state.selectedNeighborhoodId ? 'advisor' : null);
  const inspecting = !!state.selectedNeighborhoodId;
  const visibleRail = state.showForecastChart ? null : rail;

  function toggleRail(next: Rail) {
    if (state.showForecastChart) toggleForecastChart();
    setRail(visibleRail === next ? null : next);
  }

  return (
    <div className="flex h-full min-h-[38rem] flex-col gap-2 p-2 sm:gap-3 sm:p-3 md:min-h-[32rem] xl:[--rail:clamp(19rem,23vw,23rem)]">
      <h1 className="sr-only">Syracuse Command Center</h1>
      <div className="flex justify-between gap-2 xl:hidden">
        <button className="eg-btn aria-expanded:border-ice aria-expanded:text-ice"
          aria-expanded={visibleRail === 'controls'} onClick={() => toggleRail('controls')}>
          <SlidersHorizontal size={17} aria-hidden="true" />Scenario controls
        </button>
        <button className="eg-btn aria-expanded:border-ice aria-expanded:text-ice"
          aria-expanded={visibleRail === 'advisor'} onClick={() => toggleRail('advisor')}>
          {inspecting ? <><MapPin size={17} aria-hidden="true" />Inspector</> : <><Fire size={17} aria-hidden="true" />Ember AI</>}
        </button>
      </div>

      <div className="relative flex min-h-0 flex-1 gap-3">
        <div className={cn('relative z-10 w-full shrink-0 md:w-72 xl:block xl:w-(--rail)', visibleRail !== 'controls' && 'hidden')}>
          <ScenarioControlPanel />
        </div>
        <div className={cn('relative min-w-0 flex-1 xl:absolute xl:-inset-3', visibleRail && 'max-md:hidden')}>
          <EmberMap snapshot={snapshot} closedRoadIds={state.closedRoadIds} compactLegend
            className="min-h-0 xl:[&>.right-3]:right-[calc(var(--rail)+1.5rem)] xl:[&>.left-3]:left-[calc(var(--rail)+1.5rem)]"
            selectedNeighborhoodId={state.selectedNeighborhoodId} highlightShelterIds={state.deployedGeneratorShelterIds}
            onToggleRoad={toggleRoad} onToggleGenerator={toggleGenerator}
            onSelectNeighborhood={id => {
              selectNeighborhood(id);
              if (id) {
                if (state.showForecastChart) toggleForecastChart();
                setRail('advisor');
              }
            }} />
        </div>
        <div className={cn('relative z-10 ml-auto flex w-full shrink-0 flex-col gap-2 md:w-72 xl:flex xl:w-(--rail)',
          visibleRail !== 'advisor' && 'hidden')}>
          {inspecting ? (
            <>
              <button className="eg-btn bg-panel" onClick={() => selectNeighborhood(null)}>
                <ArrowLeft size={16} aria-hidden="true" />Back to Ember AI
              </button>
              <NeighborhoodInspector />
            </>
          ) : <EmberAdvisorPanel />}
        </div>
      </div>

      {/* Keep the forecast inside the map column. A visually hidden table still has intrinsic width in Chromium. */}
      <div className="relative z-10 [&_table.sr-only]:block xl:[&>section>div.absolute]:mx-[calc(var(--rail)+0.75rem)]">
        <TimelineScrubber />
      </div>
    </div>
  );
}

const workspaces = {
  command: CommandCenter,
  playground: StrategyPlayground,
  compare: BeforeAfterCompare,
  scenarios: ScenarioLibrary,
};

function Workspace() {
  const { state: { activeTab } } = useEmberGrid();
  const reduced = useReducedMotion();
  const ActiveView = workspaces[activeTab];

  return (
    <div className="flex h-dvh min-h-[30rem] flex-col overflow-hidden tabular-nums">
      <div className="z-20 shrink-0 max-sm:[&_dl]:hidden md:max-lg:[&_dl]:grid-cols-[1fr_1fr_1fr_1.45fr_1fr] md:max-lg:[&_dl>div]:px-2">
        <TopCommandBar />
      </div>
      <motion.main key={activeTab} initial={reduced ? false : { opacity: 0.6, y: 4 }} animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.18 }} className="min-h-0 flex-1 overflow-y-auto">
        <ActiveView />
      </motion.main>
      <footer className="flex shrink-0 items-center justify-center gap-1.5 border-t border-divider bg-midnight/95 px-3 py-1.5 text-center text-[11px] text-muted">
        <Info size={14} aria-hidden="true" />
        Simulated Syracuse emergency model for preparedness &amp; decision exploration — not operational emergency instructions
      </footer>
    </div>
  );
}

export default function Home() {
  return <EmberGridProvider><Workspace /></EmberGridProvider>;
}
