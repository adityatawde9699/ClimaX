import type { Metadata } from 'next';
import { IBM_Plex_Mono, IBM_Plex_Sans, IBM_Plex_Sans_Devanagari } from 'next/font/google';
// Leaflet first, so the map overrides in globals.css win.
import 'leaflet/dist/leaflet.css';
import '../styles/globals.css';
import { AppShell } from '@/components/app-shell';
import { Providers } from './providers';

const sans = IBM_Plex_Sans({ subsets: ['latin'], weight: ['400', '500', '600'], variable: '--font-sans' });
const mono = IBM_Plex_Mono({ subsets: ['latin'], weight: ['400', '500'], variable: '--font-mono' });
// Marathi labels. Fetched by the browser only when Devanagari text is on the page.
const devanagari = IBM_Plex_Sans_Devanagari({ subsets: ['devanagari'], weight: ['400', '500', '600'], variable: '--font-devanagari', preload: false });

export const metadata: Metadata = {
  title: 'ClimaX, from pollution incident to cleaner air',
  description: 'ClimaX helps cities investigate, dispatch, mitigate and resolve pollution incidents.',
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="en" className={`dark ${sans.variable} ${mono.variable} ${devanagari.variable}`}>
      <body className="min-h-screen">
        <Providers><AppShell>{children}</AppShell></Providers>
      </body>
    </html>
  );
}
