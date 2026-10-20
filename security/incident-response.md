# SGPC Ledger Incident Response Procedure

## Document Control
- Version: 1.0
- Date: 2026-10-20
- Owner: SGPC IT Division

## 1. Incident Severity Levels

| Severity | Definition | Response Time | Examples |
|----------|-----------|---------------|----------|
| Critical | Active data breach, full system compromise, exposed signing keys | 1 hour | Firebase Admin key leaked, signing key compromised, cross-branch data exposure confirmed |
| High | Unauthorized access to sensitive records, privilege escalation | 4 hours | Stolen admin account, compromised session, API key abuse |
| Medium | Policy violation, potential exposure without confirmed breach | 1 business day | Missing audit log, weak configuration, outdated dependency |
| Low | Minor issue, no data exposure risk | 1 week | Missing header, informational finding |

## 2. Response Procedures

### IR-1: Revoke Compromised User Session or Device License
When: User account compromise, device theft, suspicious activity detected.
Steps:
1. Identify the compromised user UID or device registration ID
2. In Firebase Auth, disable the user account: auth.updateUser(uid, { disabled: true })
3. Revoke all refresh tokens for the user: auth.revokeRefreshTokens(uid)
4. Mark the device license as revoked in the licenses collection
5. Notify the affected school/branch administrator
6. Force password reset on next login
7. Review audit logs for unauthorized actions by the compromised account

### IR-2: Disable a Vulnerable Backend Operation
When: A specific API endpoint or Firestore operation is found to be vulnerable.
Steps:
1. Deploy a middleware or rule change to reject requests to the vulnerable endpoint
2. If using Cloud Functions, temporarily disable the function
3. Add IP-based or user-based blocking if the attack source is known
4. Document the vulnerable operation and affected versions
5. Develop and test a patch
6. Deploy the patch through the normal release pipeline with expedited review

### IR-3: Rotate Exposed API Credentials and Signing Secrets
When: Firebase Admin key, Gmail app password, signing key, or other secret is exposed.
Steps:
1. Immediate: Revoke the exposed credential
   - Firebase: Delete the service account key in Console > Project Settings > Service Accounts
   - Generate a new private key and update server environment variables
   - Gmail: Revoke the app password and generate a new one
2. Update: Deploy new credential values to all server environments
3. Verify: Confirm all services function with new credentials
4. Audit: Review access logs for unauthorized use of the exposed credential during the exposure window
5. Remove: Delete all copies of the exposed credential from repositories, logs, backups, and CI variables

### IR-4: Investigate Suspicious Branch Access or Unauthorized Updates
When: Cross-branch access detected, or an unsigned/tampered update is installed.
Steps:
1. Preserve all relevant logs (Firestore audit, auth logs, update logs)
2. Identify the affected records, branches, and users
3. Determine if data was read, modified, or deleted
4. Notify affected school administrators
5. Restore affected data from verified backups if modification is confirmed
6. Add additional authorization checks to prevent recurrence
7. Update the threat model with the new attack vector

### IR-5: Preserve Audit Evidence and Restore from Verified Backups
When: Data integrity is in question after a security incident.
Steps:
1. Export Firestore audit logs for the incident time period
2. Export security events collection
3. Create a forensic copy of affected data before any restoration
4. Restore from the most recent verified backup
5. Verify restored data integrity against checksums
6. Document the restoration process and any data loss

### IR-6: Release a Patched Build and Verify Vulnerable Versions Are No Longer Accepted
When: A vulnerability requires a client update.
Steps:
1. Develop and test the patch
2. Build, sign, and publish the patched release
3. Update the version manifest to mark the patched version as minimum required
4. Configure server-side rejection of requests from vulnerable client versions (where possible)
5. Notify users to update
6. Monitor update adoption rates
7. For critical vulnerabilities, consider forcing updates by blocking older versions at the API layer

## 3. Communication Plan

| Incident Level | Notify | Method | Timeline |
|---------------|--------|--------|----------|
| Critical | SGPC IT Division, affected school admins, Data Protection Officer | Email + phone | Within 1 hour of confirmation |
| High | SGPC IT Division, affected school admins | Email | Within 4 hours |
| Medium | SGPC IT Division | Email | Within 1 business day |
| Low | SGPC IT Division (weekly summary) | Email | Weekly |

## 4. Evidence Preservation

- Retain all log files for at least 12 months
- Store audit evidence in a write-once or access-controlled location
- Document all actions taken during incident response
- Preserve system snapshots if forensic analysis is needed

## 5. Recovery and Post-Incident Review

After any Critical or High severity incident:
1. Conduct a blameless post-incident review within 5 business days
2. Update the threat model based on lessons learned
3. Update this incident response procedure
4. Train staff on new detection and response procedures
5. Schedule a penetration test if the incident revealed new attack surface

## 6. Contacts

| Role | Name | Contact |
|------|------|---------|
| Security Lead | SGPC IT Division | it@sgpcledger.org |
| Data Protection Officer | SGPC Legal | legal@sgpcledger.org |
| Firebase Project Admin | Firebase Console | console.firebase.google.com |
| Code Signing Custodian | SGPC IT Division | security@sgpcledger.org |
