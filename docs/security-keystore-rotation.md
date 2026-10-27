# SGPC Ledger — Release Signing Keystore Security & Key Rotation Guide

## 1. Executive Summary & Exposure Notice
An audit of repository history identified that `android/app/sgpc-ledger-release.keystore` was committed to version control, and previous `build.gradle` configurations contained a fallback password (`sgpcledger123`).

**Security Rule:** Any cryptographic key or keystore ever committed to Git must be treated as **publicly compromised**, regardless of whether the file is deleted from future commits. 

## 2. Immediate Mitigations Implemented
1. **Hardcoded Credentials Removed:** `android/app/build.gradle` has been updated to remove the fallback password `'sgpcledger123'`. Signing configuration is only bound if explicit, non-empty environment secrets (`SGPC_RELEASE_STORE_PASSWORD` and `SGPC_RELEASE_KEY_PASSWORD`) are injected.
2. **Ignored in Version Control:** `.gitignore` and `android/app/.gitignore` have been configured to permanently ignore `*.keystore`, `*.jks`, `*.p12`, and `*.pfx`.
3. **CI Gate Safeguards:** GitHub Actions CI builds run the release signing step conditionally, strictly using encrypted GitHub Actions Repository Secrets.

## 3. Production Key Rotation Procedure
For the official production deployment across Google Play Store or SGPC institutional MDM distribution:

### Step 1: Generate a Fresh Production Key Pair
Generate a new, secure 4096-bit RSA keystore offline on an air-gapped or secured developer workstation:
```bash
keytool -genkeypair -v \
  -keystore sgpc-ledger-production.jks \
  -alias sgpc-ledger-release \
  -keyalg RSA \
  -keysize 4096 \
  -validity 10000 \
  -storetype JKS
```
*Note: Use a strong, high-entropy password (>24 characters).*

### Step 2: Store Key Securely in CI Secrets
Do NOT commit `sgpc-ledger-production.jks` to Git. Instead:
1. Base64-encode the keystore:
   ```bash
   base64 -w 0 sgpc-ledger-production.jks > keystore_base64.txt
   ```
2. In GitHub Repository Settings → **Secrets and variables** → **Actions**, add:
   - `SGPC_RELEASE_KEYSTORE_BASE64`: Contents of `keystore_base64.txt`
   - `SGPC_RELEASE_STORE_PASSWORD`: Keystore password
   - `SGPC_RELEASE_KEY_ALIAS`: `sgpc-ledger-release`
   - `SGPC_RELEASE_KEY_PASSWORD`: Key password

### Step 3: Google Play App Signing
If publishing to the Google Play Store:
- Utilize **Google Play App Signing**. Google holds the actual app signing key in Google's secure infrastructure.
- The keystore generated above serves only as the **Upload Key**, allowing easy key reset via Google Play Console support in case of future operational rotation.

### Step 4: Purge Historical Commits (Optional Repository Hygiene)
To purge the historical keystore from Git commit history:
```bash
git filter-repo --path android/app/sgpc-ledger-release.keystore --invert-paths
```
*(Requires coordination across all active repository collaborators).*
