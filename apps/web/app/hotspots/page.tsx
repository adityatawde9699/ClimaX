'use client';

import { MapCanvas } from '@/features/map/MapCanvas';
import { useHotspots, useSensors } from '@/hooks/use-data';
import { EmptyState, ErrorNote, PageHeader, SeverityIndicator } from '@/components/ui';
import { formatCoordinates, placeName, riskOutOf100, samePlace } from '@/lib/aqi';
import { useLabels } from '@/lib/labels';

export default function HotspotsPage() {
  const { t, counted } = useLabels();
  const query = useHotspots(); const sensors = useSensors().data ?? [];
  const hotspots = query.data ?? [];
  return <div className="page-wrap">
    <PageHeader title="Hotspots" description="Places ranked by current risk score, out of 100"/>
    <div className="grid items-start gap-4 xl:grid-cols-[minmax(0,1fr)_380px]">
      <MapCanvas/>
      <section className="panel"><div className="flex items-center justify-between px-5 py-4"><h2 className="panel-title">{t('Highest risk first')}</h2><span className="font-mono text-[13px] tabular-nums text-ink-3">{hotspots.length}</span></div>
        {hotspots.length ? <ol className="divide-y divide-line border-t border-line">{hotspots.map((item) => <li key={item.id} className="flex items-start justify-between gap-4 px-5 py-4"><div className="min-w-0"><p className="text-sm font-medium leading-5 text-ink">{t(placeName(item.location, sensors))}</p>{sensors.some((sensor) => samePlace(sensor.location, item.location)) && <p className="font-mono text-xs leading-5 text-ink-3">{formatCoordinates(item.location)}</p>}<p className="mt-1 text-[13px] leading-5 text-ink-2">{t('Mostly {pollutant}', { pollutant: item.dominant_pollutant })}, {counted(item.sensitive_receptors_count, 'sensitive site')} {t('nearby')}</p></div><div className="shrink-0 text-right"><strong className="block text-[28px] font-medium leading-8 tabular-nums text-ink">{riskOutOf100(item.risk_score)}</strong><span className="mt-1 block"><SeverityIndicator severity={item.severity}/></span></div></li>)}</ol> : <div className="border-t border-line"><EmptyState message={query.isLoading ? 'Loading hotspots…' : 'No hotspots right now'}/></div>}
      </section>
    </div>
    {query.error && <ErrorNote>{query.error.message}</ErrorNote>}
  </div>;
}
