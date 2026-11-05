export type SalaryPdfPageSize = 'legal' | 'a4' | 'a3';
export type SalaryPdfDensity = 'compact' | 'standard' | 'large';

export interface SalaryPdfLayoutSettings {
  pageSize: SalaryPdfPageSize;
  density: SalaryPdfDensity;
}

export const SALARY_PDF_LAYOUT_STORAGE_KEY = 'sgpc-salary-pdf-layout-v1';

export const DEFAULT_SALARY_PDF_LAYOUT: SalaryPdfLayoutSettings = {
  pageSize: 'legal',
  density: 'standard',
};

const pageSizes: SalaryPdfPageSize[] = ['legal', 'a4', 'a3'];
const densities: SalaryPdfDensity[] = ['compact', 'standard', 'large'];

export function normalizeSalaryPdfLayoutSettings(value: unknown): SalaryPdfLayoutSettings {
  if (!value || typeof value !== 'object') return DEFAULT_SALARY_PDF_LAYOUT;
  const settings = value as Partial<SalaryPdfLayoutSettings>;
  return {
    pageSize: pageSizes.includes(settings.pageSize as SalaryPdfPageSize)
      ? settings.pageSize as SalaryPdfPageSize
      : DEFAULT_SALARY_PDF_LAYOUT.pageSize,
    density: densities.includes(settings.density as SalaryPdfDensity)
      ? settings.density as SalaryPdfDensity
      : DEFAULT_SALARY_PDF_LAYOUT.density,
  };
}

export function getSalaryPdfLayoutSettings(): SalaryPdfLayoutSettings {
  if (typeof window === 'undefined') return DEFAULT_SALARY_PDF_LAYOUT;
  try {
    const storedSettings = window.localStorage.getItem(SALARY_PDF_LAYOUT_STORAGE_KEY);
    if (!storedSettings) return DEFAULT_SALARY_PDF_LAYOUT;
    return normalizeSalaryPdfLayoutSettings(JSON.parse(storedSettings));
  } catch {
    return DEFAULT_SALARY_PDF_LAYOUT;
  }
}

export function saveSalaryPdfLayoutSettings(settings: SalaryPdfLayoutSettings): void {
  if (typeof window === 'undefined') throw new Error('PDF layout preferences can only be saved in the browser.');
  window.localStorage.setItem(
    SALARY_PDF_LAYOUT_STORAGE_KEY,
    JSON.stringify(normalizeSalaryPdfLayoutSettings(settings)),
  );
}

export function getSalaryPdfDensityScale(density: SalaryPdfDensity): number {
  switch (density) {
    case 'compact':
      return 0.85;
    case 'large':
      return 1.15;
    case 'standard':
    default:
      return 1;
  }
}
