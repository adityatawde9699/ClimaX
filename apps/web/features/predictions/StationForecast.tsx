'use client';

import { useMemo, useState } from 'react';
import { AqiReading, AqiTick, EmptyState } from '@/components/ui';
import { useObservations, usePredictions, useSensors } from '@/hooks/use-data';
import { aqiBands, latestReadings, samePlace, type Reading } from '@/lib/aqi';
import { useLabels } from '@/lib/labels';
import type { Prediction, Sensor } from '@/types/api';

type Point = { hours: number; aqi: number; low: number; high: number; pm25?: number | null };

const thresholds = [50, 100, 200, 300, 400, 500];
const x = (hours: number) => (hours / 72) * 100;

function seriesFor(sensor: Sensor, reading: Reading | undefined, horizons: (Prediction[] | undefined)[]): Point[] {
  const points: Point[] = reading ? [{ hours: 0, aqi: reading.aqi, low: reading.aqi, high: reading.aqi, pm25: reading.pm25 }] : [];
  for (const predictions of horizons) {
    // Newest first from the API, so the first match is the current forecast.
    const item = predictions?.find((entry) => samePlace(entry, sensor.location));
    if (item) points.push({ hours: item.horizon_hours, aqi: item.predicted_aqi, low: item.confidence_interval_low ?? item.predicted_aqi, high: item.confidence_interval_high ?? item.predicted_aqi, pm25: item.predicted_pm25 });
  }
  return points;
}

