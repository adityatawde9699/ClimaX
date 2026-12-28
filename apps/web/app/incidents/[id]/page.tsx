'use client';

import Link from 'next/link';
import { useParams } from 'next/navigation';
import { ArrowLeft, Check } from 'lucide-react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { ErrorNote, LoadingSkeleton, SeverityIndicator, StatusBadge } from '@/components/ui';
import { useIncident, useInterventions } from '@/hooks/use-data';
import { apiClient } from '@/lib/api-client';
import { formatCoordinates, riskOutOf100 } from '@/lib/aqi';
import { formatDateTime, humanize } from '@/lib/format';
import type { Incident, Intervention } from '@/types/api';

export default function IncidentPage() {
  const { id } = useParams<{ id: string }>();
  const steps = ['OPEN', 'INVESTIGATING', 'DISPATCHED', 'MITIGATED', 'RESOLVED'];
  const query = useIncident(id); const client = useQueryClient(); const item = query.data; const currentIndex = item ? steps.indexOf(item.status) : 0;
  const interventionQuery = useInterventions();
  const interventions = (interventionQuery.data ?? []).filter((entry) => entry.incident_id === id);
  const transition = useMutation({ mutationFn: async (status: string) => (await apiClient.request<Incident>(`/incidents/${id}/status`, { method: 'PATCH', body: JSON.stringify({ status }) })).data, onSuccess: () => client.invalidateQueries({ queryKey: ['incident', id] }) });
  const updateIntervention = useMutation({ mutationFn: async ({ intervention, status }: { intervention: Intervention; status: 'EXECUTED' | 'COMPLETED' }) => apiClient.request(`/interventions/${intervention.id}/status`, { method: 'PATCH', body: JSON.stringify({ status }) }), onSuccess: () => client.invalidateQueries({ queryKey: ['interventions'] }) });
  if (query.isLoading) return <div className="page-wrap"><LoadingSkeleton className="h-64"/></div>;
  if (!item) return <div className="page-wrap"><p className="text-sm text-ink-2">{query.error?.message || 'This incident could not be loaded'}</p><Link className="text-link mt-4 inline-block" href="/dashboard">Back to overview</Link></div>;
  // A dismissed incident sits outside the lifecycle, so it has no next step.
  const next = currentIndex >= 0 ? steps[currentIndex + 1] : undefined;
  const stageNote = (index: number) => index === 0 ? `Opened ${formatDateTime(item.created_at)}` : index === currentIndex ? `Updated ${formatDateTime(item.updated_at)}` : null;
  return <div className="page-wrap">
    <Link className="mb-4 inline-flex items-center gap-2 text-[13px] text-ink-2 transition-colors hover:text-ink" href="/dashboard"><ArrowLeft size={16}/>Overview</Link>
    <header className="page-header"><div><h1 className="page-title">{item.title}</h1><div className="mt-3 flex flex-wrap items-center gap-x-5 gap-y-2"><SeverityIndicator severity={item.severity}/><StatusBadge status={item.status}/><span className="text-[13px] text-ink-2">{humanize(item.category)}</span></div></div>{next && <button type="button" disabled={transition.isPending} onClick={() => transition.mutate(next)} className="primary-button">Mark as {humanize(next).toLowerCase()}</button>}</header>
    {transition.error && <div className="mb-4"><ErrorNote>{transition.error.message}</ErrorNote></div>}

    <section className="panel p-5"><h2 className="panel-title">Progress</h2><ol className="mt-5 grid gap-4 md:grid-cols-5 md:gap-2">{steps.map((step, index) => { const reached = index <= currentIndex; const current = index === currentIndex; return <li key={step} aria-current={current ? 'step' : undefined} className="flex gap-3 md:block"><i aria-hidden="true" className={`block w-1 shrink-0 rounded-sm md:h-1 md:w-full ${current ? 'bg-accent' : reached ? 'bg-ink-2' : 'bg-line-strong'}`}/><div className="md:mt-3"><p className={`flex items-center gap-2 text-sm leading-5 ${current ? 'font-medium text-ink' : reached ? 'text-ink-2' : 'text-ink-3'}`}>{humanize(step)}{reached && !current && <Check size={14}/>}</p><p className="min-h-5 text-[13px] leading-5 text-ink-3">{stageNote(index)}</p></div></li>; })}</ol></section>

    <div className="mt-4 grid items-start gap-4 lg:grid-cols-[minmax(0,1fr)_340px]">
      <section className="panel"><h2 className="panel-title px-5 py-4">Crew response</h2>{interventions.length ? <ul className="divide-y divide-line border-t border-line">{interventions.map((intervention) => { const status = intervention.completed_at ? 'COMPLETED' : intervention.executed_at ? 'EXECUTED' : 'DISPATCHED'; return <li key={intervention.id} className="flex flex-col gap-4 px-5 py-4 sm:flex-row sm:items-center sm:justify-between"><div><p className="text-sm font-medium leading-5 text-ink">{humanize(intervention.intervention_type)}</p><p className="mt-1 max-w-xl text-sm leading-5 text-ink-2">{intervention.action_summary}</p><p className="mt-1 text-[13px] leading-5 text-ink-3">{intervention.executing_agency} · Sent {formatDateTime(intervention.dispatched_at)}</p></div><div className="flex shrink-0 items-center gap-4"><StatusBadge status={status}/>{status === 'DISPATCHED' && <button type="button" onClick={() => updateIntervention.mutate({ intervention, status: 'EXECUTED' })} className="secondary-button">Mark executed</button>}{status === 'EXECUTED' && <button type="button" onClick={() => updateIntervention.mutate({ intervention, status: 'COMPLETED' })} className="secondary-button">Mark completed</button>}</div></li>; })}</ul> : <p className="border-t border-line px-5 py-6 text-sm text-ink-2">No crew has been sent yet</p>}{updateIntervention.error && <div className="px-5 pb-5"><ErrorNote>{updateIntervention.error.message}</ErrorNote></div>}</section>
      <section className="panel p-5"><h2 className="panel-title">Details</h2><dl className="mt-4 space-y-3 text-sm leading-5">{[['Risk score', item.risk_score == null ? 'Not scored yet' : `${riskOutOf100(item.risk_score)} of 100`], ['Location', formatCoordinates(item.location)], ['Assigned to', item.assigned_officer_id || 'Unassigned'], ['Incident ID', item.id]].map(([term, detail]) => <div key={term} className="flex justify-between gap-4"><dt className="shrink-0 text-ink-3">{term}</dt><dd className="min-w-0 break-words text-right text-ink">{detail}</dd></div>)}</dl></section>
    </div>
  </div>;
}
