# SGPC Ledger Release Checklist

## Document Control
- Version: 1.0
- Date: 2026-10-20
- Applies to: Web and PWA releases

## Pre-Build Checks

### Source Code
- [ ] No .env files committed to version control
- [ ] No private keys, service account JSON, or signing keys in source tree
- [ ] No source maps in production build output
- [ ] No hardcoded credentials (API keys, passwords, secrets)
- [ ] Dependency lockfile is committed and up to date
- [ ] npm audit passes with no critical/high vulnerabilities

### Build Configuration
- [ ] Webpack production mode with devtool: false or hidden source maps

### Secrets
- [ ] .env.local is in .gitignore
- [ ] .env.example contains no real secret values
- [ ] Firebase Admin SDK credentials only in server environment/CI secrets
- [ ] Gmail app password only in server environment/CI secrets

## Pre-Release Testing

### Authorization Tests
- [ ] Cross-branch access denied (Staff at Branch A cannot access Branch B records)
- [ ] Unauthenticated requests rejected with 401
- [ ] Insufficient role rejected with 403
- [ ] Hidden UI tab does not bypass server authorization
- [ ] Modified client request (different branchId) denied

### Integrity Tests
- [ ] Production bundles contain no source maps
- [ ] Client-side authorization changes do not bypass server checks

### Offline Tests
- [ ] Local database is encrypted
- [ ] Pending operations have unique operation IDs
- [ ] Reconnection revalidates permissions
- [ ] Expired lease blocks new protected operations
- [ ] Duplicate operation IDs prevent double-processing

## Release Execution

- [ ] Build in clean CI environment
- [ ] Smoke test the web app on a clean session

## Post-Release

- [ ] Monitor authorization failure rates
- [ ] Verify previous versions still receive critical patches (or are explicitly deprecated)
- [ ] Update threat model if new attack surface introduced

## Rollback Plan

- [ ] Previous version artifacts retained
- [ ] Database migration rollback script tested
- [ ] Communication plan for affected schools prepared
