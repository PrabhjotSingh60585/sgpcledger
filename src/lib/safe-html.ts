/**
 * SGPC Ledger — Strict Zero-Dependency HTML Sanitizer for untrusted email & rich-text previews.
 * Strips executable elements, inline event handlers, and dangerous URL protocols before
 * rendering into dangerouslySetInnerHTML / innerHTML in authenticated portals.
 */

const BLOCKED_TAGS_WITH_CONTENT = [
  'script',
  'style',
  'iframe',
  'frame',
  'frameset',
  'object',
  'embed',
  'applet',
  'svg',
  'math',
  'form',
  'noscript',
  'template',
];

const BLOCKED_VOID_TAGS = ['base', 'meta', 'link', 'input', 'button', 'select', 'textarea'];

const URL_ATTR_REGEX = /\b(href|src|xlink:href|formaction|action|background|poster)\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s>]+))/gi;

function isUnsafeUrl(raw: string): boolean {
  const normalized = raw
    .replace(/[\u0000-\u0020\u007f-\u009f]+/g, '')
    .toLowerCase();
  if (normalized.startsWith('javascript:')) return true;
  if (normalized.startsWith('vbscript:')) return true;
  if (normalized.startsWith('data:')) {
    // Allow safe inline raster images only; block data:text/html, data:image/svg+xml, etc.
    return !/^data:image\/(?:png|jpe?g|gif|webp);base64,/i.test(normalized);
  }
  return false;
}

export function sanitizeHtmlForDisplay(input: string | null | undefined): string {
  if (!input || typeof input !== 'string') return '';
  let html = input;

  // Remove HTML comments (can conceal conditional scripts / parser quirks)
  html = html.replace(/<!--[\s\S]*?-->/g, '');

  // Strip blocked container tags together with their contents (repeat to defeat nested obfuscation)
  for (let pass = 0; pass < 3; pass += 1) {
    let changed = false;
    for (const tag of BLOCKED_TAGS_WITH_CONTENT) {
      const pairRe = new RegExp(`<\\s*${tag}\\b[^>]*>[\\s\\S]*?<\\s*\\/\\s*${tag}\\s*>`, 'gi');
      const openRe = new RegExp(`<\\s*${tag}\\b[^>]*\\/?>`, 'gi');
      const next = html.replace(pairRe, '').replace(openRe, '');
      if (next !== html) {
        html = next;
        changed = true;
      }
    }
    if (!changed) break;
  }

  // Strip void/meta/form-control tags
  for (const tag of BLOCKED_VOID_TAGS) {
    const re = new RegExp(`<\\s*\\/?\\s*${tag}\\b[^>]*>`, 'gi');
    html = html.replace(re, '');
  }

  // Remove inline on* event handlers (double-quoted, single-quoted, or unquoted)
  html = html.replace(/\s+on[a-z0-9_-]*\s*=\s*(?:"[^"]*"|'[^']*'|[^\s>]+)/gi, '');

  // Remove srcdoc attributes
  html = html.replace(/\s+srcdoc\s*=\s*(?:"[^"]*"|'[^']*'|[^\s>]+)/gi, '');

  // Remove CSS expression() / javascript: inside inline style attributes
  html = html.replace(/\s+style\s*=\s*(?:"([^"]*)"|'([^']*)')/gi, (full, dq: string | undefined, sq: string | undefined) => {
    const val = (dq ?? sq ?? '').toLowerCase();
    if (/expression\s*\(|javascript:|vbscript:|behavior\s*:|@import/.test(val)) {
      return '';
    }
    return full;
  });

  // Neutralize dangerous URL schemes in href/src/etc.
  html = html.replace(URL_ATTR_REGEX, (_match, attr: string, dq?: string, sq?: string, uq?: string) => {
    const val = dq ?? sq ?? uq ?? '';
    if (isUnsafeUrl(val)) {
      return ` ${attr}="#"`;
    }
    return _match;
  });

  return html;
}
