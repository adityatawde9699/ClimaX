'use client';

import { ArrowDown, ArrowUp, Check } from 'lucide-react';
import { isValidElement, useMemo, useState, type ReactNode } from 'react';
import { aqiBands, bandFor, bandIndex, severityColor } from '@/lib/aqi';
import { humanize } from '@/lib/format';
import { useLabels } from '@/lib/labels';

/** Six steps, one per CPCB band, lit up to the band the reading falls in. */
export function AqiTick({ aqi }: { aqi: number }) {
  const index = bandIndex(aqi);
  return <span aria-hidden="true" className="inline-flex shrink-0 gap-0.5">{aqiBands.map((band, step) => <i key={band.label} className="h-3 w-1 rounded-[1px]" style={{ background: step <= index ? aqiBands[index].color : 'rgba(237,237,237,.14)' }}/>)}</span>;
}

export function AqiReading({ aqi }: { aqi: number }) {
  const { t } = useLabels();
  return <span className="inline-flex items-center gap-2 text-[13px]"><AqiTick aqi={aqi}/><span className="font-mono font-medium tabular-nums text-ink">{Math.round(aqi)}</span><span className="text-ink-2">{t(bandFor(aqi).label)}</span></span>;
}

/** The full CPCB scale as a legend. */
export function AqiScale() {
  const { t } = useLabels();
  return <div className="flex gap-0.5" role="img" aria-label={t('AQI scale: good to 50, satisfactory to 100, moderate to 200, poor to 300, very poor to 400, severe above')}>{aqiBands.map((band) => <span key={band.label} className="min-w-0 flex-1" title={`${t(band.label)}, ${band.range}`}><i className="block h-1 rounded-[1px]" style={{ background: band.color }}/><span className="mt-1 block font-mono text-[11px] leading-4 text-ink-2">{band.max === Infinity ? '400+' : band.max}</span></span>)}</div>;
}

export function TierBadge({ tier }: { tier: 'OBSERVED' | 'INFERRED' | 'PREDICTED' | 'VERIFIED' }) {
  const { t } = useLabels();
  return <span className="inline-flex rounded-sm border border-line-strong px-1.5 text-xs leading-5 text-ink-2">{t(humanize(tier))}</span>;
}

export function SeverityIndicator({ severity }: { severity: string }) {
  const { t } = useLabels();
  const critical = severity === 'CRITICAL';
  return <span className={`inline-flex items-center gap-2 whitespace-nowrap text-[13px] ${critical ? 'font-medium text-ink' : 'text-ink-2'}`}><i className={`h-2 w-2 ${critical ? 'rotate-45 rounded-[1px]' : 'rounded-full'}`} style={{ background: severityColor(severity) }}/>{t(humanize(severity))}</span>;
}

export function StatusBadge({ status }: { status: string }) {
  const { t } = useLabels();
  const done = ['RESOLVED', 'COMPLETED', 'MITIGATED', 'VERIFIED', 'VALID'].includes(status);
  const waiting = ['OPEN', 'SUBMITTED', 'RECEIVED', 'INACTIVE', 'DISMISSED', 'CLOSED'].includes(status);
  return <span className="inline-flex items-center gap-2 whitespace-nowrap text-[13px] text-ink-2"><span className="grid w-3 place-items-center">{done ? <Check size={14}/> : <i className={`h-2 w-2 rounded-full border border-ink-2 ${waiting ? '' : 'bg-ink-2'}`}/>}</span>{t(humanize(status))}</span>;
}

/** Plain text is translated. Anything else, such as a number or an element, is shown as given. */
function Text({ children }: { children: ReactNode }) {
  const { t } = useLabels();
  return <>{typeof children === 'string' ? t(children) : children}</>;
}

export type Stat = { label: string; value: ReactNode; note?: ReactNode };

const statColumns: Record<number, string> = { 3: 'sm:grid-cols-3', 4: 'sm:grid-cols-2 xl:grid-cols-4' };

export function StatStrip({ items }: { items: Stat[] }) {
  return <dl className={`panel grid gap-px overflow-hidden bg-line ${statColumns[items.length] ?? ''}`}>{items.map((item) => <div key={item.label} className="bg-card px-5 py-4"><dt className="text-[13px] leading-5 text-ink-2"><Text>{item.label}</Text></dt><dd className="mt-2 text-[28px] font-medium leading-8 tabular-nums text-ink"><Text>{item.value}</Text></dd>{item.note && <dd className="mt-1 text-[13px] leading-5 text-ink-3"><Text>{item.note}</Text></dd>}</div>)}</dl>;
}

