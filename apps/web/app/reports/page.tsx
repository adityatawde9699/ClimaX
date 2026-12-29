'use client';

import { FormEvent, useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { Upload } from 'lucide-react';
import { apiClient } from '@/lib/api-client';
import { EmptyState, PageHeader, StatusBadge } from '@/components/ui';
import { useReports } from '@/hooks/use-data';
import { formatCoordinates } from '@/lib/aqi';
import { count, formatDateTime, humanize } from '@/lib/format';
import type { CitizenReport } from '@/types/api';

type UploadGrant = { upload_url: string; media_uri: string; required_headers: Record<string, string> };

const categories = ['WASTE_INCINERATION', 'INDUSTRIAL_EMISSION', 'CONSTRUCTION_DUST', 'VEHICULAR_CONGESTION', 'OTHER'];

export default function ReportsPage() {
  const client = useQueryClient();
  const reports = useReports();
  const [message, setMessage] = useState<string | null>(null);
  const [failed, setFailed] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [media, setMedia] = useState<File | null>(null);

  async function uploadMedia(file: File): Promise<string> {
    const grant = await apiClient.request<UploadGrant>('/reports/upload-url', { method: 'POST', body: JSON.stringify({ filename: file.name, content_type: file.type, size_bytes: file.size }) });
    if (!grant.data) throw new Error('Storage provider did not return an upload grant.');
    const upload = await fetch(grant.data.upload_url, { method: 'PUT', headers: grant.data.required_headers, body: file });
    if (!upload.ok) throw new Error(`Media upload failed with status ${upload.status}.`);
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
      const sent = await apiClient.request<CitizenReport>('/reports/', { method: 'POST', body: JSON.stringify({ location: { latitude: Number(form.get('latitude')), longitude: Number(form.get('longitude')) }, category: form.get('category'), description: form.get('description'), media_urls: mediaUrls }) });
      for (const key of ['reports', 'incidents', 'risk-hotspots', 'analytics-summary']) void client.invalidateQueries({ queryKey: [key] });
      setMessage(sent.data?.incident_id ? 'Report sent. The risk here is very high, so it is now part of an open case for the city team.' : 'Report sent. You can follow its status below.');
      setMedia(null);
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
        <label className="field-label">Type of pollution<select name="category" defaultValue="WASTE_INCINERATION" className="input">{categories.map((category) => <option key={category} value={category}>{humanize(category)}</option>)}</select></label>
        <label className="field-label">What did you see or smell?<textarea required minLength={10} name="description" className="input min-h-32 resize-y" placeholder="Smoke, dust, odour, and roughly when it started"/></label>
        <div className="grid grid-cols-2 gap-4"><label className="field-label">Latitude<input required name="latitude" type="number" min="-90" max="90" step="any" className="input" placeholder="19.8762"/></label><label className="field-label">Longitude<input required name="longitude" type="number" min="-180" max="180" step="any" className="input" placeholder="75.3433"/></label></div>
        <label className="field-label">Photo or video, optional<span className="flex min-h-20 cursor-pointer items-center gap-3 rounded-lg border border-dashed border-line-strong bg-sunken px-4 py-3 font-normal text-ink-2 transition-colors focus-within:border-accent hover:border-ink-3"><Upload size={18}/><span className="min-w-0 break-words">{media ? `${media.name}, ${(media.size / 1_000_000).toFixed(1)} MB` : 'JPEG, PNG, WebP or MP4, up to 10 MB'}</span><input className="sr-only" type="file" accept="image/jpeg,image/png,image/webp,video/mp4" onChange={(event) => setMedia(event.target.files?.[0] ?? null)}/></span></label>
        <div><button disabled={submitting} className="primary-button w-full sm:w-auto">{submitting ? (media ? 'Uploading…' : 'Sending…') : 'Send report'}</button></div>
        {message && <p role="status" className={`text-sm ${failed ? 'text-danger' : 'text-ink'}`}>{message}</p>}
      </form>
      <aside className="panel divide-y divide-line"><section className="p-5"><h2 className="panel-title">What happens next</h2><ol className="mt-3 space-y-2 text-sm leading-5 text-ink-2">{['Your photo or video is stored securely', 'The report is compared with nearby sensors', 'A city officer verifies it'].map((step, index) => <li key={step} className="flex gap-3"><span className="font-mono text-[13px] text-ink-3">{index + 1}</span>{step}</li>)}</ol></section><section className="p-5"><h2 className="panel-title">Your location</h2><p className="mt-2 text-sm leading-5 text-ink-2">Coordinates are used to match your report with nearby sensors and weather.</p></section></aside>
    </div>
    <section className="mt-8"><h2 className="panel-title mb-3">Recent reports</h2><div className="panel">{reports.data?.length ? <ul className="divide-y divide-line">{reports.data.map((report) => <li key={report.id} className="flex flex-wrap items-start justify-between gap-x-6 gap-y-2 px-5 py-4"><div className="min-w-0 flex-1 basis-64"><p className="text-sm leading-5 text-ink">{report.description}</p><p className="mt-1 text-[13px] leading-5 text-ink-3">{[humanize(report.category), report.address_text || formatCoordinates(report.location), formatDateTime(report.created_at), ...(report.media_urls.length ? [count(report.media_urls.length, 'file')] : [])].join(' · ')}</p></div><StatusBadge status={report.status}/></li>)}</ul> : <EmptyState message={reports.isLoading ? 'Loading reports…' : 'No reports yet'}/>}</div></section>
  </div>;
}
