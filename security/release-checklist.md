# SGPC Ledger Release Checklist

## Document Control
- Version: 1.0
- Date: 2026-10-20
- Applies to: All releases (web, Android, Electron desktop)

## Pre-Build Checks

### Source Code
- [ ] No .env files committed to version control
- [ ] No private keys, service account JSON, or signing keys in source tree
- [ ] No source maps in production build output
- [ ] No hardcoded credentials (API keys, passwords, secrets)
- [ ] Dependency lockfile is committed and up to date
- [ ] npm audit passes with no critical/high vulnerabilities

### Build Configuration
- [ ] Electron asar: true (source code packaged)
- [ ] Electron signExecutable: true with valid code signing certificate
- [ ] Electron forceCodeSigning: true
- [ ] Android minifyEnabled: true (R8 obfuscation)
- [ ] Android shrinkResources: true
- [ ] Android signing keystore password NOT in build.gradle
- [ ] Capacitor cleartext: false
- [ ] Capacitor allowNavigation restricted to known domains
- [ ] Webpack production mode with devtool: false or hidden source maps

### Secrets
- [ ] .env.local is in .gitignore
- [ ] .env.example contains no real secret values
- [ ] Firebase Admin SDK credentials only in server environment/CI secrets
- [ ] Gmail app password only in server environment/CI secrets
- [ ] Signing keys stored in secret manager or protected CI

## Pre-Release Testing

### Authorization Tests
- [ ] Cross-branch access denied (Staff at Branch A cannot access Branch B records)
- [ ] Unauthenticated requests rejected with 401
- [ ] Insufficient role rejected with 403
- [ ] Hidden UI tab does not bypass server authorization
- [ ] Modified client request (different branchId) denied

### Integrity Tests
- [ ] Production bundles contain no source maps
- [ ] APK contains no debuggable flags
- [ ] Electron installer is code-signed
- [ ] Update manifest is signed
- [ ] Tampered installer rejected by signature verification
- [ ] OTA patch SHA-512 verified before installation

### Offline Tests
- [ ] Local database is encrypted
- [ ] Pending operations have unique operation IDs
- [ ] Reconnection revalidates permissions
- [ ] Expired lease blocks new protected operations
- [ ] Duplicate operation IDs prevent double-processing

## Release Execution

- [ ] Build in clean CI environment
- [ ] Sign artifacts with protected signing key
- [ ] Publish signed update manifest with version, hash, and metadata
- [ ] Create GitHub Release with signed artifacts
- [ ] Publish release hashes through trusted channel
- [ ] Smoke test on clean installation

## Post-Release

- [ ] Monitor for failed update installations
- [ ] Monitor authorization failure rates
- [ ] Verify previous versions still receive critical patches (or are explicitly deprecated)
- [ ] Update threat model if new attack surface introduced

## Rollback Plan

- [ ] Previous version artifacts retained
- [ ] Previous signing key retained (if key rotation planned)
- [ ] Database migration rollback script tested
- [ ] Communication plan for affected schools prepared
