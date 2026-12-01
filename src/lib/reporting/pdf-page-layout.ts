import { degrees, PDFDocument, PDFName, rgb, StandardFonts, type PDFPage } from 'pdf-lib';

export interface PdfPageSource {
  readonly id: string;
  readonly bytes: Uint8Array<ArrayBuffer>;
  readonly pageCount: number;
}

export interface PdfCrop {
  top: number;
  right: number;
  bottom: number;
  left: number;
}

type Dimensions = [width: number, height: number];

export interface PdfPageLayout {
  id: string;
  sourceId?: string;
  sourcePage: number;
  dimensions?: Dimensions;
  addedRotation?: number;
  crop?: PdfCrop;
  note?: string;
}

export type PdfPageEdit =
  | { kind: 'insert'; pages: PdfPageLayout[]; after?: string }
  | { kind: 'remove'; id: string }
  | { kind: 'move'; id: string; target: string }
  | { kind: 'rotate'; id: string }
  | { kind: 'crop'; id: string; crop: PdfCrop }
  | { kind: 'note'; id: string; note: string };

export function listPdfPages(source: Pick<PdfPageSource, 'id' | 'pageCount'>): PdfPageLayout[] {
  return Array.from({ length: source.pageCount }, (_, sourcePage) => ({
    id: `${source.id}-${sourcePage}`,
    sourceId: source.id,
    sourcePage,
  }));
}

export function applyPdfPageEdits(base: PdfPageSource, edits: PdfPageEdit[]): PdfPageLayout[] {
  const pages = listPdfPages(base);
  for (const edit of edits) {
    if (edit.kind === 'insert') {
      const index = edit.after ? pages.findIndex((page) => page.id === edit.after) : -1;
      pages.splice(index < 0 ? pages.length : index + 1, 0, ...edit.pages);
      continue;
    }
    const index = pages.findIndex((page) => page.id === edit.id);
    if (index < 0) continue;
    const page = pages[index];
    switch (edit.kind) {
      case 'remove':
        if (pages.length > 1) pages.splice(index, 1);
        break;
      case 'move': {
        const target = pages.findIndex(({ id }) => id === edit.target);
        if (target < 0 || target === index) break;
        pages.splice(index, 1);
        pages.splice(target, 0, page);
        break;
      }
      case 'rotate':
        pages[index] = { ...page, addedRotation: ((page.addedRotation ?? 0) + 90) % 360 };
        break;
      case 'crop':
        pages[index] = { ...page, crop: edit.crop };
        break;
      case 'note':
        pages[index] = { ...page, note: edit.note };
        break;
    }
  }
  return pages;
}

export async function readPdfPageSource(id: string, bytes: Uint8Array<ArrayBuffer>): Promise<PdfPageSource> {
  const pdf = await PDFDocument.load(bytes, { updateMetadata: false });
  const pageCount = pdf.getPageCount();
  if (!pageCount) throw new Error('The PDF has no pages.');
  return { id, bytes, pageCount };
}

function cropLayout(page: PDFPage, crop: PdfCrop | undefined) {
  if (!crop) return;
  const box = page.getCropBox();
  const width = box.width - crop.left - crop.right;
  const height = box.height - crop.top - crop.bottom;
  if (width < 18 || height < 18) throw new Error('The crop would leave less than 18 pt of the page.');
  page.setCropBox(box.x + crop.left, box.y + crop.bottom, width, height);
}

export async function assemblePdfPages(
  sources: ReadonlyMap<string, PdfPageSource>,
  layout: PdfPageLayout[],
): Promise<Uint8Array<ArrayBuffer>> {
  const output = await PDFDocument.create();
  const copied = new Map<string, Map<number, PDFPage>>();
  for (const [sourceId, source] of sources) {
    const indices = [...new Set(layout.filter((page) => page.sourceId === sourceId).map((page) => page.sourcePage))];
    if (!indices.length) continue;
    const pdf = await PDFDocument.load(source.bytes, { updateMetadata: false });
    if (pdf.catalog.get(PDFName.of('AcroForm'))) {
      const form = pdf.getForm();
      if (form.getFields().length) form.flatten({ updateFieldAppearances: false });
    }
    const pages = await output.copyPages(pdf, indices);
    copied.set(sourceId, new Map(indices.map((index, position) => [index, pages[position]])));
  }
  const font = layout.some((page) => page.note) ? await output.embedFont(StandardFonts.Helvetica) : null;
  for (const entry of layout) {
    const original = entry.sourceId && copied.get(entry.sourceId)?.get(entry.sourcePage);
    if (entry.sourceId && !original) throw new Error('A source PDF page is missing.');
    const page = output.addPage(original || entry.dimensions);
    if (entry.addedRotation) page.setRotation(degrees((page.getRotation().angle + entry.addedRotation) % 360));
    cropLayout(page, entry.crop);
    if (font && entry.note) {
      const crop = page.getCropBox();
      const chars = entry.note.replace(/[^\x20-\x7E\n]/g, ' ').trim();
      if (chars) page.drawText(chars, {
        x: crop.x + 8,
        y: crop.y + 16,
        size: 10,
        color: rgb(0.07, 0.27, 0.57),
        maxWidth: Math.max(10, crop.width - 16),
        font,
      });
    }
  }
  return new Uint8Array(await output.save({ updateFieldAppearances: false }));
}

export function parsePdfPageRange(range: string, pageCount: number): number[] {
  if (!range.trim()) throw new Error('Enter a page range such as 1, 3–5.');
  const picked = new Set<number>();
  for (const value of range.split(',')) {
    const match = /^(\d+)(?:\s*[-–]\s*(\d+))?$/.exec(value.trim());
    const start = Number(match?.[1]);
    const end = Number(match?.[2] || start);
    if (!match || start < 1 || end < start || end > pageCount) {
      throw new Error(`Page ranges must be between 1 and ${pageCount}.`);
    }
    for (let page = start; page <= end; page += 1) picked.add(page);
  }
  return [...picked].sort((a, b) => a - b);
}
