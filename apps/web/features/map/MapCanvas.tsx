'use client';

import { LocateFixed, X } from 'lucide-react';
import { useEffect, useMemo, useRef, useState } from 'react';
import type * as Leaflet from 'leaflet';
import { AqiReading, AqiScale, LoadingSkeleton, Segmented, horizonOptions } from '@/components/ui';
import { siteConfig } from '@/config/site';
import { useHotspots, useIncidents, useInterventions, useObservations, usePredictions, useSensors } from '@/hooks/use-data';
import { bandFor, latestReadings, riskOutOf100, severityColor, stationName } from '@/lib/aqi';
import { humanize } from '@/lib/format';
import { inEveryLanguage, useLabels } from '@/lib/labels';
import type { Coordinates, Sensor } from '@/types/api';

type Layers = { sensors: boolean; risk: boolean; predictions: boolean; interventions: boolean };
const layerLabels: Record<keyof Layers, string> = { sensors: 'Stations', risk: 'Risk', predictions: 'Forecast', interventions: 'Crews' };
const { lat, lng, zoom } = siteConfig.defaultMapCenter;

export function MapCanvas({ compact = false, query = '' }: { compact?: boolean; query?: string }) {
  const { language, t, date } = useLabels();
  // The markers below are drawn again when the language changes, not on every render.
  const translate = useRef(t);
  useEffect(() => { translate.current = t; });
  const [predictionHorizon, setPredictionHorizon] = useState(24);
  const sensorQuery = useSensors();
  const observationQuery = useObservations();
  const riskQuery = useHotspots();
  const predictionQuery = usePredictions(predictionHorizon);
  const interventionQuery = useInterventions();
  const incidentQuery = useIncidents();
  const [selected, setSelected] = useState<Sensor | null>(null);
  const [layers, setLayers] = useState<Layers>({ sensors: true, risk: true, predictions: false, interventions: true });
  const [mapReady, setMapReady] = useState(false);
  const [position, setPosition] = useState<Coordinates | null>(null);
  const [locationNote, setLocationNote] = useState<string | null>(null);
  const containerRef = useRef<HTMLDivElement>(null);
  const mapRef = useRef<Leaflet.Map | null>(null);
  const leafletRef = useRef<typeof Leaflet | null>(null);
  const overlaysRef = useRef<Leaflet.LayerGroup | null>(null);
  const framedRef = useRef(false);
  const sensors = useMemo(() => sensorQuery.data ?? [], [sensorQuery.data]);
  const readings = useMemo(() => latestReadings(observationQuery.data ?? []), [observationQuery.data]);
  const risks = useMemo(() => riskQuery.data ?? [], [riskQuery.data]);
  const predictions = useMemo(() => predictionQuery.data ?? [], [predictionQuery.data]);
  const incidents = useMemo(() => incidentQuery.data ?? [], [incidentQuery.data]);
  const interventions = useMemo(() => interventionQuery.data ?? [], [interventionQuery.data]);

  const needle = query.trim().toLowerCase();
  const match = useMemo(() => {
    if (!needle) return null;
    const sensor = sensors.find((item) => `${item.external_sensor_id} ${inEveryLanguage(stationName(item))}`.toLowerCase().includes(needle));
    if (sensor) return { name: stationName(sensor), location: sensor.location };
    const incident = incidents.find((item) => item.title.toLowerCase().includes(needle));
    return incident ? { name: incident.title, location: incident.location } : null;
  }, [needle, sensors, incidents]);

  useEffect(() => {
    if (sensorQuery.isLoading || !containerRef.current) return;
    let cancelled = false;
    void import('leaflet').then((L) => {
      if (cancelled || !containerRef.current) return;
      const map = L.map(containerRef.current, { zoomControl: false, scrollWheelZoom: !compact }).setView([lat, lng], zoom);
      map.attributionControl.setPrefix(false);
      L.tileLayer(process.env.NEXT_PUBLIC_OSM_TILE_URL || 'https://tile.openstreetmap.org/{z}/{x}/{y}.png', {
        attribution: '© OpenStreetMap contributors', maxZoom: 19,
      }).addTo(map);
      L.control.zoom({ position: 'topright', zoomInTitle: translate.current('Zoom in'), zoomOutTitle: translate.current('Zoom out') }).addTo(map);
      overlaysRef.current = L.layerGroup().addTo(map);
      leafletRef.current = L;
      mapRef.current = map;
      setMapReady(true);
    });
    return () => {
      cancelled = true;
      mapRef.current?.remove();
      mapRef.current = null;
      leafletRef.current = null;
      overlaysRef.current = null;
      framedRef.current = false;
      setMapReady(false);
    };
  }, [compact, sensorQuery.isLoading]);

  // Frame the stations once, so later refreshes never move a map someone is reading.
  useEffect(() => {
    const L = leafletRef.current;
    if (!mapReady || !L || framedRef.current || !sensors.length) return;
    framedRef.current = true;
    mapRef.current?.fitBounds(L.latLngBounds(sensors.map((sensor) => [sensor.location.latitude, sensor.location.longitude])), { padding: [48, 48], maxZoom: 13, animate: false });
  }, [mapReady, sensors]);

  useEffect(() => {
    const target = position ?? match?.location;
    if (mapReady && target) mapRef.current?.setView([target.latitude, target.longitude], 13);
  }, [mapReady, match, position]);

  useEffect(() => {
    const L = leafletRef.current;
    const overlays = overlaysRef.current;
    if (!mapReady || !L || !overlays) return;
    const label = (text: string) => { const element = document.createElement('span'); element.textContent = text; return element; };
    const t = translate.current;
    overlays.clearLayers();
    if (layers.risk) risks.forEach((risk) => {
      const color = severityColor(risk.severity);
      L.circleMarker([risk.location.latitude, risk.location.longitude], {
        radius: 20 + riskOutOf100(risk.risk_score) / 4, color, fillColor: color, fillOpacity: 0.16, weight: 1, opacity: 0.6,
      }).bindTooltip(label(`${t('Risk')}: ${t('{score} of 100', { score: riskOutOf100(risk.risk_score) })}, ${t(humanize(risk.severity)).toLowerCase()}`)).addTo(overlays);
    });
    if (layers.predictions) predictions.forEach((prediction) => {
      L.circleMarker([prediction.latitude, prediction.longitude], {
        radius: 28, color: bandFor(prediction.predicted_aqi).color, fill: true, fillOpacity: 0, weight: 2, dashArray: '4 4',
      }).bindTooltip(label(`${t('In {hours} h', { hours: predictionHorizon })}: AQI ${Math.round(prediction.predicted_aqi)}`)).addTo(overlays);
    });
    if (layers.sensors) sensors.forEach((sensor) => {
      const aqi = readings.get(sensor.id)?.aqi;
      const band = aqi == null ? null : bandFor(aqi);
      const text = `${t(stationName(sensor))}, ${band && aqi != null ? `AQI ${Math.round(aqi)}, ${t(band.label).toLowerCase()}` : t('No current reading').toLowerCase()}`;
      L.marker([sensor.location.latitude, sensor.location.longitude], {
        alt: text,
        icon: L.divIcon({ className: 'station-marker', iconSize: [40, 28], html: `<span style="background:${band?.color ?? '#232325'};color:${band?.on ?? '#a1a1a6'}">${aqi == null ? '–' : Math.round(aqi)}</span>` }),
      }).bindTooltip(label(text), { offset: [20, 0] }).on('click', () => setSelected(sensor)).addTo(overlays);
    });
    if (layers.interventions) interventions.forEach((intervention) => {
      const incident = incidents.find((item) => item.id === intervention.incident_id);
      if (!incident) return;
      const status = t(intervention.completed_at ? 'Completed' : intervention.executed_at ? 'On site' : 'Dispatched').toLowerCase();
      L.marker([incident.location.latitude, incident.location.longitude], {
        alt: `${t(humanize(intervention.intervention_type))}, ${status}`,
        icon: L.divIcon({ className: `crew-marker${intervention.completed_at ? ' is-done' : ''}`, iconSize: [12, 12], iconAnchor: [6, 30], html: '<span></span>' }),
      }).bindTooltip(label(`${t(humanize(intervention.intervention_type))}, ${status}`), { offset: [8, -24] }).addTo(overlays);
    });
    if (position) L.circleMarker([position.latitude, position.longitude], { radius: 7, color: '#141415', weight: 2, fillColor: '#7cc0f2', fillOpacity: 1 }).bindTooltip(label(t('Your location'))).addTo(overlays);
  }, [mapReady, layers, sensors, readings, risks, predictions, interventions, incidents, predictionHorizon, position, language]);

  const locate = () => {
    if (!navigator.geolocation) { setLocationNote('This browser cannot share a location'); return; }
    setLocationNote('Finding your location…');
    navigator.geolocation.getCurrentPosition(
      ({ coords }) => { setPosition({ latitude: coords.latitude, longitude: coords.longitude }); setLocationNote(null); },
      () => setLocationNote('Location is unavailable. Check the permission for this site.'),
      { timeout: 10_000 },
    );
  };

  const height = compact ? 'h-[360px] lg:h-[400px]' : 'h-[calc(100dvh-22rem)] min-h-[440px]';
  if (sensorQuery.isLoading) return <LoadingSkeleton className={height}/>;
  const reading = selected ? readings.get(selected.id) : undefined;
  const searchNote = needle ? (match ? t('Showing {name}', { name: t(match.name) }) : t('No station or incident matches “{text}”', { text: query.trim() })) : null;
  return <section className="panel overflow-hidden" aria-label={t('Air quality map')}>
    <div className="flex flex-wrap items-center gap-x-4 gap-y-2 border-b border-line px-4 py-3">
      <p className="mr-auto text-[13px] text-ink-2" role="status">{(locationNote && t(locationNote)) ?? searchNote ?? (sensors.length ? t('Stations reporting: {count} of {total}', { count: readings.size, total: sensors.length }) : t('No stations are connected yet'))}</p>
      {!compact && <button type="button" onClick={locate} className="secondary-button"><LocateFixed size={16}/>{t('My location')}</button>}
      <div role="group" aria-label={t('Map layers')} className="flex flex-wrap gap-1">{(Object.keys(layers) as (keyof Layers)[]).map((layer) => <button type="button" key={layer} aria-pressed={layers[layer]} onClick={() => setLayers((current) => ({ ...current, [layer]: !current[layer] }))} className={`h-8 rounded-lg border px-2.5 text-[13px] transition-colors ${layers[layer] ? 'border-line-strong bg-raised text-ink' : 'border-transparent text-ink-3 hover:text-ink'}`}>{t(layerLabels[layer])}</button>)}</div>
      {layers.predictions && <Segmented label="Forecast horizon" options={horizonOptions} value={predictionHorizon} onChange={setPredictionHorizon}/>}
    </div>
    <div className={`relative isolate ${height}`}>
      <div ref={containerRef} className="h-full w-full"/>
      {selected && <aside className="absolute left-3 top-3 z-[1000] w-64 rounded-lg border border-line-strong bg-card p-4 shadow-float">
        <div className="flex items-start justify-between gap-3"><p className="text-sm font-medium text-ink">{t(stationName(selected))}</p><button type="button" onClick={() => setSelected(null)} className="-m-1 rounded-md p-1 text-ink-3 hover:text-ink" aria-label={t('Close details')}><X size={16}/></button></div>
        {reading ? <><div className="mt-3"><AqiReading aqi={reading.aqi}/></div><dl className="mt-3 grid grid-cols-[auto_1fr] gap-x-4 gap-y-1 text-[13px]">{reading.pm25 != null && <><dt className="text-ink-3">PM2.5</dt><dd className="text-right text-ink-2">{reading.pm25.toFixed(1)} µg/m³</dd></>}<dt className="text-ink-3">{t('Read')}</dt><dd className="text-right text-ink-2">{date(reading.timestamp)}</dd><dt className="text-ink-3">{t('Quality')}</dt><dd className="text-right text-ink-2">{t(humanize(reading.quality_flag ?? 'UNSPECIFIED'))}</dd></dl></> : <p className="mt-3 text-[13px] text-ink-2">{t('No current reading')}</p>}
        <p className="mt-3 font-mono text-xs text-ink-3">{selected.external_sensor_id}</p>
      </aside>}
    </div>
    {!compact && <div className="flex items-start gap-4 border-t border-line px-4 pb-1 pt-3"><p className="-mt-1.5 shrink-0 text-[13px] leading-5 text-ink-2">{t('AQI, CPCB scale')}</p><div className="max-w-sm flex-1"><AqiScale/></div></div>}
  </section>;
}
