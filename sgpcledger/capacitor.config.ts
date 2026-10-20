import type { CapacitorConfig } from '@capacitor/cli';

const config: CapacitorConfig = {
  appId: 'com.sgpcledger.app',
  appName: 'SGPC Ledger',
  webDir: 'public',
  server: {
    allowNavigation: ['https://sgpcledger.org', 'https://*.sgpcledger.org', 'https://localhost:34567', 'http://127.0.0.1:34567'],
    cleartext: false,
    androidScheme: 'https',
  },
  android: {
    allowMixedContent: true,
    captureInput: true,
    webContentsDebuggingEnabled: false,
  },
};

export default config;
