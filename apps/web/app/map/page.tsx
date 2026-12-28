'use client';

import { Suspense } from 'react';
import { useSearchParams } from 'next/navigation';
import { LoadingSkeleton, PageHeader } from '@/components/ui';
import { MapCanvas } from '@/features/map/MapCanvas';

function SearchableMap() {
  return <MapCanvas query={useSearchParams().get('q') ?? ''}/>;
}

export default function MapPage() {
  return <div className="page-wrap"><PageHeader title="Risk map" description="Station readings, risk areas and response crews. Select a station for its details."/><Suspense fallback={<LoadingSkeleton className="h-[440px]"/>}><SearchableMap/></Suspense></div>;
}
