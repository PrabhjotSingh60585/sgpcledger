import type { Metadata, Viewport } from 'next';
// local font fallback
import './globals.css';
import './responsive-layout.css';
import '../styles/desktop-tokens.css';
import '../styles/desktop-navigation.css';
import { cn } from '@/lib/utils';
import { Providers } from './providers';
import { SpeedInsights } from '@vercel/speed-insights/next';

const inter = { variable: '--font-inter' };

export const metadata: Metadata = {
  title: 'SGPC Ledger | Institutional ERP Platform by Prabhjot Singh',
  description: 'SGPC Ledger is an independently developed institutional ERP platform by Prabhjot Singh, covering finance, accounting, fees, payroll, academic management, communications, procurement, reporting and multi-branch workflows. Prepared for institutional presentation and evaluation; formal SGPC adoption is subject to written confirmation.',
  metadataBase: new URL('https://www.sgpcledger.org'),
  alternates: { canonical: '/' },
  robots: { index: true, follow: true },
  openGraph: {
    title: 'SGPC Ledger | Institutional ERP Platform',
    description: 'An independently developed institutional ERP platform by Prabhjot Singh, prepared for institutional presentation and evaluation.',
    url: 'https://www.sgpcledger.org',
    siteName: 'SGPC Ledger',
    type: 'website',
  },
  twitter: {
    card: 'summary_large_image',
    title: 'SGPC Ledger | Institutional ERP Platform',
    description: 'Independently developed by Prabhjot Singh. Prepared for institutional presentation and evaluation.',
  },
  manifest: '/manifest.json',
  icons: {
    icon: [
      { url: '/favicon.ico' },
      { url: '/icon.png', sizes: '512x512', type: 'image/png' },
    ],
    apple: [
      { url: '/apple-touch-icon.png' }
    ]
  },
  appleWebApp: {
    capable: true,
    statusBarStyle: 'default',
    title: 'SGPC Ledger',
  },
  formatDetection: {
    telephone: false,
  },
};

export const viewport: Viewport = {
  themeColor: '#00171f',
  width: 'device-width',
  initialScale: 1,
  maximumScale: 1,
  userScalable: false,
  viewportFit: 'cover',
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en" translate="no" suppressHydrationWarning className="h-full notranslate">
      <head>
        <link rel="preconnect" href="https://fonts.googleapis.com" />
        <link rel="preconnect" href="https://fonts.gstatic.com" crossOrigin="anonymous" />
        <link href="https://fonts.googleapis.com/css2?family=Inter:wght@400;500;600;700;800;900&family=Roboto:wght@300;400;500;700;900&family=Noto+Sans+Gurmukhi:wght@400;500;600;700;800;900&family=Playfair+Display:wght@400;500;600;700;800;900&display=swap" rel="stylesheet" />
        <meta name="apple-mobile-web-app-capable" content="yes" />
        <meta name="apple-mobile-web-app-status-bar-style" content="black-translucent" />
      </head>
      <body className={cn('font-body antialiased h-full min-h-full overflow-x-hidden notranslate', inter.variable)} suppressHydrationWarning>
        <Providers>
          {children}
        </Providers>
        <SpeedInsights />
      </body>
    </html>
  );
}

