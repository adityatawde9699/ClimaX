'use client';

import { useState } from 'react';
import { AqiReading, PageHeader } from '@/components/ui';
import { useObservations, useSensors } from '@/hooks/use-data';
import { aqiBands, bandFor, bandIndex, latestReadings, meanAqi, stationName } from '@/lib/aqi';
import { adviceFor, healthGroups, homeSteps, warningSigns } from '@/lib/health';
import { useLabels } from '@/lib/labels';

export default function HealthPage() {
  const { t } = useLabels();
  const sensors = useSensors().data ?? [];
  const observations = useObservations();
  const [sensorId, setSensorId] = useState('');
  const [preview, setPreview] = useState<number | null>(null);
  const readings = latestReadings(observations.data ?? []);
  const measured = sensorId ? readings.get(sensorId)?.aqi ?? null : meanAqi(readings);
  // A band chosen from the scale shows its advice without changing the reading above.
  const aqi = preview == null ? measured : aqiBands[preview].max === Infinity ? 450 : aqiBands[preview].max;
  const band = aqi == null ? null : bandFor(aqi);

  return <div className="page-wrap">
    <PageHeader title="Health impact" description="What today’s air means for you, and what to do about it" actions={<label className="flex items-center gap-2 text-[13px] text-ink-3">{t('Near')}<select value={sensorId} onChange={(event) => { setSensorId(event.target.value); setPreview(null); }} className="select"><option value="">{t('Whole city')}</option>{sensors.map((sensor) => <option key={sensor.id} value={sensor.id}>{t(stationName(sensor))}</option>)}</select></label>}/>
    <section className="panel overflow-hidden">
      <div className="p-5"><p className="text-[13px] leading-5 text-ink-2">{t(sensorId ? 'AQI at this station now' : 'City average now')}</p>{measured == null ? <p className="mt-2 text-sm text-ink-2">{t(observations.isLoading ? 'Loading readings…' : 'No current reading')}</p> : <><p className="mt-1 text-[56px] font-medium leading-none tabular-nums tracking-[-.02em] text-ink">{Math.round(measured)}</p><p className="mt-3 flex items-center gap-2 text-base font-medium leading-6 text-ink"><i className="h-2.5 w-2.5 rounded-[2px]" style={{ background: bandFor(measured).color }}/>{t(bandFor(measured).label)}</p><p className="mt-1 text-sm leading-5 text-ink-2">{t(bandFor(measured).impact)}</p></>}</div>
      <div role="group" aria-label={t('See the advice for another AQI band')} className="grid grid-cols-2 gap-px border-t border-line bg-line sm:grid-cols-3 xl:grid-cols-6">{aqiBands.map((item, index) => { const current = aqi != null && bandIndex(aqi) === index; return <button type="button" key={item.label} aria-pressed={current} onClick={() => setPreview(index)} className={`px-4 py-3 text-left transition-colors ${current ? 'bg-raised' : 'bg-card hover:bg-raised/50'}`}><i className="block h-1 rounded-[1px]" style={{ background: item.color }}/><span className="mt-2 block text-sm leading-5 text-ink">{t(item.label)}</span><span className="block font-mono text-xs leading-5 text-ink-3">{item.range}</span></button>; })}</div>
    </section>
    {band && aqi != null && <section className="panel mt-4"><div className="flex flex-wrap items-center justify-between gap-3 px-5 py-4"><h2 className="panel-title">{t('What to do when the air is {band}', { band: t(band.label).toLowerCase() })}</h2>{preview != null && measured != null ? <button type="button" onClick={() => setPreview(null)} className="text-link">{t('Back to current air')}</button> : <AqiReading aqi={aqi}/>}</div>
      <dl className="divide-y divide-line border-t border-line">{healthGroups.map((group) => <div key={group.name} className="grid gap-x-6 gap-y-1 px-5 py-4 md:grid-cols-[260px_minmax(0,1fr)]"><dt className="text-sm font-medium leading-5 text-ink">{t(group.name)}</dt><dd className="text-sm leading-5 text-ink-2">{t(adviceFor(group, aqi))}</dd></div>)}</dl></section>}
    <div className="mt-4 grid items-start gap-4 lg:grid-cols-2">
      <section className="panel p-5"><h2 className="panel-title">{t('At home')}</h2><ul className="mt-3 space-y-2 text-sm leading-5 text-ink-2">{homeSteps.map((step) => <li key={step}>{t(step)}</li>)}</ul></section>
      <section className="panel p-5"><h2 className="panel-title">{t('Get medical help right away')}</h2><ul className="mt-3 list-disc space-y-2 pl-5 text-sm leading-5 text-ink-2">{warningSigns.map((sign) => <li key={sign}>{t(sign)}</li>)}</ul><p className="mt-4 text-sm leading-5 text-ink">{t('Ambulance in Maharashtra:')} <a href="tel:108" className="font-medium underline underline-offset-4">108</a></p></section>
    </div>
    <p className="mt-6 max-w-3xl text-[13px] leading-5 text-ink-3">{t('The bands and their health effects follow India’s National AQI, set by the CPCB. The precautions are general guidance and do not replace a doctor’s advice.')}</p>
  </div>;
}
