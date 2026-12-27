import type { Metadata, Viewport } from 'next';
import localFont from 'next/font/local';
import './globals.css';

const display = localFont({ src: './fonts/unbounded.woff2', weight: '200 900', variable: '--font-display' });
const sans = localFont({ src: './fonts/figtree.woff2', weight: '300 900', variable: '--font-sans' });

const host = process.env.VERCEL_PROJECT_PRODUCTION_URL;
const title = "Awwcam: your phone, but it's 2005";
const description = 'A free camera app with 18 digicam and film looks. This page runs on them too: pick a look, take pictures of it, and step into the photobooth.';

export const metadata: Metadata = {
  metadataBase: new URL(host ? `https://${host}` : 'http://localhost:3210'),
  title,
  description,
  openGraph: { title, description, type: 'website', url: '/' },
  twitter: { card: 'summary_large_image' },
};

export const viewport: Viewport = { themeColor: '#ffadc9' };

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" className={`${display.variable} ${sans.variable}`} data-tone="light">
      <body>{children}</body>
    </html>
  );
}
