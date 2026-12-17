'use client';

import { useEffect, useRef, useState, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import maplibregl, { type GeoJSONSource, type Map as GLMap, type MapMouseEvent, type StyleSpecification } from 'maplibre-gl';
import {
  Barricade, Buildings, CaretUp, CheckCircle, Gauge, Lightning, MapTrifold, Minus,
  Plus, Warning, WarningOctagon, XCircle,
} from '@phosphor-icons/react';
import { SYRACUSE_NEIGHBORHOODS, SYRACUSE_ROADS } from '@/data/syracuse';
import type { ShelterResult, SimulationSnapshot } from '@/engine/types';
import { cn } from '@/lib/utils';

export interface MapCameraState {
  center: [number, number];
  zoom: number;
  bearing?: number;
  pitch?: number;
}

export interface EmberMapProps {
  snapshot: SimulationSnapshot;
  closedRoadIds: string[];
  selectedNeighborhoodId?: string | null;
  highlightShelterIds?: string[];
  interactive?: boolean;
  compactLegend?: boolean;
  label?: string;
  cameraState?: MapCameraState;
  onCameraMove?: (camera: MapCameraState) => void;
  onSelectNeighborhood?: (neighborhoodId: string | null) => void;
  onToggleRoad?: (roadId: string) => void;
  onToggleGenerator?: (shelterId: string) => void;
  className?: string;
}

const basemap = 'https://basemaps.cartocdn.com/gl/dark-matter-gl-style/style.json';
const fallback: StyleSpecification = {
  version: 8,
  sources: {},
  layers: [{ id: 'night', type: 'background', paint: { 'background-color': '#080F1E' } }],
};

const risk = {
  met: ['#34D399', CheckCircle],
  pressure: ['#FACC15', Gauge],
  warning: ['#FB923C', Warning],
  critical: ['#F43F5E', WarningOctagon],
} as const;

// Keep labels clear of the local shelter access roads and beacons.
const labelPositions: Record<string, [number, number]> = {
  'north-ridge': [-76.148, 43.0815],
  'lakefront-north': [-76.173, 43.074],
  eastwood: [-76.111, 43.070],
  'central-core': [-76.151, 43.0445],
  westside: [-76.178, 43.051],
  'university-hill': [-76.119, 43.042],
  'south-valley': [-76.154, 43.014],
  'brighton-south': [-76.12, 43.011],
};

function arc([x, y]: [number, number], [u, v]: [number, number]) {
  return Array.from({ length: 25 }, (_, i) => {
    const t = i / 24;
    const bend = t * (1 - t) * 0.72;
    return [x + (u - x) * t - bend * (v - y), y + (v - y) * t + bend * (u - x)];
  });
}

function updateData(map: GLMap, props: EmberMapProps) {
  const { snapshot, selectedNeighborhoodId, closedRoadIds, highlightShelterIds } = props;
  const districts = map.getSource<GeoJSONSource>('eg-districts');
  const roads = map.getSource<GeoJSONSource>('eg-roads');
  const flows = map.getSource<GeoJSONSource>('eg-flows');
  if (!districts || !roads || !flows) return;

  districts.setData({
    type: 'FeatureCollection',
    features: SYRACUSE_NEIGHBORHOODS.map(n => {
      const result = snapshot.neighborhoods.find(d => d.id === n.id)!;
      return {
        type: 'Feature',
        properties: {
          id: n.id, color: risk[result.status][0], selected: n.id === selectedNeighborhoodId,
          outage: result.outagePercent / 100,
        },
        geometry: { type: 'Polygon', coordinates: [n.polygon] },
      };
    }),
  });
  roads.setData({
    type: 'FeatureCollection',
    features: SYRACUSE_ROADS.map(r => ({
      type: 'Feature',
      properties: { id: r.id, closed: closedRoadIds.includes(r.id), bridge: !!r.isCriticalBridge },
      geometry: { type: 'LineString', coordinates: r.coordinates },
    })),
  });
  flows.setData({
    type: 'FeatureCollection',
    features: snapshot.flows.map(flow => {
      const from = SYRACUSE_NEIGHBORHOODS.find(n => n.id === flow.neighborhoodId)!;
      const to = snapshot.shelters.find(s => s.id === flow.shelterId)!;
      return {
        type: 'Feature',
        properties: {
          color: to.poweredByGenerator || highlightShelterIds?.includes(to.id) ? '#FF783E' : '#67E8F9',
          width: 1 + Math.sqrt(flow.residents) * 0.52,
        },
        geometry: { type: 'LineString', coordinates: arc(from.center, to.coordinates) },
      };
    }),
  });
}

function installLayers(map: GLMap) {
  for (const id of ['eg-districts', 'eg-roads', 'eg-flows']) {
    map.addSource(id, { type: 'geojson', data: { type: 'FeatureCollection', features: [] } });
  }
  map.addLayer({
    id: 'eg-fill', type: 'fill', source: 'eg-districts',
    paint: {
      'fill-color': ['get', 'color'],
      'fill-opacity': ['case', ['get', 'selected'], 0.49, 0.28],
    },
  });
  map.addLayer({
    id: 'eg-outage', type: 'fill', source: 'eg-districts',
    paint: { 'fill-color': '#080F1E', 'fill-opacity': ['*', ['get', 'outage'], 0.45] },
  });
  map.addLayer({
    id: 'eg-outline', type: 'line', source: 'eg-districts',
    paint: {
      'line-color': ['case', ['get', 'selected'], '#F1F5F9', ['get', 'color']],
      'line-width': ['case', ['get', 'selected'], 3, 1.2],
      'line-opacity': ['case', ['get', 'selected'], 1, 0.72],
    },
  });
  map.addLayer({
    id: 'eg-open', type: 'line', source: 'eg-roads', filter: ['==', 'closed', false],
    paint: {
      'line-color': '#38BDF8', 'line-opacity': ['case', ['get', 'bridge'], 0.95, 0.55],
      'line-width': ['case', ['get', 'bridge'], 3.5, 2],
    },
  });
  for (const glow of [true, false]) {
    map.addLayer({
      id: glow ? 'eg-glow' : 'eg-allocation', type: 'line', source: 'eg-flows',
      layout: { 'line-cap': 'round', 'line-join': 'round' },
      paint: {
        'line-color': ['get', 'color'], 'line-blur': glow ? 5 : 0,
        'line-opacity': glow ? 0.45 : 0.95,
        'line-width': ['+', ['get', 'width'], glow ? 7 : 0],
      },
    });
  }
  map.addLayer({
    id: 'eg-closed', type: 'line', source: 'eg-roads', filter: ['==', 'closed', true],
    paint: { 'line-color': '#F43F5E', 'line-width': 4, 'line-dasharray': [2, 1.3] },
  });
  // Continuous hit area across the gaps between dashes.
  map.addLayer({
    id: 'eg-road-hit', type: 'line', source: 'eg-roads',
    paint: { 'line-width': 13, 'line-opacity': 0 },
  });
}

function Pin({ map, coordinates: [lng, lat], children }: {
  map: GLMap;
  coordinates: [number, number];
  children: ReactNode;
}) {
  const [element] = useState(() => document.createElement('div'));
  useEffect(() => {
    const marker = new maplibregl.Marker({ element, subpixelPositioning: true })
      .setLngLat([lng, lat]).addTo(map);
    // The portal provides the actual button and accessible name.
    element.removeAttribute('role');
    element.removeAttribute('aria-label');
    return () => { marker.remove(); };
  }, [map, element, lng, lat]);
  return createPortal(children, element);
}

function ShelterBeacon({ shelter, highlight, toggle, small }: {
  shelter: ShelterResult;
  highlight: boolean;
  toggle?: EmberMapProps['onToggleGenerator'];
  small: boolean;
}) {
  const { name, status, poweredByGenerator, canAcceptGenerator, utilizationPercent } = shelter;
  const active = status === 'active';
  const offline = status === 'offline';
  const Icon = offline ? XCircle : !active || poweredByGenerator ? Lightning : Buildings;
  const color = offline ? '#F43F5E' : active ? '#38BDF8' : '#A855F7';
  const ring = poweredByGenerator ? '#FF783E' : color;
  const seats = offline ? 'OFFLINE' : active ? shelter.occupied + '/' + shelter.capacity : '+' + shelter.baseCapacity + ' seats';
  const action = toggle && canAcceptGenerator ? (poweredByGenerator ? 'Recall generator' : 'Deploy generator') : '';
  const title = [name, poweredByGenerator ? 'Generator active' : status.replace('-', ' '), seats, action].filter(Boolean).join(' · ');
  return (
    <button className="group relative grid place-items-center rounded-full" title={title} aria-label={title}
      disabled={!action} onClick={event => { event.stopPropagation(); toggle?.(shelter.id); }}>
      <span className={cn('grid place-items-center rounded-full p-[3px] shadow-lg group-enabled:group-hover:ring-2 group-enabled:group-hover:ring-white',
        small ? 'size-6' : 'size-8', highlight && 'ring-2 ring-snow ring-offset-4 ring-offset-ember/70')}
        style={{
          background: active ? `conic-gradient(${ring} ${utilizationPercent}%, #33445D 0)` : color,
          boxShadow: `0 0 16px ${color}80`,
        }}>
        <span className="grid size-full place-items-center rounded-full bg-midnight" style={{ color }}>
          <Icon aria-hidden="true" weight="bold" size={small ? 13 : 17} />
        </span>
      </span>
      <span className={cn('absolute top-full mt-0.5 rounded-full border bg-midnight px-1.5 font-mono text-[10px] leading-4 font-semibold whitespace-nowrap text-snow',
        small && 'hidden group-hover:block group-focus:block')} style={{ borderColor: ring }}>{seats}</span>
    </button>
  );
}

function Legend({ compact, closedRoadIds, onToggleRoad }: {
  compact: boolean;
  closedRoadIds: string[];
  onToggleRoad?: EmberMapProps['onToggleRoad'];
}) {
  const [open, setOpen] = useState(!compact);
  return (
    <div className="ember-panel absolute bottom-7 left-3 z-10 max-h-[70%] overflow-auto rounded-xl text-[11px]">
      <button aria-expanded={open} onClick={() => setOpen(!open)} className="flex w-full items-center gap-2 rounded-xl px-3 py-2 font-semibold focus-visible:ring-inset">
        <MapTrifold aria-hidden="true" size={16} className="text-ice" />Map legend
        <CaretUp aria-hidden="true" size={13} className={cn('ml-auto', open && 'rotate-180')} />
      </button>
      {open && (
        <div className="space-y-2 px-3 pb-3">
          <div className="grid grid-cols-2 gap-x-3 gap-y-1">
            {Object.entries(risk).map(([name, [color, Icon]]) => (
              <span className="flex items-center gap-1.5 capitalize" key={name}>
                <Icon aria-hidden="true" size={14} color={color} />{name}
              </span>
            ))}
          </div>
          <div className="grid gap-1 border-t border-divider pt-2">
            <span className="flex items-center gap-2"><Buildings size={14} aria-hidden="true" className="text-ice" />Active center</span>
            <span className="flex items-center gap-2"><Lightning size={14} aria-hidden="true" className="text-purple-300" />Needs generator</span>
            <span className="flex items-center gap-2"><Lightning size={14} aria-hidden="true" className="text-ember" />Generator active</span>
            <span className="flex items-center gap-2"><XCircle size={14} aria-hidden="true" className="text-rose-300" />Offline</span>
            <span className="flex items-center gap-2"><span className="w-4 border-t-2 border-ice" />Open road</span>
            <span className="flex items-center gap-2"><span className="w-4 border-t-2 border-dashed border-emergency" />Closed road</span>
            <span className="flex items-center gap-2"><span className="h-1 w-4 rounded bg-gradient-to-r from-cyan-300 to-ember" />Resident flow</span>
          </div>
          {onToggleRoad && (
            <details className="border-t border-divider pt-1">
              <summary className="rounded py-1 font-medium text-ice">Manage roads</summary>
              <ul>
                {SYRACUSE_ROADS.map(road => (
                  <li key={road.id}>
                    <button className="flex min-h-8 w-full items-center justify-between gap-2 rounded px-1 text-left hover:bg-white/10"
                      onClick={() => onToggleRoad(road.id)}>
                      {road.name}
                      {closedRoadIds.includes(road.id)
                        ? <span className="text-resolved">Reopen</span>
                        : <span className="text-rose-300">Close</span>}
                    </button>
                  </li>
                ))}
              </ul>
            </details>
          )}
        </div>
      )}
    </div>
  );
}

export function EmberMap(props: EmberMapProps) {
  const {
    snapshot, closedRoadIds, selectedNeighborhoodId, highlightShelterIds, interactive = true,
    compactLegend = false, label, cameraState, onSelectNeighborhood, onToggleGenerator, onToggleRoad,
  } = props;
  const container = useRef<HTMLDivElement>(null);
  const latest = useRef(props);
  const syncing = useRef(false);
  const [map, setMap] = useState<GLMap | null>(null);
  const [small, setSmall] = useState(false);

  useEffect(() => { latest.current = props; });

  useEffect(() => {
    const node = container.current!;
    const initial = latest.current.cameraState;
    const instance = new maplibregl.Map({
      container: node, style: fallback, renderWorldCopies: false,
      ...(initial ?? {
        bounds: [[-76.191, 43.006], [-76.098, 43.081]] as [[number, number], [number, number]],
        fitBoundsOptions: { padding: 35 },
      }),
      attributionControl: { compact: true },
    });
    const tip = new maplibregl.Popup({ closeButton: false, closeOnClick: false, offset: 14, className: 'pointer-events-none' });
    // Render local layers immediately. Switching styles drops sources, so reinstall
    // them from the latest snapshot on every style load, including offline recovery.
    let remote = false;
    let disposed = false;
    const abort = new AbortController();
    function recover() {
      if (!remote || disposed) return;
      remote = false;
      instance.setStyle(fallback, { diff: false });
    }
    instance.on('error', recover);
    instance.on('style.load', () => {
      installLayers(instance);
      updateData(instance, latest.current);
    });
    fetch(basemap, { signal: abort.signal })
      .then(response => {
        if (!response.ok) throw new Error('Basemap unavailable');
        return response.json();
      })
      .then(style => {
        if (disposed || style?.version !== 8 || !Array.isArray(style.layers)) return;
        remote = true;
        instance.setStyle(style, { diff: false });
      })
      .catch(recover);

    const updateScale = () => setSmall(instance.getZoom() < 11.35);
    updateScale();
    instance.on('zoom', updateScale);
    instance.on('move', () => {
      if (syncing.current) return;
      const { lng, lat } = instance.getCenter();
      latest.current.onCameraMove?.({
        center: [lng, lat], zoom: instance.getZoom(),
        bearing: instance.getBearing(), pitch: instance.getPitch(),
      });
    });

    function hit(event: MapMouseEvent) {
      if (!instance.getLayer('eg-road-hit')) return {};
      const features = instance.queryRenderedFeatures(event.point, { layers: ['eg-road-hit', 'eg-fill'] });
      const roadId = features.find(f => f.layer.id === 'eg-road-hit')?.properties.id;
      return {
        road: SYRACUSE_ROADS.find(r => r.id === roadId),
        district: features.find(f => f.layer.id === 'eg-fill')?.properties.id,
      };
    }
    function clearTip() {
      tip.remove();
      instance.getCanvas().style.cursor = '';
    }
    instance.on('mousemove', event => {
      const current = latest.current;
      if (current.interactive === false) return clearTip();
      const { road, district } = hit(event);
      if (road && current.onToggleRoad) {
        const action = current.closedRoadIds.includes(road.id) ? 'reopen' : 'close';
        const message = 'Click to ' + action + ' ' + road.name;
        if (!tip.isOpen() || tip.getElement()?.textContent !== message) tip.setText(message);
        tip.setLngLat(event.lngLat);
        if (!tip.isOpen()) tip.addTo(instance);
        instance.getCanvas().style.cursor = 'pointer';
      } else {
        clearTip();
        if (district && current.onSelectNeighborhood) instance.getCanvas().style.cursor = 'pointer';
      }
    });
    instance.on('mouseout', clearTip);
    instance.on('click', event => {
      const current = latest.current;
      if (current.interactive === false) return;
      const { road, district } = hit(event);
      clearTip();
      if (road && current.onToggleRoad) current.onToggleRoad(road.id);
      else current.onSelectNeighborhood?.(district ?? null);
    });
    setMap(instance);
    return () => {
      disposed = true;
      abort.abort();
      tip.remove();
      instance.remove();
    };
  }, []);

  useEffect(() => {
    if (map) updateData(map, latest.current);
  }, [map, snapshot, closedRoadIds, selectedNeighborhoodId, highlightShelterIds]);

  useEffect(() => {
    if (!map || !cameraState) return;
    const { center, zoom, bearing = 0, pitch = 0 } = cameraState;
    const current = map.getCenter();
    // Ignore echoes from the map that originated the move. Even a redundant
    // jumpTo would cancel an in-progress drag or scroll animation.
    if (Math.abs(current.lng - center[0]) < 1e-7 && Math.abs(current.lat - center[1]) < 1e-7
      && Math.abs(map.getZoom() - zoom) < 1e-7 && Math.abs(map.getBearing() - bearing) < 1e-7
      && Math.abs(map.getPitch() - pitch) < 1e-7) return;
    syncing.current = true;
    try {
      map.jumpTo({ center, zoom, bearing, pitch });
    } finally {
      syncing.current = false;
    }
  }, [map, cameraState]);

  return (
    <section aria-label={label ?? 'Syracuse warming center network'}
      className={cn('relative isolate h-full min-h-72 w-full overflow-hidden bg-midnight', props.className)}>
      <div ref={container} className="absolute! inset-0" />
      {map && snapshot.neighborhoods.map(n => {
        const [color, Icon] = risk[n.status];
        const selected = n.id === selectedNeighborhoodId;
        return (
          <Pin key={n.id} map={map} coordinates={labelPositions[n.id]}>
            <button disabled={!interactive || !onSelectNeighborhood}
              onClick={event => { event.stopPropagation(); onSelectNeighborhood?.(n.id); }}
              aria-label={`${n.name}, ${n.status}, ${n.unmet} unmet requests`} aria-pressed={selected}
              className={cn('group block rounded-md bg-midnight/90 px-1.5 py-0.5 text-center text-[11px] leading-4 font-semibold whitespace-nowrap text-snow shadow-md',
                'enabled:hover:bg-panel enabled:hover:ring-1 enabled:hover:ring-ice', selected && 'ring-1 ring-snow',
                small && 'text-[10px]')}>
              {n.name}
              <span className={cn('flex items-center justify-center gap-1 font-mono text-[10px] font-normal',
                small && !selected && 'hidden group-hover:flex group-focus:flex')}>
                <Icon aria-hidden="true" size={13} color={color} weight="bold" />
                {n.unmet ? n.unmet + ' unmet' : n.status.toUpperCase()}
              </span>
            </button>
          </Pin>
        );
      })}
      {map && SYRACUSE_ROADS.filter(r => r.isCriticalBridge).map(r => {
        const closed = closedRoadIds.includes(r.id);
        const title = interactive && onToggleRoad
          ? 'Click to ' + (closed ? 'reopen ' : 'close ') + r.name
          : r.name + (closed ? ' · Closed' : ' · Open');
        return (
          <Pin key={r.id} map={map} coordinates={r.coordinates[1]}>
            <button title={title} aria-label={title}
              disabled={!interactive || !onToggleRoad}
              className={cn('grid size-6 place-items-center rounded-md border bg-midnight shadow-md enabled:hover:ring-2 enabled:hover:ring-white',
                closed ? 'border-emergency text-rose-300' : 'border-ice text-ice')}
              onClick={event => { event.stopPropagation(); onToggleRoad?.(r.id); }}>
              {closed ? <Barricade aria-hidden="true" size={17} /> : <CheckCircle aria-hidden="true" size={17} />}
            </button>
          </Pin>
        );
      })}
      {map && snapshot.shelters.map(s => (
        <Pin key={s.id} map={map} coordinates={s.coordinates}>
          <ShelterBeacon shelter={s} highlight={!!highlightShelterIds?.includes(s.id)} small={small}
            toggle={interactive ? onToggleGenerator : undefined} />
        </Pin>
      ))}
      {label && <div className="ember-panel absolute top-3 left-3 max-w-[75%] rounded-lg px-3 py-2 text-xs font-semibold">{label}</div>}
      <div className="ember-panel absolute top-3 right-3 grid gap-1 rounded-xl p-1">
        <button className="eg-btn p-2" aria-label="Zoom in" onClick={() => map?.zoomIn()}><Plus size={16} aria-hidden="true" /></button>
        <button className="eg-btn p-2" aria-label="Zoom out" onClick={() => map?.zoomOut()}><Minus size={16} aria-hidden="true" /></button>
      </div>
      <Legend compact={compactLegend} closedRoadIds={closedRoadIds} onToggleRoad={interactive ? onToggleRoad : undefined} />
    </section>
  );
}

export default EmberMap;
