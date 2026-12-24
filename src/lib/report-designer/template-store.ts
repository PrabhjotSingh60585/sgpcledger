import { firestore as db } from '@/firebase/firebase';
import { doc, getDoc, setDoc } from 'firebase/firestore';
import { ReportCustomizationTemplate, TemplatePresetCategory, PdfCustomSettings, ExcelCustomSettings } from './template-types';
import { REPORT_REGISTRY, createDefaultTemplateForReport, getReportDefinition } from './report-registry';

const STORAGE_KEY_PREFIX = 'sgpc_report_template_';
const BUNDLE_STORAGE_KEY_PREFIX = 'sgpc_report_bundle_';
const INSTITUTIONAL_DEFAULT_LAYOUT_PREFIX = 'sgpc_report_default_layout_';

export interface ReportTemplatePatch {
  name?: string;
  description?: string;
  hideZeroBalance?: boolean;
  pdf?: Partial<PdfCustomSettings>;
  excel?: Partial<ExcelCustomSettings>;
}

/**
 * Pure in-memory template merge helper for "Apply Once" preview/print adjustments.
 * Never persists to Firestore or localStorage.
 */
export function mergeReportTemplateOverride(
  base: ReportCustomizationTemplate,
  patch?: ReportTemplatePatch
): ReportCustomizationTemplate {
  if (!patch) return base;
  return {
    ...base,
    ...(patch.name !== undefined ? { name: patch.name } : {}),
    ...(patch.description !== undefined ? { description: patch.description } : {}),
    ...(patch.hideZeroBalance !== undefined ? { hideZeroBalance: patch.hideZeroBalance } : {}),
    pdf: patch.pdf ? { ...base.pdf, ...patch.pdf } : base.pdf,
    excel: patch.excel ? { ...base.excel, ...patch.excel } : base.excel,
  };
}

/**
 * Storage helpers for local fallback & offline fast cache
 */
function getLocalKey(reportId: string, branchId?: string): string {
  const bId = branchId || 'global';
  return `${STORAGE_KEY_PREFIX}${bId}_${reportId}`;
}

function getBundleKey(branchId?: string): string {
  const bId = branchId || 'global';
  return `${BUNDLE_STORAGE_KEY_PREFIX}${bId}`;
}

/**
 * Retrieve the active template for a given report and branch.
 * Falls back: Firestore -> LocalStorage -> Built-in default template
 */
export async function getReportTemplate(
  reportId: string,
  branchId?: string
): Promise<ReportCustomizationTemplate> {
  const bId = branchId || 'global';
  const localKey = getLocalKey(reportId, bId);

  // Firestore is authoritative: cache-first loading caused stale saved templates to
  // keep overriding the latest PDF/Excel settings after a template was edited elsewhere.
  try {
    if (db) {
      const docRef = doc(db, 'system_settings', `report_tpl_${bId}_${reportId}`);
      const snap = await getDoc(docRef);
      if (snap.exists()) {
        const data = snap.data() as ReportCustomizationTemplate;
        if (data && data.reportId === reportId) {
          if (typeof window !== 'undefined') {
            try {
              localStorage.setItem(localKey, JSON.stringify(data));
            } catch (cacheError) {
              console.warn('Could not refresh report template cache:', cacheError);
            }
          }
          return data;
        }
      }
    }
  } catch (err) {
    console.warn('Firestore fetch failed for report template, trying local cache:', err);
  }

  // Offline fallback only; always prefer the current server-saved template when available.
  if (typeof window !== 'undefined') {
    try {
      const cached = localStorage.getItem(localKey);
      if (cached) {
        const parsed = JSON.parse(cached);
        if (parsed && parsed.reportId === reportId) return parsed;
      }
    } catch (e) {
      console.warn('LocalStorage read error for report template:', e);
    }
  }

  const baseDefault = createDefaultTemplateForReport(reportId, bId);
  const instDefault = await getInstitutionalDefaultLayout(bId);
  return instDefault ? mergeReportTemplateOverride(baseDefault, instDefault) : baseDefault;
}

