'use client';

import Link from 'next/link';
import { useState } from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { ArrowUp } from 'lucide-react';
import { MapCanvas } from '@/features/map/MapCanvas';
import { StationForecast } from '@/features/predictions/StationForecast';
import { AqiScale, EmptyState, ErrorNote, PageHeader, SeverityIndicator, StatusBadge } from '@/components/ui';
import { siteConfig } from '@/config/site';
import { useAlerts, useAnalytics, useHotspots, useIncidents, useObservations, useReports, useWeather } from '@/hooks/use-data';
import { apiClient } from '@/lib/api-client';
import { bandFor, guidanceFor, latestReadings, meanAqi } from '@/lib/aqi';
import { humanize, windFrom } from '@/lib/format';
import { reportPlace } from '@/lib/reports';
import { useLabels } from '@/lib/labels';
import type { Alert, CitizenReport, Incident, Weather } from '@/types/api';

const severityRank: Record<string, number> = { CRITICAL: 5, VERY_HIGH: 4, HIGH: 3, MODERATE: 2, LOW: 1 };
const isOpen = (item: Incident) => !['RESOLVED', 'DISMISSED'].includes(item.status);

function Figure({ label, value, note, href }: { label: string; value: string; note: string; href?: string }) {
  const body = <><p className="text-[13px] leading-5 text-ink-2">{label}</p><p className="mt-2 text-[28px] font-medium leading-8 tabular-nums text-ink">{value}</p><p className="mt-1 text-[13px] leading-5 text-ink-3">{note}</p></>;
  return href ? <Link href={href} className="block bg-card px-5 py-4 transition-colors hover:bg-raised">{body}</Link> : <div className="bg-card px-5 py-4">{body}</div>;
}

function Wind({ weather }: { weather?: Weather | null }) {
  const { t } = useLabels();
  const degrees = weather?.wind_direction_deg;
  return <div className="bg-card px-5 py-4"><p className="text-[13px] leading-5 text-ink-2">{t('Wind')}</p><p className="mt-2 flex items-center gap-2 text-[28px] font-medium leading-8 tabular-nums text-ink">{weather?.wind_speed_kmh != null ? Math.round(weather.wind_speed_kmh) : '–'}{degrees != null && <ArrowUp aria-hidden="true" size={18} className="text-accent" style={{ transform: `rotate(${(degrees + 180) % 360}deg)` }}/>}</p><p className="mt-1 text-[13px] leading-5 text-ink-3">{degrees != null ? t('km/h from {direction}', { direction: t(windFrom(degrees)) }) : t('km/h')}</p></div>;
}

function LatestAlert({ alerts, loading }: { alerts: Alert[]; loading: boolean }) {
  const { t, date } = useLabels();
  const alert = [...alerts].sort((a, b) => (severityRank[b.severity] ?? 0) - (severityRank[a.severity] ?? 0) || Date.parse(b.created_at) - Date.parse(a.created_at))[0];
  return <section className="panel flex flex-1 flex-col p-5">
    <div className="flex items-baseline justify-between gap-3"><h2 className="panel-title">{t('Most severe alert')}</h2><Link href="/alerts" className="text-link">{alerts.length > 1 ? t('All {count}', { count: alerts.length }) : t('All alerts')}</Link></div>
    {alert ? <><div className="mt-4"><SeverityIndicator severity={alert.severity}/></div><p className="mt-2 text-base font-medium leading-6 text-ink">{alert.title}</p><p className="mt-1 text-sm leading-5 text-ink-2">{alert.message}</p><p className="mt-auto pt-4 text-[13px] text-ink-3">{t(alert.is_dispatched ? 'Sent' : 'Not sent yet')} · {t(humanize(alert.channel))} · {date(alert.created_at)}</p></> : <p className="mt-4 text-sm text-ink-2">{t(loading ? 'Loading alerts…' : 'No active alerts')}</p>}
  </section>;
}

function HealthGuidance({ aqi, stations }: { aqi: number | null; stations: number }) {
  const { t } = useLabels();
  return <section className="panel p-5"><div className="flex items-baseline justify-between gap-3"><h2 className="panel-title">{t('Health guidance')}</h2><Link href="/health" className="text-link">{t('Advice by group')}</Link></div><p className="mt-3 text-sm leading-5 text-ink-2">{t(guidanceFor(aqi))}</p>{aqi != null && <><div className="mt-4"><AqiScale/></div><p className="mt-2 text-[13px] leading-5 text-ink-3">{t('Mean AQI {aqi}, {band}. Stations: {count}', { aqi, band: t(bandFor(aqi).label), count: stations })}</p></>}</section>;
}

