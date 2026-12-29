'use client';

import Link from 'next/link';
import { useParams } from 'next/navigation';
import { ArrowLeft, Check } from 'lucide-react';
import { useState } from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { SendCrew } from '@/features/incidents/SendCrew';
import { LocationMap } from '@/features/map/LocationMap';
import { DoneNote, ErrorNote, LoadingSkeleton, SeverityIndicator, StatusBadge } from '@/components/ui';
import { useCurrentUser, useIncident, useInterventionEffect, useInterventions, useOfficerNames, useReports } from '@/hooks/use-data';
import { apiClient } from '@/lib/api-client';
import { formatCoordinates, riskOutOf100 } from '@/lib/aqi';
import { reportPlace } from '@/lib/reports';
import { humanize } from '@/lib/format';
import { useLabels } from '@/lib/labels';
import type { CitizenReport, Incident, Intervention } from '@/types/api';

/** Average PM2.5 near the incident before and after one crew's visit. */
function AirBeforeAndAfter({ intervention }: { intervention: Intervention }) {
  const { t } = useLabels();
  const query = useInterventionEffect(intervention.id); const effect = query.data;
  const change = effect?.delta_pm25_percent;
  const figures = effect && change != null ? [
    { label: 'Before the crew', value: effect.pre_intervention_pm25?.toFixed(0), note: t('Readings: {count}', { count: effect.pre_reading_count }) },
    { label: 'After the crew', value: effect.post_intervention_pm25?.toFixed(0), note: t('Readings: {count}', { count: effect.post_reading_count }) },
    { label: 'Change', value: `${change > 0 ? '+' : ''}${change.toFixed(0)}%`, note: `${change > 0 ? '+' : ''}${effect.delta_pm25?.toFixed(0)} µg/m³` },
  ] : null;
  return <section className="panel overflow-hidden">
    <div className="flex flex-wrap items-baseline justify-between gap-x-4 px-5 py-4"><h2 className="panel-title">{t('Air before and after')}</h2><p className="text-[13px] text-ink-3">{t('Average PM2.5, µg/m³')}</p></div>
    {figures ? <><dl className="grid grid-cols-3 gap-px border-t border-line bg-line">{figures.map(({ label, value, note }) => <div key={label} className="bg-card px-5 py-4"><dt className="text-[13px] leading-5 text-ink-2">{t(label)}</dt><dd className="mt-2 text-[28px] font-medium leading-8 tabular-nums text-ink">{value}</dd><dd className="mt-1 text-[13px] leading-5 text-ink-3">{note}</dd></div>)}</dl><p className="border-t border-line px-5 py-3 text-[13px] leading-5 text-ink-3">{t('Stations within 2 km. Before is the 6 hours up to dispatch, after is 6 to 24 hours later. Weather also affects these readings.')}</p></> : <p className="border-t border-line px-5 py-6 text-sm text-ink-2">{t(query.error?.message ?? (query.isLoading ? 'Loading measurement…' : 'Not enough station readings nearby to compare'))}</p>}
  </section>;
}

function SourceReport({ report }: { report: CitizenReport }) {
  const { t, date } = useLabels();
  return <section className="panel p-5"><h2 className="panel-title">{t('Citizen report')}</h2><p className="mt-3 text-sm leading-5 text-ink">{report.description}</p><p className="mt-2 text-[13px] leading-5 text-ink-3">{[t(humanize(report.category)), report.emission_level && t('Emission: {level}', { level: t(humanize(report.emission_level)) }), reportPlace(report), date(report.created_at), report.media_urls.length ? t('With photo or video') : null].filter(Boolean).join(' · ')}</p></section>;
}

