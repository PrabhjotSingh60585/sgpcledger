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
  metadata?: Record<string, any>;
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

/**
 * Dynamically loads the COUPI browser SDK (/coupi.js) if not already present.
 */
export function loadCoupiScript(customScriptUrl?: string): Promise<boolean> {
  return new Promise((resolve) => {
    if (typeof window === 'undefined') {
      resolve(false);
      return;
    }

    if (window.Coupi && window.CoupiCheckout) {
      resolve(true);
      return;
    }

    const scriptSrc = customScriptUrl || '/coupi.js';
    const existing = document.querySelector(`script[src="${scriptSrc}"]`);
    if (existing) {
      existing.addEventListener('load', () => resolve(true));
      existing.addEventListener('error', () => resolve(false));
      return;
    }

    const script = document.createElement('script');
    script.src = scriptSrc;
    script.async = true;
    script.onload = () => resolve(true);
    script.onerror = () => {
      console.error('[Coupi SDK] Failed to load COUPI checkout script:', scriptSrc);
      resolve(false);
    };
    document.body.appendChild(script);
  });
}

/**
 * Initializes and opens the responsive COUPI checkout modal.
 */
export async function openCoupiCheckout(options: CoupiCheckoutOptions): Promise<any> {
  const loaded = await loadCoupiScript();
  if (!loaded || !window.Coupi) {
    throw new Error('COUPI PG script could not be loaded. Please ensure network connectivity.');
  }

  return await window.Coupi.pay(options);
}
