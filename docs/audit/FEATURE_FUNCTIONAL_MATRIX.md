# Feature Functional Matrix

The matrix is evidence-based. A feature is only marked verified after executing or observing its complete UI-to-persistence path.

| Area | Automated evidence | Status |
|---|---|---|
| TypeScript compilation | `npm run typecheck` passed | Verified baseline |
| ESLint quality gate | `npm run lint` reports existing repository debt | 6,020 errors, 12,858 warnings |
| Core release regression | `npm run test:release` passed 308 tests, 1 skipped | Verified baseline |
| Payroll attendance calculation | 6 payroll-attendance tests passed | Verified baseline |
| Dependency audit gate | Strict audit runs and blocks unresolved findings | 1 critical and 11 unapproved high findings remain |
| Dedicated rules suite | `npm run test:rules` passed | Verified |
| Dedicated payment suite | Release suite passed 21 tests | Verified |
| Dedicated biometric suite | Release suite passed 22 tests | Verified |
| Live institutional pilot | Not available in repository environment | External blocker |
| Clean-install and upgrade MSI | Not performed | External blocker |
