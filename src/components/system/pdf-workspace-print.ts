import type { PDFDocumentProxy } from 'pdfjs-dist';
import { drawPreviewPdfPage } from './file-preview-document';

type PrintBridge = {
  printDocument?: (settings: {
    direct: boolean;
    silent: boolean;
    landscape: boolean;
    preferCSSPageSize?: boolean;
    pageSize: { width: number; height: number };
    margins: { marginType: 'none' };
  }) => Promise<{
    success: boolean;
    failureReason?: string;
    error?: string;
  }>;
};

export async function printPdfWorkspacePages(
  pdf: PDFDocumentProxy,
  numbers: number[],
  direct: boolean,
  signal: AbortSignal,
  onPrint?: () => Promise<void>,
) {
  const root = document.createElement('div');
  root.className = 'sgpc-file-preview-print sgpc-pdf-workspace-print';
  root.setAttribute('aria-hidden', 'true');
  const style = document.createElement('style');
  const urls: string[] = [];
  const canvas = document.createElement('canvas');
  try {
    const sizeRules = new Map<string, string>();
    let firstSize: { width: number; height: number } | undefined;
    for (const number of numbers) {
      signal.throwIfAborted();
      const page = await pdf.getPage(number);
      const { width, height } = page.getViewport({ scale: 1 });
      firstSize ??= { width, height };
      const size = `${width.toFixed(3)}pt ${height.toFixed(3)}pt`;
      const name = sizeRules.get(size) || `sgpc_workspace_paper_${sizeRules.size}`;
      sizeRules.set(size, name);
      await drawPreviewPdfPage(page, canvas, 300 / 72, signal, 'print');
      const blob = await new Promise<Blob>((resolve, reject) => {
        canvas.toBlob((value) => value ? resolve(value) : reject(new Error('A PDF page could not be prepared.')));
      });
      signal.throwIfAborted();
      const url = URL.createObjectURL(blob);
      urls.push(url);
      const image = new Image();
      image.src = url;
      image.alt = '';
      const sheet = document.createElement('div');
      sheet.className = 'sgpc-file-preview-print-page';
      sheet.style.page = name;
      sheet.style.width = `${width}pt`;
      // The small tolerance avoids rounding the raster image onto an extra sheet.
      sheet.style.height = `${Math.max(1, height - 0.3)}pt`;
      sheet.append(image);
      root.append(sheet);
      await image.decode();
    }
    signal.throwIfAborted();
    await onPrint?.();
    signal.throwIfAborted();
    style.textContent = `@media print {
      ${Array.from(sizeRules, ([size, name]) => `@page ${name} { size: ${size}; margin: 0; }`).join('\n')}
      html[data-sgpc-file-preview-printing] .sgpc-pdf-workspace-print { display: block !important; page: auto; }
      html[data-sgpc-file-preview-printing] .sgpc-pdf-workspace-print img {
        width: 100% !important; height: 100%; max-height: none !important; object-fit: fill;
      }
    }`;
    document.head.append(style);
    document.body.append(root);
    document.documentElement.setAttribute('data-sgpc-file-preview-printing', '1');
    const bridge = (window as Window & { electronAPI?: PrintBridge }).electronAPI;
    if (bridge?.printDocument && firstSize) {
      const pointsToMicrons = (value: number) => Math.round(value * 25400 / 72);
      const hasMixedPageSizes = sizeRules.size > 1;
      const result = await bridge.printDocument({
        direct, silent: direct,
        landscape: hasMixedPageSizes ? false : firstSize.width > firstSize.height,
        preferCSSPageSize: hasMixedPageSizes,
        pageSize: {
          width: pointsToMicrons(Math.min(firstSize.width, firstSize.height)),
          height: pointsToMicrons(Math.max(firstSize.width, firstSize.height)),
        },
        margins: { marginType: 'none' },
      });
      if (!result.success && !/cancel/i.test(result.failureReason || result.error || '')) {
        throw new Error(result.failureReason || result.error || 'Print failed.');
      }
    } else {
      await new Promise<void>((resolve) => {
        window.addEventListener('afterprint', () => resolve(), { once: true, signal });
        signal.addEventListener('abort', () => resolve(), { once: true });
        window.print();
      });
    }
  } finally {
    canvas.width = 0;
    canvas.height = 0;
    urls.forEach((url) => URL.revokeObjectURL(url));
    root.remove();
    style.remove();
    document.documentElement.removeAttribute('data-sgpc-file-preview-printing');
  }
}
