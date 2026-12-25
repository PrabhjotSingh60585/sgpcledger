import * as XLSX from 'xlsx';
import {
  SGPC_GRID_CATEGORIES,
  SGPC_GRID_NUMERIC_KEYS,
  computeGroupSummary,
  computeSgpcGridReport,
  computeSubheadColumns,
  getHeadsByCategory,
  getMergedSubheads,
  getSgpcGridYearLabels,
  getSubheadsByCategorySortedForPrint,
  normalizeSgpcGridState,
  safeNum,
  type SgpcGridCategoryId,
  type SgpcGridComputedColumns,
  type SgpcGridHeadDef,
  type SgpcGridSubheadDef,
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
  const report = computeSgpcGridReport(state.entries, state.customHeads, state.customSubheads);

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
    for (const sub of getSubheadsByCategorySortedForPrint('INCOME', state.customSubheads)) {
      rows.push([sub.printSNo, sub.namePa, ...rowValuesFromComputed(computeSubheadColumns(state.entries[sub.id]))]);
    }
  } else {
    for (const head of getHeadsByCategory('INCOME', state.customHeads)) {
      rows.push([head.printSNo, head.displayTitle, ...rowValuesFromComputed(report.headTotals[head.id])]);
    }
  }
  rows.push(['', SGPC_GRID_CATEGORIES[0].totalLabelPa, ...rowValuesFromComputed(report.incomeTotal)]);
  rows.push(['', 'ਘਾਟਾ', ...rowValuesFromComputed(report.deficit, true)]);

  // P/L
  rows.push(['P/L']);
  if (mode === 'full') {
    for (const sub of getSubheadsByCategorySortedForPrint('PL', state.customSubheads)) {
      rows.push([sub.printSNo, sub.namePa, ...rowValuesFromComputed(computeSubheadColumns(state.entries[sub.id]))]);
    }
  } else {
    for (const head of getHeadsByCategory('PL', state.customHeads)) {
      rows.push([head.printSNo, head.displayTitle, ...rowValuesFromComputed(report.headTotals[head.id])]);
    }
  }
  rows.push(['', SGPC_GRID_CATEGORIES[1].totalLabelPa, ...rowValuesFromComputed(report.plTotal)]);
  rows.push(['', 'ਸਹਾਇਤਾ ਦੇਣ ਤੋਂ ਬਾਅਦ ਘਾਟਾ', ...rowValuesFromComputed(report.deficitAfterPL)]);
  rows.push(['', 'ਕੁੱਲ ਜੋੜ', ...rowValuesFromComputed(report.incomeGrandTotal)]);

  // EXPENSE
  rows.push(['EXPENSE']);
  if (mode === 'full') {
    for (const sub of getSubheadsByCategorySortedForPrint('EXPENSE', state.customSubheads)) {
      rows.push([sub.printSNo, sub.namePa, ...rowValuesFromComputed(computeSubheadColumns(state.entries[sub.id]))]);
    }
  } else {
    for (const head of getHeadsByCategory('EXPENSE', state.customHeads)) {
      rows.push([head.printSNo, head.displayTitle, ...rowValuesFromComputed(report.headTotals[head.id])]);
    }
  }
  rows.push(['', SGPC_GRID_CATEGORIES[2].totalLabelPa, ...rowValuesFromComputed(report.expenseTotal)]);
  rows.push(['', 'ਬੱਚਤ', ...rowValuesFromComputed(report.surplus, true)]);
  rows.push(['', 'ਕੁੱਲ ਜੋੜ', ...rowValuesFromComputed(report.expenseGrandTotal)]);

  return rows;
}

