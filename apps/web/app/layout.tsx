import type { Metadata } from 'next';
import { IBM_Plex_Mono, IBM_Plex_Sans } from 'next/font/google';
// Leaflet first, so the map overrides in globals.css win.
import 'leaflet/dist/leaflet.css';
import '../styles/globals.css';
import { AppShell } from '@/components/app-shell';
import { Providers } from './providers';

const sans = IBM_Plex_Sans({ subsets: ['latin'], weight: ['400', '500', '600'], variable: '--font-sans' });
const mono = IBM_Plex_Mono({ subsets: ['latin'], weight: ['400', '500'], variable: '--font-mono' });

export const metadata: Metadata = {
  title: 'ClimaX, city air quality and response',
  description: 'Air quality readings, forecasts and incident response for city pollution teams, researchers and residents.',
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="en" className={`dark ${sans.variable} ${mono.variable}`}>
      <body className="min-h-screen">
        <Providers><AppShell>{children}</AppShell></Providers>
      </body>
    </html>
  );
}
