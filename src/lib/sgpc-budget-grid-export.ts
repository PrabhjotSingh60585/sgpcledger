import * as XLSX from 'xlsx';
import {
  SGPC_GRID_CATEGORIES,
  SGPC_GRID_NUMERIC_KEYS,
  SGPC_GRID_SUBHEADS,
  computeSgpcGridReport,
  computeSubheadColumns,
  getHeadsByCategory,
  getSgpcGridYearLabels,
  getSubheadsByCategorySortedForPrint,
  normalizeSgpcGridState,
  safeNum,
  type SgpcGridComputedColumns,
  type SgpcOfficialGridState,
} from './sgpc-budget-grid-schema';

function rowValuesFromComputed(c: SgpcGridComputedColumns, dashIfZero = false): Array<number | string> {
  return SGPC_GRID_NUMERIC_KEYS.map((key) => {
    const val = Math.round(safeNum(c[key]));
    if (dashIfZero && val === 0) return '-';
    return val;
  });
}

function buildOfficialWorkbookRows(
  state: SgpcOfficialGridState,
  institutionName: string,
  mode: 'full' | 'summary'
): Array<Array<string | number>> {
  const labels = getSgpcGridYearLabels(state.financialYearStart);
  const report = computeSgpcGridReport(state.entries);

  const rows: Array<Array<string | number>> = [
    ['ੴ ਵਾਹਿਗੁਰੂ ਜੀ ਕੀ ਫ਼ਤਹ ॥'],
    [institutionName || 'SGPC Institution'],
    [`ਬਜਟ ਸਾਲ ${labels.reportTitleFY} (FY ${labels.currentFY})`],
    [],
    [
      'S.No',
      'ਨਾਮ ਖਾਤਾ',
      labels.y1,
      labels.y2,
      labels.y3,
      'Q1',
      'Q2',
      'Q3',
      'Q1+Q2+Q3',
      'Q4',
      `${labels.currentFY} Total`,
      `Approved Budget (${labels.currentFY})`,
      `Demand ${labels.demandFY}`,
    ],
    [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13],
  ];

  // INCOME
  rows.push(['INCOME']);
  if (mode === 'full') {
    for (const sub of getSubheadsByCategorySortedForPrint('INCOME')) {
      rows.push([sub.printSNo, sub.namePa, ...rowValuesFromComputed(computeSubheadColumns(state.entries[sub.id]))]);
    }
  } else {
    for (const head of getHeadsByCategory('INCOME')) {
      rows.push([head.printSNo, head.displayTitle, ...rowValuesFromComputed(report.headTotals[head.id])]);
    }
  }
  rows.push(['', SGPC_GRID_CATEGORIES[0].totalLabelPa, ...rowValuesFromComputed(report.incomeTotal)]);
  rows.push(['', 'ਘਾਟਾ', ...rowValuesFromComputed(report.deficit, true)]);

  // P/L
  rows.push(['P/L']);
  if (mode === 'full') {
    for (const sub of getSubheadsByCategorySortedForPrint('PL')) {
      rows.push([sub.printSNo, sub.namePa, ...rowValuesFromComputed(computeSubheadColumns(state.entries[sub.id]))]);
    }
  } else {
    for (const head of getHeadsByCategory('PL')) {
      rows.push([head.printSNo, head.displayTitle, ...rowValuesFromComputed(report.headTotals[head.id])]);
    }
  }
  rows.push(['', SGPC_GRID_CATEGORIES[1].totalLabelPa, ...rowValuesFromComputed(report.plTotal)]);
  rows.push(['', 'ਸਹਾਇਤਾ ਦੇਣ ਤੋਂ ਬਾਅਦ ਘਾਟਾ', ...rowValuesFromComputed(report.deficitAfterPL)]);
  rows.push(['', 'ਕੁੱਲ ਜੋੜ', ...rowValuesFromComputed(report.incomeGrandTotal)]);

  // EXPENSE
  rows.push(['EXPENSE']);
  if (mode === 'full') {
    for (const sub of getSubheadsByCategorySortedForPrint('EXPENSE')) {
      rows.push([sub.printSNo, sub.namePa, ...rowValuesFromComputed(computeSubheadColumns(state.entries[sub.id]))]);
    }
  } else {
    for (const head of getHeadsByCategory('EXPENSE')) {
      rows.push([head.printSNo, head.displayTitle, ...rowValuesFromComputed(report.headTotals[head.id])]);
    }
  }
  rows.push(['', SGPC_GRID_CATEGORIES[2].totalLabelPa, ...rowValuesFromComputed(report.expenseTotal)]);
  rows.push(['', 'ਬੱਚਤ', ...rowValuesFromComputed(report.surplus, true)]);
  rows.push(['', 'ਕੁੱਲ ਜੋੜ', ...rowValuesFromComputed(report.expenseGrandTotal)]);

  return rows;
}