/**
 * Loads the institution-wide default layout override stored under system_settings.
 */
export async function getInstitutionalDefaultLayout(
  branchId?: string
): Promise<ReportTemplatePatch | null> {
  const bId = branchId || 'global';
  const localKey = `${INSTITUTIONAL_DEFAULT_LAYOUT_PREFIX}${bId}`;
  try {
    if (db) {
      const snap = await getDoc(doc(db, 'system_settings', `report_default_layout_${bId}`));
      if (snap.exists()) {
        const data = snap.data() as ReportTemplatePatch;
        if (typeof window !== 'undefined' && data) {
          try {
            localStorage.setItem(localKey, JSON.stringify(data));
          } catch {}
        }
        return data;
      }
    }
  } catch (err) {
    console.warn('Firestore fetch failed for institutional default layout:', err);
  }
  if (typeof window !== 'undefined') {
    try {
      const cached = localStorage.getItem(localKey);
      if (cached) return JSON.parse(cached) as ReportTemplatePatch;
    } catch {}
  }
  return null;
}

/**
 * Save customized template
 */
export async function saveReportTemplate(
  template: ReportCustomizationTemplate,
  branchId?: string,
  user?: { id: string; name?: string }
): Promise<ReportCustomizationTemplate> {
  const bId = branchId || template.branchId || 'global';
  const updatedVersion = (template.version || 1) + 1;
  const now = new Date().toISOString();

  const historyEntry = {
    version: updatedVersion,
    updatedAt: now,
    updatedBy: user?.name || user?.id || 'Admin',
    changeSummary: `Updated template settings for ${template.name}`,
  };

  const updatedTemplate: ReportCustomizationTemplate = {
    ...template,
    branchId: bId,
    version: updatedVersion,
    updatedAt: now,
    updatedBy: user?.id || 'admin',
    updatedByName: user?.name || 'Authorized Official',
    versionHistory: [historyEntry, ...(template.versionHistory || []).slice(0, 19)], // Keep last 20 revisions
  };

  // Persist to Firestore first when connected. Do not report success while the
  // authoritative saved template remains stale on the server.
  if (db) {
    const docRef = doc(db, 'system_settings', `report_tpl_${bId}_${template.reportId}`);
    await setDoc(docRef, updatedTemplate, { merge: true });
  }

  // Refresh the local cache only after the server save succeeds (or for offline-only use).
  if (typeof window !== 'undefined') {
    try {
      localStorage.setItem(getLocalKey(template.reportId, bId), JSON.stringify(updatedTemplate));
    } catch (e) {
      console.warn('Failed to refresh local report template cache:', e);
    }
  }

  return updatedTemplate;
}

/**
 * Bidirectional adapter for dedicated report generators (Advance Summary, Salary Bill,
 * Attendance Sheet, Approved Budget) so their original settings stay linked to the
 * central Firestore template without replacing their dedicated rendering engines.
 */
export async function syncDedicatedSettingsToCentralTemplate(
  reportId: string,
  branchId: string | undefined,
  pdfPatch: Partial<PdfCustomSettings>,
  excelPatch?: Partial<ExcelCustomSettings>,
  user?: { id: string; name?: string }
): Promise<ReportCustomizationTemplate> {
  const existing = await getReportTemplate(reportId, branchId);
  const merged: ReportCustomizationTemplate = {
    ...existing,
    pdf: { ...existing.pdf, ...pdfPatch },
    excel: excelPatch ? { ...existing.excel, ...excelPatch } : existing.excel,
  };
  return saveReportTemplate(merged, branchId, user);
}

/**
 * Reset template back to factory defaults
 */
