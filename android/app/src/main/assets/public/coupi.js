/**
 * COUPI PG V2 — Universal One-Script Integration SDK
 *
 * Official Distributable Browser Script (coupi.js / coupi-checkout.js)
 * Provides zero-JavaScript button configuration [data-coupi-pay] and programmatic Coupi.pay({...})
 * Launches the responsive iframe checkout modal with background blur.
 * Emits normalized browser payment events and manages checkout modal lifecycle.
 *
 * IMPORTANT SECURITY NOTE:
 * Browser events and client-side callbacks are strictly for UI and user experience.
 * Authoritative proof of payment MUST ALWAYS come from server-to-server HMAC-SHA256 signed webhooks.
 */

(function (globalScope) {
  'use strict';

  // Prevent multiple initializations
  if (globalScope.__COUPI_SDK_INITIALIZED__) {
    return;
  }
  globalScope.__COUPI_SDK_INITIALIZED__ = true;

  const isBrowser = typeof window !== 'undefined' && typeof document !== 'undefined';

  /**
   * Helper: extract configuration from the <script> tag loading this file.
   */
  function getScriptConfig() {
    if (!isBrowser) return {};

    const script = document.currentScript ||
      document.querySelector('script[src*="coupi.js"], script[src*="coupi-checkout.js"], script[src*="coupi.js"], script[src*="coupi-checkout.js"]');

    if (!script) return {};

    let scriptUrl = '';
    try {
      scriptUrl = new URL(script.src, window.location.href);
    } catch (e) { }

    const origin = scriptUrl ? scriptUrl.origin : (window.location.protocol + '//' + window.location.hostname + ':7000');

    return {
      key: script.getAttribute('data-coupi-key') || script.getAttribute('data-coupi-key') || script.getAttribute('data-key') || script.getAttribute('data-merchant-id') || '',
      apiUrl: script.getAttribute('data-api-url') || origin,
      portalUrl: script.getAttribute('data-portal-url') || script.getAttribute('data-checkout-url') || origin,
      currency: script.getAttribute('data-currency') || 'INR',
      name: script.getAttribute('data-name') || 'SGPC Institution',
      themeColor: script.getAttribute('data-theme-color') || '#0b63e5',
      successUrl: script.getAttribute('data-success-url') || '',
      failedUrl: script.getAttribute('data-failed-url') || '',
      suspiciousUrl: script.getAttribute('data-suspicious-url') || '',
      expiredUrl: script.getAttribute('data-expired-url') || '',
      cancelledUrl: script.getAttribute('data-cancelled-url') || ''
    };
  }

  const scriptConfig = getScriptConfig();

  /**
   * CoupiCheckout class
   */
  class CoupiCheckout {
    constructor(options = {}) {
      const defaultPortal = isBrowser
        ? (scriptConfig.portalUrl || window.location.origin)
        : 'http://localhost:7000';

      const defaultApi = isBrowser
        ? (scriptConfig.apiUrl || window.location.origin)
        : 'http://localhost:6100';

      this.options = Object.assign({
        key: scriptConfig.key || '',
        order_id: '',
        orderId: '',
        amount: 0,
        currency: scriptConfig.currency || 'INR',
        name: scriptConfig.name || 'SGPC Institution',
        description: 'Fee Payment',
        customer: {},
        metadata: {},
        paymentId: '',
        checkoutUrl: '',
        portalUrl: defaultPortal,
        apiUrl: defaultApi,
        theme: { color: scriptConfig.themeColor || '#0b63e5' },
        handler: null,
        onSuccess: null,
        onFailed: null,
        onPaymentFailed: null,
        onSuspicious: null,
        onExpired: null,
        onCancelled: null,
        onClose: null,
        successUrl: scriptConfig.successUrl || '',
        failedUrl: scriptConfig.failedUrl || '',
        suspiciousUrl: scriptConfig.suspiciousUrl || '',
        expiredUrl: scriptConfig.expiredUrl || '',
        cancelledUrl: scriptConfig.cancelledUrl || ''
      }, options);

      // Normalize order ID
      if (!this.options.orderId && this.options.order_id) {
        this.options.orderId = this.options.order_id;
      }
      if (!this.options.order_id && this.options.orderId) {
        this.options.order_id = this.options.orderId;
      }

      this.isOpen = false;
      this.backdrop = null;
      this.container = null;
      this.iframe = null;

      this._handleMessage = this._handleMessage.bind(this);
    }

    /**
     * Primary static programmatic entry point: Coupi.pay(options)
     */
    static async pay(options = {}) {
      const instance = new CoupiCheckout(options);

      // If checkoutUrl is already provided, open modal directly
      if (instance.options.checkoutUrl) {
        instance.open();
        return instance;
      }

      // If paymentId is already provided, construct checkoutUrl and open
      if (instance.options.paymentId) {
        instance.options.checkoutUrl = `${instance.options.portalUrl}/checkout/${instance.options.paymentId}`;
        instance.open();
        return instance;
      }

      // Otherwise, call COUPI PG or native API to create the payment session
      try {
        const orderId = instance.options.orderId || `ORDER-${Date.now()}`;
        instance.options.orderId = orderId;
        instance.options.order_id = orderId;

        const customer = instance.options.customer || {};
        const custPayload = {
          fullName: customer.name || customer.fullName || '',
          email: customer.email || '',
          phoneNumber: customer.phone || customer.phoneNumber || customer.mobileNumber || ''
        };

        const createRes = await fetch(`${instance.options.apiUrl}/api/v1/payments`, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            ...(instance.options.key ? { 'X-Merchant-Id': instance.options.key } : {})
          },
          body: JSON.stringify({
            orderId: orderId,
            amount: instance.options.amount,
            currency: instance.options.currency || 'INR',
            customer: (custPayload.email || custPayload.phoneNumber || custPayload.fullName) ? custPayload : undefined,
            description: instance.options.description,
            metadata: instance.options.metadata,
            returnUrl: instance.options.successUrl || undefined
          })
        });

        const data = await createRes.json();
        if (!createRes.ok || !data.checkoutUrl) {
          const errMsg = data.error || data.message || `Failed to create payment session (HTTP ${createRes.status})`;
          const failResult = {
            status: 'FAILED',
            order_id: orderId,
            reason: errMsg,
            error: errMsg
          };
          CoupiCheckout._emitEvent('coupi:payment:failed', failResult);
          CoupiCheckout._emitEvent('coupi:payment:result', failResult);
          if (typeof instance.options.onFailed === 'function') instance.options.onFailed(failResult);
          if (typeof instance.options.onPaymentFailed === 'function') instance.options.onPaymentFailed(failResult);
          throw new Error(errMsg);
        }

        instance.options.paymentId = data.paymentId;
        instance.options.checkoutUrl = data.checkoutUrl;
        instance.open();
        return instance;
      } catch (err) {
        console.error('[CouPI JS] Payment initialization error:', err.message);
        throw err;
      }
    }

    /**
     * Backward-compatible static entry point: CoupiCheckout.open(options)
     */
    static open(options) {
      const instance = new CoupiCheckout(options);
      instance.open();
      return instance;
    }

    /**
     * Opens the responsive iframe checkout modal
     */
    open() {
      if (!isBrowser) {
        console.warn('CoupiCheckout.open() can only be invoked in a browser DOM environment.');
        return;
      }
      if (this.isOpen) return;
      this.isOpen = true;

      CoupiCheckout._ensureStyles();

      let targetUrl = '';
      if (this.options.checkoutUrl) {
        targetUrl = this.options.checkoutUrl;
      } else if (this.options.paymentId) {
        targetUrl = `${this.options.portalUrl}/checkout/${this.options.paymentId}`;
      } else {
        targetUrl = `${this.options.portalUrl}/pay/demo`;
      }

      // If running on localhost / 127.0.0.1 and targetUrl points to remote domain, normalize to localhost host
      if (isBrowser && (window.location.hostname === 'localhost' || window.location.hostname === '127.0.0.1')) {
        if (targetUrl.includes('coupi.local')) {
          try {
            const parsed = new URL(targetUrl);
            targetUrl = `${window.location.protocol}//${window.location.host}${parsed.pathname}${parsed.search}`;
          } catch {}
        }
      }

      // Add embedded flag and custom params
      const sep = targetUrl.includes('?') ? '&' : '?';
      targetUrl = `${targetUrl}${sep}embedded=1`;

      if (this.options.amount) {
        targetUrl += `&customAmount=${encodeURIComponent(this.options.amount)}`;
      }
      if (this.options.name) {
        targetUrl += `&customName=${encodeURIComponent(this.options.name)}`;
      }

      this._injectModal(targetUrl);
      window.addEventListener('message', this._handleMessage);
    }

    /**
     * Closes the checkout modal
     */
    close(callback) {
      if (!isBrowser || !this.isOpen) return;
      this.isOpen = false;

      window.removeEventListener('message', this._handleMessage);

      if (this.container) {
        this.container.classList.remove('active');
        this.container.classList.add('closing');
      }
      if (this.backdrop) {
        this.backdrop.classList.remove('active');
      }

      setTimeout(() => {
        if (this.backdrop && this.backdrop.parentNode) {
          this.backdrop.parentNode.removeChild(this.backdrop);
        }
        this.backdrop = null;
        this.container = null;
        this.iframe = null;

        if (typeof this.options.onClose === 'function') {
          this.options.onClose();
        }
        if (typeof callback === 'function') {
          callback();
        }
      }, 350);
    }

    _injectModal(targetUrl) {
      const backdrop = document.createElement('div');
      backdrop.className = 'coupi-checkout-backdrop';

      const container = document.createElement('div');
      container.className = 'coupi-checkout-container';

      const closeBtn = document.createElement('button');
      closeBtn.className = 'coupi-checkout-close-btn';
      closeBtn.innerHTML = '✕';
      closeBtn.title = 'Close Checkout';
      closeBtn.type = 'button';
      closeBtn.onclick = () => {
        try {
          if (iframe && iframe.contentWindow) {
            iframe.contentWindow.postMessage({ event: 'coupi.request_cancel' }, '*');
            return;
          }
        } catch (err) { }
        this._dispatchCancelled();
        this.close();
      };

      const iframe = document.createElement('iframe');
      iframe.className = 'coupi-checkout-iframe';
      iframe.src = targetUrl;
      iframe.allow = 'payment';

      container.appendChild(closeBtn);
      container.appendChild(iframe);
      backdrop.appendChild(container);
      document.body.appendChild(backdrop);

      backdrop.classList.add('active');
      container.classList.add('active');

      this.backdrop = backdrop;
      this.container = container;
      this.iframe = iframe;

      const stopOutsideDismiss = (e) => {
        if (e.target === backdrop) {
          e.preventDefault();
          e.stopPropagation();
          if (e.stopImmediatePropagation) e.stopImmediatePropagation();
          return false;
        }
      };
      backdrop.addEventListener('click', stopOutsideDismiss, true);
      backdrop.addEventListener('touchstart', stopOutsideDismiss, { passive: false, capture: true });
      backdrop.addEventListener('touchend', stopOutsideDismiss, { passive: false, capture: true });
      backdrop.addEventListener('touchmove', stopOutsideDismiss, { passive: false, capture: true });
      backdrop.addEventListener('pointerdown', stopOutsideDismiss, true);
      backdrop.addEventListener('pointerup', stopOutsideDismiss, true);
      backdrop.addEventListener('mousedown', stopOutsideDismiss, true);
      backdrop.addEventListener('mouseup', stopOutsideDismiss, true);
    }

    _handleMessage(e) {
      if (!e.data || typeof e.data !== 'object') return;

      const event = e.data.event;

      if (event === 'coupi.payment_success' || event === 'coupi.payment_success') {
        const payload = e.data.data || {};
        const result = {
          status: 'SUCCESS',
          order_id: payload.orderId || this.options.orderId || this.options.order_id,
          payment_mode: payload.method || 'UPI',
          amount_received: Number(payload.amount || this.options.amount || 0),
          utr: payload.bankRef || payload.utr || payload.reference || '',
          timestamp: payload.completedAt || new Date().toISOString(),
          metadata: payload.metadata || this.options.metadata || {},
          raw: payload
        };

        CoupiCheckout._emitEvent('coupi:payment:success', result);
        CoupiCheckout._emitEvent('coupi:payment:result', result);

        if (typeof this.options.handler === 'function') {
          this.options.handler(result);
        }
        if (typeof this.options.onSuccess === 'function') {
          this.options.onSuccess(result);
        }

        setTimeout(() => {
          this.close(() => {
            if (this.options.successUrl) {
              const delim = this.options.successUrl.includes('?') ? '&' : '?';
              window.location.href = `${this.options.successUrl}${delim}order_id=${encodeURIComponent(result.order_id)}&amount=${encodeURIComponent(result.amount_received)}&utr=${encodeURIComponent(result.utr)}`;
            }
          });
        }, 1500);
      } else if (event === 'coupi.payment_failed' || event === 'coupi.payment_failed') {
        const payload = e.data.data || e.data || {};
        const result = {
          status: 'FAILED',
          order_id: payload.orderId || this.options.orderId || this.options.order_id,
          payment_mode: payload.method || 'UPI',
          amount_received: 0,
          utr: '',
          reason: payload.reason || payload.status || 'PAYMENT_FAILED',
          timestamp: new Date().toISOString(),
          metadata: payload.metadata || this.options.metadata || {},
          raw: payload
        };

        CoupiCheckout._emitEvent('coupi:payment:failed', result);
        CoupiCheckout._emitEvent('coupi:payment:result', result);

        if (typeof this.options.onFailed === 'function') {
          try { this.options.onFailed(result); } catch (err) { }
        }
        if (typeof this.options.onPaymentFailed === 'function') {
          try { this.options.onPaymentFailed(result); } catch (err) { }
        }

        this.close(() => {
          if (this.options.failedUrl) {
            const delim = this.options.failedUrl.includes('?') ? '&' : '?';
            window.location.href = `${this.options.failedUrl}${delim}order_id=${encodeURIComponent(result.order_id)}&reason=${encodeURIComponent(result.reason)}`;
          } else if (payload.redirectUrl && payload.redirectUrl !== window.location.href && !payload.redirectUrl.includes('/checkout')) {
            window.location.href = payload.redirectUrl;
          }
        });
      } else if (
        event === 'coupi.modal_close' || event === 'coupi.close' || event === 'coupi.cancel' || event === 'coupi.payment_cancelled'
      ) {
        this._dispatchCancelled();
        const redirectUrl = e.data.redirectUrl;
        this.close(() => {
          if (this.options.cancelledUrl) {
            const delim = this.options.cancelledUrl.includes('?') ? '&' : '?';
            window.location.href = `${this.options.cancelledUrl}${delim}order_id=${encodeURIComponent(this.options.orderId || '')}`;
          } else if (redirectUrl && redirectUrl !== window.location.href && !redirectUrl.includes('/checkout')) {
            window.location.href = redirectUrl;
          }
        });
      }
    }

    _dispatchCancelled() {
      const result = {
        status: 'CANCELLED',
        order_id: this.options.orderId || this.options.order_id,
        timestamp: new Date().toISOString()
      };
      CoupiCheckout._emitEvent('coupi:payment:cancelled', result);
      CoupiCheckout._emitEvent('coupi:payment:result', result);

      if (typeof this.options.onCancelled === 'function') {
        try { this.options.onCancelled(result); } catch (e) { }
      }
    }

    static _emitEvent(name, detail) {
      if (!isBrowser) return;
      try {
        const ev = new CustomEvent(name, { detail, bubbles: true, cancelable: true });
        window.dispatchEvent(ev);
        document.dispatchEvent(ev);
      } catch (e) { }
    }

    /**
     * Handles clicks on elements with [data-coupi-pay] attribute
     */
    static handleButtonClick(btn) {
      if (!btn) return;

      const orderId = btn.getAttribute('data-coupi-order-id') || btn.getAttribute('data-order-id') || `ORDER-${Date.now()}`;
      const amount = btn.getAttribute('data-coupi-amount') || btn.getAttribute('data-amount') || '0';
      const currency = btn.getAttribute('data-coupi-currency') || btn.getAttribute('data-currency') || scriptConfig.currency || 'INR';
      const name = btn.getAttribute('data-coupi-name') || btn.getAttribute('data-name') || scriptConfig.name || 'SGPC Institution';
      const description = btn.getAttribute('data-coupi-description') || btn.getAttribute('data-description') || 'Fee Payment';

      const customer = {
        name: btn.getAttribute('data-coupi-customer-name') || btn.getAttribute('data-customer-name') || '',
        email: btn.getAttribute('data-coupi-customer-email') || btn.getAttribute('data-customer-email') || '',
        phone: btn.getAttribute('data-coupi-customer-phone') || btn.getAttribute('data-customer-phone') || btn.getAttribute('data-customer-mobile') || ''
      };

      let metadata = {};
      const rawMeta = btn.getAttribute('data-metadata');
      if (rawMeta) {
        try {
          metadata = JSON.parse(rawMeta);
        } catch (e) {
          metadata = { raw: rawMeta };
        }
      }
      for (const attr of btn.attributes) {
        if (attr.name.startsWith('data-meta-')) {
          const key = attr.name.slice(10);
          metadata[key] = attr.value;
        }
      }

      CoupiCheckout.pay({
        order_id: orderId,
        orderId: orderId,
        amount: amount,
        currency: currency,
        name: name,
        description: description,
        customer: customer,
        metadata: metadata,
        checkoutUrl: btn.getAttribute('data-checkout-url') || '',
        paymentId: btn.getAttribute('data-payment-id') || '',
        successUrl: btn.getAttribute('data-success-url') || scriptConfig.successUrl || '',
        failedUrl: btn.getAttribute('data-failed-url') || scriptConfig.failedUrl || ''
      }).catch(err => {
        console.error('[CouPI JS] Pay error:', err);
      });
    }

    static _ensureStyles() {
      if (!isBrowser) return;
      let styleEl = document.getElementById('coupi-checkout-styles');
      if (!styleEl) {
        styleEl = document.createElement('style');
        styleEl.id = 'coupi-checkout-styles';
        document.head.appendChild(styleEl);
      }
      styleEl.textContent = `
        .coupi-checkout-backdrop {
          position: fixed;
          top: 0;
          left: 0;
          width: 100vw;
          width: 100%;
          height: 100vh;
          height: 100dvh;
          height: 100%;
          background: rgba(12, 35, 64, 0.76);
          backdrop-filter: blur(6px);
          -webkit-backdrop-filter: blur(6px);
          z-index: 2147483640;
          display: flex;
          align-items: center;
          justify-content: center;
          opacity: 0;
          transition: opacity 0.25s ease-out;
          touch-action: pan-y;
          overscroll-behavior: contain;
          user-select: none;
          -webkit-user-select: none;
          -webkit-tap-highlight-color: transparent;
        }
        .coupi-checkout-backdrop.active {
          opacity: 1;
        }
        .coupi-checkout-container {
          position: relative;
          width: 440px;
          max-width: 95vw;
          height: 680px;
          max-height: 92vh;
          background: #ffffff;
          border-radius: 14px;
          box-shadow: 0 25px 65px rgba(0, 0, 0, 0.5);
          overflow: hidden;
          transform: translateY(20px) scale(0.98);
          transition: transform 0.3s cubic-bezier(0.16, 1, 0.3, 1);
          display: flex;
          flex-direction: column;
          touch-action: auto !important;
          user-select: auto !important;
          -webkit-user-select: auto !important;
        }
        .coupi-checkout-container.active {
          transform: translateY(0) scale(1);
        }
        .coupi-checkout-container.closing {
          transform: translateY(20px) scale(0.96);
        }
        .coupi-checkout-iframe {
          width: 100%;
          height: 100%;
          border: none;
          flex: 1;
          background: #ffffff;
          touch-action: auto !important;
        }
        .coupi-checkout-close-btn {
          position: absolute;
          top: 14px;
          right: 14px;
          width: 28px;
          height: 28px;
          border-radius: 50%;
          background: rgba(255, 255, 255, 0.2);
          border: none;
          color: #ffffff;
          font-size: 14px;
          cursor: pointer;
          z-index: 10;
          display: flex;
          align-items: center;
          justify-content: center;
          transition: background 0.15s;
        }
        .coupi-checkout-close-btn:hover {
          background: rgba(255, 255, 255, 0.4);
        }

        @media (min-width: 768px) {
          .coupi-checkout-container {
            width: 900px;
            max-width: 95vw;
            height: 600px;
            max-height: 92vh;
            border-radius: 16px;
            box-shadow: 0 30px 80px rgba(0, 0, 0, 0.45);
          }
          .coupi-checkout-close-btn {
            display: none;
          }
        }

        @media (max-width: 767px) {
          .coupi-checkout-backdrop {
            position: fixed !important;
            inset: 0 !important;
            width: 100vw !important;
            height: 100vh !important;
            display: flex !important;
            align-items: flex-end !important;
            justify-content: center !important;
          }
          .coupi-checkout-container {
            width: 100vw !important;
            max-width: 100vw !important;
            height: 90vh !important;
            height: 90dvh !important;
            border-bottom-left-radius: 0 !important;
            border-bottom-right-radius: 0 !important;
            border-top-left-radius: 20px !important;
            border-top-right-radius: 20px !important;
            transform: translateY(0) !important;
            box-shadow: 0 -10px 40px rgba(0, 0, 0, 0.6) !important;
          }
          .coupi-checkout-container.closing {
            transform: translateY(100%) !important;
          }
        }
      `;
    }
  }

  if (isBrowser) {
    document.addEventListener('click', function (e) {
      const btn = e.target && e.target.closest && e.target.closest('[data-coupi-pay], [data-coupi-pay]');
      if (btn) {
        e.preventDefault();
        CoupiCheckout.handleButtonClick(btn);
      }
    });
  }

  globalScope.CoupiCheckout = CoupiCheckout;
  globalScope.Coupi = CoupiCheckout;
  if (typeof module !== 'undefined' && module.exports) {
    module.exports = CoupiCheckout;
    module.exports.CoupiCheckout = CoupiCheckout;
    module.exports.Coupi = CoupiCheckout;
  }
})(typeof window !== 'undefined' ? window : globalThis);

const _exportedCheckout = (typeof window !== 'undefined' ? window : globalThis).CoupiCheckout;
export const CoupiCheckout = _exportedCheckout;
export const Coupi = _exportedCheckout;
export default _exportedCheckout;