/** One station's reading now and its forecast at 6, 24 and 72 hours, over the stations nearby. */
export function StationForecast() {
  const { t } = useLabels();
  const sensorQuery = useSensors();
  const observationQuery = useObservations();
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const readings = useMemo(() => latestReadings(observationQuery.data ?? []), [observationQuery.data]);
  const stations = useMemo(() => [...(sensorQuery.data ?? [])].sort((a, b) => (readings.get(b.id)?.aqi ?? -1) - (readings.get(a.id)?.aqi ?? -1)), [sensorQuery.data, readings]);
  const station = stations.find((item) => item.id === selectedId) ?? stations[0];
  // The API only returns forecasts within 0.1 degrees of the point asked for, so ask at the station.
  const latitude = station?.location.latitude; const longitude = station?.location.longitude;
  const in6 = usePredictions(6, latitude, longitude);
  const in24 = usePredictions(24, latitude, longitude);
  const in72 = usePredictions(72, latitude, longitude);

  if (!station) return <section className="panel"><h2 className="panel-title px-5 pt-5">{t('Station forecast')}</h2><EmptyState message={sensorQuery.isLoading ? t('Loading stations…') : sensorQuery.error?.message || t('No stations are connected yet')}/></section>;

  const horizons = [in6.data, in24.data, in72.data];
  const points = seriesFor(station, readings.get(station.id), horizons);
  const nearby = stations.filter((item) => item.id !== station.id).map((item) => seriesFor(item, readings.get(item.id), horizons)).filter((series) => series.length > 1);
  const highest = Math.max(200, ...points.map((point) => point.high), ...nearby.flat().map((point) => point.aqi));
  const top = thresholds.find((value) => value >= highest) ?? 500;
  const y = (aqi: number) => 100 - (Math.min(aqi, top) / top) * 100;
  const line = (series: Point[]) => series.map((point, index) => `${index ? 'L' : 'M'}${x(point.hours)} ${y(point.aqi)}`).join('');
  const hasRange = points.some((point) => point.high > point.low);
  const range = hasRange ? `${points.map((point, index) => `${index ? 'L' : 'M'}${x(point.hours)} ${y(point.high)}`).join('')}${[...points].reverse().map((point) => `L${x(point.hours)} ${y(point.low)}`).join('')}Z` : '';
  const loading = in6.isLoading || in24.isLoading || in72.isLoading;
  const error = in6.error ?? in24.error ?? in72.error;

  return <section className="panel grid overflow-hidden lg:grid-cols-[minmax(0,1fr)_280px]">
    <div className="min-w-0 p-5">
      <div className="flex flex-wrap items-baseline justify-between gap-x-6 gap-y-1"><h2 className="panel-title">{t('Forecast for')} <span className="font-mono text-[15px]">{station.external_sensor_id}</span></h2><p className="flex items-center gap-4 text-[13px] text-ink-3">{hasRange && <span className="flex items-center gap-2"><i className="h-3 w-3 rounded-[2px] bg-accent/20"/>{t('Likely range')}</span>}{nearby.length > 0 && <span className="flex items-center gap-2"><i className="h-px w-3 bg-ink-3"/>{t('Nearby stations')}</span>}</p></div>

      <div className="relative ml-9 mr-4 mt-8 h-[240px] sm:h-[288px]" role="img" aria-label={`AQI at ${station.external_sensor_id}: ${points.map((point) => `${point.hours ? `in ${point.hours} hours` : 'now'} ${Math.round(point.aqi)}`).join(', ')}`}>
        {aqiBands.map((band, index) => { const from = index ? aqiBands[index - 1].max : 0; const to = Math.min(band.max, 500); if (from >= top) return null; return <i key={band.label} className="absolute -left-1 w-0.5" style={{ background: band.color, top: `${y(Math.min(to, top))}%`, bottom: `calc(${100 - y(from)}% + 1px)` }}/>; })}
        {[0, ...thresholds.filter((value) => value <= top)].map((value) => <div key={value} className="absolute inset-x-0 border-t border-line" style={{ top: `${y(value)}%` }}><span className="absolute -left-9 -top-2 w-6 text-right font-mono text-xs leading-4 tabular-nums text-ink-3">{value}</span></div>)}
        <svg viewBox="0 0 100 100" preserveAspectRatio="none" className="absolute inset-0 h-full w-full overflow-visible" fill="none">
          {range && <path d={range} fill="#7cc0f2" fillOpacity=".14"/>}
          {nearby.map((series, index) => <path key={index} d={line(series)} stroke="#85858b" strokeOpacity=".6" strokeWidth="1" vectorEffect="non-scaling-stroke"/>)}
          <path d={line(points)} stroke="#7cc0f2" strokeWidth="2" strokeLinejoin="round" vectorEffect="non-scaling-stroke"/>
        </svg>
        {points.map((point) => <span key={point.hours} className="absolute" style={{ left: `${x(point.hours)}%`, top: `${y(point.aqi)}%` }}><i className="absolute -left-1 -top-1 h-2 w-2 rounded-full bg-accent ring-2 ring-card"/><span className={`absolute bottom-2 hidden font-mono text-[13px] font-medium leading-5 tabular-nums text-ink sm:block ${point.hours ? '-translate-x-1/2' : 'left-2'}`}>{Math.round(point.aqi)}</span></span>)}
      </div>
      <div className="relative ml-9 mr-4 mt-2 h-4 font-mono text-xs text-ink-3">{[0, 6, 24, 48, 72].map((hours) => <span key={hours} className={`absolute whitespace-nowrap ${hours === 72 ? '-translate-x-3/4' : hours ? '-translate-x-1/2' : '-translate-x-1/4'} ${hours === 6 ? 'hidden sm:block' : ''}`} style={{ left: `${x(hours)}%` }}>{hours ? t('+{hours} h', { hours }) : t('Now')}</span>)}</div>

      {points.length > 1 ? <dl className="mt-6 grid grid-cols-2 gap-x-4 gap-y-4 border-t border-line pt-4 sm:grid-cols-4">{points.map((point) => <div key={point.hours}><dt className="text-[13px] text-ink-3">{point.hours ? t('In {hours} h', { hours: point.hours }) : t('Now')}</dt><dd className="mt-1"><AqiReading aqi={point.aqi}/></dd><dd className="mt-1 text-[13px] tabular-nums text-ink-2">{point.pm25 != null && `PM2.5 ${point.pm25.toFixed(1)} µg/m³`}</dd></div>)}</dl> : <p className="mt-6 border-t border-line pt-4 text-[13px] text-ink-2">{loading ? t('Loading forecast…') : error?.message || t('No forecast has been made for this station yet')}</p>}
    </div>

    <div className="border-t border-line bg-sunken/40 p-3 lg:border-l lg:border-t-0">
      <h3 className="px-3 pb-2 pt-2 text-[13px] text-ink-2">{t('Stations, worst first')}</h3>
      <ul className="max-h-[400px] space-y-0.5 overflow-y-auto p-0.5">{stations.map((item) => { const aqi = readings.get(item.id)?.aqi; const current = item.id === station.id; return <li key={item.id}><button type="button" aria-pressed={current} onClick={() => setSelectedId(item.id)} className={`flex h-10 w-full items-center gap-3 rounded-lg px-3 text-left font-mono text-[13px] transition-colors ${current ? 'bg-raised text-ink' : 'text-ink-2 hover:bg-raised/50 hover:text-ink'}`}><span className="flex-1 truncate">{item.external_sensor_id}</span>{aqi == null ? <span className="font-sans text-ink-3">{t('No reading')}</span> : <><AqiTick aqi={aqi}/><span className="w-8 text-right tabular-nums">{Math.round(aqi)}</span></>}</button></li>; })}</ul>
    </div>
  </section>;
}
