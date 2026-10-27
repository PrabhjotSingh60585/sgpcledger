/**
 * SGPC Ledger Institutional Report Styles and Theme Tokens
 * Derived from the Approved Salary Sheet visual benchmark
 */

export const REPORT_THEME = {
  institution: {
    fullName: 'SHIROMANI GURDWARA PARBANDHAK COMMITTEE (S.G.P.C.)',
    directorate: 'DIRECTORATE OF EDUCATION & CENTRAL FINANCE',
    motto: 'ੴ ਸਤਿਗੁਰ ਪ੍ਰਸਾਦਿ',
    tagline: 'OFFICIAL CERTIFIED INSTITUTIONAL RECORD',
  },
  colors: {
    // Primary Header Navy / Slate
    headerBg: [15, 23, 42] as [number, number, number], // #0F172A
    headerText: [255, 255, 255] as [number, number, number],
    headerSubtitle: [203, 213, 225] as [number, number, number], // #CBD5E1

    // SGPC Gold Accent Line
    goldAccent: [217, 119, 6] as [number, number, number], // #D97706
    goldText: [245, 158, 11] as [number, number, number], // #F59E0B

    // Deep Institutional Navy
    navyDeep: [30, 58, 138] as [number, number, number], // #1E3A8A
    navyLight: [238, 242, 255] as [number, number, number], // #EEF2FF

    // Teal (Benchmark reference)
    tealPrimary: [0, 128, 128] as [number, number, number], // #008080
    tealLight: [204, 229, 229] as [number, number, number],

    // Body Table Styling
    rowWhite: [255, 255, 255] as [number, number, number],
    rowAlternate: [248, 250, 252] as [number, number, number], // #F8FAFC
    rowBorder: [226, 232, 240] as [number, number, number], // #E2E8F0
    textPrimary: [15, 23, 42] as [number, number, number],
    textMuted: [100, 116, 139] as [number, number, number], // #64748B

    // Totals & Status Highlights
    totalRowBg: [241, 245, 249] as [number, number, number], // #F1F5F9
    netEmeraldBg: [209, 250, 229] as [number, number, number], // #D1FAE5
    netEmeraldText: [4, 120, 87] as [number, number, number], // #047857
    debitRed: [225, 29, 72] as [number, number, number], // #E11D48
    amberWarning: [180, 83, 9] as [number, number, number], // #B45309
  },
  kpiColors: {
    blue: [59, 130, 246] as [number, number, number],
    emerald: [16, 185, 129] as [number, number, number],
    amber: [245, 158, 11] as [number, number, number],
    rose: [239, 68, 68] as [number, number, number],
    slate: [71, 85, 105] as [number, number, number],
  },
  defaultSignatories: [
    { title: 'Prepared by: Bursar / Accountant', name: '' },
    { title: 'Checked by: Superintendent / Auditor', name: '' },
    { title: 'Approved by: Principal / Director', name: '' },
  ],
};
