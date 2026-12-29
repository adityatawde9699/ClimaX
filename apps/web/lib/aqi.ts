import type { Coordinates, Observation, Sensor } from '@/types/api';

/** India's National AQI bands (CPCB). Every reading in the app uses this scale. */
export const aqiBands = [
  { max: 50, range: '0–50', label: 'Good', color: '#4cc38a', on: '#0f0f10', impact: 'Minimal impact' },
  { max: 100, range: '51–100', label: 'Satisfactory', color: '#a9c74f', on: '#0f0f10', impact: 'Minor breathing discomfort to sensitive people' },
  { max: 200, range: '101–200', label: 'Moderate', color: '#e9c84a', on: '#0f0f10', impact: 'Discomfort to people with lung, asthma or heart disease' },
  { max: 300, range: '201–300', label: 'Poor', color: '#ea8a3e', on: '#0f0f10', impact: 'Discomfort to most people on prolonged exposure' },
  { max: 400, range: '301–400', label: 'Very poor', color: '#e5484d', on: '#0f0f10', impact: 'Respiratory illness on prolonged exposure' },
  { max: Infinity, range: '401–500', label: 'Severe', color: '#a8324a', on: '#ffffff', impact: 'Affects healthy people, serious for those already ill' },
] as const;

export const bandIndex = (aqi: number) => aqiBands.findIndex((band) => Math.round(aqi) <= band.max);
export const bandFor = (aqi: number) => aqiBands[bandIndex(aqi)];

export function guidanceFor(aqi: number | null): string {
  if (aqi == null) return 'Waiting for sensor readings';
  if (aqi <= 50) return 'Outdoor activity is suitable for most people';
  if (aqi <= 100) return 'Sensitive groups should watch prolonged outdoor activity';
  if (aqi <= 200) return 'Sensitive groups should reduce prolonged outdoor exertion';
  return 'Limit time outdoors and follow active health advisories';
}

export type Reading = Observation & { aqi: number };

/** The API returns observations newest first, across all sensors. Keep the newest one per sensor. */
export function latestReadings(observations: Observation[]): Map<string, Reading> {
  const latest = new Map<string, Reading>();
  for (const item of observations) {
    if (item.aqi == null) continue;
    const known = latest.get(item.sensor_id);
    if (!known || Date.parse(item.timestamp) > Date.parse(known.timestamp)) latest.set(item.sensor_id, item as Reading);
  }
  return latest;
}

export function meanAqi(readings: Map<string, Reading>): number | null {
  if (!readings.size) return null;
  return Math.round([...readings.values()].reduce((sum, item) => sum + item.aqi, 0) / readings.size);
}

export const formatCoordinates = ({ latitude, longitude }: Coordinates) => `${latitude.toFixed(3)}, ${longitude.toFixed(3)}`;

/** Within roughly 1 km counts as the same place. */
export const samePlace = (a: Coordinates, b: Coordinates) => Math.abs(a.latitude - b.latitude) < 0.01 && Math.abs(a.longitude - b.longitude) < 0.01;

export const stationName = (sensor: Sensor) => sensor.location_name || sensor.external_sensor_id;

export function placeName(location: Coordinates, sensors: Sensor[]): string {
  const sensor = sensors.find((item) => samePlace(item.location, location));
  return sensor ? stationName(sensor) : formatCoordinates(location);
}

const severityColors: Record<string, string> = { LOW: '#85858b', MODERATE: '#e9c84a', HIGH: '#ea8a3e', VERY_HIGH: '#e5484d', CRITICAL: '#e5484d' };
export const severityColor = (severity: string) => severityColors[severity] ?? severityColors.LOW;

/** Risk scores arrive as 0–1 or 0–100 depending on the provider. Always show them out of 100. */
export const riskOutOf100 = (score: number) => Math.round(score <= 1 ? score * 100 : score);
