'use client';

import {
  Barricade, CaretDown, CheckCircle, Fire, Gauge, Info, Lightning, MapPin, Warning,
  WarningOctagon, X, XCircle,
} from '@phosphor-icons/react';
import { useEmberGrid } from '@/context/EmberGridContext';
import { SYRACUSE_NEIGHBORHOODS, SYRACUSE_ROADS, SYRACUSE_SHELTERS } from '@/data/syracuse';
import { computeReachabilityMatrix } from '@/engine/graph';
import { cn, formatPercent, formatTempC } from '@/lib/utils';

const statuses = {
  met: [CheckCircle, 'text-resolved'],
  pressure: [Gauge, 'text-pressure'],
  warning: [Warning, 'text-warning'],
  critical: [WarningOctagon, 'text-rose-300'],
} as const;

export function NeighborhoodInspector() {
  const { state, snapshot, selectNeighborhood, toggleRoad, toggleGenerator, askAdvisor, advisorLoading } = useEmberGrid();
  const district = snapshot.neighborhoods.find(n => n.id === state.selectedNeighborhoodId);
  if (!district) return null;

  const [StatusIcon, tone] = statuses[district.status];
  const routes = computeReachabilityMatrix({
    neighborhoods: SYRACUSE_NEIGHBORHOODS, shelters: SYRACUSE_SHELTERS,
    roads: SYRACUSE_ROADS, closedRoadIds: state.closedRoadIds,
    snowfallCm: snapshot.snowfallCm, windKmh: snapshot.windKmh,
  })[district.id];
  const candidates = snapshot.shelters.filter(s => s.canAcceptGenerator && routes[s.id].reachable);
  const roads = SYRACUSE_ROADS.filter(r => r.isCriticalBridge || r.from === district.id || r.to === district.id);
  const metrics = [
    ['Power Outage', formatPercent(district.outagePercent)],
    ['Affected Households', district.affectedHouseholds],
    ['Indoor Temp T(t)', formatTempC(district.indoorTempC)],
    ['Shelter Requests', district.demand],
    ['Reachable Seats', district.reachableCapacity],
    ['Unmet Requests', district.unmet],
  ] as const;

  return (
    <aside className="eg-rail ember-panel" aria-label="Neighborhood inspector">
      <div key={district.id} className="eg-scroll">
        <div className="flex items-start justify-between">
          <div>
            <div className="eg-chip uppercase text-ice"><MapPin size={15} aria-hidden="true" />{district.zone} zone</div>
            <h2 className="mt-1 text-xl font-semibold tracking-tight">{district.name}</h2>
          </div>
          <button className="eg-btn px-2" aria-label="Close neighborhood inspector" onClick={() => selectNeighborhood(null)}>
            <X aria-hidden="true" size={18} />
          </button>
        </div>
        <div className="flex items-center justify-between">
          <span className={cn('eg-chip uppercase', tone)}><StatusIcon aria-hidden="true" size={15} />{district.status}</span>
          <span className="text-xs text-muted">Population <span className="font-mono text-snow">{district.population}</span></span>
        </div>
        <dl className="grid grid-cols-2 gap-px rounded-xl border border-divider bg-divider">
          {metrics.map(([label, value]) => (
            <div key={label} className="bg-panel p-2.5 first:rounded-tl-xl last:rounded-br-xl nth-2:rounded-tr-xl nth-5:rounded-bl-xl">
              <dt className="text-[11px] text-muted">
                {label}
                {label === 'Indoor Temp T(t)' && (
                  <span tabIndex={0} className="group relative ml-1 inline-block align-middle">
                    <Info aria-hidden="true" size={14} />
                    <span className="sr-only">Approximate modeled indoor temperature</span>
                    <span role="tooltip" className="absolute -top-1 -left-16 z-10 hidden w-44 -translate-y-full rounded-lg border border-divider bg-midnight p-2 text-snow group-hover:block group-focus:block">
                      Approximate indoor temperature modeled from insulation, weather and outage duration.
                    </span>
                  </span>
                )}
              </dt>
              <dd className={cn('mt-1 font-mono text-lg font-semibold', label === 'Indoor Temp T(t)' && 'text-ice',
                label === 'Unmet Requests' && (district.unmet ? 'text-rose-300' : 'text-resolved'))}>{value}</dd>
            </div>
          ))}
        </dl>
        <section className="rounded-xl border border-white/10 bg-midnight/50 p-3">
          <h3 className={cn('eg-caption', tone)}><StatusIcon size={16} aria-hidden="true" />Main concern</h3>
          <p className="mt-1 leading-relaxed">{district.mainConcern}</p>
        </section>
        {(['Reachable', 'Blocked'] as const).map(group => {
          const reachable = group === 'Reachable';
          const ids = reachable ? district.reachableShelterIds : district.blockedShelterIds;
          const Icon = reachable ? CheckCircle : XCircle;
          return (
            <section key={group}>
              <h3 className="eg-caption">
                <Icon size={16} aria-hidden="true" className={reachable ? 'text-resolved' : 'text-rose-300'} />{group} active shelters
              </h3>
              <ul className="mt-2 space-y-1.5 text-xs">
                {!ids.length && <li className="text-muted">None</li>}
                {snapshot.shelters.filter(s => ids.includes(s.id)).map(s => (
                  <li key={s.id} className="flex justify-between gap-2">
                    {s.name}
                    <span className="font-mono text-muted">{Number.isFinite(routes[s.id].travelMinutes)
                      ? routes[s.id].travelMinutes + ' min' : 'No route'}</span>
                  </li>
                ))}
              </ul>
            </section>
          );
        })}
        <details className="group border-t border-divider pt-2">
          <summary className="eg-heading min-h-10 justify-between rounded text-ice">
            Explore Interventions<CaretDown aria-hidden="true" size={16} className="group-open:rotate-180" />
          </summary>
          <h3 className="eg-caption my-2"><Barricade size={16} aria-hidden="true" />Local roads &amp; crossings</h3>
          {roads.map(road => {
            const closed = state.closedRoadIds.includes(road.id);
            return (
              <div key={road.id} className="flex items-center justify-between gap-2 py-1 text-xs">
                <span>{road.name}<span className={cn('block', closed ? 'text-rose-300' : 'text-resolved')}>{closed ? 'Closed' : 'Open'}</span></span>
                <button className="eg-btn" aria-label={(closed ? 'Reopen ' : 'Close ') + road.name}
                  onClick={() => toggleRoad(road.id)}>{closed ? 'Reopen' : 'Close'}</button>
              </div>
            );
          })}
          <h3 className="eg-caption my-3"><Lightning size={16} aria-hidden="true" />Nearby generator sites</h3>
          {!candidates.length && <p className="text-xs text-muted">No eligible sites within {snapshot.maxSafeTravelMinutes} minutes.</p>}
          {candidates.map(s => (
            <div key={s.id} className="my-2 flex flex-wrap items-center justify-between gap-1 text-xs">
              <span>{s.name} · {s.baseCapacity} seats</span>
              <button className="eg-btn" onClick={() => toggleGenerator(s.id)} disabled={!state.availableGenerators}
                aria-label={(s.poweredByGenerator ? 'Recall generator from ' : 'Deploy generator to ') + s.name}>
                {s.poweredByGenerator ? 'Recall' : 'Deploy'} Generator
              </button>
            </div>
          ))}
          {candidates.length > 0 && !snapshot.generatorsAvailable && (
            <p className="text-xs text-orange-200">{state.availableGenerators
              ? 'A new deployment moves the first assigned generator.' : 'No backup generators available.'}</p>
          )}
          <button className="eg-primary mt-3 w-full" disabled={advisorLoading} onClick={() => {
            void askAdvisor('What interventions help ' + district.name + ' most?');
            selectNeighborhood(null);
          }}>
            <Fire size={17} aria-hidden="true" />Ask Ember AI about {district.name}
          </button>
        </details>
      </div>
    </aside>
  );
}

export default NeighborhoodInspector;
