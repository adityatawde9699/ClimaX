'use client';

import { useState } from 'react';
import { AqiReading, EmptyState, PageHeader, Segmented } from '@/components/ui';
import { StationForecast } from '@/features/predictions/StationForecast';
import { siteConfig } from '@/config/site';
import { usePredictions, useSensors } from '@/hooks/use-data';
import { aqiBands, placeName } from '@/lib/aqi';
import { useLabels } from '@/lib/labels';
import type { Prediction, Sensor } from '@/types/api';

const horizons = [{ value: 6, label: '6 hours' }, { value: 24, label: '24 hours' }, { value: 72, label: '72 hours' }] as const;
const percent = (aqi: number) => (Math.min(Math.max(aqi, 0), 500) / 500) * 100;

/** The forecast and, when the provider gives one, its likely range, drawn on the whole 0 to 500 scale. */
function RangeOnScale({ item }: { item: Prediction }) {
  const { confidence_interval_low: low, confidence_interval_high: high } = item;
  return <div className="relative h-4" aria-hidden="true"><div className="absolute inset-x-0 top-1.5 flex h-1 gap-px overflow-hidden rounded-sm opacity-30">{aqiBands.map((band, index) => <i key={band.label} style={{ background: band.color, width: `${percent(Math.min(band.max, 500)) - (index ? percent(aqiBands[index - 1].max) : 0)}%` }}/>)}</div>{low != null && high != null && <i className="absolute top-1.5 h-1 rounded-sm bg-ink-2" style={{ left: `${percent(low)}%`, width: `${percent(high) - percent(low)}%` }}/>}<i className="absolute top-0.5 h-3 w-0.5 -translate-x-1/2 bg-ink" style={{ left: `${percent(item.predicted_aqi)}%` }}/></div>;
}

function PredictionRow({ item, sensors }: { item: Prediction; sensors: Sensor[] }) {
  const { t } = useLabels();
  return <li className="grid grid-cols-2 items-center gap-x-6 gap-y-3 px-5 py-4 md:grid-cols-[minmax(120px,1fr)_160px_minmax(160px,2fr)_88px_112px]">
    <span className="text-sm text-ink">{t(placeName(item, sensors))}</span><AqiReading aqi={item.predicted_aqi}/><div className="col-span-2 md:col-span-1"><RangeOnScale item={item}/></div>
    <span className="font-mono text-[13px] tabular-nums text-ink-2">{item.confidence_interval_low != null && item.confidence_interval_high != null ? `${item.confidence_interval_low.toFixed(0)}–${item.confidence_interval_high.toFixed(0)}` : t('Not given')}</span><span className="text-[13px] tabular-nums text-ink-2 md:text-right">{item.predicted_pm25.toFixed(1)} µg/m³</span>
  </li>;
}

export default function PredictionsPage() {
  const { t } = useLabels();
  const [horizon, setHorizon] = useState(24);
  const query = usePredictions(horizon); const sensors = useSensors().data ?? [];
  const predictions = [...(query.data ?? [])].sort((a, b) => b.predicted_aqi - a.predicted_aqi);
  return <div className="page-wrap">
    <PageHeader title="Forecast" description="Expected AQI over the next 72 hours"/>
    <StationForecast/>
    <section className="panel mt-4"><div className="flex flex-wrap items-center justify-between gap-3 px-5 py-4"><h2 className="panel-title">{t('Central {city}, in {hours} hours', { city: t(siteConfig.city), hours: horizon })}</h2><Segmented label="Forecast horizon" options={horizons} value={horizon} onChange={setHorizon}/></div>
      {predictions.length ? <><div className="hidden gap-x-6 border-t border-line px-5 py-3 text-[13px] text-ink-3 md:grid md:grid-cols-[minmax(120px,1fr)_160px_minmax(160px,2fr)_88px_112px]"><span>{t('Place')}</span><span>{t('Expected AQI')}</span><span>{t('On the 0–500 scale')}</span><span>{t('Range')}</span><span className="text-right">PM2.5</span></div><ul className="divide-y divide-line border-t border-line">{predictions.map((item) => <PredictionRow key={item.id} item={item} sensors={sensors}/>)}</ul></> : <div className="border-t border-line"><EmptyState message={query.isLoading ? 'Loading forecast…' : query.error?.message || 'No forecast for this area and time yet'}/></div>}
    </section>
  </div>;
}
