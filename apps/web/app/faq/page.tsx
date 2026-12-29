'use client';

import Link from 'next/link';
import { ChevronDown } from 'lucide-react';
import { PageHeader } from '@/components/ui';
import { useLabels } from '@/lib/labels';

const sections: { title: string; items: { question: string; answer: string }[] }[] = [
  { title: 'About ClimaX', items: [
    { question: 'What is ClimaX?', answer: 'A tool for municipal corporations and government pollution authorities. It brings air readings, forecasts and citizens’ reports together, helps officers send a field team, and shows whether the air improved afterwards.' },
    { question: 'Who can use it?', answer: 'Citizens can report pollution and see alerts, forecasts and health advice. Officers handle cases. Researchers can explore the readings.' },
    { question: 'Is the data real?', answer: 'In this demo, station readings, incidents and reports are samples. Station codes start with SAMPLE. The schools, hospitals and map come from OpenStreetMap, and the forecasts and wind come live from Open-Meteo. Official CPCB station readings are planned but not connected yet.' },
  ] },
  { title: 'Reporting pollution', items: [
    { question: 'How do I report pollution?', answer: 'Open {link}, choose the type and emission level, say what you saw, and give an address and pincode. On a phone at the spot, you can use your current location instead.' },
    { question: 'Why was my address not found?', answer: 'The map does not know every lane or shop. Try a school, hospital or temple nearby, add the pincode, or use your current location.' },
    { question: 'What happens after I send a report?', answer: 'ClimaX checks the air and the schools and hospitals around that place. If the risk is very high, a case opens at once. If not, an officer reviews the report. Its status is shown on the Reports page.' },
    { question: 'Does choosing High open a case?', answer: 'No. The emission level helps the officer understand what you saw. Only air readings and nearby schools and hospitals decide the risk score.' },
    { question: 'Who can see my report?', answer: 'The address and description are shown with the report, so give the place of the pollution and leave out names and phone numbers.' },
  ] },
  { title: 'Air quality', items: [
    { question: 'What is AQI?', answer: 'The Air Quality Index turns pollution readings into one number from 0 to 500. ClimaX uses India’s National AQI from the CPCB, worked out from PM2.5 and PM10. A higher number means worse air.' },
    { question: 'What are PM2.5 and PM10?', answer: 'Tiny particles in the air. PM10 is mostly dust. PM2.5 is about thirty times thinner than a hair and can reach deep into the lungs. It comes mainly from burning, engines and industry.' },
    { question: 'How is the AQI calendar worked out?', answer: 'Each station’s readings are averaged over the day, turned into an AQI, and then averaged across stations.' },
    { question: 'Can I trust the forecast?', answer: 'Use it to plan, not as a promise. It comes from a weather and air model that covers large areas, so it can miss smoke from a single street.' },
  ] },
  { title: 'Cases and results', items: [
    { question: 'How is the risk score made?', answer: '40% comes from the air reading, 35% from schools and hospitals within 1 km, and 25% from population density. Density is one fixed value for now.' },
    { question: 'How do you know the air improved?', answer: 'ClimaX compares average PM2.5 within 2 km in the 6 hours before a team is sent with the period 6 to 24 hours after. Weather also affects the readings, so this shows a change, not proof of the cause.' },
  ] },
];

/** One answer holds a link to the report form, in a different place in each language. */
function Answer({ text }: { text: string }) {
  const { t } = useLabels();
  const [before, after] = t(text).split('{link}');
  return <>{before}{after != null && <><Link href="/reports" className="text-link">{t('Reports')}</Link>{after}</>}</>;
}

export default function FaqPage() {
  const { t } = useLabels();
  return <div className="page-wrap"><PageHeader title="Frequently asked questions" description="How ClimaX works, and what the numbers mean"/>
    <div className="max-w-3xl space-y-8">{sections.map((section) => <section key={section.title}><h2 className="panel-title mb-3">{t(section.title)}</h2><div className="panel divide-y divide-line">{section.items.map((item) => <details key={item.question} className="group"><summary className="flex cursor-pointer list-none items-center justify-between gap-4 px-5 py-4 text-sm font-medium leading-5 text-ink [&::-webkit-details-marker]:hidden">{t(item.question)}<ChevronDown size={16} className="shrink-0 text-ink-3 transition-transform group-open:rotate-180"/></summary><p className="px-5 pb-5 text-sm leading-6 text-ink-2"><Answer text={item.answer}/></p></details>)}</div></section>)}</div>
  </div>;
}