/**
 * Exports exact PrintBudgetReport / PrintBudgetReportSummary structure to Excel (.xlsx),
 * always including financialYear in the workbook header and filename.
 */
export function exportSgpcOfficialGridToExcel(
  state: SgpcOfficialGridState,
  institutionName: string,
  mode: 'full' | 'summary' = 'full'
): string {
  const labels = getSgpcGridYearLabels(state.financialYearStart);
  const wb = XLSX.utils.book_new();
  const sheetRows = buildOfficialWorkbookRows(state, institutionName, mode);
  const ws = XLSX.utils.aoa_to_sheet(sheetRows);

  ws['!cols'] = [
    { wch: 7 },
    { wch: 52 },
    ...Array.from({ length: 11 }, () => ({ wch: 15 })),
  ];
  ws['!merges'] = [
    { s: { r: 0, c: 0 }, e: { r: 0, c: 12 } },
    { s: { r: 1, c: 0 }, e: { r: 1, c: 12 } },
    { s: { r: 2, c: 0 }, e: { r: 2, c: 12 } },
  ];

  const sheetName = mode === 'full' ? `Budget_${labels.currentFY}_Full` : `Budget_${labels.currentFY}_Summary`;
  XLSX.utils.book_append_sheet(wb, ws, sheetName.slice(0, 31));

  // Add raw CreateGrid sheet (with prevQ4) when exporting full report
  if (mode === 'full') {
    const gridRows: Array<Array<string | number>> = [
      ['Subhead ID', 'Category', 'Subhead', labels.y1, labels.y2, labels.prevQ4, labels.y3, 'Q1', 'Q2', 'Q3', 'Q4', `${labels.currentFY} Total`, `Approved (${labels.currentFY})`, `Demand (${labels.demandFY})`],
    ];
    for (const sub of SGPC_GRID_SUBHEADS) {
      const c = computeSubheadColumns(state.entries[sub.id]);
      gridRows.push([
        sub.id,
        sub.category,
        sub.namePa,
        c.y1,
        c.y2,
        c.prevQ4,
        c.y3,
        c.q1,
        c.q2,
        c.q3,
        c.q4,
        c.fyTotal,
        c.approved,
        c.demandNext,
      ]);
    }
    const wsGrid = XLSX.utils.aoa_to_sheet(gridRows);
    wsGrid['!cols'] = [{ wch: 10 }, { wch: 10 }, { wch: 50 }, ...Array.from({ length: 11 }, () => ({ wch: 15 }))];
    XLSX.utils.book_append_sheet(wb, wsGrid, 'CreateGrid_Editable');
  }

  const safeInst = (institutionName || 'SGPC_Institution')
    .replace(/[^a-zA-Z0-9\u0A00-\u0A7F]+/g, '_')
    .slice(0, 32);
  const fileName = `SGPC_Budget_${mode === 'full' ? 'Full' : 'Summary'}_${safeInst}_FY${labels.currentFY}.xlsx`;
  XLSX.writeFile(wb, fileName);
  return fileName;
}