export async function resetReportTemplateToDefault(
  reportId: string,
  branchId?: string
): Promise<ReportCustomizationTemplate> {
  const bId = branchId || 'global';
  const freshDefault = createDefaultTemplateForReport(reportId, bId);

  if (typeof window !== 'undefined') {
    try {
      localStorage.removeItem(getLocalKey(reportId, bId));
    } catch (e) {
      // ignore
    }
  }

  try {
    if (db) {
      const docRef = doc(db, 'system_settings', `report_tpl_${bId}_${reportId}`);
      await setDoc(docRef, freshDefault);
    }
  } catch (e) {
    // ignore
  }

  return freshDefault;
}

/**
 * Get all saved customized templates for a branch from local cache
 */
export function getLocalTemplatesForBranch(branchId?: string): Record<string, ReportCustomizationTemplate> {
  const bId = branchId || 'global';
  const prefix = `${STORAGE_KEY_PREFIX}${bId}_`;
  const result: Record<string, ReportCustomizationTemplate> = {};

  if (typeof window === 'undefined') return result;

  try {
    for (let i = 0; i < localStorage.length; i++) {
      const key = localStorage.key(i);
      if (key && key.startsWith(prefix)) {
        const val = localStorage.getItem(key);
        if (val) {
          const parsed = JSON.parse(val);
          if (parsed && parsed.reportId) {
            result[parsed.reportId] = parsed;
          }
        }
      }
    }
  } catch (err) {
    console.warn('Error fetching all templates from localStorage:', err);
  }

  return result;
}

/**
 * Export all customized templates for a school / branch into a validated JSON string
 */
export function exportTemplatesBundle(branchId?: string): string {
  const templates = getLocalTemplatesForBranch(branchId);
  const bundle = {
    schemaVersion: '1.0.0',
    app: 'SGPC Ledger-Report-Designer',
    exportedAt: new Date().toISOString(),
    branchId: branchId || 'global',
    totalTemplates: Object.keys(templates).length,
    templates,
  };
  return JSON.stringify(bundle, null, 2);
}

/**
 * Import templates from JSON
 */
export async function importTemplatesBundle(
  jsonStr: string,
  targetBranchId?: string,
  user?: { id: string; name?: string }
): Promise<{ importedCount: number; errors: string[] }> {
  const errors: string[] = [];
  let count = 0;

  try {
    const parsed = JSON.parse(jsonStr);
    if (!parsed || !parsed.templates || typeof parsed.templates !== 'object') {
      return { importedCount: 0, errors: ['Invalid report template JSON bundle format'] };
    }

    const bId = targetBranchId || parsed.branchId || 'global';
    for (const [reportId, tpl] of Object.entries(parsed.templates)) {
      try {
        const casted = tpl as ReportCustomizationTemplate;
        if (!casted.reportId || !casted.excel || !casted.pdf) {
          errors.push(`Skipped invalid template entry for: ${reportId}`);
          continue;
        }
        await saveReportTemplate({ ...casted, branchId: bId }, bId, user);
        count++;
      } catch (innerErr: unknown) {
        errors.push(`Failed to import ${reportId}: ${(innerErr instanceof Error ? innerErr.message : String(innerErr))}`);
      }
    }
  } catch (e: unknown) {
    return { importedCount: 0, errors: [`JSON Parse error: ${(e instanceof Error ? e.message : String(e))}`] };
  }

  return { importedCount: count, errors };
}

/**
 * Apply common school branding across all customized templates
 */
