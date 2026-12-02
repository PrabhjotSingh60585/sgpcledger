import { NextResponse } from 'next/server';
import { z } from 'zod';
import { getAdminRequestContext } from '@/lib/api-auth';
import { getAdminDb } from '@/lib/firebase-admin';
import { createDefaultTemplateForReport, getReportDefinition, REPORT_REGISTRY } from '@/lib/report-designer/report-registry';
import type { ReportCustomizationTemplate } from '@/lib/report-designer/template-types';
import { canManageDocumentTemplates, documentAuditEntry } from '@/lib/server-document-workspace';

const text = z.string().max(240);
const color = z.string().regex(/^#[0-9a-f]{6}$/i);
const margin = z.number().min(0).max(120);
const align = z.enum(['left', 'center', 'right', 'justified']);
const pdfLayout = z.object({
  paperSize: z.enum(['A3', 'A4', 'A5', 'Legal', 'Letter', 'Custom']),
  orientation: z.enum(['portrait', 'landscape', 'auto']),
  marginTop: margin,
  marginRight: margin,
  marginBottom: margin,
  marginLeft: margin,
  customWidthMm: z.number().min(40).max(1000),
  customHeightMm: z.number().min(40).max(1000),
  scaleMode: z.enum(['fit_width', 'fit_page', 'custom']),
  scalePercent: z.number().min(10).max(300),
  fitToWidth: z.boolean(),
  singlePageFit: z.boolean(),
  fontFamily: z.enum(['helvetica', 'times', 'courier', 'gurmukhi']),
  fontSize: z.number().min(3).max(36),
  headerFontSize: z.number().min(3).max(36),
  fontWeight: z.enum(['normal', 'bold']),
  fontColor: color,
  rowHeight: z.number().min(0).max(150),
  tableBorderWidth: z.number().min(0).max(6),
  tableBorderColor: color,
  tableHeaderBgColor: color,
  tableHeaderTextColor: color,
  headerBgColor: color,
  headerTextColor: color,
  headerAccentColor: color,
  footerTextColor: color,
  textWrap: z.boolean(),
  repeatHeaders: z.boolean(),
  hideEmptyColumns: z.boolean(),
  showGrandTotals: z.boolean(),
  showHeader: z.boolean(),
  schoolName: text,
  reportTitle: text,
  reportSubtitle: text,
  customHeaderText: text,
  customFooterText: text,
  showLogo: z.boolean(),
  logoUrl: z.string().max(1500).refine((value) => value === '' || /^https:\/\//i.test(value)),
  showFooter: z.boolean(),
  showPageNumber: z.boolean(),
  pageNumberFormat: z.enum(['Page X of Y', 'X / Y', 'Page X']),
  qrCodeEnabled: z.boolean(),
  stampText: text,
  stampPosition: z.enum(['bottom-right', 'bottom-left', 'top-right']),
  watermarkText: text,
  watermarkOpacity: z.number().min(0).max(1),
  manualPageBreaks: z.array(z.number().int().positive()).max(100),
  printAreaMode: z.enum(['all', 'range']),
  printPageRange: z.string().max(240).regex(/^[\d,\s-]*$/),
  signatories: z.array(z.object({
    id: text, title: text, name: text.optional(), designation: text.optional(), showSignatureLine: z.boolean(),
  })).max(8),
  columns: z.array(z.object({
    id: text, visible: z.boolean(), width: z.number().min(1).max(1000), order: z.number().int().min(0).max(1000),
    customHeader: text, align,
  })).max(200),
}).partial();

const layoutRequest = z.object({
  branchId: z.string(),
  reportId: z.string(),
  institutional: z.boolean(),
  patch: z.object({ hideZeroBalance: z.boolean().optional(), pdf: pdfLayout.optional() }),
});

export async function GET(request: Request) {
  const caller = await getAdminRequestContext(request);
  const query = new URL(request.url).searchParams;
  if (!caller) return NextResponse.json({ error: 'Sign in to Ledger.' }, { status: 401 });
  const report = getReportDefinition(query.get('reportId') || '');
  if (!report?.supportedFormats.includes('pdf') || !canManageDocumentTemplates(caller, query.get('branchId') || '')) {
    return NextResponse.json({ error: 'You do not have permission to save this layout.' }, { status: 403 });
  }
  return NextResponse.json({ canSave: true });
}

export async function POST(request: Request) {
  const caller = await getAdminRequestContext(request);
  if (!caller) return NextResponse.json({ error: 'Sign in to Ledger.' }, { status: 401 });
  const parsed = layoutRequest.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: 'Some report layout settings are invalid.' }, { status: 400 });
  const { branchId, reportId, institutional, patch } = parsed.data;
  const report = getReportDefinition(reportId);
  if (!report?.supportedFormats.includes('pdf') || !canManageDocumentTemplates(caller, branchId)) {
    return NextResponse.json({ error: 'You do not have permission to save this layout.' }, { status: 403 });
  }
  const db = getAdminDb();
  if (!db) return NextResponse.json({ error: 'Report Template Settings is unavailable.' }, { status: 503 });

  const {
    columns, reportTitle, reportSubtitle, manualPageBreaks, printPageRange, printAreaMode, stampText, signatories, ...sharedPdf
  } = patch.pdf || {};
  const selectedPdf = institutional ? sharedPdf : patch.pdf;
  const sharedPatch = { pdf: sharedPdf, ...(patch.hideZeroBalance === undefined ? {} : { hideZeroBalance: patch.hideZeroBalance }) };
  const definitions = institutional ? REPORT_REGISTRY.filter((item) => item.supportedFormats.includes('pdf')) : [report];
  const settings = db.collection('system_settings');
  const refs = definitions.map((item) => settings.doc(`report_tpl_${branchId}_${item.id}`));
  const defaultsRef = settings.doc(`report_default_layout_${branchId}`);
  const auditRef = db.collection('audit_logs').doc();
  const now = new Date().toISOString();
  const actor = caller.profile.displayName || caller.profile.name || caller.uid;
  try {
    await db.runTransaction(async (transaction) => {
      const [defaults, ...snapshots] = await transaction.getAll(defaultsRef, ...refs);
      const institutionalPdf = defaults.data()?.pdf;
      snapshots.forEach((snapshot, index) => {
        if (institutional && !snapshot.exists) return;
        const definition = definitions[index];
        const factory = createDefaultTemplateForReport(definition, branchId);
        const existing = snapshot.data() as ReportCustomizationTemplate | undefined;
        const base = existing?.reportId === definition.id ? existing : {
          ...factory,
          ...(defaults.data()?.hideZeroBalance === undefined ? {} : { hideZeroBalance: defaults.data()?.hideZeroBalance }),
          pdf: { ...factory.pdf, ...institutionalPdf },
        };
        const version = (base.version || 1) + 1;
        const pdf = { ...base.pdf, ...selectedPdf };
        if (!institutional && columns) {
          const overrides = new Map(columns.map((column) => [column.id, column]));
          pdf.columns = base.pdf.columns.map((column: any) => ({ ...column, ...overrides.get(column.id) }));
        }
        transaction.set(refs[index], {
          ...base, pdf, ...(patch.hideZeroBalance === undefined ? {} : { hideZeroBalance: patch.hideZeroBalance }),
          branchId, version, updatedAt: now, updatedBy: caller.uid, updatedByName: actor,
          versionHistory: [{
            version, updatedAt: now, updatedBy: actor,
            changeSummary: institutional ? 'Applied institutional PDF formatting' : 'Saved layout from File Preview',
          }, ...(base.versionHistory || []).slice(0, 19)],
        });
      });
      if (institutional) {
        transaction.set(defaultsRef, { ...sharedPatch, branchId, updatedBy: caller.uid, updatedAt: now }, { merge: true });
      }
      transaction.create(auditRef, documentAuditEntry(caller, branchId, 'pdf_template_save', report.title, reportId));
    });
    return NextResponse.json({ success: true });
  } catch {
    return NextResponse.json({ error: 'Could not save this layout to Report Template Settings.' }, { status: 503 });
  }
}
