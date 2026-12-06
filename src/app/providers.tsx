'use client';

import { useEffect } from 'react';
import { usePathname, useRouter } from 'next/navigation';
import { ThemeProvider } from '@/components/theme-provider';
import { Toaster } from '@/components/ui/toaster';
import { FirebaseClientProvider } from '@/firebase/client-provider';
import { NetworkStatusProvider } from '@/context/network-status-context';
import { LanguageProvider } from '@/context/language-context';
import { getDesktopEntryRedirect } from '@/lib/desktop-entry';
import { isElectronDesktopRuntime } from '@/lib/desktop-preferences';
import { NetworkWarningBanner } from '@/components/network/network-warning-banner';
import { ServiceWorkerRegister } from '@/components/pwa/service-worker-register';
import { UniversalLetterPopupDialog } from '@/components/ui/universal-letter-popup-dialog';
import { InAppDownloaderPreviewDialog } from '@/components/system/in-app-downloader-preview';
import { OtaUpdateDialog } from '@/components/system/ota-update-dialog';
import { DesktopRuntimeProvider } from '@/components/desktop/desktop-runtime-provider';
import { DesktopWindowManagerProvider } from '@/components/desktop/desktop-window-manager';

function DomReconciliationGuard() {
  useEffect(() => {
    if (typeof window === 'undefined' || typeof Node === 'undefined') return;
    const proto = Node.prototype as any;
    if (proto.__sgpcDomGuardInstalled) return;
    proto.__sgpcDomGuardInstalled = true;

    const origRemoveChild = Node.prototype.removeChild;
    Node.prototype.removeChild = function <T extends Node>(child: T): T {
      if (child && child.parentNode !== this) {
        return child;
      }
      return origRemoveChild.apply(this, arguments as any) as T;
    };

    const origInsertBefore = Node.prototype.insertBefore;
    Node.prototype.insertBefore = function <T extends Node>(newNode: T, referenceNode: Node | null): T {
      if (referenceNode && referenceNode.parentNode !== this) {
        return origInsertBefore.call(this, newNode, null) as T;
      }
      return origInsertBefore.apply(this, arguments as any) as T;
    };
  }, []);
  return null;
}

function DesktopEntryRedirect() {
  const pathname = usePathname();
  const router = useRouter();
  useEffect(() => {
    if (!pathname || !isElectronDesktopRuntime()) return;
    const destination = getDesktopEntryRedirect(pathname);
    if (destination) router.replace(destination);
  }, [pathname, router]);
  return null;
}

export function Providers({ children }: { children: React.ReactNode }) {
  return (
    <ThemeProvider
      attribute="class"
      defaultTheme="system"
      enableSystem
      disableTransitionOnChange
    >
      <LanguageProvider>
        <NetworkStatusProvider>
          <DesktopRuntimeProvider>
            <DesktopWindowManagerProvider>
              <DomReconciliationGuard />
              <DesktopEntryRedirect />
              <NetworkWarningBanner />
              <ServiceWorkerRegister />
              <FirebaseClientProvider>
                {children}
                <InAppDownloaderPreviewDialog />
              </FirebaseClientProvider>
              <Toaster />
              <UniversalLetterPopupDialog />
              <OtaUpdateDialog />
            </DesktopWindowManagerProvider>
          </DesktopRuntimeProvider>
        </NetworkStatusProvider>
      </LanguageProvider>
    </ThemeProvider>
  );
}

