'use client';

import { Check } from 'lucide-react';
import { useState } from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { ErrorNote, PageHeader } from '@/components/ui';
import { useCurrentUser } from '@/hooks/use-data';
import { apiClient } from '@/lib/api-client';
import { humanize } from '@/lib/format';
import { languages } from '@/lib/labels';
import type { User } from '@/types/api';

export default function SettingsPage() {
  const [saved, setSaved] = useState(false);
  const user = useCurrentUser(); const client = useQueryClient();
  const update = useMutation({ mutationFn: async (language: string) => { if (!user.data) throw new Error('User profile is unavailable'); return (await apiClient.request<User>(`/users/${user.data.id}`, { method: 'PATCH', body: JSON.stringify({ preferred_language: language }) })).data; }, onSuccess: async () => { await client.invalidateQueries({ queryKey: ['current-user'] }); setSaved(true); } });
  return <div className="page-wrap"><div className="max-w-2xl">
    <PageHeader title="Settings"/>
    <section className="panel p-5"><h2 className="panel-title">Account</h2><dl className="mt-4 grid grid-cols-[96px_1fr] gap-y-3 text-sm"><dt className="text-ink-3">Name</dt><dd>{user.data?.full_name ?? '–'}</dd><dt className="text-ink-3">Email</dt><dd className="break-all">{user.data?.email ?? '–'}</dd><dt className="text-ink-3">Role</dt><dd>{user.data ? humanize(user.data.role) : '–'}</dd></dl></section>
    <form onSubmit={(event) => { event.preventDefault(); setSaved(false); update.mutate(String(new FormData(event.currentTarget).get('preferred_language'))); }} className="panel mt-4 p-5">
      <h2 className="panel-title">Language</h2>
      {/* Keyed so the saved value is applied once the profile loads. */}
      <label className="field-label mt-4">Preferred language<select key={user.data?.preferred_language} name="preferred_language" className="input max-w-xs" defaultValue={user.data?.preferred_language || 'en'} onChange={() => setSaved(false)}>{languages.map((item) => <option key={item.value} value={item.value}>{item.label}</option>)}</select></label>
      <div className="mt-5 flex items-center gap-4"><button disabled={update.isPending || !user.data} className="primary-button">{update.isPending ? 'Saving…' : 'Save'}</button>{saved && <p role="status" className="flex items-center gap-2 text-sm text-ink-2"><Check size={16}/>Saved</p>}</div>
      {update.error && <ErrorNote>{update.error.message}</ErrorNote>}
    </form>
  </div></div>;
}
