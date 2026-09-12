# 📧 SGPC LEDGER ERP - Institutional Email & SMTP Setup Guide

This guide explains how to configure live email delivery so that all **Verification Codes**, **Password Reset OTPs**, and **2-Step Verification (2FA)** emails land in users' **Primary Inboxes** from `SGPC LEDGER <no-reply@sgpcledger.org>` via Google SMTP (TLS/SSL `smtp.gmail.com:587`).

---

## ⚡ Quick 30-Second Setup (Google App Password)

Google accounts require a **16-character App Password** when connecting via SMTP.

### Step 1: Enable 2-Step Verification on Google
1. Open your [Google Account Security Settings](https://myaccount.google.com/security).
2. Under the *"How you sign in to Google"* section, ensure **2-Step Verification** is turned **ON**.

---

### Step 2: Generate a 16-Character App Password
1. Navigate directly to [myaccount.google.com/apppasswords](https://myaccount.google.com/apppasswords).
2. Under **App name**, type: `SGPC LEDGER`
3. Click the blue **Create** button.
4. Google will display a 16-character code in a yellow box (e.g. `abcd efgh ijkl mnop`). Copy this code.

---

### Step 3: Connect to SGPC LEDGER (Two Easy Methods)

#### Method A: Direct In-App Setup (Recommended)
1. Open SGPC LEDGER and log in.
2. Go to **Settings & Preferences** (`/dashboard/settings`).
3. Scroll to the **"Institutional Email & SMTP Gateway"** card.
4. Enter your Gmail address and paste your 16-character App Password.
5. Click **Save & Connect SMTP Gateway**.
6. In the **Test Live Email Delivery** box below, enter your email and click **Send Live Test Email** to verify immediate delivery to your inbox!

#### Method B: Edit `.env.local` File
Open the `.env.local` file in your project root and update the following lines:

```env
GMAIL_USER=your-institutional-email@gmail.com
GMAIL_APP_PASSWORD=abcd efgh ijkl mnop

# SMTP Server Settings (Pre-configured)
SMTP_HOST=smtp.gmail.com
SMTP_PORT=587
SMTP_SECURE=false
SGPC_NOREPLY_EMAIL=no-reply@sgpcledger.org
SGPC_FROM_NAME=SGPC LEDGER
```

#### Method C: Permanent Cloud Deployment Setup

Never commit the Gmail app password to GitHub. Add it as an encrypted secret in the service that runs the app.

**Firebase App Hosting**

The repository already references these Secret Manager names in `apphosting.yaml`:

```text
GMAIL_USER
GMAIL_APP_PASSWORD
```

Create/update both secrets in the Firebase project, then redeploy App Hosting. The remaining SMTP values are non-secret and are configured in `apphosting.yaml`.

**Vercel**

Add these Environment Variables in the Vercel project for Production, Preview, and Development as appropriate:

```text
GMAIL_USER
GMAIL_APP_PASSWORD
SMTP_HOST=smtp.gmail.com
SMTP_PORT=587
SMTP_SECURE=false
SGPC_NOREPLY_EMAIL=babaajapalsingh@gmail.com
SGPC_FROM_NAME=SGPC LEDGER
```

**GitHub Actions**

If GitHub Actions deploys the app, add `GMAIL_USER` and `GMAIL_APP_PASSWORD` under repository or environment secrets and map them into the deployment command. Do not put the values in workflow YAML, `.env.example`, commits, or build artifacts.

---

## 🛡️ Anti-Spam & Deliverability Guarantees

SGPC LEDGER is pre-configured with full RFC 5322 deliverability compliance:
- **Canonical Message-ID**: `<SGPC-timestamp.random@sgpcledger.org>`
- **Authentic MIME Structure**: Multipart `text/html` and `text/plain` alternative parts
- **Anti-Spam Headers**: `Auto-Submitted: auto-generated`, `X-Auto-Response-Suppress: All`
- **Institutional Signature**: Shiromani Gurdwara Parbandhak Committee (SGPC) IT Division footer

---

## 🔍 Troubleshooting

| Issue | Cause | Solution |
| :--- | :--- | :--- |
| **"Google SMTP Authentication Failed (535)"** | Normal Gmail password used instead of App Password | Go to [myaccount.google.com/apppasswords](https://myaccount.google.com/apppasswords) and create a 16-character App Password. |
| **"Connection Timed Out"** | Port 587 blocked by local proxy | Verify internet connectivity or check firewall settings. |
| **No Email in Inbox** | Credentials missing in `.env.local` | Follow the 30-Second Setup above or use the In-App Settings tool. |