function RecentReports({ items, loading }: { items: CitizenReport[]; loading: boolean }) {
  const { t, date } = useLabels();
  const visible = items.slice(0, 5);
  return <section className="panel">
    <div className="flex h-[72px] items-center justify-between gap-3 px-5"><h2 className="panel-title">{t('Citizen reports')}</h2><Link href="/reports" className="text-link">{t('All reports')}</Link></div>
    {visible.length ? <ul className="divide-y divide-line border-t border-line">{visible.map((item) => <li key={item.id} className="px-5 py-4"><p className="line-clamp-2 text-sm leading-5 text-ink">{item.description}</p><p className="mt-1 text-[13px] leading-5 text-ink-3">{reportPlace(item)} · {date(item.created_at)}</p><div className="mt-2"><StatusBadge status={item.status}/></div></li>)}</ul> : <div className="border-t border-line"><EmptyState message={t(loading ? 'Loading reports…' : 'No reports yet')}/></div>}
  </section>;
}

function IncidentQueue({ items, loading }: { items: Incident[]; loading: boolean }) {
  const { t, date } = useLabels();
  const client = useQueryClient();
  const [sort, setSort] = useState<'severity' | 'status' | 'assignee' | 'created_at'>('severity');
  const [interventionType, setInterventionType] = useState('FIELD_INSPECTION');
  const sorted = items.filter(isOpen).sort((left, right) => sort === 'severity' ? (severityRank[right.severity] ?? 0) - (severityRank[left.severity] ?? 0) : sort === 'created_at' ? Date.parse(right.updated_at) - Date.parse(left.updated_at) : sort === 'assignee' ? (left.assigned_officer_id ?? 'Unassigned').localeCompare(right.assigned_officer_id ?? 'Unassigned') : left.status.localeCompare(right.status));
  const dispatch = useMutation({ mutationFn: async (incident: Incident) => apiClient.request(`/incidents/${incident.id}/dispatch`, { method: 'POST', body: JSON.stringify({ intervention_type: interventionType, executing_agency: 'Municipal response team', action_summary: `Dispatched from command center for ${incident.title}` }) }), onSuccess: async () => { await client.invalidateQueries({ queryKey: ['incidents'] }); await client.invalidateQueries({ queryKey: ['incident'] }); await client.invalidateQueries({ queryKey: ['interventions'] }); } });
  return <section className="panel min-w-0">
    <div className="flex min-h-[72px] flex-wrap items-center gap-x-4 gap-y-3 px-5 py-4">
      <h2 className="panel-title mr-auto">{t('Open incidents')}</h2>
      <label className="flex items-center gap-2 text-[13px] text-ink-3">{t('Sort by')}<select value={sort} onChange={(event) => setSort(event.target.value as typeof sort)} className="select"><option value="severity">{t('Severity')}</option><option value="status">{t('Status')}</option><option value="assignee">{t('Assignee')}</option><option value="created_at">{t('Last updated')}</option></select></label>
      <label className="flex items-center gap-2 text-[13px] text-ink-3">{t('Send')}<select value={interventionType} onChange={(event) => setInterventionType(event.target.value)} className="select"><option value="FIELD_INSPECTION">{t('Field inspection')}</option><option value="EMISSIONS_CONTROL">{t('Emissions control')}</option><option value="ROAD_WATERING">{t('Road watering')}</option><option value="PUBLIC_ADVISORY">{t('Public advisory')}</option></select></label>
    </div>
    {sorted.length ? <ul className="divide-y divide-line border-t border-line">{sorted.map((item) => <li key={item.id} className="grid grid-cols-[1fr_auto] items-center gap-x-4 gap-y-2 px-5 py-4 md:grid-cols-[minmax(0,1fr)_96px_120px_88px]">
      <div className="col-span-2 min-w-0 md:col-span-1"><Link href={`/incidents/${item.id}`} className="text-sm font-medium leading-5 text-ink underline-offset-4 hover:underline">{t(item.title)}</Link><p className="mt-1 truncate text-[13px] leading-5 text-ink-3">{item.assigned_officer_id ?? t('Unassigned')} · {t('Updated {time}', { time: date(item.updated_at) })}</p></div>
      <div className="flex gap-4 md:contents"><SeverityIndicator severity={item.severity}/><StatusBadge status={item.status}/></div>
      <div className="text-right">{['OPEN', 'INVESTIGATING'].includes(item.status) ? <button type="button" disabled={dispatch.isPending} onClick={() => dispatch.mutate(item)} className="secondary-button">{t('Dispatch')}</button> : <Link href={`/incidents/${item.id}`} className="text-link">{t('Details')}</Link>}</div>
    </li>)}</ul> : <div className="border-t border-line"><EmptyState message={t(loading ? 'Loading incidents…' : 'No open incidents need a crew')}/></div>}
    {dispatch.error && <div className="px-5 pb-5"><ErrorNote>{dispatch.error.message}</ErrorNote></div>}
  </section>;
}

