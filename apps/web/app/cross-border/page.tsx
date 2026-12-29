'use client';

import { MapCanvas } from '@/features/map/MapCanvas';
import { PageHeader, StatStrip } from '@/components/ui';
import { useAlerts, useHotspots, useWeather } from '@/hooks/use-data';
import { windFrom } from '@/lib/format';
import { useLabels } from '@/lib/labels';

export default function CrossBorderPage() {
  const { t } = useLabels();
  const hotspots = useHotspots(); const alerts = useAlerts(); const weather = useWeather();
  const speed = weather.data?.wind_speed_kmh; const direction = weather.data?.wind_direction_deg;
  return <div className="page-wrap">
    <PageHeader title="Cross-border view" description="Hotspots and wind that can carry pollution between regions"/>
    <StatStrip items={[
      { label: 'Active hotspots', value: hotspots.data?.length ?? 0 },
      { label: 'Active alerts', value: alerts.data?.length ?? 0 },
      { label: 'City wind', value: speed != null ? Math.round(speed) : '–', note: direction != null ? t('km/h from {direction}', { direction: t(windFrom(direction)) }) : 'km/h' },
    ]}/>
    <div className="mt-4 grid items-start gap-4 xl:grid-cols-[minmax(0,1fr)_340px]"><MapCanvas/><section className="panel p-5"><h2 className="panel-title">{t('Partner regions')}</h2><p className="mt-2 text-sm leading-5 text-ink-2">{t('No partner regions are connected. They appear here once a federation registry is configured.')}</p></section></div>
  </div>;
}
