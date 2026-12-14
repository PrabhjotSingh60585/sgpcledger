'use client';

import { translateTextToPunjabi } from './punjabi-dictionary';

const SKIP_TAGS = new Set([
  'SCRIPT', 'STYLE', 'NOSCRIPT', 'CODE', 'PRE', 'KBD', 'SVG', 'CANVAS',
  'VIDEO', 'AUDIO', 'TEXTAREA', 'INPUT',
]);
const TRANSLATABLE_ATTRIBUTES = ['placeholder', 'title', 'aria-label', 'aria-description', 'alt'] as const;
type TranslatableAttribute = typeof TRANSLATABLE_ATTRIBUTES[number];
type Translation = { original: string; translated: string };

/**
 * Legacy UI fallback. React-localized labels are already in their requested language.
 * Track only our own writes, never overwrite a later React or user update on restore.
 */
export class PunjabiDomTranslator {
  private text = new Map<Text, Translation>();
  private attrs = new Map<Element, Map<TranslatableAttribute, Translation>>();
  private observer: MutationObserver | null = null;
  private active = false;

  private shouldSkipElement(el: Element | null, attribute = false): boolean {
    for (let cur = el; cur; cur = cur.parentElement) {
      if (cur.hasAttribute('data-no-translate') || cur.getAttribute('translate') === 'no' ||
          (cur.hasAttribute('contenteditable') && cur.getAttribute('contenteditable') !== 'false')) return true;
      // Never change the implicit submitted value of a native option.
      if (cur.tagName === 'OPTION' && !cur.hasAttribute('value')) return true;
      if (SKIP_TAGS.has(cur.tagName.toUpperCase()) && !(attribute && cur === el && ['INPUT', 'TEXTAREA'].includes(cur.tagName))) return true;
    }
    return false;
  }

  private translateText(node: Text) {
    const current = node.nodeValue ?? '';
    const previous = this.text.get(node);
    if (this.shouldSkipElement(node.parentElement)) {
      if (previous && current === previous.translated) node.nodeValue = previous.original;
      this.text.delete(node);
      return;
    }
    // If React changed the node since our last write, that new text is authoritative.
    if (previous && current === previous.translated) return;
    const translated = translateTextToPunjabi(current);
    if (translated === current) {
      this.text.delete(node);
      return;
    }
    this.text.set(node, { original: current, translated });
    node.nodeValue = translated;
  }

  private translateAttributes(el: Element) {
    const saved = this.attrs.get(el) ?? new Map<TranslatableAttribute, Translation>();
    const skip = this.shouldSkipElement(el, true);
    for (const attribute of TRANSLATABLE_ATTRIBUTES) {
      const current = el.getAttribute(attribute);
      const previous = saved.get(attribute);
      if (skip || current === null) {
        if (skip && previous && current === previous.translated) el.setAttribute(attribute, previous.original);
        saved.delete(attribute);
        continue;
      }
      if (previous && current === previous.translated) continue;
      const translated = translateTextToPunjabi(current);
      if (translated === current) {
        saved.delete(attribute);
        continue;
      }
      saved.set(attribute, { original: current, translated });
      el.setAttribute(attribute, translated);
    }
    if (saved.size) this.attrs.set(el, saved);
    else this.attrs.delete(el);
  }

  private translateSubtree(root: Node) {
    if (!this.active) return;
    if (root.nodeType === Node.TEXT_NODE) {
      this.translateText(root as Text);
      return;
    }
    if (root instanceof Element) {
      this.translateAttributes(root);
      root.querySelectorAll('[placeholder], [title], [aria-label], [aria-description], [alt]')
        .forEach(el => this.translateAttributes(el));
    }
    const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
    let node: Node | null;
    while ((node = walker.nextNode())) this.translateText(node as Text);
  }

  private restoreText(node: Text, saved: Translation) {
    if (node.nodeValue === saved.translated) node.nodeValue = saved.original;
  }

  private restoreAttrs(el: Element, saved: Map<TranslatableAttribute, Translation>) {
    for (const [attribute, value] of saved) {
      if (el.getAttribute(attribute) === value.translated) el.setAttribute(attribute, value.original);
    }
  }

  private releaseDetached() {
    for (const [node, saved] of this.text) {
      if (!node.isConnected) { this.restoreText(node, saved); this.text.delete(node); }
    }
    for (const [el, saved] of this.attrs) {
      if (!el.isConnected) { this.restoreAttrs(el, saved); this.attrs.delete(el); }
    }
  }

  public enable() {
    if (typeof document === 'undefined' || !document.body || this.active) return;
    this.active = true;
    this.translateSubtree(document.body);
    this.observer = new MutationObserver(records => {
      if (!this.active) return;
      for (const record of records) {
        if (record.type === 'characterData') this.translateText(record.target as Text);
        else if (record.type === 'attributes' && record.target instanceof Element) {
          if (record.attributeName === 'data-no-translate' || record.attributeName === 'translate' ||
              record.attributeName === 'contenteditable' || record.attributeName === 'value') {
            this.translateSubtree(record.target);
          } else this.translateAttributes(record.target);
        } else {
          record.addedNodes.forEach(node => this.translateSubtree(node));
        }
      }
      this.releaseDetached();
      // MutationObserver delivers our own synchronous writes too. Drain them
      // rather than repeatedly scanning the entire document on every animation frame.
      this.observer?.takeRecords();
    });
    this.observer.observe(document.body, {
      childList: true, subtree: true, characterData: true, attributes: true,
      attributeFilter: [...TRANSLATABLE_ATTRIBUTES, 'data-no-translate', 'translate', 'contenteditable', 'value'],
    });
  }

  public disable() {
    this.active = false;
    this.observer?.disconnect();
    this.observer = null;
    for (const [node, saved] of this.text) this.restoreText(node, saved);
    for (const [el, saved] of this.attrs) this.restoreAttrs(el, saved);
    this.text.clear();
    this.attrs.clear();
  }
}
