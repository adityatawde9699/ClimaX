'use client';

import Link from 'next/link';
import { AqiReading, EmptyState, ErrorNote, PageHeader, StatStrip } from '@/components/ui';
import { MapCanvas } from '@/features/map/MapCanvas';
import { useObservations, useSensors } from '@/hooks/use-data';
import { formatCoordinates, latestReadings, stationName } from '@/lib/aqi';
import { humanize } from '@/lib/format';
import { useLabels } from '@/lib/labels';

export default function StationsPage() {
  const { t, date } = useLabels();
  const query = useSensors(); const observations = useObservations();
  const readings = latestReadings(observations.data ?? []);
  const stations = [...(query.data ?? [])].sort((a, b) => stationName(a).localeCompare(stationName(b)));
  return <div className="page-wrap">
    <PageHeader title="Stations" description="Where the air is measured, and what each station reads now"/>
    <StatStrip items={[
      { label: 'Stations', value: stations.length },
      { label: 'Reporting', value: stations.filter((item) => readings.has(item.id)).length },
      { label: 'Calibrated', value: stations.filter((item) => item.is_calibrated).length },
    ]}/>
    <div className="mt-4"><MapCanvas compact/></div>
    <section className="panel mt-4"><h2 className="panel-title px-5 py-4">{t('All stations')}</h2>
      {stations.length ? <ul className="divide-y divide-line border-t border-line">{stations.map((item) => { const reading = readings.get(item.id); return <li key={item.id} className="grid grid-cols-1 items-center gap-x-6 gap-y-2 px-5 py-4 md:grid-cols-[minmax(0,1.4fr)_180px_minmax(0,1fr)_auto]">
        <div className="min-w-0"><p className="text-sm font-medium leading-5 text-ink">{t(stationName(item))}</p><p className="mt-0.5 truncate font-mono text-xs leading-5 text-ink-3">{item.external_sensor_id} · {formatCoordinates(item.location)}</p></div>
        {reading ? <AqiReading aqi={reading.aqi}/> : <span className="text-[13px] text-ink-3">{t('No reading')}</span>}
        <p className="text-[13px] leading-5 text-ink-2">{reading ? `PM2.5 ${reading.pm25?.toFixed(0) ?? '–'} µg/m³, ${date(reading.timestamp)}` : t(humanize(item.sensor_type))}</p>
        <Link href={`/map?q=${encodeURIComponent(item.external_sensor_id)}`} className="text-link w-fit">{t('Show on map')}</Link>
      </li>; })}</ul> : <div className="border-t border-line"><EmptyState message={query.isLoading ? 'Loading stations…' : 'No stations are connected yet'}/></div>}
    </section>
    {query.error && <ErrorNote>{query.error.message}</ErrorNote>}
  </div>;
}
