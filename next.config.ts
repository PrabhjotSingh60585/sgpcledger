try {
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  require('./scripts/patch-firestore-assert.js');
} catch (_) {}
import type {NextConfig} from 'next';
import path from 'path';

const nextConfig: NextConfig = {
  ...(process.env.VERCEL ? {} : { outputFileTracingRoot: path.join(__dirname) }),
  reactStrictMode: false, // CRITICAL: Disables double-rendering in dev mode to prevent Firebase Firestore ID:ca9 HMR crashes
  output: process.env.VERCEL ? undefined : 'standalone',
  // Keep Electron's loopback redirects on the same origin as its local session storage.
  skipMiddlewareUrlNormalize: true,
  compress: true,
  poweredByHeader: false,
  productionBrowserSourceMaps: false,
  compiler: {
    removeConsole: process.env.NODE_ENV === 'production' ? { exclude: ['error', 'warn'] } : false,
  },
  // Vercel's Node launcher imports these before any route runs. The build
  // trace guard also discovers other installed production runtime externals.
  outputFileTracingIncludes: {
    '/*': [
      './node_modules/next/dist/compiled/next-server/*.runtime.prod.js',
      './node_modules/next/dist/compiled/source-map/**/*',
      './node_modules/next/dist/compiled/stacktrace-parser/**/*',
      './node_modules/next/dist/compiled/babel-code-frame/**/*',
      './node_modules/next/dist/server/app-render/work-unit-async-storage.external.js',
      './node_modules/next/dist/shared/lib/router/utils/**/*',
      './node_modules/jwks-rsa/**/*',
      './node_modules/jose/**/*',
      './node_modules/lru-memoizer/**/*',
      './node_modules/@js-sdsl/**/*',
      './node_modules/google-auth-library/**/*',
      './node_modules/nodemailer/**/*',
    ],
  },
  outputFileTracingExcludes: {
    '*': [
      'node_modules/@types/**',
      'assets/**',
      'dist/**',
      'public/assets/**',
      'scripts/**',
      'docs/**',
      'extracted_budget_2026_27/**',
      'coupi-pg/**',
      'Api_Realtime.com/**',
    ],
  },
  serverExternalPackages: ['nodemailer', 'firebase-admin', 'firebase-admin/app', 'firebase-admin/auth', 'firebase-admin/firestore', 'mysql2', 'node-zklib'],
  experimental: {
    // The custom webpack callback opts out of Next.js's automatic build worker.
    // Restore process isolation on Vercel so compilation memory is released before
    // TypeScript validation; keep static generation concurrency within the 8 GB worker.
    ...(process.env.VERCEL === '1' ? {
      webpackBuildWorker: true,
      webpackMemoryOptimizations: true,
      cpus: 1,
    } : {}),
    serverActions: {
      allowedOrigins: [
        'localhost:34567',
        '127.0.0.1:34567',
        'localhost:3000',
        '127.0.0.1:3000',
        'localhost:3001',
        '127.0.0.1:3001',
        'localhost:3002',
        '127.0.0.1:3002',
        'localhost:8080',
        '127.0.0.1:8080',
        'localhost',
        '127.0.0.1',
        '*.firebaseapp.com',
        '*.web.app',
        '*.vercel.app',
        '*.apphosting.dev',
        'sgpcledger.org',
        '*.sgpcledger.org',
        'www.sgpcledger.org',
      ],
    },
    optimizePackageImports: [
      'lucide-react',
      'date-fns',
      'recharts',
      'cmdk',
      '@tanstack/react-table',
      '@radix-ui/react-dialog',
      '@radix-ui/react-select',
      '@radix-ui/react-popover',
      '@radix-ui/react-tabs',
      '@radix-ui/react-dropdown-menu',
      '@radix-ui/react-tooltip',
      '@radix-ui/react-avatar',
      '@radix-ui/react-accordion',
      '@radix-ui/react-alert-dialog',
      '@radix-ui/react-checkbox',
      '@radix-ui/react-scroll-area',
      '@radix-ui/react-separator',
      '@radix-ui/react-switch',
      '@radix-ui/react-label',
      '@radix-ui/react-radio-group',
      '@radix-ui/react-slider',
      '@radix-ui/react-toast',
      '@radix-ui/react-menubar',
      '@radix-ui/react-collapsible',
      '@radix-ui/react-progress',
      'class-variance-authority',
      'clsx',
      'tailwind-merge',
    ],
  },
  /* config options here */
  async rewrites() {
    return [
      {
        source: '/Default.aspx',
        destination: '/api/biometric/realtime-fkweb',
      },
      {
        source: '/FK_server/Default.aspx',
        destination: '/api/biometric/realtime-fkweb',
      },
      {
        source: '/fk_server/Default.aspx',
        destination: '/api/biometric/realtime-fkweb',
      },
      {
        source: '/RealtimeBioConnect.asmx',
        destination: '/api/biometric/realtime-fkweb',
      },
      {
        source: '/index.php',
        destination: '/api/biometric/realtime-fkweb',
      },
      {
        source: '/iclock/:path*.aspx',
        destination: '/iclock/:path*',
      },
    ];
  },
  async redirects() {
    return [
      ...['/dashboard/accounts/tally-integration', '/dashboard/tally-import-sync'].map(source => ({
        source, destination: '/dashboard/accounting-integration?workspace=tally', permanent: false,
      })),
      {
        source: '/SGPC_Ledger_Complete_Enterprise_User_Manual_English.pdf',
        destination: '/SGPC_Ledger_Enterprise_User_Manual.pdf',
        permanent: true,
      },
    ];
  },
  eslint: {
    ignoreDuringBuilds: true,
  },
  typescript: {
    ignoreBuildErrors: false,
  },
  images: {
    remotePatterns: [
      {
        protocol: 'https',
        hostname: 'placehold.co',
        port: '',
        pathname: '/**',
      },
      {
        protocol: 'https',
        hostname: 'images.unsplash.com',
        port: '',
        pathname: '/**',
      },
      {
        protocol: 'https',
        hostname: 'picsum.photos',
        port: '',
        pathname: '/**',
      },
    ],
  },
  webpack: (config, { isServer }) => {
    config.resolve.fallback = {
      ...config.resolve.fallback,
      '@aws-sdk/client-s3': false,
    };
    if (!isServer) {
      config.resolve.fallback = {
        ...config.resolve.fallback,
        '@aws-sdk/client-s3': false,
        fs: false,
        path: false,
        os: false,
        child_process: false,
        net: false,
        tls: false,
        dns: false,
        async_hooks: false,
        stream: false,
        crypto: false,
        process: false,
        util: false,
        buffer: false,
        'node:fs': false,
        'node:path': false,
        'node:tls': false,
        'node:net': false,
        'node:stream': false,
        'node:crypto': false,
        'node:os': false,
      };
    }
    return config;
  },
};

export default nextConfig;
