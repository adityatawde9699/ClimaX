import { formatCoordinates } from '@/lib/aqi';
import type { CitizenReport, Incident } from '@/types/api';

/** What a citizen can report, grouped the way the form lists it. */
export const categoryGroups = [
  { label: 'Smoke and burning', categories: ['WASTE_INCINERATION', 'BIOMASS_BURNING', 'FIRE_INCIDENT', 'FIRECRACKERS'] },
  { label: 'Dust', categories: ['CONSTRUCTION_DUST', 'ROAD_DUST', 'STONE_CRUSHER_DUST'] },
  { label: 'Factories and engines', categories: ['INDUSTRIAL_EMISSION', 'BRICK_KILN', 'GENERATOR_SMOKE', 'VEHICULAR_CONGESTION'] },
  { label: 'Smell and chemicals', categories: ['FOUL_ODOUR', 'HAZARDOUS_CHEMICAL'] },
  { label: 'Something else', categories: ['OTHER'] },
] as const;

export const emissionLevels = [
  { value: 'LOW', label: 'Low', hint: 'Faint, comes and goes' },
  { value: 'MODERATE', label: 'Moderate', hint: 'Easy to see or smell' },
  { value: 'HIGH', label: 'High', hint: 'Thick, or hard to breathe' },
] as const;

export function reportPlace(report: CitizenReport): string {
  return [report.address_text, report.pincode].filter(Boolean).join(', ') || report.matched_place || formatCoordinates(report.location);
}

/** How far a report has got, in words a resident can follow. */
export function reportProgress(report: CitizenReport, incident?: Incident): string {
  if (incident?.status === 'RESOLVED') return 'RESOLVED';
  if (incident?.status === 'DISMISSED' || report.status === 'CLOSED') return 'CLOSED';
  if (report.incident_id) return 'CASE_OPENED';
  return report.status === 'SUBMITTED' ? 'RECEIVED' : 'BEING_CHECKED';
}
