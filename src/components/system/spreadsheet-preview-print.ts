import { previewColumnName, type PreviewSheet } from './spreadsheet-preview-data';

const PAGE_WIDTH = 1120;
const PAGE_HEIGHT = 1584;
const MARGIN = 38;
const ROW_LABEL = 78;
const COLUMNS_PER_PAGE = 6;
const LINE_HEIGHT = 25;
const CELL_PAD = 8;
const FONT = '19px Arial, "Noto Sans Gurmukhi", Raavi, sans-serif';

function wrapCell(context: CanvasRenderingContext2D, value: string, width: number, segmenter: Intl.Segmenter) {
  const lines: string[] = [];
  for (const paragraph of value.split(/\r\n?|\n/)) {
    if (context.measureText(paragraph).width <= width) {
      lines.push(paragraph);
      continue;
    }
    let line = '';
    for (const word of paragraph.match(/\s+|\S+/gu) ?? []) {
      if (context.measureText(line + word).width <= width) {
        line += word;
        continue;
      }
      if (line) lines.push(line);
      line = '';
      if (context.measureText(word).width <= width) {
        line = word;
        continue;
      }
      for (const { segment } of segmenter.segment(word)) {
        if (line && context.measureText(line + segment).width > width) {
          lines.push(line);
          line = '';
        }
        line += segment;
      }
    }
    lines.push(line);
  }
  return lines;
}

export async function prepareSpreadsheetPrint(
  sheets: PreviewSheet[], signal: AbortSignal, root: HTMLElement, onProgress: (page: number) => void,
) {
  const canvas = document.createElement('canvas');
  canvas.width = PAGE_WIDTH;
  canvas.height = PAGE_HEIGHT;
  const canvasContext = canvas.getContext('2d');
  if (!canvasContext) throw new Error('The workbook print canvas is unavailable.');
  const context = canvasContext;
  const segmenter = new Intl.Segmenter(undefined, { granularity: 'grapheme' });
  const columnWidth = (PAGE_WIDTH - 2 * MARGIN - ROW_LABEL) / COLUMNS_PER_PAGE;
  let y = 0;
  let page = 0;
  let preparedRows = 0;

  function startPage(sheet: PreviewSheet, first: number, last: number) {
    context.fillStyle = 'white';
    context.fillRect(0, 0, PAGE_WIDTH, PAGE_HEIGHT);
    context.fillStyle = '#0f172a';
    context.font = 'bold 28px Arial, "Noto Sans Gurmukhi", Raavi, sans-serif';
    context.fillText(sheet.name, MARGIN, MARGIN + 28, PAGE_WIDTH - 2 * MARGIN);
    context.font = FONT;
    if (!sheet.range) {
      context.fillText('Empty worksheet', MARGIN, MARGIN + 67);
      return;
    }
    y = MARGIN + 52;
    context.fillStyle = '#e2e8f0';
    context.fillRect(MARGIN, y, ROW_LABEL + (last - first + 1) * columnWidth, 33);
    context.fillStyle = '#334155';
    for (let column = first; column <= last; column++) {
      context.fillText(previewColumnName(column), MARGIN + ROW_LABEL + (column - first) * columnWidth + CELL_PAD, y + 23);
    }
    y += 33;
  }

  async function appendPage() {
    signal.throwIfAborted();
    context.fillStyle = '#475569';
    context.font = FONT;
    context.fillText(`Page ${++page}`, MARGIN, PAGE_HEIGHT - MARGIN);
    const blob = await new Promise<Blob>((resolve, reject) => {
      canvas.toBlob((value) => value ? resolve(value) : reject(new Error('A workbook print page could not be prepared.')));
    });
    signal.throwIfAborted();
    const image = document.createElement('img');
    image.alt = '';
    image.width = PAGE_WIDTH;
    image.height = PAGE_HEIGHT;
    const sheetPage = document.createElement('div');
    sheetPage.className = 'sgpc-file-preview-print-page';
    sheetPage.append(image);
    root.append(sheetPage);
    // Wait for the compressed page resource without explicitly decoding every full canvas.
    await new Promise<void>((resolve, reject) => {
      const finish = (error?: unknown) => {
        image.onload = null;
        image.onerror = null;
        signal.removeEventListener('abort', cancel);
        if (error) reject(error);
        else resolve();
      };
      const cancel = () => finish(signal.reason);
      image.onload = () => finish();
      image.onerror = () => finish(new Error('A workbook print page could not be loaded.'));
      signal.addEventListener('abort', cancel, { once: true });
      image.src = URL.createObjectURL(blob);
    });
    onProgress(page);
  }

  try {
    for (const sheet of sheets) {
      const range = sheet.range;
      if (!range) {
        startPage(sheet, 0, 0);
        await appendPage();
        continue;
      }
      for (let first = range.s.c; first <= range.e.c; first += COLUMNS_PER_PAGE) {
        const last = Math.min(range.e.c, first + COLUMNS_PER_PAGE - 1);
        startPage(sheet, first, last);
        for (let row = range.s.r; row <= range.e.r; row++) {
          signal.throwIfAborted();
          if (++preparedRows % 128 === 0) await new Promise<void>((resolve) => window.setTimeout(resolve, 0));
          const cells = Array.from({ length: last - first + 1 }, (_, index) =>
            wrapCell(context, sheet.readCell(row, first + index), columnWidth - 2 * CELL_PAD, segmenter));
          const lineCount = Math.max(...cells.map((lines) => lines.length));
          let written = 0;
          while (written < lineCount) {
            const available = Math.floor((PAGE_HEIGHT - 2 * MARGIN - y - 2 * CELL_PAD) / LINE_HEIGHT);
            if (available < 1) {
              await appendPage();
              startPage(sheet, first, last);
              continue;
            }
            const count = Math.min(available, lineCount - written);
            const height = count * LINE_HEIGHT + 2 * CELL_PAD;
            context.fillStyle = row % 2 === 0 ? '#f8fafc' : '#ffffff';
            context.fillRect(MARGIN, y, ROW_LABEL + cells.length * columnWidth, height);
            context.strokeStyle = '#cbd5e1';
            context.strokeRect(MARGIN, y, ROW_LABEL, height);
            context.fillStyle = '#0f172a';
            context.fillText(String(row + 1), MARGIN + CELL_PAD, y + CELL_PAD + 19);
            cells.forEach((lines, index) => {
              const x = MARGIN + ROW_LABEL + index * columnWidth;
              context.strokeRect(x, y, columnWidth, height);
              for (let line = 0; line < count; line++) {
                const value = lines[written + line];
                if (value) context.fillText(value, x + CELL_PAD, y + CELL_PAD + 19 + line * LINE_HEIGHT);
              }
            });
            written += count;
            y += height;
          }
        }
        await appendPage();
      }
    }
  } finally {
    canvas.width = 0;
    canvas.height = 0;
  }
}
