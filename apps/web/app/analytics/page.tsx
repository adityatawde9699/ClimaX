'use client';

import { DataTable, EmptyState, PageHeader, SeverityIndicator, StatStrip, StatusBadge } from '@/components/ui';
import { useAnalytics, useIncidents } from '@/hooks/use-data';
import { formatDateTime } from '@/lib/format';

export default function AnalyticsPage() {
  const summary = useAnalytics(); const incidents = useIncidents();
  const data = summary.data;
  const rows = (incidents.data ?? []).map((item) => [item.title, <SeverityIndicator key={`${item.id}-severity`} severity={item.severity}/>, <StatusBadge key={`${item.id}-status`} status={item.status}/>, formatDateTime(item.created_at)]);
  return <div className="page-wrap">
    <PageHeader title="Analytics" description="Everything recorded so far, and the incidents behind it"/>
    <StatStrip items={[
      { label: 'Sensor readings', value: data?.observations ?? 0 },
      { label: 'Citizen reports', value: data?.reports ?? 0 },
      { label: 'Incidents', value: data?.incidents ?? 0, note: `${data?.interventions ?? 0} crew responses` },
      { label: 'Alerts', value: data?.alerts ?? 0 },
    ]}/>
    <section className="mt-8"><h2 className="panel-title mb-3">Incidents</h2>{rows.length ? <DataTable columns={['Incident', 'Severity', 'Status', 'Created']} rows={rows}/> : <div className="panel"><EmptyState message={incidents.isLoading ? 'Loading incidents…' : 'No incidents recorded yet'}/></div>}</section>
  </div>;
}