export async function applyBrandingToAllTemplates(
  branding: {
    schoolName?: string;
    branchName?: string;
    logoUrl?: string;
    address?: string;
    phone?: string;
    email?: string;
    headerBgColor?: string;
    headerTextColor?: string;
    headerAccentColor?: string;
    watermarkText?: string;
  },
  branchId?: string,
  user?: { id: string; name?: string }
): Promise<number> {
  const bId = branchId || 'global';
  const allCurrent = getLocalTemplatesForBranch(bId);

  // Persist master branding for the branch so all future templates inherit it automatically
  const masterRecord = {
    ...branding,
    branchId: bId,
    updatedAt: new Date().toISOString(),
    updatedBy: user?.name || user?.id || 'Admin',
  };

  if (typeof window !== 'undefined') {
    try {
      localStorage.setItem('sgpc_school_branding_' + bId, JSON.stringify(masterRecord));
    } catch (e) {
      console.warn('Failed to store school branding locally:', e);
    }
  }

  try {
    if (db) {
      await setDoc(doc(db, 'system_settings', 'school_branding_' + bId), masterRecord, { merge: true });
    }
  } catch (err) {
    console.warn('Failed to persist master branding to Firestore:', err);
  }

  let updatedCount = 0;

  // Propagate across ALL registered report definitions in the entire application
  for (const report of REPORT_REGISTRY) {
    const reportId = report.id;
    let tpl = allCurrent[reportId];

    if (!tpl) {
      try {
        tpl = await getReportTemplate(reportId, bId);
      } catch {
        tpl = createDefaultTemplateForReport(report, bId, branding);
      }
    }

    const updatedPdf: PdfCustomSettings = {
      ...tpl.pdf,
      ...(branding.schoolName ? { schoolName: branding.schoolName.replace(/₹/g, 'Rs.') } : {}),
      ...(branding.branchName ? { branchName: branding.branchName.replace(/₹/g, 'Rs.') } : {}),
      ...(branding.logoUrl !== undefined ? { logoUrl: branding.logoUrl, showLogo: !!branding.logoUrl } : {}),
      ...(branding.address ? { address: branding.address.replace(/₹/g, 'Rs.') } : {}),
      ...(branding.phone ? { phone: branding.phone } : {}),
      ...(branding.email ? { email: branding.email } : {}),
      ...(branding.headerBgColor ? { headerBgColor: branding.headerBgColor, tableHeaderBgColor: branding.headerBgColor } : {}),
      ...(branding.headerTextColor ? { headerTextColor: branding.headerTextColor, tableHeaderTextColor: branding.headerTextColor } : {}),
      ...(branding.headerAccentColor ? { headerAccentColor: branding.headerAccentColor } : {}),
      ...(branding.watermarkText !== undefined ? { watermarkText: branding.watermarkText.replace(/₹/g, 'Rs.') } : {}),
    };

    const updatedExcel: ExcelCustomSettings = {
      ...tpl.excel,
      ...(branding.schoolName ? { workbookAuthor: branding.schoolName } : {}),
      ...(branding.headerBgColor ? { headerBgColor: branding.headerBgColor } : {}),
      ...(branding.headerTextColor ? { headerTextColor: branding.headerTextColor } : {}),
    };

    await saveReportTemplate(
      {
        ...tpl,
        pdf: updatedPdf,
        excel: updatedExcel,
      },
      bId,
      user
    );
    updatedCount++;
  }

  return updatedCount;
}

/**
 * Presets generator: Modifies template styling according to official SGPC standard presets
 */
