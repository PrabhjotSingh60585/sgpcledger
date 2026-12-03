import type { CellAddress, CellObject, Range, WorkBook, WorkSheet } from 'xlsx';

export type PreviewCell = CellAddress & { sheetIndex: number };

export interface PreviewSheet {
  name: string;
  range: Range | null;
  readCell: (row: number, column: number) => string;
  populatedCells: () => Iterable<CellAddress>;
}

type DenseSheet = Array<Array<CellObject | undefined> | undefined>;

function populatedIndices(array: unknown[]) {
  return Object.keys(array).filter((key) => /^(0|[1-9]\d*)$/.test(key)).map(Number);
}

export function createPreviewSheets(workbook: WorkBook, utils: typeof import('xlsx')['utils']): PreviewSheet[] {
  return workbook.SheetNames.map((name) => {
    const sheet = workbook.Sheets[name];
    const range = sheet['!ref'] ? utils.decode_range(sheet['!ref']) : null;
    const dense = Array.isArray(sheet) ? sheet as DenseSheet : null;
    return {
      name,
      range,
      readCell(row, column) {
        const cell = dense ? dense[row]?.[column] : (sheet as WorkSheet)[utils.encode_cell({ r: row, c: column })];
        return cell ? utils.format_cell(cell) : '';
      },
      *populatedCells() {
        if (dense) {
          for (const r of populatedIndices(dense)) {
            const row = dense[r];
            if (row) for (const c of populatedIndices(row)) yield { r, c };
          }
        } else {
          const addresses = Object.keys(sheet).filter((key) => !key.startsWith('!')).map(utils.decode_cell);
          addresses.sort((a, b) => a.r - b.r || a.c - b.c);
          yield* addresses;
        }
      },
    };
  });
}

export function* findPreviewCells(sheets: PreviewSheet[], search: string): IterableIterator<PreviewCell | null> {
  const term = search.trim().toLocaleLowerCase();
  if (!term) return;
  let checked = 0;
  for (const [sheetIndex, sheet] of sheets.entries()) {
    for (const { r, c } of sheet.populatedCells()) {
      if (sheet.readCell(r, c).toLocaleLowerCase().includes(term)) yield { sheetIndex, r, c };
      if (++checked % 2048 === 0) yield null;
    }
  }
}

export function previewColumnName(index: number) {
  let label = '';
  for (let n = index + 1; n > 0; n = Math.floor((n - 1) / 26)) {
    label = String.fromCharCode(65 + (n - 1) % 26) + label;
  }
  return label;
}

export function parsePreviewAddress(address: string): CellAddress | null {
  const match = /^\$?([A-Z]{1,3})\$?([1-9]\d{0,6})$/i.exec(address.trim());
  if (!match) return null;
  const column = Array.from(match[1].toUpperCase()).reduce((value, letter) => value * 26 + letter.charCodeAt(0) - 64, 0);
  const row = Number(match[2]);
  if (row > 1_048_576 || column > 16_384) return null;
  return { r: row - 1, c: column - 1 };
}

export function previewAxis(offset: number, extent: number, count: number, cellSize: number) {
  const start = Math.max(0, Math.floor(offset / cellSize) - 2);
  const end = Math.min(count, Math.ceil((offset + extent) / cellSize) + 2);
  return Array.from({ length: Math.max(0, end - start) }, (_, index) => start + index);
}
