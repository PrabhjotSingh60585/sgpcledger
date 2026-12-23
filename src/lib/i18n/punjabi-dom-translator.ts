'use client';

import { translateText, type AppLanguage } from './languages';

const SKIP_TAGS = new Set([
  'SCRIPT',
  'STYLE',
  'NOSCRIPT',
  'CODE',
  'PRE',
  'KBD',
  'SVG',
  'CANVAS',
  'VIDEO',
  'AUDIO',
  'TEXTAREA',
  'INPUT',
]);

interface SavedAttrs {
  placeholder?: string;
  title?: string;
  ariaLabel?: string;
}

/**
 * Global DOM-level Punjabi translator.
 * Automatically translates visible UI text, placeholders, tooltips, and aria-labels
 * when Punjabi ('pa') is active, and restores original English verbatim on switch-back.
 */
export class PunjabiDomTranslator {
  private originalText = new WeakMap<Text, string>();
  private trackedTextNodes = new Set<Text>();
  private originalAttrs = new WeakMap<Element, SavedAttrs>();
  private trackedAttrElements = new Set<Element>();
  private observer: MutationObserver | null = null;
  private rafId: number | null = null;
  private isApplying = false;
  private active = false;
  private targetLanguage: AppLanguage = 'pa';

  private shouldSkipElement(el: Element | null): boolean {
    let cur: Element | null = el;
    while (cur) {
      if (SKIP_TAGS.has(cur.tagName)) return true;
      if (
        cur.hasAttribute('data-no-translate') ||
        cur.getAttribute('contenteditable') === 'true'
      ) {
        return true;
      }
      cur = cur.parentElement;
    }
    return false;
  }

  private translateAttributes(el: Element) {
    if (el.hasAttribute('data-no-translate')) return;
    const saved = this.originalAttrs.get(el) || {};
    let changed = false;

    const placeholder = el.getAttribute('placeholder');
    if (placeholder !== null) {
      const base = saved.placeholder ?? placeholder;
      if (saved.placeholder === undefined) saved.placeholder = placeholder;
      const next = translateText(base, this.targetLanguage);
      if (next !== placeholder) {
        el.setAttribute('placeholder', next);
        changed = true;
      }
    }

    const title = el.getAttribute('title');
    if (title !== null) {
      const base = saved.title ?? title;
      if (saved.title === undefined) saved.title = title;
      const next = translateText(base, this.targetLanguage);
      if (next !== title) {
        el.setAttribute('title', next);
        changed = true;
      }
    }

    const ariaLabel = el.getAttribute('aria-label');
    if (ariaLabel !== null) {
      const base = saved.ariaLabel ?? ariaLabel;
      if (saved.ariaLabel === undefined) saved.ariaLabel = ariaLabel;
      const next = translateText(base, this.targetLanguage);
      if (next !== ariaLabel) {
        el.setAttribute('aria-label', next);
        changed = true;
      }
    }

    if (changed || Object.keys(saved).length > 0) {
      this.originalAttrs.set(el, saved);
      this.trackedAttrElements.add(el);
    }
  }

  private translateSubtree(root: Node) {
    if (!this.active || typeof document === 'undefined') return;
    this.isApplying = true;
    try {
      if (root instanceof Element) {
        this.translateAttributes(root);
        const attrEls = root.querySelectorAll('[placeholder], [title], [aria-label]');
        attrEls.forEach((el) => {
          if (!this.shouldSkipElement(el.parentElement) && !el.hasAttribute('data-no-translate')) {
            this.translateAttributes(el);
          }
        });
      }

      const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
      let node = walker.nextNode() as Text | null;
      while (node) {
        const parent = node.parentElement;
        if (parent && !this.shouldSkipElement(parent)) {
          const current = node.nodeValue ?? '';
          if (current.trim()) {
            const base = this.originalText.get(node) ?? current;
            if (!this.originalText.has(node)) {
              this.originalText.set(node, current);
              this.trackedTextNodes.add(node);
            }
            const translated = translateText(base, this.targetLanguage);
            if (translated !== current) {
              node.nodeValue = translated;
            }
          }
        }
        node = walker.nextNode() as Text | null;
      }
    } finally {
      this.isApplying = false;
    }
  }

  public enable(lang: AppLanguage = 'pa') {
    if (typeof document === 'undefined' || !document.body) return;
    if (lang === 'en') {
      this.disable();
      return;
    }
    if (this.active && this.targetLanguage !== lang) {
      // Restore original English strings first before applying the new target script.
      this.disable();
    }
    this.targetLanguage = lang;
    this.active = true;
    this.translateSubtree(document.body);

    if (!this.observer) {
      this.observer = new MutationObserver(() => {
        if (!this.active || this.isApplying) return;
        if (this.rafId !== null) cancelAnimationFrame(this.rafId);
        this.rafId = requestAnimationFrame(() => {
          this.rafId = null;
          if (this.active && document.body) {
            this.translateSubtree(document.body);
          }
        });
      });
      this.observer.observe(document.body, {
        childList: true,
        subtree: true,
        characterData: true,
      });
    }
  }

  public disable() {
    this.active = false;
    if (this.rafId !== null) {
      cancelAnimationFrame(this.rafId);
      this.rafId = null;
    }
    if (this.observer) {
      this.observer.disconnect();
      this.observer = null;
    }

    this.isApplying = true;
    try {
      this.trackedTextNodes.forEach((node) => {
        const orig = this.originalText.get(node);
        if (orig !== undefined && node.isConnected) {
          node.nodeValue = orig;
        }
      });
      this.trackedTextNodes.clear();

      this.trackedAttrElements.forEach((el) => {
        const saved = this.originalAttrs.get(el);
        if (!saved || !el.isConnected) return;
        if (saved.placeholder !== undefined) el.setAttribute('placeholder', saved.placeholder);
        if (saved.title !== undefined) el.setAttribute('title', saved.title);
        if (saved.ariaLabel !== undefined) el.setAttribute('aria-label', saved.ariaLabel);
      });
      this.trackedAttrElements.clear();
    } finally {
      this.isApplying = false;
    }
  }
}