export function Segmented<T extends string | number>({ label, options, value, onChange }: { label: string; options: readonly { value: T; label: string }[]; value: T; onChange: (value: T) => void }) {
  const { t } = useLabels();
  return <div role="group" aria-label={t(label)} className="flex w-fit rounded-lg border border-line bg-sunken p-0.5">{options.map((option) => <button type="button" key={option.value} aria-pressed={value === option.value} onClick={() => onChange(option.value)} className={`h-7 rounded-md px-3 text-[13px] transition-colors ${value === option.value ? 'bg-raised text-ink' : 'text-ink-2 hover:text-ink'}`}>{t(option.label)}</button>)}</div>;
}

export const horizonOptions = [{ value: 6, label: '6 h' }, { value: 24, label: '24 h' }, { value: 72, label: '72 h' }] as const;

export function LoadingSkeleton({ className = '' }: { className?: string }) { const { t } = useLabels(); return <div role="status" className={`rounded-xl bg-card ${className}`} aria-label={t('Loading')}/>; }

export function EmptyState({ message, cta }: { message: string; cta?: ReactNode }) {
  return <div className="px-5 py-8 text-sm text-ink-2"><p className="max-w-md"><Text>{message}</Text></p>{cta && <div className="mt-4">{cta}</div>}</div>;
}

export function ErrorNote({ children }: { children: ReactNode }) {
  return <p role="alert" className="mt-4 rounded-lg border border-danger/30 px-3 py-2 text-[13px] leading-5 text-danger"><Text>{children}</Text></p>;
}

/** Says that an action worked. It stays until the next action, so nobody has to catch it. */
export function DoneNote({ children }: { children: ReactNode }) {
  return <p role="status" className="flex items-center gap-2 rounded-lg border border-line-strong bg-raised px-3 py-2 text-[13px] leading-5 text-ink"><Check size={16} className="text-accent"/>{children}</p>;
}

export function PageHeader({ title, description, actions }: { title: string; description?: ReactNode; actions?: ReactNode }) {
  return <header className="page-header"><div><h1 className="page-title"><Text>{title}</Text></h1>{description && <p className="page-description"><Text>{description}</Text></p>}</div>{actions && <div className="flex shrink-0 flex-wrap items-center gap-2">{actions}</div>}</header>;
}

/** Plain text of a table cell, so badge cells sort and export by their value. */
export function cellText(cell: ReactNode): string {
  if (isValidElement<{ status?: string; severity?: string; aqi?: number }>(cell)) return String(cell.props.status ?? cell.props.severity ?? cell.props.aqi ?? '');
  return cell == null ? '' : String(cell);
}

export function DataTable({ columns, rows, numeric = [] }: { columns: string[]; rows: ReactNode[][]; numeric?: string[] }) {
  const { t } = useLabels();
  const [sortBy, setSortBy] = useState(0); const [ascending, setAscending] = useState(true); const [page, setPage] = useState(0); const pageSize = 10;
  const sorted = useMemo(() => [...rows].sort((left, right) => cellText(left[sortBy]).localeCompare(cellText(right[sortBy]), undefined, { numeric: true }) * (ascending ? 1 : -1)), [rows, sortBy, ascending]);
  const pages = Math.max(1, Math.ceil(rows.length / pageSize)); const current = Math.min(page, pages - 1);
  const visible = sorted.slice(current * pageSize, current * pageSize + pageSize);
  const align = (column: string) => numeric.includes(column) ? 'text-right font-mono tabular-nums' : '';
  return <div className="panel overflow-hidden"><div className="overflow-x-auto"><table className="w-full text-left text-[13px]"><thead className="border-b border-line text-ink-2"><tr>{columns.map((column, index) => <th className={`whitespace-nowrap px-5 py-3 font-normal ${numeric.includes(column) ? 'text-right' : ''}`} key={column} aria-sort={sortBy === index ? (ascending ? 'ascending' : 'descending') : undefined}><button type="button" onClick={() => { setAscending(index === sortBy ? !ascending : true); setSortBy(index); setPage(0); }} className={`inline-flex items-center gap-1 transition-colors hover:text-ink ${sortBy === index ? 'text-ink' : ''}`}>{t(column)}{sortBy === index && (ascending ? <ArrowUp size={14}/> : <ArrowDown size={14}/>)}</button></th>)}</tr></thead><tbody>{visible.map((row, index) => <tr className="border-t border-line text-ink transition-colors first:border-t-0 hover:bg-raised/50" key={index}>{row.map((cell, cellIndex) => <td className={`px-5 py-3 ${align(columns[cellIndex])}`} key={cellIndex}>{cell}</td>)}</tr>)}</tbody></table></div>{pages > 1 && <div className="flex items-center justify-between border-t border-line px-5 py-3 text-[13px] text-ink-2"><span>{t('Page {page} of {pages}', { page: current + 1, pages })}</span><div className="flex gap-2"><button type="button" className="secondary-button" disabled={current === 0} onClick={() => setPage(current - 1)}>{t('Previous')}</button><button type="button" className="secondary-button" disabled={current + 1 === pages} onClick={() => setPage(current + 1)}>{t('Next')}</button></div></div>}</div>;
}
