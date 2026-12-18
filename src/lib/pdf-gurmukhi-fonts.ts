import type { jsPDF } from 'jspdf';

interface GurmukhiFontCache {
  raaviRegular?: string;
  raaviBold?: string;
  notoSansRegular?: string;
  notoSansBold?: string;
  notoSerifRegular?: string;
}

const fontCache: GurmukhiFontCache = {};

async function loadFontBase64(url: string, fsRelativePath: string): Promise<string | null> {
  // 1. Browser fetch
  if (typeof window !== 'undefined' && typeof window.fetch === 'function') {
    try {
      const res = await fetch(url);
      if (res.ok) {
        const buf = await res.arrayBuffer();
        let binary = '';
        const bytes = new Uint8Array(buf);
        for (let i = 0; i < bytes.byteLength; i++) {
          binary += String.fromCharCode(bytes[i]);
        }
        return window.btoa(binary);
      }
    } catch {}
  }

  // 2. Node / SSR filesystem read
  if (typeof require !== 'undefined') {
    try {
      // eslint-disable-next-line @typescript-eslint/no-require-imports
      const fs = require('fs');
      // eslint-disable-next-line @typescript-eslint/no-require-imports
      const path = require('path');
      const fullPath = path.resolve(process.cwd(), fsRelativePath);
      if (fs.existsSync(fullPath)) {
        return fs.readFileSync(fullPath).toString('base64');
      }
    } catch {}
  }

  return null;
}

/**
 * Ensures all official Gurmukhi Punjabi fonts (Raavi Regular & Bold, Noto Sans Gurmukhi Regular & Bold)
 * are registered in the jsPDF document with both 'normal' and 'bold' styles.
 *
 * This completely prevents jsPDF from falling back to Helvetica-Bold (WinAnsiEncoding),
 * which would corrupt Gurmukhi characters into strings like "t 5 > 9 ? A 0 B @ @ + $ 9 ? e".
 */
export async function ensureGurmukhiPdfFonts(doc: jsPDF): Promise<boolean> {
  try {
    // 1. Fetch / Cache Raavi (Microsoft standard for Gurmukhi official records)
    if (!fontCache.raaviRegular) {
      fontCache.raaviRegular = (await loadFontBase64('/fonts/raavi.ttf', 'public/fonts/raavi.ttf')) || undefined;
    }
    if (!fontCache.raaviBold) {
      fontCache.raaviBold = (await loadFontBase64('/fonts/raavib.ttf', 'public/fonts/raavib.ttf')) || fontCache.raaviRegular;
    }

    // 2. Fetch / Cache Noto Sans Gurmukhi (Google standard static fonts)
    if (!fontCache.notoSansRegular) {
      fontCache.notoSansRegular =
        (await loadFontBase64('/fonts/NotoSansGurmukhi-Static-Regular.ttf', 'public/fonts/NotoSansGurmukhi-Static-Regular.ttf')) || undefined;
    }
    if (!fontCache.notoSansBold) {
      fontCache.notoSansBold =
        (await loadFontBase64('/fonts/NotoSansGurmukhi-Static-Bold.ttf', 'public/fonts/NotoSansGurmukhi-Static-Bold.ttf')) || fontCache.notoSansRegular;
    }

    let registeredAny = false;

    // Register Raavi (Regular, Bold, Italic, BoldItalic)
    if (fontCache.raaviRegular) {
      doc.addFileToVFS('Raavi.ttf', fontCache.raaviRegular);
      doc.addFont('Raavi.ttf', 'Raavi', 'normal');
      doc.addFont('Raavi.ttf', 'Raavi', 'italic');

      const boldData = fontCache.raaviBold || fontCache.raaviRegular;
      doc.addFileToVFS('Raavi-Bold.ttf', boldData);
      doc.addFont('Raavi-Bold.ttf', 'Raavi', 'bold');
      doc.addFont('Raavi-Bold.ttf', 'Raavi', 'bolditalic');
      registeredAny = true;
    }

    // Register Noto Sans Gurmukhi (Regular, Bold, Italic, BoldItalic)
    if (fontCache.notoSansRegular) {
      doc.addFileToVFS('NotoSansGurmukhi.ttf', fontCache.notoSansRegular);
      doc.addFont('NotoSansGurmukhi.ttf', 'NotoSansGurmukhi', 'normal');
      doc.addFont('NotoSansGurmukhi.ttf', 'NotoSansGurmukhi', 'italic');

      const notoBoldData = fontCache.notoSansBold || fontCache.notoSansRegular;
      doc.addFileToVFS('NotoSansGurmukhi-Bold.ttf', notoBoldData);
      doc.addFont('NotoSansGurmukhi-Bold.ttf', 'NotoSansGurmukhi', 'bold');
      doc.addFont('NotoSansGurmukhi-Bold.ttf', 'NotoSansGurmukhi', 'bolditalic');
      registeredAny = true;
    }

    return registeredAny;
  } catch (error) {
    console.warn('Failed to register Gurmukhi fonts in jsPDF:', error);
    return false;
  }
}

/**
 * Returns the best available Gurmukhi font family name registered in jsPDF.
 * Prefer Raavi because it includes complete Latin ASCII (A-Z, a-z, Rs., punctuation)
 * alongside Gurmukhi Unicode, whereas NotoSansGurmukhi-Static lacks Latin glyphs.
 */
export function getGurmukhiFontName(doc: jsPDF): string {
  try {
    const fontList = doc.getFontList();
    if (fontList && fontList['Raavi']) return 'Raavi';
    if (fontList && fontList['NotoSansGurmukhi']) return 'NotoSansGurmukhi';
  } catch {}
  return 'Raavi';
}

