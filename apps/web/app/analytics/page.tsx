'use client';

import { DataTable, EmptyState, PageHeader, SeverityIndicator, StatStrip, StatusBadge } from '@/components/ui';
import { useAnalytics, useIncidents } from '@/hooks/use-data';
import { useLabels } from '@/lib/labels';

export default function AnalyticsPage() {
  const { t, date } = useLabels();
  const summary = useAnalytics(); const incidents = useIncidents();
  const data = summary.data;
  const rows = (incidents.data ?? []).map((item) => [t(item.title), <SeverityIndicator key={`${item.id}-severity`} severity={item.severity}/>, <StatusBadge key={`${item.id}-status`} status={item.status}/>, date(item.created_at)]);
  return <div className="page-wrap">
    <PageHeader title="Analytics" description="Everything recorded so far, and the incidents behind it"/>
    <StatStrip items={[
      { label: 'Sensor readings', value: data?.observations ?? 0 },
      { label: 'Citizen reports', value: data?.reports ?? 0 },
      { label: 'Incidents', value: data?.incidents ?? 0, note: t('Crew responses: {count}', { count: data?.interventions ?? 0 }) },
      { label: 'Alerts', value: data?.alerts ?? 0 },
    ]}/>
    <section className="mt-8"><h2 className="panel-title mb-3">{t('Incidents')}</h2>{rows.length ? <DataTable columns={['Incident', 'Severity', 'Status', 'Created']} rows={rows}/> : <div className="panel"><EmptyState message={incidents.isLoading ? 'Loading incidents…' : 'No incidents recorded yet'}/></div>}</section>
  </div>;
}
