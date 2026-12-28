'use client';

import { useAlerts } from '@/hooks/use-data';
import { EmptyState, ErrorNote, PageHeader, SeverityIndicator, StatStrip } from '@/components/ui';
import { formatDateTime, humanize } from '@/lib/format';

export default function AlertsPage() {
  const query = useAlerts();
  const alerts = query.data ?? [];
  const sent = alerts.filter((alert) => alert.is_dispatched).length;
  return <div className="page-wrap">
    <PageHeader title="Alerts" description="Active air quality warnings and health advisories"/>
    <StatStrip items={[
      { label: 'Active', value: alerts.length },
      { label: 'Sent', value: sent, note: alerts.length > sent ? `${alerts.length - sent} waiting` : undefined },
      { label: 'Alert service', value: query.isError ? 'Unavailable' : query.isLoading ? 'Checking' : 'Connected' },
    ]}/>
    {query.error && <ErrorNote>{query.error.message}</ErrorNote>}
    <section className="panel mt-4">{alerts.length ? <ul className="divide-y divide-line">{alerts.map((alert) => <li key={alert.id} className="grid gap-x-6 gap-y-2 px-5 py-5 md:grid-cols-[112px_minmax(0,1fr)_auto]"><SeverityIndicator severity={alert.severity}/><div><h2 className="text-base font-medium leading-6 text-ink">{alert.title}</h2><p className="mt-1 max-w-2xl text-sm leading-5 text-ink-2">{alert.message}</p></div><p className="text-[13px] leading-5 text-ink-3 md:text-right">{formatDateTime(alert.created_at)}<br className="hidden md:block"/><span className="md:hidden"> · </span>{humanize(alert.channel)}</p></li>)}</ul> : <EmptyState message={query.isLoading ? 'Loading alerts…' : 'No active alerts'}/>}</section>
  </div>;
}