export function applyPresetToTemplate(
  template: ReportCustomizationTemplate,
  preset: TemplatePresetCategory
): ReportCustomizationTemplate {
  const cloned: ReportCustomizationTemplate = JSON.parse(JSON.stringify(template));
  cloned.presetCategory = preset;

  switch (preset) {
    case 'Financial Statement':
      cloned.name = `${cloned.name} (Financial Statement Format)`;
      cloned.pdf.headerBgColor = '#0f172a'; // Deep slate
      cloned.pdf.headerTextColor = '#ffffff';
      cloned.pdf.headerAccentColor = '#059669'; // Emerald
      cloned.pdf.zebraStriping = true;
      cloned.pdf.zebraColor = '#f8fafc';
      cloned.pdf.totalsBgColor = '#f1f5f9';
      cloned.pdf.totalsTextColor = '#0f172a';
      cloned.pdf.signatories = [
        { id: 'acc', title: 'Accountant / Cashier', designation: 'Accounts Department', showSignatureLine: true },
        { id: 'sec', title: 'Bursar / Internal Auditor', designation: 'Audit Committee', showSignatureLine: true },
        { id: 'pri', title: 'Principal / Head of Institution', designation: 'SGPC Institution Head', showSignatureLine: true },
      ];
      cloned.excel.headerBgColor = '#0f172a';
      cloned.excel.headerTextColor = '#ffffff';
      cloned.excel.showTotalsRow = true;
      cloned.excel.freezePanes = true;
      break;

    case 'Audit Report':
      cloned.name = `${cloned.name} (Audit & Verification Format)`;
      cloned.pdf.headerBgColor = '#1e293b'; // Slate dark
      cloned.pdf.headerAccentColor = '#d97706'; // Amber gold
      cloned.pdf.watermarkText = 'VERIFIED AUDIT COPY';
      cloned.pdf.confidentialityNotice = 'CONFIDENTIAL: For SGPC Audit Inspection & Governing Committee Records Only.';
      cloned.pdf.signatories = [
        { id: 'aud1', title: 'Senior Internal Auditor', designation: 'SGPC Audit Cell', showSignatureLine: true },
        { id: 'aud2', title: 'Chartered Accountant / Inspector', designation: 'Independent Audit Board', showSignatureLine: true },
        { id: 'sec', title: 'Secretary Education', designation: 'SGPC Education Directorate', showSignatureLine: true },
      ];
      cloned.excel.headerBgColor = '#1e293b';
      cloned.excel.headerTextColor = '#fef3c7';
      cloned.excel.includeSummarySheet = true;
      break;

    case 'Fee Collection Report':
      cloned.name = `${cloned.name} (Fee Collection Format)`;
      cloned.pdf.headerBgColor = '#065f46'; // Forest Emerald
      cloned.pdf.headerTextColor = '#ffffff';
      cloned.pdf.headerAccentColor = '#34d399';
      cloned.pdf.zebraStriping = true;
      cloned.pdf.zebraColor = '#ecfdf5';
      cloned.pdf.signatories = [
        { id: 'fee_cashier', title: 'Fee Collection Cashier', designation: 'Fee Counter', showSignatureLine: true },
        { id: 'fee_sup', title: 'Superintendent / Admin Officer', designation: 'Administrative Office', showSignatureLine: true },
      ];
      cloned.excel.headerBgColor = '#065f46';
      cloned.excel.headerTextColor = '#ffffff';
      break;

    case 'Official Letterhead':
      cloned.name = `${cloned.name} (Official SGPC Letterhead Format)`;
      cloned.pdf.headerBgColor = '#1e3a8a'; // Royal Blue
      cloned.pdf.headerTextColor = '#ffffff';
      cloned.pdf.headerAccentColor = '#f59e0b'; // Amber Gold
      cloned.pdf.showDividerLine = true;
      cloned.pdf.showLogo = true;
      cloned.pdf.signatories = [
        { id: 'sign_pri', title: 'Principal', designation: 'Head of Institution', showSignatureLine: true },
        { id: 'sign_sec', title: 'Honorary Secretary', designation: 'School Managing Committee', showSignatureLine: true },
      ];
      cloned.excel.headerBgColor = '#1e3a8a';
      cloned.excel.headerTextColor = '#ffffff';
      break;

    case 'Standard School Report':
    default:
      cloned.name = `${cloned.name} (Standard Layout)`;
      cloned.pdf.headerBgColor = '#1e3a8a';
      cloned.pdf.headerTextColor = '#ffffff';
      cloned.pdf.headerAccentColor = '#3b82f6';
      cloned.pdf.zebraStriping = true;
      cloned.pdf.zebraColor = '#f9fafb';
      cloned.pdf.signatories = [
        { id: 'prep', title: 'Prepared By', designation: 'Clerk / Staff', showSignatureLine: true },
        { id: 'chk', title: 'Checked By', designation: 'Accountant', showSignatureLine: true },
        { id: 'pri', title: 'Principal / Sanctioning Authority', designation: 'Principal', showSignatureLine: true },
      ];
      cloned.excel.headerBgColor = '#1e3a8a';
      cloned.excel.headerTextColor = '#ffffff';
      break;
  }

  return cloned;
}