function buildGroupSummaryRows(
  state: SgpcOfficialGridState,
  institutionName: string
): Array<Array<string | number>> {
  const labels = getSgpcGridYearLabels(state.financialYearStart);
  const report = computeSgpcGridReport(state.entries, state.customHeads, state.customSubheads);
  const groups = computeGroupSummary(report, state.customHeads, state.customSubheads);

  const rows: Array<Array<string | number>> = [
    ['ੴ ਵਾਹਿਗੁਰੂ ਜੀ ਕੀ ਫ਼ਤਹ ॥'],
    [institutionName || 'SGPC Institution'],
    [`GROUP SUMMARY — FY ${labels.currentFY}`],
    [],
    [
      'Category / Head Group',
      'Subheads',
      labels.y1,
      labels.y2,
      labels.y3,
      'Q1+Q2+Q3',
      'Q4',
      `${labels.currentFY} Total`,
      '% Share',
      `Approved (${labels.currentFY})`,
      'Variance',
      `Demand (${labels.demandFY})`,
      'Growth %',
    ],
  ];

  for (const g of groups) {
    rows.push([g.category.printLabel]);
    for (const r of g.rows) {
      rows.push([
        r.head.displayTitle,
        r.subheadCount,
        Math.round(r.totals.y1),
        Math.round(r.totals.y2),
        Math.round(r.totals.y3),
        Math.round(r.totals.q123),
        Math.round(r.totals.q4),
        Math.round(r.totals.fyTotal),
        `${r.sharePercent.toFixed(1)}%`,
        Math.round(r.totals.approved),
        Math.round(r.varianceApproved),
        Math.round(r.totals.demandNext),
        r.totals.fyTotal > 0 ? `${r.growthPercent.toFixed(1)}%` : '-',
      ]);
    }
    rows.push([
      g.category.totalLabelPa,
      g.subheadCount,
      Math.round(g.totals.y1),
      Math.round(g.totals.y2),
      Math.round(g.totals.y3),
      Math.round(g.totals.q123),
      Math.round(g.totals.q4),
      Math.round(g.totals.fyTotal),
      '100.0%',
      Math.round(g.totals.approved),
      Math.round(g.totals.approved - g.totals.fyTotal),
      Math.round(g.totals.demandNext),
      g.totals.fyTotal > 0 ? `${(((g.totals.demandNext - g.totals.fyTotal) / g.totals.fyTotal) * 100).toFixed(1)}%` : '-',
    ]);
  }

  return rows;
}

/**
 * Exports exact PrintBudgetReport, PrintBudgetReportSummary, or Group Summary to Excel (.xlsx),
 * always including financialYear and custom heads/subheads metadata for lossless re-import.
 */
export function exportSgpcOfficialGridToExcel(
  state: SgpcOfficialGridState,
  institutionName: string,
  mode: 'full' | 'summary' | 'group' = 'full'
): string {
  const labels = getSgpcGridYearLabels(state.financialYearStart);
  const wb = XLSX.utils.book_new();

  if (mode === 'group') {
    const wsGroup = XLSX.utils.aoa_to_sheet(buildGroupSummaryRows(state, institutionName));
    wsGroup['!cols'] = [{ wch: 48 }, { wch: 10 }, ...Array.from({ length: 11 }, () => ({ wch: 14 }))];
    XLSX.utils.book_append_sheet(wb, wsGroup, `GroupSummary_${labels.currentFY}`.slice(0, 31));
  } else {
    const sheetRows = buildOfficialWorkbookRows(state, institutionName, mode);
    const ws = XLSX.utils.aoa_to_sheet(sheetRows);
    ws['!cols'] = [{ wch: 7 }, { wch: 52 }, ...Array.from({ length: 11 }, () => ({ wch: 15 }))];
    ws['!merges'] = [
      { s: { r: 0, c: 0 }, e: { r: 0, c: 12 } },
      { s: { r: 1, c: 0 }, e: { r: 1, c: 12 } },
      { s: { r: 2, c: 0 }, e: { r: 2, c: 12 } },
    ];
    const sheetName = mode === 'full' ? `Budget_${labels.currentFY}_Full` : `Budget_${labels.currentFY}_Summary`;
    XLSX.utils.book_append_sheet(wb, ws, sheetName.slice(0, 31));
  }

  if (mode === 'full') {
    const allSubs = getMergedSubheads(state.customSubheads);
    const gridRows: Array<Array<string | number>> = [
      [
        'Subhead ID',
        'Category',
        'Subhead',
        labels.y1,
        labels.y2,
        labels.prevQ4,
        labels.y3,
        'Q1',
        'Q2',
        'Q3',
        'Q4',
        `${labels.currentFY} Total`,
        `Approved (${labels.currentFY})`,
        `Demand (${labels.demandFY})`,
        'Head ID',
        'Name EN',
        'Is Custom',
      ],
    ];
    for (const sub of allSubs) {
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
        sub.headId,
        sub.nameEn || '',
        sub.isCustom ? '1' : '0',
      ]);
    }
    const wsGrid = XLSX.utils.aoa_to_sheet(gridRows);
    wsGrid['!cols'] = [{ wch: 14 }, { wch: 10 }, { wch: 48 }, ...Array.from({ length: 11 }, () => ({ wch: 14 })), { wch: 14 }, { wch: 30 }, { wch: 10 }];
    XLSX.utils.book_append_sheet(wb, wsGrid, 'CreateGrid_Editable');

    if (state.customHeads && state.customHeads.length > 0) {
      const chRows: Array<Array<string | number>> = [['ID', 'Category', 'PrintSNo', 'Title PA', 'Title EN']];
      for (const h of state.customHeads) {
        chRows.push([h.id, h.category, h.printSNo, h.titlePa, h.titleEn || '']);
      }
      XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet(chRows), 'CustomHeads');
    }
  }

  const safeInst = (institutionName || 'SGPC_Institution')
    .replace(/[^a-zA-Z0-9\u0A00-\u0A7F]+/g, '_')
    .slice(0, 32);
  const modeLabel = mode === 'full' ? 'Full' : mode === 'summary' ? 'Summary' : 'GroupSummary';
  const fileName = `SGPC_Budget_${modeLabel}_${safeInst}_FY${labels.currentFY}.xlsx`;
  XLSX.writeFile(wb, fileName);
  return fileName;
}