function ResolvedIncidents({ items }: { items: Incident[] }) {
  const { t, date } = useLabels();
  const resolved = items.filter((item) => item.status === 'RESOLVED').sort((a, b) => Date.parse(b.resolved_at ?? b.updated_at) - Date.parse(a.resolved_at ?? a.updated_at)).slice(0, 5);
  if (!resolved.length) return null;
  return <section className="panel">
    <h2 className="panel-title px-5 py-4">{t('Recently resolved')}</h2>
    <ul className="divide-y divide-line border-t border-line">{resolved.map((item) => <li key={item.id} className="flex items-center justify-between gap-4 px-5 py-4"><div className="min-w-0"><Link href={`/incidents/${item.id}`} className="text-sm font-medium leading-5 text-ink underline-offset-4 hover:underline">{t(item.title)}</Link><p className="mt-1 text-[13px] leading-5 text-ink-3">{t('Resolved {time}', { time: date(item.resolved_at ?? item.updated_at) })}</p></div><StatusBadge status={item.status}/></li>)}</ul>
  </section>;
}

export default function DashboardPage() {
  const { t, date } = useLabels();
  const analytics = useAnalytics();
  const observations = useObservations();
  const incidents = useIncidents();
  const alerts = useAlerts();
  const reportQuery = useReports();
  const hotspots = useHotspots();
  const weather = useWeather();
  const readings = latestReadings(observations.data ?? []);
  const aqi = meanAqi(readings);
  const latest = [...readings.values()].map((item) => item.timestamp).sort((a, b) => Date.parse(b) - Date.parse(a))[0];
  const open = (incidents.data ?? []).filter(isOpen);
  const highRisk = open.filter((item) => ['HIGH', 'VERY_HIGH', 'CRITICAL'].includes(item.severity)).length;
  const reports = analytics.data?.reports ?? reportQuery.data?.length ?? 0;
  const sources = [['readings', observations], ['incidents', incidents], ['alerts', alerts], ['reports', reportQuery], ['hotspots', hotspots], ['weather', weather], ['totals', analytics]] as const;
  const failed = sources.filter(([, query]) => query.isError).map(([name]) => name);
  return <div className="page-wrap">
    <PageHeader title={t('{city} air quality', { city: t(siteConfig.city) })} description={latest ? t('Last reading {time}', { time: date(latest) }) : t(observations.isLoading ? 'Loading readings…' : 'Waiting for the first reading')}/>

    <div className="panel grid grid-cols-2 gap-px overflow-hidden bg-line lg:grid-cols-[1.6fr_1fr_1fr_1fr_1fr]">
      <div className="col-span-2 flex items-center gap-4 bg-card px-5 py-4 lg:col-span-1"><p className="text-[56px] font-medium leading-none tabular-nums tracking-[-.02em] text-ink">{aqi ?? '–'}</p><div><p className="text-[13px] leading-5 text-ink-2">{t('Overall AQI')}</p>{aqi != null && <p className="flex items-center gap-2 text-base font-medium leading-6 text-ink"><i className="h-2.5 w-2.5 rounded-[2px]" style={{ background: bandFor(aqi).color }}/>{t(bandFor(aqi).label)}</p>}</div></div>
      <Figure label={t('Active hotspots')} value={String(hotspots.data?.length ?? 0)} note={t('By risk score')} href="/hotspots"/>
      <Figure label={t('High-risk incidents')} value={String(highRisk)} note={t('Of {count} open', { count: open.length })}/>
      <Wind weather={weather.data}/>
      <Figure label={t('Citizen reports')} value={String(reports)} note={t('All time')} href="/reports"/>
    </div>

    <div className="mt-4 grid gap-4 xl:grid-cols-[minmax(0,1fr)_340px]">
      <MapCanvas compact/>
      <div className="flex flex-col gap-4 md:flex-row xl:flex-col"><LatestAlert alerts={alerts.data ?? []} loading={alerts.isLoading}/><HealthGuidance aqi={aqi} stations={readings.size}/></div>
    </div>

    <div className="mt-4"><StationForecast/></div>

    <div className="mt-4 grid items-start gap-4 xl:grid-cols-[minmax(0,1fr)_340px]">
      <div className="grid min-w-0 gap-4"><IncidentQueue items={incidents.data ?? []} loading={incidents.isLoading}/><ResolvedIncidents items={incidents.data ?? []}/></div>
      <RecentReports items={reportQuery.data ?? []} loading={reportQuery.isLoading}/>
    </div>

    <footer className="mt-6 flex flex-col gap-2 text-[13px] leading-5 text-ink-3 sm:flex-row sm:justify-between"><p>{t('Sources: air quality stations, Open-Meteo weather and forecasts, citizen reports')}</p><p className={failed.length ? 'text-danger' : ''}>{failed.length ? t('Not loading: {names}', { names: failed.map((name) => t(name)).join(', ') }) : t('All feeds responding')}</p></footer>
  </div>;
}
