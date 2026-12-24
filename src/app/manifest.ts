import type { MetadataRoute } from 'next';

export const dynamic = 'force-static';

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: 'S.G.P.C. LEDGER',
    short_name: 'SGPC Ledger',
    description: 'Institutional Advance and Expense Management System',
    start_url: '/dashboard',
    display: 'standalone',
    background_color: '#ffffff',
    theme_color: '#1e3a8a',
    icons: [
      {
        src: 'https://picsum.photos/seed/sgpc/192/192',
        sizes: '192x192',
        type: 'image/png',
        purpose: 'maskable',
      },
      {
        src: 'https://picsum.photos/seed/sgpc/512/512',
        sizes: '512x512',
        type: 'image/png',
      },
    ],
  };
}
