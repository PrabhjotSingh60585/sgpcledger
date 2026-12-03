import type { PDFDocumentProxy, PDFPageProxy } from 'pdfjs-dist';

export type PreviewKind = 'pdf' | 'image' | 'spreadsheet' | 'text' | 'unsupported';

export type PreviewDocument =
  | { kind: 'pdf'; pdf: PDFDocumentProxy }
  | { kind: 'image'; url: string; width: number }
  | { kind: 'spreadsheet'; sheets: Array<{ name: string; rows: string[][]; truncated: boolean; firstRow:number; firstColumn:number }> }
  | { kind: 'text'; text: string; truncated: boolean }
  | { kind: 'unsupported' };

const IMAGE_TYPES: Record<string, string> = {
  png: 'image/png', jpg: 'image/jpeg', jpeg: 'image/jpeg', gif: 'image/gif',
  webp: 'image/webp', bmp: 'image/bmp', svg: 'image/svg+xml', ico: 'image/x-icon',
  avif: 'image/avif', apng: 'image/apng',
};
const MAX_SHEET_ROWS = 100_000;
const MAX_SHEET_COLUMNS = 1_000;
const MAX_TEXT_LENGTH = 2_500_000;

export function getPreviewKind(filename: string, mimeType: string): PreviewKind {
  const name = filename.toLowerCase();
  const mime = mimeType.toLowerCase().split(';', 1)[0].trim();
  if (name.endsWith('.pdf') || mime === 'application/pdf' || mime === 'application/x-pdf') return 'pdf';
  if (Object.hasOwn(IMAGE_TYPES, name.split('.').pop() ?? '') || mime.startsWith('image/')) return 'image';
  if (/\.(xlsx|xlsm|xlsb|xls|csv|tsv|ods)$/.test(name) || /spreadsheet|excel|\bcsv\b|tab-separated-values/.test(mime)) return 'spreadsheet';
  if (name.endsWith('.docx') || mime === 'application/vnd.openxmlformats-officedocument.wordprocessingml.document') return 'text';
  if (/\.(txt|log|json|md|xml|html?|sql|dat|js|ts|css)$/.test(name) || /^text\/|\b(json|xml)\b/.test(mime)) return 'text';
  return 'unsupported';
}

class PdfPreviewBinaryData {
  async fetch({ filename, kind }: { filename: string; kind: string }) {
    if (kind !== 'wasmUrl') throw new Error('PDF resource unavailable');
    const assets = {
      'jbig2.wasm': new URL('pdfjs-dist/wasm/jbig2.wasm', import.meta.url),
      'openjpeg.wasm': new URL('pdfjs-dist/wasm/openjpeg.wasm', import.meta.url),
    };
    if (!Object.hasOwn(assets, filename)) throw new Error('PDF codec unavailable');
    const response = await fetch(assets[filename as keyof typeof assets]);
    if (!response.ok) throw new Error('PDF codec unavailable');
    return new Uint8Array(await response.arrayBuffer());
  }
}

async function openPdf(bytes: ArrayBuffer, signal: AbortSignal): Promise<PDFDocumentProxy> {
  const { getDocument, GlobalWorkerOptions } = await import('pdfjs-dist');
  signal.throwIfAborted();
  GlobalWorkerOptions.workerSrc = new URL('pdfjs-dist/build/pdf.worker.min.mjs', import.meta.url).href;
  const task = getDocument({
    data: new Uint8Array(bytes),
    disableWorkerRendering: true,
    BinaryDataFactory: PdfPreviewBinaryData,
  });
  const destroy = () => { void task.destroy().catch(() => {}); };
  signal.addEventListener('abort', destroy, { once: true });
  try {
    return await task.promise;
  } catch (error) {
    if (!signal.aborted) {
      signal.removeEventListener('abort', destroy);
      destroy();
    }
    throw error;
  }
}

