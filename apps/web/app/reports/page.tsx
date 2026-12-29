'use client';

import { FormEvent, useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { LocateFixed, Upload, X } from 'lucide-react';
import { apiClient } from '@/lib/api-client';
import { EmptyState, PageHeader, StatusBadge } from '@/components/ui';
import { useReports } from '@/hooks/use-data';
import { humanize } from '@/lib/format';
import { useLabels } from '@/lib/labels';
import { categoryGroups, emissionLevels, reportPlace } from '@/lib/reports';
import type { CitizenReport, Coordinates } from '@/types/api';

type UploadGrant = { upload_url: string; media_uri: string; required_headers: Record<string, string> };

function sentMessage(report?: CitizenReport | null): string {
  if (report?.incident_id) return 'Report sent. The risk here is very high, so it is now part of an open case for the city team.';
  if (report?.location_precision === 'AREA') return 'Report sent. We could only find the general area, so an officer will confirm the exact place.';
  return 'Report sent. You can follow its status below.';
}

export default function ReportsPage() {
  const { t, counted, date } = useLabels();
  const client = useQueryClient();
  const reports = useReports();
  const [message, setMessage] = useState<string | null>(null);
  const [failed, setFailed] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [media, setMedia] = useState<File | null>(null);
  const [emission, setEmission] = useState('MODERATE');
  const [position, setPosition] = useState<Coordinates | null>(null);
  const [locationNote, setLocationNote] = useState<string | null>(null);

  function locate() {
    if (!navigator.geolocation) { setLocationNote('This browser cannot share a location. Type the address instead.'); return; }
    setLocationNote('Finding your location…');
    navigator.geolocation.getCurrentPosition(
      ({ coords }) => { setPosition({ latitude: coords.latitude, longitude: coords.longitude }); setLocationNote(null); },
      () => setLocationNote('Location is unavailable. Type the address instead.'),
      { enableHighAccuracy: true, timeout: 10_000 },
    );
  }

  async function uploadMedia(file: File): Promise<string> {
    const grant = await apiClient.request<UploadGrant>('/reports/upload-url', { method: 'POST', body: JSON.stringify({ filename: file.name, content_type: file.type, size_bytes: file.size }) });
    if (!grant.data) throw new Error('Storage provider did not return an upload grant.');
    const upload = await fetch(grant.data.upload_url, { method: 'PUT', headers: grant.data.required_headers, body: file });
    if (!upload.ok) throw new Error('The photo or video could not be uploaded. Try again.');
    return grant.data.media_uri;
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const formElement = event.currentTarget;
    const form = new FormData(formElement);
    setSubmitting(true);
    setMessage(null);
    setFailed(false);
    try {
      const mediaUrls = media ? [await uploadMedia(media)] : [];
      const sent = await apiClient.request<CitizenReport>('/reports/', { method: 'POST', body: JSON.stringify({ location: position ?? undefined, address_text: form.get('address'), pincode: form.get('pincode'), category: form.get('category'), emission_level: emission, description: form.get('description'), media_urls: mediaUrls }) });
      for (const key of ['reports', 'incidents', 'risk-hotspots', 'analytics-summary']) void client.invalidateQueries({ queryKey: [key] });
      setMessage(sentMessage(sent.data));
      setMedia(null);
      setPosition(null);
      setEmission('MODERATE');
      formElement.reset();
    } catch (error) {
      setFailed(true);
      setMessage(error instanceof Error ? error.message : 'Unable to submit report. Please sign in and try again.');
    } finally { setSubmitting(false); }
  }

  return <div className="page-wrap">
    <PageHeader title="Report pollution" description="Tell your city’s response team what you see and where"/>
    <div className="grid items-start gap-4 lg:grid-cols-[minmax(0,1fr)_340px]">
      <form onSubmit={submit} className="panel grid gap-5 p-5 sm:p-6">
        <label className="field-label">{t('Type of pollution')}<select name="category" defaultValue="WASTE_INCINERATION" className="input">{categoryGroups.map((group) => <optgroup key={group.label} label={t(group.label)}>{group.categories.map((category) => <option key={category} value={category}>{t(humanize(category))}</option>)}</optgroup>)}</select></label>
        <fieldset><legend className="text-[13px] font-medium text-ink-2">{t('Emission level')}</legend><div className="mt-2 grid gap-2 sm:grid-cols-3">{emissionLevels.map((level) => <label key={level.value} className={`flex cursor-pointer items-start gap-3 rounded-lg border px-3 py-2.5 transition-colors has-[:focus-visible]:outline has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-accent ${emission === level.value ? 'border-accent bg-raised' : 'border-line-strong bg-sunken hover:border-ink-3'}`}><input type="radio" name="emission" value={level.value} checked={emission === level.value} onChange={() => setEmission(level.value)} className="mt-0.5 h-4 w-4 accent-[#7cc0f2]"/><span><span className="block text-sm leading-5 text-ink">{t(level.label)}</span><span className="block text-[13px] leading-5 text-ink-3">{t(level.hint)}</span></span></label>)}</div></fieldset>
        <label className="field-label">{t('What did you see or smell?')}<textarea required minLength={10} name="description" className="input min-h-32 resize-y" placeholder={t('Smoke, dust, odour, and roughly when it started')}/></label>
        <fieldset className="grid gap-4"><legend className="sr-only">{t('Where is the pollution?')}</legend>
          <div className="grid gap-4 sm:grid-cols-[minmax(0,1fr)_140px]"><label className="field-label">{t('Address or landmark')}<input required={!position} name="address" maxLength={500} autoComplete="off" className="input" placeholder="Sant Meera School, N-3 CIDCO"/></label><label className="field-label">{t('Pincode')}<input name="pincode" inputMode="numeric" pattern="[1-9][0-9]{5}" maxLength={6} title={t('Six digits, such as 431003')} autoComplete="off" className="input" placeholder="431003"/></label></div>
          <div className="flex flex-wrap items-center gap-3">{position
            ? <p className="flex items-center gap-2 text-[13px] text-ink"><LocateFixed size={16} className="text-accent"/>{t('Using your current location')}<button type="button" onClick={() => setPosition(null)} className="rounded-md p-1 text-ink-3 hover:text-ink" aria-label={t('Stop using your current location')}><X size={14}/></button></p>
            : <button type="button" onClick={locate} className="secondary-button"><LocateFixed size={16}/>{t('Use my current location')}</button>}
            {locationNote && <p role="status" className="text-[13px] text-ink-2">{t(locationNote)}</p>}</div>
        </fieldset>
        <label className="field-label">{t('Photo or video, optional')}<span className="flex min-h-20 cursor-pointer items-center gap-3 rounded-lg border border-dashed border-line-strong bg-sunken px-4 py-3 font-normal text-ink-2 transition-colors focus-within:border-accent hover:border-ink-3"><Upload size={18}/><span className="min-w-0 break-words">{media ? `${media.name}, ${(media.size / 1_000_000).toFixed(1)} MB` : t('JPEG, PNG, WebP or MP4, up to 10 MB')}</span><input className="sr-only" type="file" accept="image/jpeg,image/png,image/webp,video/mp4" onChange={(event) => setMedia(event.target.files?.[0] ?? null)}/></span></label>
        <div><button disabled={submitting} className="primary-button w-full sm:w-auto">{t(submitting ? (media ? 'Uploading…' : 'Sending…') : 'Send report')}</button></div>
        {message && <p role="status" className={`text-sm ${failed ? 'text-danger' : 'text-ink'}`}>{t(message)}</p>}
      </form>
      <aside className="panel divide-y divide-line"><section className="p-5"><h2 className="panel-title">{t('What happens next')}</h2><ol className="mt-3 space-y-2 text-sm leading-5 text-ink-2">{['We find the place on the map', 'The air there is checked, with the schools and hospitals nearby', 'If the risk is very high, a case opens for the city team', 'Otherwise an officer reviews your report'].map((step, index) => <li key={step} className="flex gap-3"><span className="font-mono text-[13px] text-ink-3">{index + 1}</span>{t(step)}</li>)}</ol></section><section className="p-5"><h2 className="panel-title">{t('The address')}</h2><p className="mt-2 text-sm leading-5 text-ink-2">{t('Give the place of the pollution, not your home. A school, hospital or shop nearby works best. The address is looked up with OpenStreetMap and shown with your report.')}</p></section></aside>
    </div>
    <section className="mt-8"><h2 className="panel-title mb-3">{t('Recent reports')}</h2><div className="panel">{reports.data?.length ? <ul className="divide-y divide-line">{reports.data.map((report) => <li key={report.id} className="flex flex-wrap items-start justify-between gap-x-6 gap-y-2 px-5 py-4"><div className="min-w-0 flex-1 basis-64"><p className="text-sm leading-5 text-ink">{report.description}</p><p className="mt-1 text-[13px] leading-5 text-ink-3">{[t(humanize(report.category)), report.emission_level && t('Emission: {level}', { level: t(humanize(report.emission_level)) }), reportPlace(report), report.location_precision === 'AREA' && t('Exact place not confirmed'), date(report.created_at), report.media_urls.length > 0 && counted(report.media_urls.length, 'file')].filter(Boolean).join(' · ')}</p></div><StatusBadge status={report.status}/></li>)}</ul> : <EmptyState message={reports.isLoading ? 'Loading reports…' : 'No reports yet'}/>}</div></section>
  </div>;
}
