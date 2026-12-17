'use client';

import { useId, useState } from 'react';
import {
  Area, CartesianGrid, ComposedChart, Line, ReferenceLine, ResponsiveContainer,
  Tooltip, XAxis, YAxis,
} from 'recharts';
import { Thermometer } from '@phosphor-icons/react';
import { useEmberGrid } from '@/context/EmberGridContext';
import { formatHourLabel, formatTempC } from '@/lib/utils';

const series = [
  ['totalDemand', 'Shelter demand', '#FF783E'],
  ['totalAccommodated', 'Accommodated', '#34D399'],
  ['totalUnmet', 'Unmet demand', '#F43F5E'],
  ['totalCapacity', 'Active capacity', '#38BDF8'],
] as const;

const tick = { fill: '#ACBDD3', fontSize: 11 };
const degrees = (value: number) => value + '°';

export function DemandForecastChart() {
  const { timeline, state } = useEmberGrid();
  const [temperature, setTemperature] = useState(false);
  const gradient = useId().replace(/:/g, '');
  const current = timeline[state.selectedHour];

  return (
    <section className="ember-panel space-y-3 p-4" aria-label="24-hour forecast">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="eg-heading">Shelter forecast <span className="eg-chip font-mono text-ice">{formatHourLabel(current.hour)}</span></h2>
        <button className="eg-btn font-medium aria-pressed:border-ice/50 aria-pressed:bg-ice/10" aria-pressed={temperature}
          onClick={() => setTemperature(!temperature)}>
          <Thermometer size={16} aria-hidden="true" />Avg. indoor
          <span className="font-mono">{formatTempC(current.avgIndoorTempC)}</span>
        </button>
      </div>
      <ul className="flex flex-wrap gap-x-4 gap-y-1 text-xs text-slate-200">
        {series.map(([key, name, color]) => (
          <li className="flex items-center gap-1.5" key={key}>
            <span className="w-4 border-t-2" style={{ borderColor: color, borderStyle: key === 'totalCapacity' ? 'dashed' : 'solid' }} />
            {name} <span className="font-mono">{current[key]}</span>
          </li>
        ))}
      </ul>
      <div className="h-48 min-w-0 font-mono tabular-nums">
        <ResponsiveContainer width="100%" height="100%">
          <ComposedChart data={timeline} accessibilityLayer margin={{ top: 8, right: 12, bottom: 0, left: 0 }}>
            <defs>
              <linearGradient id={gradient} x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stopColor="#F43F5E" stopOpacity={0.48} />
                <stop offset="100%" stopColor="#F43F5E" stopOpacity={0.04} />
              </linearGradient>
            </defs>
            <CartesianGrid vertical={false} stroke="#33445D" strokeDasharray="3 5" />
            <XAxis dataKey="hour" type="number" domain={[0, 24]} ticks={[0, 3, 6, 9, 12, 15, 18, 21, 24]}
              tickFormatter={formatHourLabel} tick={tick} tickLine={false} axisLine={false} />
            <YAxis width={38} tick={tick} allowDecimals={false} tickLine={false} axisLine={false} />
            {temperature && <YAxis yAxisId="temp" orientation="right" width={38} tick={tick}
              tickFormatter={degrees} domain={['auto', 'auto']} tickLine={false} axisLine={false} />}
            <Tooltip isAnimationActive={false} cursor={{ stroke: '#ACBDD3' }} content={({ active, label }) => {
              const point = timeline[Number(label)];
              if (!active || !point) return null;
              return (
                <div className="rounded-xl border border-divider bg-panel p-3 font-mono text-xs leading-5 shadow-xl">
                  <strong>{point.label}</strong>
                  {series.map(([key, name, color]) => (
                    <div key={key} className="flex items-center gap-2">
                      <span className="size-2 rounded-full" style={{ backgroundColor: color }} />
                      {name}<span className="ml-auto">{point[key]}</span>
                    </div>
                  ))}
                  <div className="mt-1 border-t border-divider pt-1">Avg. indoor {formatTempC(point.avgIndoorTempC)}</div>
                </div>
              );
            }} />
            <Area dataKey="totalUnmet" type="linear" stroke="#F43F5E" strokeWidth={2}
              fill={`url(#${gradient})`} isAnimationActive={false} />
            <Line dataKey="totalDemand" stroke="#FF783E" strokeWidth={3} dot={false} isAnimationActive={false} />
            <Line dataKey="totalAccommodated" stroke="#34D399" strokeWidth={2} dot={false} isAnimationActive={false} />
            <Line dataKey="totalCapacity" type="stepAfter" stroke="#38BDF8" strokeWidth={2} strokeDasharray="7 5" dot={false} isAnimationActive={false} />
            {temperature && <Line dataKey="avgIndoorTempC" yAxisId="temp" stroke="#F1F5F9" strokeDasharray="2 4"
              strokeWidth={2} dot={false} isAnimationActive={false} />}
            <ReferenceLine x={state.selectedHour} stroke="#F1F5F9" strokeWidth={1.5} isFront />
          </ComposedChart>
        </ResponsiveContainer>
      </div>
      <table className="sr-only">
        <caption>Hourly shelter forecast</caption>
        <thead><tr><th>Hour</th>{series.map(([key, name]) => <th key={key}>{name}</th>)}<th>Average indoor temperature</th></tr></thead>
        <tbody>{timeline.map(point => (
          <tr key={point.hour}><th>{point.label}</th>{series.map(([key]) => <td key={key}>{point[key]}</td>)}
            <td>{formatTempC(point.avgIndoorTempC)}</td></tr>
        ))}</tbody>
      </table>
    </section>
  );
}

export default DemandForecastChart;
