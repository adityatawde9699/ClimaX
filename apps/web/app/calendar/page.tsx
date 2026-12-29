'use client';

import { useState } from 'react';
import { ChevronLeft, ChevronRight } from 'lucide-react';
import { AqiReading, AqiScale, ErrorNote, PageHeader, StatStrip } from '@/components/ui';
import { useAqiCalendar, useSensors } from '@/hooks/use-data';
import { bandFor, stationName } from '@/lib/aqi';
import { count } from '@/lib/format';
import type { AqiDay } from '@/types/api';

const weekdays = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];
const monthName = new Intl.DateTimeFormat('en-GB', { month: 'long', year: 'numeric' });
const dayName = new Intl.DateTimeFormat('en-GB', { weekday: 'long', day: 'numeric', month: 'long' });
const shortDay = new Intl.DateTimeFormat('en-GB', { day: 'numeric', month: 'short' });
const localDay = (value: string) => new Date(`${value}T00:00:00`);

function Detail({ day }: { day: AqiDay }) {
  return <div className="flex flex-wrap items-center gap-x-6 gap-y-2 border-t border-line px-5 py-4" role="status"><p className="text-sm font-medium text-ink">{dayName.format(localDay(day.date))}</p><AqiReading aqi={day.aqi}/><p className="text-[13px] text-ink-2">Mostly {day.dominant_pollutant}</p><p className="text-[13px] text-ink-3">{count(day.readings, 'reading')} from {count(day.stations, 'station')}</p></div>;
}

export default function CalendarPage() {
  const [shown, setShown] = useState(() => { const now = new Date(); return { year: now.getFullYear(), month: now.getMonth() }; });
  const [sensorId, setSensorId] = useState('');
  const [selected, setSelected] = useState<string | null>(null);
  const sensors = useSensors().data ?? [];
  const query = useAqiCalendar(shown.year, shown.month + 1, sensorId);
  const days = query.data ?? [];
  const byDate = new Map(days.map((day) => [day.date, day]));
  const now = new Date();
  const isCurrent = shown.year === now.getFullYear() && shown.month === now.getMonth();
  const move = (step: number) => { const next = new Date(shown.year, shown.month + step, 1); setShown({ year: next.getFullYear(), month: next.getMonth() }); setSelected(null); };
  const blanks = (new Date(shown.year, shown.month, 1).getDay() + 6) % 7;
  const length = new Date(shown.year, shown.month + 1, 0).getDate();
  const best = days.reduce<AqiDay | null>((low, day) => (!low || day.aqi < low.aqi ? day : low), null);
  const worst = days.reduce<AqiDay | null>((high, day) => (!high || day.aqi > high.aqi ? day : high), null);
  const chosen = (selected && byDate.get(selected)) || days[days.length - 1];

  return <div className="page-wrap">
    <PageHeader title="AQI calendar" description="The average AQI of each day, from station readings" actions={<label className="flex items-center gap-2 text-[13px] text-ink-3">Station<select value={sensorId} onChange={(event) => setSensorId(event.target.value)} className="select"><option value="">All stations</option>{sensors.map((sensor) => <option key={sensor.id} value={sensor.id}>{stationName(sensor)}</option>)}</select></label>}/>
    <section className="panel overflow-hidden">
      <div className="flex items-center justify-between gap-3 px-5 py-4"><h2 className="panel-title" aria-live="polite">{monthName.format(new Date(shown.year, shown.month, 1))}</h2><div className="flex gap-2"><button type="button" onClick={() => move(-1)} className="secondary-button" aria-label="Previous month"><ChevronLeft size={16}/></button><button type="button" onClick={() => move(1)} disabled={isCurrent} className="secondary-button" aria-label="Next month"><ChevronRight size={16}/></button></div></div>
      <div className="grid grid-cols-7 gap-1 px-3 pb-4 sm:gap-1.5 sm:px-5">
        {weekdays.map((name) => <span key={name} className="pb-1 text-center text-xs text-ink-3">{name}</span>)}
        {Array.from({ length: blanks }, (_, index) => <span key={`blank-${index}`}/>)}
        {Array.from({ length }, (_, index) => {
          const date = `${shown.year}-${String(shown.month + 1).padStart(2, '0')}-${String(index + 1).padStart(2, '0')}`;
          const day = byDate.get(date);
          if (!day) return <span key={date} className="flex h-14 flex-col rounded-lg border border-line px-2 py-1.5 text-xs text-ink-3 sm:h-[72px]">{index + 1}</span>;
          const band = bandFor(day.aqi);
          return <button type="button" key={date} onClick={() => setSelected(date)} aria-pressed={chosen?.date === date} aria-label={`${dayName.format(localDay(date))}, AQI ${day.aqi}, ${band.label.toLowerCase()}`} className={`flex h-14 flex-col items-start justify-between rounded-lg px-2 py-1.5 text-left transition-opacity hover:opacity-90 sm:h-[72px] ${chosen?.date === date ? 'outline outline-2 outline-offset-1 outline-ink' : ''}`} style={{ background: band.color, color: band.on }}><span className="text-xs">{index + 1}</span><span className="text-base font-medium leading-5 tabular-nums sm:text-xl">{day.aqi}</span></button>;
        })}
      </div>
      {chosen ? <Detail day={chosen}/> : <p className="border-t border-line px-5 py-4 text-sm text-ink-2">{query.isLoading ? 'Loading readings…' : 'No station readings in this month'}</p>}
      <div className="border-t border-line px-5 py-4"><div className="max-w-sm"><AqiScale/></div><p className="mt-2 text-[13px] leading-5 text-ink-3">CPCB scale. Each station’s readings are averaged over the day, then across stations. Today is still filling in.</p></div>
    </section>
    <div className="mt-4">
    <StatStrip items={[
      { label: 'Month average', value: days.length ? Math.round(days.reduce((sum, day) => sum + day.aqi, 0) / days.length) : '–', note: `${count(days.length, 'day')} with readings` },
      { label: 'Cleanest day', value: best?.aqi ?? '–', note: best ? shortDay.format(localDay(best.date)) : 'No readings' },
      { label: 'Worst day', value: worst?.aqi ?? '–', note: worst ? shortDay.format(localDay(worst.date)) : 'No readings' },
      { label: 'Days above 200', value: days.filter((day) => day.aqi > 200).length, note: 'Poor or worse' },
    ]}/>
    </div>
    {query.error && <ErrorNote>{query.error.message}</ErrorNote>}
  </div>;
}
