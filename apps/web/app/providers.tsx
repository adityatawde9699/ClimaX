'use client';

import { QueryClient, QueryClientProvider, useQueryClient } from '@tanstack/react-query';
import { useEffect, useState, type ReactNode } from 'react';
import { X } from 'lucide-react';
import { useRealtimeEvents } from '@/hooks/useRealtimeEvents';
import { humanize } from '@/lib/format';
import { severityColor } from '@/lib/aqi';
import { useLabels } from '@/lib/labels';

function RealtimeSync() {
  const { t } = useLabels();
  const events = useRealtimeEvents();
  const client = useQueryClient();
  const [dismissedToast, setDismissedToast] = useState<string | null>(null);
  const latest = events[0];
  const severity = String(latest?.data?.severity ?? '');
  const toastId = latest?.event === 'alert.dispatched' && ['HIGH', 'VERY_HIGH', 'CRITICAL'].includes(severity) ? String(latest.data?.id ?? '') : null;
  const toast = toastId && toastId !== dismissedToast ? { id: toastId, title: t('Air quality alert: {severity}', { severity: t(humanize(severity)) }), detail: t('A new alert was just sent. Open Alerts for details.') } : null;
  useEffect(() => {
    if (!latest) return;
    const domain = latest.event.split('.')[0];
    const keys: Record<string, string[]> = { incident: ['incidents', 'incident'], intervention: ['interventions'], alert: ['alerts'], report: ['reports'], observation: ['observations'] };
    for (const key of keys[domain] ?? []) void client.invalidateQueries({ queryKey: [key] });
    void client.invalidateQueries({ queryKey: ['analytics-summary'] });
  }, [client, latest]);
  useEffect(() => {
    if (!toastId || toastId === dismissedToast) return;
    const timer = setTimeout(() => setDismissedToast(toastId), 8_000);
    return () => clearTimeout(timer);
  }, [dismissedToast, toastId]);
  return toast ? <aside role="alert" aria-live="assertive" className="fixed right-4 top-20 z-[1100] w-[min(360px,calc(100vw-2rem))] rounded-xl border border-line-strong bg-raised p-4 shadow-float"><div className="flex items-start gap-3"><i className="mt-1.5 h-2 w-2 shrink-0 rounded-full" style={{ background: severityColor(severity) }}/><div className="flex-1"><p className="text-sm font-medium text-ink">{toast.title}</p><p className="mt-1 text-[13px] leading-5 text-ink-2">{toast.detail}</p></div><button type="button" aria-label={t('Dismiss notification')} onClick={() => setDismissedToast(toast.id)} className="rounded-md p-1 text-ink-3 transition-colors hover:text-ink"><X size={16}/></button></div></aside> : null;
}

export function Providers({ children }: { children: ReactNode }) {
  const [client] = useState(() => new QueryClient({
    defaultOptions: {
      queries: {
        staleTime: 30_000,
        retry: (failureCount, error) => (
          failureCount < 1 && !error.message.includes('Database service is unavailable')
        ),
        refetchInterval: (query) => query.state.status === 'error' ? false : 30_000,
        refetchOnWindowFocus: false,
      },
    },
  }));
  return <QueryClientProvider client={client}><RealtimeSync/>{children}</QueryClientProvider>;
}