export default function IncidentPage() {
  const { t, date } = useLabels();
  const { id } = useParams<{ id: string }>();
  const [done, setDone] = useState<string | null>(null);
  // Only officers can change a case. Everyone else follows it.
  const officer = ['AUTHORITY', 'ADMIN'].includes(useCurrentUser().data?.role ?? '');
  const officerNames = useOfficerNames(officer);
  const steps = ['OPEN', 'INVESTIGATING', 'DISPATCHED', 'MITIGATED', 'RESOLVED'];
  const query = useIncident(id); const client = useQueryClient(); const item = query.data; const currentIndex = item ? steps.indexOf(item.status) : 0;
  const interventionQuery = useInterventions();
  const interventions = (interventionQuery.data ?? []).filter((entry) => entry.incident_id === id);
  const reports = (useReports().data ?? []).filter((entry) => entry.incident_id === id);
  const transition = useMutation({ mutationFn: async (status: string) => (await apiClient.request<Incident>(`/incidents/${id}/status`, { method: 'PATCH', body: JSON.stringify({ status }) })).data, onMutate: () => setDone(null), onSuccess: async (_, status) => { setDone(t('Case marked: {status}', { status: t(humanize(status)) })); await client.invalidateQueries({ queryKey: ['incident', id] }); await client.invalidateQueries({ queryKey: ['incidents'] }); } });
  const updateIntervention = useMutation({ mutationFn: async ({ intervention, status }: { intervention: Intervention; status: 'EXECUTED' | 'COMPLETED' }) => apiClient.request(`/interventions/${intervention.id}/status`, { method: 'PATCH', body: JSON.stringify({ status }) }), onMutate: () => setDone(null), onSuccess: (_, { status }) => { setDone(t('Crew marked: {status}', { status: t(humanize(status)) })); return client.invalidateQueries({ queryKey: ['interventions'] }); } });
  if (query.isLoading) return <div className="page-wrap"><LoadingSkeleton className="h-64"/></div>;
  if (!item) return <div className="page-wrap"><p className="text-sm text-ink-2">{t(query.error?.message || 'This incident could not be loaded')}</p><Link className="text-link mt-4 inline-block" href="/dashboard">{t('Back to overview')}</Link></div>;
  // A dismissed incident sits outside the lifecycle, so it has no next step.
  const next = currentIndex >= 0 ? steps[currentIndex + 1] : undefined;
  const stageNote = (index: number) => index === 0 ? t('Opened {time}', { time: date(item.created_at) }) : index === currentIndex ? t('Updated {time}', { time: date(item.updated_at) }) : null;
  return <div className="page-wrap">
    <Link className="mb-4 inline-flex items-center gap-2 text-[13px] text-ink-2 transition-colors hover:text-ink" href="/dashboard"><ArrowLeft size={16}/>{t('Overview')}</Link>
    <header className="page-header"><div><h1 className="page-title">{t(item.title)}</h1><div className="mt-3 flex flex-wrap items-center gap-x-5 gap-y-2"><SeverityIndicator severity={item.severity}/><StatusBadge status={item.status}/><span className="text-[13px] text-ink-2">{t(humanize(item.category))}</span></div></div>{officer && next && <div className="flex flex-wrap items-center gap-2">{next !== 'DISPATCHED' && <button type="button" disabled={transition.isPending} onClick={() => transition.mutate(next)} className="primary-button">{t(`Mark as ${humanize(next).toLowerCase()}`)}</button>}{['OPEN', 'INVESTIGATING'].includes(item.status) && <SendCrew incident={item} onSent={setDone} prominent={next === 'DISPATCHED'}/>}</div>}</header>
    {done && <div className="mb-4"><DoneNote>{done}</DoneNote></div>}
    {transition.error && <div className="mb-4"><ErrorNote>{transition.error.message}</ErrorNote></div>}

    <section className="panel p-5"><h2 className="panel-title">{t('Progress')}</h2><ol className="mt-5 grid gap-4 md:grid-cols-5 md:gap-2">{steps.map((step, index) => { const reached = index <= currentIndex; const current = index === currentIndex; return <li key={step} aria-current={current ? 'step' : undefined} className="flex gap-3 md:block"><i aria-hidden="true" className={`block w-1 shrink-0 rounded-sm md:h-1 md:w-full ${current ? 'bg-accent' : reached ? 'bg-ink-2' : 'bg-line-strong'}`}/><div className="md:mt-3"><p className={`flex items-center gap-2 text-sm leading-5 ${current ? 'font-medium text-ink' : reached ? 'text-ink-2' : 'text-ink-3'}`}>{t(humanize(step))}{reached && !current && <Check size={14}/>}</p><p className="min-h-5 text-[13px] leading-5 text-ink-3">{stageNote(index)}</p></div></li>; })}</ol></section>

    <div className="mt-4 grid items-start gap-4 lg:grid-cols-[minmax(0,1fr)_340px]">
      <div className="grid min-w-0 gap-4">
      {item.status === 'RESOLVED' && interventions.filter((entry) => entry.completed_at).map((entry) => <AirBeforeAndAfter key={entry.id} intervention={entry}/>)}
      <section className="panel"><h2 className="panel-title px-5 py-4">{t('Crew response')}</h2>{interventions.length ? <ul className="divide-y divide-line border-t border-line">{interventions.map((intervention) => { const status = intervention.completed_at ? 'COMPLETED' : intervention.executed_at ? 'EXECUTED' : 'DISPATCHED'; return <li key={intervention.id} className="flex flex-col gap-4 px-5 py-4 sm:flex-row sm:items-center sm:justify-between"><div><p className="text-sm font-medium leading-5 text-ink">{t(humanize(intervention.intervention_type))}</p><p className="mt-1 max-w-xl text-sm leading-5 text-ink-2">{intervention.action_summary}</p><p className="mt-1 text-[13px] leading-5 text-ink-3">{t(intervention.executing_agency)} · {t('Sent {time}', { time: date(intervention.dispatched_at) })}</p></div><div className="flex shrink-0 items-center gap-4"><StatusBadge status={status}/>{officer && status === 'DISPATCHED' && <button type="button" disabled={updateIntervention.isPending} onClick={() => updateIntervention.mutate({ intervention, status: 'EXECUTED' })} className="secondary-button">{t('Mark executed')}</button>}{officer && status === 'EXECUTED' && <button type="button" disabled={updateIntervention.isPending} onClick={() => updateIntervention.mutate({ intervention, status: 'COMPLETED' })} className="secondary-button">{t('Mark completed')}</button>}</div></li>; })}</ul> : <p className="border-t border-line px-5 py-6 text-sm text-ink-2">{t('No crew has been sent yet')}</p>}{updateIntervention.error && <div className="px-5 pb-5"><ErrorNote>{updateIntervention.error.message}</ErrorNote></div>}</section>
      </div>
      <div className="grid gap-4">{reports.map((report) => <SourceReport key={report.id} report={report}/>)}<section className="panel overflow-hidden"><LocationMap location={item.location}/><div className="border-t border-line p-5"><h2 className="panel-title">{t('Details')}</h2><dl className="mt-4 space-y-3 text-sm leading-5">{[['Risk score', item.risk_score == null ? t('Not scored yet') : t('{score} of 100', { score: riskOutOf100(item.risk_score) })], ['Location', reports[0] ? reportPlace(reports[0]) : formatCoordinates(item.location)], ['Assigned to', item.assigned_officer_id ? officerNames.get(item.assigned_officer_id) ?? t('City officer') : t('Unassigned')], ['Incident ID', item.id]].map(([term, detail]) => <div key={term} className="flex justify-between gap-4"><dt className="shrink-0 text-ink-3">{t(String(term))}</dt><dd className="min-w-0 break-words text-right text-ink">{detail}</dd></div>)}</dl></div></section></div>
    </div>
  </div>;
}
