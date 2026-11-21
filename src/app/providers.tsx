'use client';

import { ThemeProvider } from '@/components/theme-provider';
import { Toaster } from '@/components/ui/toaster';
import { FirebaseClientProvider } from '@/firebase/client-provider';
import { NetworkStatusProvider } from '@/context/network-status-context';
import { NetworkWarningBanner } from '@/components/network/network-warning-banner';
import { ServiceWorkerRegister } from '@/components/pwa/service-worker-register';
import { UniversalLetterPopupDialog } from '@/components/ui/universal-letter-popup-dialog';

export function Providers({ children }: { children: React.ReactNode }) {
  return (
    <ThemeProvider
      attribute="class"
      defaultTheme="system"
      enableSystem
      disableTransitionOnChange
    >
      <NetworkStatusProvider>
        <NetworkWarningBanner />
        <ServiceWorkerRegister />
        <FirebaseClientProvider>
          {children}
        </FirebaseClientProvider>
        <Toaster />
        <UniversalLetterPopupDialog />
      </NetworkStatusProvider>
    </ThemeProvider>
  );
}