/**
 * Imports values from an exported SGPC Budget Excel (.xlsx/.xls/.csv) workbook
 * (supports both our `CreateGrid_Editable` sheet and the live site's PrintBudgetReport export).
 */
export function parseSgpcOfficialGridFromExcel(
  buffer: ArrayBuffer,
  fallbackFyStart: number
): { state: SgpcOfficialGridState; matchedCount: number; unmatchedNames: string[] } {
  const wb = XLSX.read(buffer, { type: 'array' });
  const state = normalizeSgpcGridState({ financialYearStart: fallbackFyStart, entries: {} }, fallbackFyStart);
  const norm = (s: unknown) => String(s || '').replace(/\s+/g, '').replace(/[਼ੰਂ.(),–-]/g, '').toLowerCase();

  let matchedCount = 0;
  const unmatchedNames: string[] = [];

  // Prefer our structured CreateGrid_Editable sheet if present
  if (wb.SheetNames.includes('CreateGrid_Editable')) {
    const aoa = XLSX.utils.sheet_to_json<Array<string | number>>(wb.Sheets['CreateGrid_Editable'], { header: 1 });
    for (let i = 1; i < aoa.length; i++) {
      const row = aoa[i];
      if (!row || !row[0]) continue;
      const id = String(row[0]).trim();
      if (state.entries[id]) {
        state.entries[id] = {
          y1: safeNum(row[3]),
          y2: safeNum(row[4]),
          prevQ4: safeNum(row[5]),
          y3: safeNum(row[6]),
          q1: safeNum(row[7]),
          q2: safeNum(row[8]),
          q3: safeNum(row[9]),
          q4: safeNum(row[10]),
          approved: safeNum(row[12]),
          demandNext: safeNum(row[13]),
        };
        matchedCount++;
      }
    }
    return { state, matchedCount, unmatchedNames };
  }

  // Fallback: Parse live site ExportBudgetReportToExcel layout (13 columns: S.No, ਨਾਮ ਖਾਤਾ, y1, y2, y3, Q1, Q2, Q3, Q1+Q2+Q3, Q4, Total, Approved, Demand)
  const firstSheet = wb.Sheets[wb.SheetNames[0]];
  const aoa = XLSX.utils.sheet_to_json<Array<string | number>>(firstSheet, { header: 1 });
  const byNormPa = new Map(SGPC_GRID_SUBHEADS.map((s) => [norm(s.namePa), s]));
  let activeCategory: 'INCOME' | 'PL' | 'EXPENSE' | null = null;

  for (const row of aoa) {
    if (!row || row.length === 0) continue;
    const firstCell = String(row[0] ?? '').trim().toUpperCase();
    if (firstCell === 'INCOME') { activeCategory = 'INCOME'; continue; }
    if (firstCell === 'P/L') { activeCategory = 'PL'; continue; }
    if (firstCell === 'EXPENSE') { activeCategory = 'EXPENSE'; continue; }

    const sNo = Number(row[0]);
    const label = String(row[1] ?? '').trim();
    if (!label || !Number.isFinite(sNo) || sNo <= 0) continue;

    // Match by normalized Punjabi name first, then (category + printSNo)
    let target = byNormPa.get(norm(label));
    if (!target && activeCategory) {
      target = SGPC_GRID_SUBHEADS.find((s) => s.category === activeCategory && s.printSNo === sNo);
    }

    if (target) {
      state.entries[target.id] = {
        y1: safeNum(row[2]),
        y2: safeNum(row[3]),
        prevQ4: 0,
        y3: safeNum(row[4]),
        q1: safeNum(row[5]),
        q2: safeNum(row[6]),
        q3: safeNum(row[7]),
        q4: safeNum(row[9]),
        approved: safeNum(row[11]),
        demandNext: safeNum(row[12]),
      };
      matchedCount++;
    } else {
      unmatchedNames.push(label);
    }
  }

  return { state, matchedCount, unmatchedNames };
}
