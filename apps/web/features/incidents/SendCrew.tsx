'use client';

import { useState } from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { ErrorNote } from '@/components/ui';
import { apiClient } from '@/lib/api-client';
import { humanize } from '@/lib/format';
import { useLabels } from '@/lib/labels';
import type { Incident } from '@/types/api';

const crewTypes = ['FIELD_INSPECTION', 'EMISSIONS_CONTROL', 'ROAD_WATERING', 'PUBLIC_ADVISORY'] as const;

/** Pick a crew and send it. The choice opens in place, so one tap never sends a crew by mistake. */
export function SendCrew({ incident, onSent, prominent = false }: { incident: Incident; onSent: (message: string) => void; prominent?: boolean }) {
  const { t } = useLabels();
  const client = useQueryClient();
  const [open, setOpen] = useState(false);
  const [type, setType] = useState<string>(crewTypes[0]);
  const send = useMutation({
    mutationFn: async () => apiClient.request(`/incidents/${incident.id}/dispatch`, { method: 'POST', body: JSON.stringify({ intervention_type: type, executing_agency: 'Municipal response team', action_summary: `Dispatched from command center for ${incident.title}` }) }),
    onSuccess: async () => {
      onSent(t('Crew sent: {crew}', { crew: t(humanize(type)) }));
      await Promise.all(['incidents', 'incident', 'interventions'].map((key) => client.invalidateQueries({ queryKey: [key] })));
      setOpen(false);
    },
  });
  if (!open) return <button type="button" onClick={() => setOpen(true)} className={prominent ? 'primary-button' : 'secondary-button justify-self-end'}>{t('Send a crew')}</button>;
  return <div className="col-span-full">
    <form onSubmit={(event) => { event.preventDefault(); send.mutate(); }} className="flex flex-wrap items-center gap-2">
      <select autoFocus aria-label={t('Type of crew')} value={type} onChange={(event) => setType(event.target.value)} className="select min-w-0 flex-1 sm:flex-none">{crewTypes.map((item) => <option key={item} value={item}>{t(humanize(item))}</option>)}</select>
      <button disabled={send.isPending} className="primary-button">{t(send.isPending ? 'Sending…' : 'Send crew')}</button>
      <button type="button" onClick={() => setOpen(false)} className="secondary-button">{t('Cancel')}</button>
    </form>
    {send.error && <ErrorNote>{send.error.message}</ErrorNote>}
  </div>;
}