/**
 * Imports values (and custom heads/subheads if exported from SGPC Ledger)
 * from an exported Excel (.xlsx/.xls/.csv) workbook.
 */
export function parseSgpcOfficialGridFromExcel(
  buffer: ArrayBuffer,
  fallbackFyStart: number
): { state: SgpcOfficialGridState; matchedCount: number; unmatchedNames: string[] } {
  const wb = XLSX.read(buffer, { type: 'array' });
  const customHeads: SgpcGridHeadDef[] = [];
  const customSubheads: SgpcGridSubheadDef[] = [];

  if (wb.SheetNames.includes('CustomHeads')) {
    const chAoa = XLSX.utils.sheet_to_json<Array<string | number>>(wb.Sheets['CustomHeads'], { header: 1 });
    for (let i = 1; i < chAoa.length; i++) {
      const row = chAoa[i];
      if (!row || !row[0] || !row[3]) continue;
      const cat = String(row[1] || 'EXPENSE').toUpperCase() as SgpcGridCategoryId;
      const titlePa = String(row[3]).trim();
      const titleEn = row[4] ? String(row[4]).trim() : undefined;
      customHeads.push({
        id: String(row[0]).trim(),
        category: ['INCOME', 'PL', 'EXPENSE'].includes(cat) ? cat : 'EXPENSE',
        printSNo: Number(row[2]) || 99,
        titlePa,
        titleEn,
        displayTitle: titleEn ? `${titlePa} ${titleEn}` : titlePa,
        isCustom: true,
      });
    }
  }

  let matchedCount = 0;
  const unmatchedNames: string[] = [];

  if (wb.SheetNames.includes('CreateGrid_Editable')) {
    const aoa = XLSX.utils.sheet_to_json<Array<string | number>>(wb.Sheets['CreateGrid_Editable'], { header: 1 });
    const entries: SgpcOfficialGridState['entries'] = {};
    for (let i = 1; i < aoa.length; i++) {
      const row = aoa[i];
      if (!row || !row[0]) continue;
      const id = String(row[0]).trim();
      const isCustom = String(row[16] || '') === '1';
      if (isCustom && row[14] && row[2]) {
        const cat = String(row[1] || 'EXPENSE').toUpperCase() as SgpcGridCategoryId;
        customSubheads.push({
          id,
          printSNo: 99 + customSubheads.length,
          category: ['INCOME', 'PL', 'EXPENSE'].includes(cat) ? cat : 'EXPENSE',
          headId: String(row[14]).trim(),
          namePa: String(row[2]).trim(),
          nameEn: row[15] ? String(row[15]).trim() : undefined,
          isCustom: true,
        });
      }
      entries[id] = {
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
    return {
      state: normalizeSgpcGridState({ financialYearStart: fallbackFyStart, entries, customHeads, customSubheads }, fallbackFyStart),
      matchedCount,
      unmatchedNames,
    };
  }

  // Fallback: Parse live site ExportBudgetReportToExcel layout
  const state = normalizeSgpcGridState({ financialYearStart: fallbackFyStart, entries: {} }, fallbackFyStart);
  const norm = (s: unknown) => String(s || '').replace(/\s+/g, '').replace(/[਼ੰਂ.(),–-]/g, '').toLowerCase();
  const allSubs = getMergedSubheads();
  const byNormPa = new Map(allSubs.map((s) => [norm(s.namePa), s]));
  const firstSheet = wb.Sheets[wb.SheetNames[0]];
  const aoa = XLSX.utils.sheet_to_json<Array<string | number>>(firstSheet, { header: 1 });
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

    let target = byNormPa.get(norm(label));
    if (!target && activeCategory) {
      target = allSubs.find((s) => s.category === activeCategory && s.printSNo === sNo);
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
