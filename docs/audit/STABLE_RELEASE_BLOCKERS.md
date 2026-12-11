# Stable 1.0 Release Blockers

## Verified blockers

- Live institutional pilot has not been conducted.
- Windows clean-install and upgrade evidence is pending.
- External integrations require authorized credentials, hardware, or sandbox access.
- The automated functional suites pass, but the strict dependency gate blocks release on 1 critical and 11 unapproved high vulnerabilities.
- The new ESLint release gate reports 6,020 errors and 12,858 warnings in existing code and must be cleared or appropriately resolved before qualification.
- Live pilot, hardware, desktop installation, and external-service evidence remain external blockers.

## Version policy

The public package version remains `6.0.1` until release qualification evidence is complete.
