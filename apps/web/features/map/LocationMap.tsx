'use client';

import { useEffect, useRef } from 'react';
import { useLabels } from '@/lib/labels';
import type { Coordinates } from '@/types/api';

/** One place on a small map, with no layers or controls to learn. */
export function LocationMap({ location }: { location: Coordinates }) {
  const { t } = useLabels();
  const container = useRef<HTMLDivElement>(null);
  const { latitude, longitude } = location;
  useEffect(() => {
    let remove: (() => void) | undefined;
    let cancelled = false;
    void import('leaflet').then((L) => {
      if (cancelled || !container.current) return;
      const map = L.map(container.current, { scrollWheelZoom: false, dragging: !L.Browser.mobile }).setView([latitude, longitude], 15);
      map.attributionControl.setPrefix(false);
      L.tileLayer(process.env.NEXT_PUBLIC_OSM_TILE_URL || 'https://tile.openstreetmap.org/{z}/{x}/{y}.png', { attribution: '© OpenStreetMap contributors', maxZoom: 19 }).addTo(map);
      L.circleMarker([latitude, longitude], { radius: 9, color: '#141415', weight: 2, fillColor: '#e5484d', fillOpacity: 1 }).addTo(map);
      remove = () => map.remove();
    });
    return () => { cancelled = true; remove?.(); };
  }, [latitude, longitude]);
  return <div className="relative isolate h-48"><div ref={container} role="region" aria-label={t('Map of the incident')} className="h-full w-full"/></div>;
}