export async function readPreviewDocument(
  kind: PreviewKind,
  filename: string,
  mimeType: string,
  bytes: ArrayBuffer,
  signal: AbortSignal,
): Promise<PreviewDocument> {
  signal.throwIfAborted();
  if (kind === 'pdf') return { kind, pdf: await openPdf(bytes, signal) };

  if (kind === 'image') {
    const extension = filename.toLowerCase().split('.').pop() ?? '';
    const type = mimeType.startsWith('image/') ? mimeType : IMAGE_TYPES[extension];
    const url = URL.createObjectURL(new Blob([bytes], { type }));
    const revoke = () => URL.revokeObjectURL(url);
    signal.addEventListener('abort', revoke, { once: true });
    const image = new Image();
    image.src = url;
    try {
      await image.decode();
      signal.throwIfAborted();
      return { kind, url, width: image.naturalWidth };
    } catch (error) {
      if (!signal.aborted) {
        signal.removeEventListener('abort', revoke);
        revoke();
      }
      throw error;
    }
  }

  if (kind === 'spreadsheet') {
    const xlsx = await import('xlsx');
    signal.throwIfAborted();
    const workbook = xlsx.read(bytes, { type: 'array', dense: true });
    const sheets = workbook.SheetNames.map((name) => {
      const sheet = workbook.Sheets[name];
      const reference = sheet['!ref'];
      if (!reference) return { name, rows: [], truncated: false, firstRow:0, firstColumn:0 };
      const fullRange = xlsx.utils.decode_range(reference);
      const range = {
        s: fullRange.s,
        e: {
          r: Math.min(fullRange.e.r, fullRange.s.r + MAX_SHEET_ROWS - 1),
          c: Math.min(fullRange.e.c, fullRange.s.c + MAX_SHEET_COLUMNS - 1),
        },
      };
      return {
        name,
        firstRow:range.s.r, firstColumn:range.s.c,
        rows: xlsx.utils.sheet_to_json<string[]>(sheet, { header: 1, defval: '', raw: false, range }),
        truncated: fullRange.e.r > range.e.r || fullRange.e.c > range.e.c,
      };
    });
    return { kind, sheets };
  }

  if (kind === 'text') {
    const lowerName = filename.toLowerCase();
    if (lowerName.endsWith('.docx')) {
      try {
        const JSZip = (await import('jszip')).default;
        signal.throwIfAborted();
        const zip = await JSZip.loadAsync(bytes);
        const docXml = await zip.file('word/document.xml')?.async('string');
        if (docXml) {
          const parsed = new DOMParser().parseFromString(docXml, 'application/xml');
          const paragraphs = Array.from(parsed.getElementsByTagNameNS('*', 'p')).map((p) =>
            Array.from(p.getElementsByTagNameNS('*', 't'))
              .map((t) => t.textContent || '')
              .join(''),
          );
          const extracted = paragraphs.filter((line) => line.length > 0).join('\n');
          return {
            kind,
            text: extracted.slice(0, MAX_TEXT_LENGTH),
            truncated: extracted.length > MAX_TEXT_LENGTH,
          };
        }
      } catch {
        // Fall back to raw text decoding if DOCX zip parsing fails.
      }
    }
    let text = new TextDecoder().decode(bytes);
    if (lowerName.endsWith('.json') && text.length <= MAX_TEXT_LENGTH) {
      try {
        text = JSON.stringify(JSON.parse(text), null, 2);
      } catch {
        // Keep malformed JSON readable as text.
      }
    }
    return { kind, text: text.slice(0, MAX_TEXT_LENGTH), truncated: text.length > MAX_TEXT_LENGTH };
  }

  return { kind: 'unsupported' };
}

export async function drawPreviewPdfPage(
  page: PDFPageProxy,
  canvas: HTMLCanvasElement,
  requestedScale: number,
  signal: AbortSignal,
  intent: 'display' | 'print' = 'display',
) {
  signal.throwIfAborted();
  const base = page.getViewport({ scale: 1 });
  const maxDimension = intent === 'print' ? 6144 : 4096;
  const maxPixels = intent === 'print' ? 24_000_000 : 8_000_000;
  const scale = Math.min(requestedScale, maxDimension / Math.max(base.width, base.height), Math.sqrt(maxPixels / (base.width * base.height)));
  const viewport = page.getViewport({ scale });
  canvas.width = Math.max(1, Math.ceil(viewport.width));
  canvas.height = Math.max(1, Math.ceil(viewport.height));
  const render = page.render({ canvas, viewport, intent });
  const cancel = () => render.cancel();
  signal.addEventListener('abort', cancel, { once: true });
  try {
    await render.promise;
  } finally {
    signal.removeEventListener('abort', cancel);
  }
}

export async function preparePdfPrint(pdf: PDFDocumentProxy, signal: AbortSignal, container: HTMLElement) {
  const canvas = document.createElement('canvas');
  try {
    for (let pageNumber = 1; pageNumber <= pdf.numPages; pageNumber += 1) {
      signal.throwIfAborted();
      const page = await pdf.getPage(pageNumber);
      await drawPreviewPdfPage(page, canvas, 150 / 72, signal, 'print');
      const blob = await new Promise<Blob>((resolve, reject) => {
        canvas.toBlob((result) => result ? resolve(result) : reject(new Error('PDF print page unavailable')));
      });
      signal.throwIfAborted();
      const image = new Image();
      image.src = URL.createObjectURL(blob);
      image.alt = '';
      const sheet = document.createElement('div');
      sheet.className = 'sgpc-file-preview-print-page';
      sheet.append(image);
      container.append(sheet);
      await image.decode();
      page.cleanup();
    }
  } finally {
    canvas.width = 0;
    canvas.height = 0;
  }
}
