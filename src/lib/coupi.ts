declare global {
  interface Window {
    Coupi?: {
      pay: (options: any) => Promise<any>;
    };
    CoupiCheckout?: any;
  }
}

export interface CoupiCheckoutOptions {
  amount?: number | string;
  paymentId?: string;
  orderId?: string;
  order_id?: string;
  currency?: string;
  name?: string;
  description?: string;
  customer?: {
    name?: string;
    fullName?: string;
    email?: string;
    phone?: string;
    phoneNumber?: string;
  };
  metadata?: Record<string, unknown>;
  apiUrl?: string;
  portalUrl?: string;
  key?: string;
  checkoutUrl?: string;
  handler?: (response: { status: string; order_id: string; amount_received?: number; utr?: string; payment_mode?: string }) => void;
  onSuccess?: (response: { status: string; order_id?: string; utr?: string; amount?: number }) => void;
  onFailed?: (response: { status: string; order_id?: string; reason?: string }) => void;
  onError?: (err: any) => void;
  onDismiss?: () => void;
  onClose?: () => void;
}

function hasCoupiSdk(): boolean {
  return typeof window !== 'undefined' &&
    typeof window.Coupi?.pay === 'function';
}

/**
 * Loads the same-origin COUPI SDK and validates that it actually registered
 * its public API. A script's load event alone is not proof that the SDK exists
 * (for example, a rewrite can return an HTML page with HTTP 200).
 */
export function loadCoupiScript(customScriptUrl?: string): Promise<boolean> {
  if (typeof window === 'undefined' || typeof document === 'undefined') {
    return Promise.resolve(false);
  }

  if (hasCoupiSdk()) return Promise.resolve(true);

  const scriptSrc = customScriptUrl || new URL('/coupi.js', window.location.origin).toString();

  return new Promise((resolve) => {
    let settled = false;
    // eslint-disable-next-line prefer-const
    let timeoutId: ReturnType<typeof setTimeout> | undefined;

    const finish = (loaded: boolean, script?: HTMLScriptElement) => {
      if (settled) return;
      settled = true;
      if (timeoutId) clearTimeout(timeoutId);
      if (script) {
        script.removeEventListener('load', onLoad);
        script.removeEventListener('error', onError);
      }
      resolve(loaded && hasCoupiSdk());
    };

    const onLoad = () => {
      // Allow the SDK's synchronous initialization to finish before checking globals.
      queueMicrotask(() => finish(hasCoupiSdk(), existingOrNewScript));
    };

    const onError = () => {
      console.error('[Coupi SDK] Failed to load COUPI checkout script:', scriptSrc);
      finish(false, existingOrNewScript);
    };

    let existingOrNewScript = document.querySelector<HTMLScriptElement>(
      `script[src="${scriptSrc}"]`
    ) || undefined;

    if (existingOrNewScript) {
      // If this tag already loaded but did not register the SDK, do not wait
      // forever for an event that has already fired.
      if (existingOrNewScript.dataset.coupiLoaded === 'true') {
        finish(hasCoupiSdk(), existingOrNewScript);
        return;
      }
      existingOrNewScript.addEventListener('load', onLoad, { once: true });
      existingOrNewScript.addEventListener('error', onError, { once: true });
    } else {
      existingOrNewScript = document.createElement('script');
      existingOrNewScript.src = scriptSrc;
      existingOrNewScript.async = true;
      existingOrNewScript.addEventListener('load', () => {
        existingOrNewScript!.dataset.coupiLoaded = 'true';
      }, { once: true });
      existingOrNewScript.addEventListener('load', onLoad, { once: true });
      existingOrNewScript.addEventListener('error', onError, { once: true });
      document.head.appendChild(existingOrNewScript);
    }

    timeoutId = setTimeout(() => {
      console.error('[Coupi SDK] Timed out loading COUPI checkout script:', scriptSrc);
      finish(false, existingOrNewScript);
    }, 10000);
  });
}

/**
 * Initializes and opens the responsive COUPI checkout modal.
 */
export async function openCoupiCheckout(options: CoupiCheckoutOptions): Promise<any> {
  const loaded = await loadCoupiScript();
  if (!loaded || !hasCoupiSdk()) {
    throw new Error(
      'COUPI checkout could not initialize. Please retry or choose SGPC Gateway.'
    );
  }

  return await window.Coupi!.pay(options);
}
