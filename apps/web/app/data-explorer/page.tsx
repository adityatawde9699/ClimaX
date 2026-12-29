'use client';

import { Download, Search } from 'lucide-react';
import { useState, type ReactNode } from 'react';
import { AqiReading, DataTable, EmptyState, PageHeader, Segmented, StatusBadge, cellText } from '@/components/ui';
import { useObservations, useReports, useSensors } from '@/hooks/use-data';
import { formatCoordinates } from '@/lib/aqi';
import { reportPlace } from '@/lib/reports';
import { humanize } from '@/lib/format';
import { useLabels } from '@/lib/labels';

type Dataset = 'sensors' | 'observations' | 'reports';
const datasets = [{ value: 'sensors', label: 'Sensors' }, { value: 'observations', label: 'Readings' }, { value: 'reports', label: 'Reports' }] as const;

export default function DataExplorerPage() {
  const { t, date } = useLabels();
  const [dataset, setDataset] = useState<Dataset>('sensors'); const [filter, setFilter] = useState('');
  const sensors = useSensors(); const observations = useObservations(); const reports = useReports();
  const table: { columns: string[]; rows: ReactNode[][] } = (() => {
    const needle = filter.toLowerCase();
    const names = new Map((sensors.data ?? []).map((sensor) => [sensor.id, sensor.external_sensor_id]));
    if (dataset === 'observations') return { columns: ['Sensor', 'Time', 'AQI', 'PM2.5', 'Quality'], rows: (observations.data ?? []).filter((item) => JSON.stringify(item).toLowerCase().includes(needle)).map((item) => [names.get(item.sensor_id) ?? item.sensor_id, date(item.timestamp), item.aqi == null ? '–' : <AqiReading key={`${item.id}-aqi`} aqi={item.aqi}/>, item.pm25 ?? '–', <StatusBadge key={item.id} status={item.quality_flag ?? 'UNSPECIFIED'}/>]) };
    if (dataset === 'reports') return { columns: ['Category', 'Emission level', 'Description', 'Location', 'Status'], rows: (reports.data ?? []).filter((item) => `${JSON.stringify(item)} ${t(humanize(item.category))}`.toLowerCase().includes(needle)).map((item) => [t(humanize(item.category)), t(item.emission_level ? humanize(item.emission_level) : 'Not given'), item.description, reportPlace(item), <StatusBadge key={item.id} status={item.status}/>]) };
    return { columns: ['Sensor', 'Type', 'Model', 'Location', 'Status'], rows: (sensors.data ?? []).filter((item) => JSON.stringify(item).toLowerCase().includes(needle)).map((item) => [item.external_sensor_id, t(humanize(item.sensor_type)), item.model_name, formatCoordinates(item.location), <StatusBadge key={item.id} status={item.is_active ? 'ACTIVE' : 'INACTIVE'}/>]) };
  })();
  const loading = sensors.isLoading || observations.isLoading || reports.isLoading;
  const label = t(datasets.find((item) => item.value === dataset)?.label ?? '').toLowerCase();
  const exportView = () => { const blob = new Blob([JSON.stringify(table.rows.map((row) => row.map(cellText)), null, 2)], { type: 'application/json' }); const link = document.createElement('a'); link.href = URL.createObjectURL(blob); link.download = `climax-${dataset}.json`; link.click(); URL.revokeObjectURL(link.href); };
  return <div className="page-wrap"><PageHeader title="Data explorer" description="The raw sensors, readings and citizen reports behind every screen" actions={<button type="button" disabled={!table.rows.length} onClick={exportView} className="secondary-button"><Download size={16}/>{t('Export JSON')}</button>}/>
    <div className="mb-4 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between"><Segmented label="Dataset" options={datasets} value={dataset} onChange={setDataset}/><div className="relative sm:w-72"><Search size={16} className="absolute left-3 top-1/2 -translate-y-1/2 text-ink-3"/><input value={filter} onChange={(event) => setFilter(event.target.value)} aria-label={t('Filter {name}', { name: label })} className="input !pl-9" placeholder={t('Filter {name}', { name: label })}/></div></div>
    {table.rows.length ? <DataTable key={dataset} columns={table.columns} rows={table.rows} numeric={['PM2.5']}/> : <div className="panel"><EmptyState message={loading ? 'Loading data…' : filter ? t('No {name} match “{text}”', { name: label, text: filter }) : t('No {name} recorded yet', { name: label })}/></div>}
  </div>;
}
