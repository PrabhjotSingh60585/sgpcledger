# Biometric Attendance: Beginner Setup Guide

This guide walks through every attendance source available in **Biometric Setup & Devices**. Choose the method that matches your device and network; you do not need to configure all methods.

## Before you start

1. Sign in with an account authorized to manage attendance settings.
2. Open **Salary → Attendance → Biometric Setup & Devices**.
3. Select the correct branch. If the screen asks you to choose a branch, select one before configuring a source.
4. Ask the attendance/device administrator for the terminal model, serial number, employee IDs, and approved network/database details needed for your chosen method.
5. The screen opens with two modes. **Offline mode** covers a pen drive, Excel/PDF export or a terminal on the same local network. **Online mode** covers the three automatic sources: **ADMS cloud push**, **Server API** or **SQL database**. Pick the mode first, then one source inside it.
6. Decide how the punches will arrive:
   - Device pushes directly to SGPC Ledger: **ADMS Cloud Push**.
   - SGPC Ledger can reach the device on the same local network: **Direct LAN Socket**.
   - Attendance is stored in a reachable MySQL database: **MySQL Database Connector**.
   - You have an exported attendance file: **USB / File Import**.
   - Another trusted system will send attendance over HTTP: **Biometric Server API**.
   - You have the separate Realtime legacy FK Server: see **Realtime FK Server** below; it is currently not connected.
   - Staff need an approved manual backup: **QR Kiosk**.

Use one source first, test with a small approved sample, and verify the resulting attendance in the attendance sheet/matrix before relying on it for payroll.

## Method 1: ADMS Cloud Push (ZKTeco / eSSL / compatible Realtime terminals)

This is usually the easiest option for a cloud-hosted SGPC Ledger deployment because the terminal sends punches outbound.

1. Open **1. ADMS**.
2. In the on-screen terminal instructions, note the displayed **Server Host / IP**, **Server Port**, **Server URL / Path**, and **Push Protocol**. Use those displayed values; do not copy values from an old screenshot or another branch.
3. On the terminal, open its communication settings (commonly **Comm → Cloud Server / ADMS**; menu names vary by model).
4. Enter the displayed server and path details, set the protocol/mode as instructed, and enable the device's outbound network connection. Ask the device vendor/network administrator if the menu differs.
5. In SGPC Ledger, enter the terminal serial number and a recognizable device name, then select **Authorize Terminal**.
6. Ask a staff member to make an approved test punch. Select **Refresh Terminals** and check for the device's status/heartbeat.
7. Select **Pull ADMS Punches** and verify that the expected punch appears in the attendance sheet. Reconcile employee IDs and date/time before normal use.

Use **Pause** on an authorized terminal to stop accepting it, or **Authorize** to re-authorize it. Do not open inbound router ports just because a device menu suggests it; use the approved server settings and network guidance.

## Method 2: Direct LAN Socket

Use this only when the server running the biometric connection can reach the terminal on the same private network. A hosted Vercel/Firebase server normally cannot reach a private address such as `192.168.x.x`; this method may not appear when direct LAN access is unavailable.

1. Open **2. Direct LAN Socket**.
2. Get the terminal's current local IP address from the device/network administrator.
3. Enter the terminal IP, its configured TCP port (often `4370` for compatible devices), and a timeout. Do not assume the example IP is your device.
4. Select **Test LAN Socket Connection**. Continue only if the result indicates the expected terminal is reachable.
5. Select **Save Terminal Settings**.
6. Select **Pull LAN Machine Punches**, then verify a known test punch in the attendance sheet.

Do not expose a biometric terminal directly to the public internet or forward its port through a router as a workaround. For a cloud-hosted app, use ADMS push or an approved local sync option instead.

## Method 3: MySQL Database Connector

Use this when the attendance logs are in a MySQL database reachable from the service that performs the pull.

### Plug and play (recommended for a new branch computer)

Nothing has to be installed on a new branch computer. XAMPP, which the attendance software already uses, includes everything the bridge needs.

1. Open **3. MySQL Database Connector** and select the correct branch.
2. Select **Auto-detect Local MySQL** (or one 1-Click Preset). The screen fills the host, port, database, attendance table and all six column names by itself.
3. Select **Download Plug & Play Installer**. The file is already filled in with this branch, its biometric API key, the database, the table and the column mapping; a branch key is created automatically the first time.
4. Copy that single `.cmd` file to the attendance computer (the one running XAMPP/Realtime) and double-click it once. If Windows shows a protection prompt for a downloaded file, choose **More info → Run anyway**.
5. The installer finds the XAMPP `php.exe`, reads the attendance table read-only, and uploads punches. Keep its window open: it checks the newest 1,000 source rows every 15 seconds, retries failed uploads, and stores its retry checkpoint in `%APPDATA%\SGPC Ledger\Biometric Bridge`.
6. Confirm a known punch in the attendance matrix before relying on it for payroll.

No Python, no Command Prompt typing and no administrator rights are needed. If XAMPP is not installed the installer says so instead of failing silently. Do not expose MySQL or the biometric terminal to the public internet.

### Manual connector (advanced)

1. Ask the database administrator for the database host, port, database name, attendance table, and a dedicated least-privilege account. Do not use a database administrator account if a read-only account will work.
2. Open **3. MySQL Database Connector**.
3. Enter the host, port, database name, table name, and username. Enter the password only in the password field; never put it in a URL or share it in a screenshot.
4. Map the source table's columns to **Employee ID**, **Staff Name**, **Log Date**, **Log Time**, **Direction**, and **Device ID**.
5. Select **Test SQL Connection**. If it fails, ask the database administrator to check network access and table/column names; do not broaden database permissions without approval.
6. Select **Save SQL Settings**, then **Pull SQL Punches**.
7. Confirm a known punch and its employee/date/time in the attendance sheet.

If the database is on the same private office computer as XAMPP but SGPC Ledger is cloud-hosted, the cloud server cannot connect to `127.0.0.1` on that computer. Use the plug and play installer above. The older **Python fallback** download stays available for computers that already have Python and could not run the installer:

1. Generate an active branch biometric API key in the **Biometric Server API** section. Keep the key private; the downloaded bridge uses it to authenticate this branch.
2. Download the Python bridge from the SQL connector section and copy it to the Windows PC that runs XAMPP/Realtime Log Client.
3. Install Python 3.10 or later on that PC if it is not already installed. Run the downloaded `.py` file from Command Prompt or PowerShell. The bridge installs its small MySQL connector dependency on first run.
4. Follow the first-run wizard. It checks the local MySQL service, lists available databases and tables, and suggests matching employee/date/time columns. Confirm the table and mappings against a known punch; do not select a payroll summary or staff master table.
5. The bridge stores the selected database/table, column mapping, branch key, and a local retry checkpoint under `%APPDATA%\\SGPC Ledger\\Biometric Bridge`. The MySQL password is not stored; it is requested when the bridge starts. It reads the selected MySQL table only; it does not write to or modify the Realtime database.
6. Leave the bridge running on the trusted PC. It polls the newest 1,000 source rows every 15 seconds and sends unseen punches to `/api/biometric/sync` over HTTPS. It marks a batch as sent only after the cloud API accepts it, so temporary network failures are retried. The cloud endpoint also deduplicates repeated punches.
7. Verify a known test punch in the SGPC Ledger attendance matrix before relying on the bridge for payroll.

The bridge is a foreground process in this release; keep its console open. It does not yet install itself as a Windows service or automatically start after reboot. Do not expose MySQL or the biometric terminal to the public internet, and prefer a dedicated read-only MySQL account instead of the XAMPP root account.

## Method 4: USB / Offline File Import (Realtime Log Client)

Use this when Realtime Log Client or the terminal can export punches to a file. The file is parsed in the browser, then matched punches are saved to the selected branch's Attendance Matrix. Internet access is required for the save.

1. In Realtime Log Client or the terminal's official software, export the attendance log as `.txt`, `.log`, `.csv`, or `.tsv`. ZKTeco `.dat` and Excel `.xlsx` / `.xls` files are also supported.
2. Open **4. USB Pen-Drive**.
3. Select the correct branch and attendance period in the Attendance Matrix, then upload the exported log. Only punches dated in the selected month and year are imported. If the file contains other months, the importer shows those detected periods so you can select the right month and continue without uploading the file again.
4. Review the suggested employee for each device ID. Suggestions use names in the log, staff profiles, and saved biometric attendance records. Correct any suggestion that is wrong; confirming updates the selected staff member's Biometric ID to the device ID.
5. Choose **Skip this device ID** for rows you cannot identify, then confirm the matches. Only confirmed records are saved to the Attendance Matrix. If zero punches are recognized, ask the Realtime administrator for a delimited text/CSV export and provide a sample layout to support if needed.
6. Open **Attendance Matrix** and verify employees, punch dates/times, and duplicates before payroll approval. Importing the same log again updates the same employee/date row rather than creating duplicate matrix days.

Treat exported files as confidential staff data. Use an approved device and delete local copies according to your organization's retention policy.

## Method 5: Biometric Server API

Use this when an authorized external system, terminal gateway, or sync service sends punches to SGPC Ledger.

You can prove the connection works without any external system: choose a staff member, date, time and direction in **Send a punch from this browser** and press **Send test punch**. The app calls the same server API with this branch's key and reports the result, so a green message confirms the API path is working. The test creates one real attendance record for the chosen staff member, and the optional IP allowlist is not evaluated for this in-app test.

1. Open **5. Server API** and confirm the selected branch is correct.
2. Select **Generate Key**. This creates a branch API secret. Copy it once to the approved integration administrator and store it in that system's secret store. Do not put it in source code, email, chat, or a public ticket.
3. Copy the displayed **Server Sync Endpoint (POST)** and share it only with the trusted system that will send punches.
4. Configure that sender to use HTTPS, send the API key in the `X-API-Key` header, and follow the JSON example shown on the screen. The example uses a `branchId` and a `punches` list with employee code, log date, log time, direction, and device ID.
5. Have the integration administrator test using an approved test branch or test employee. Do not create a false attendance punch for a real employee just to test connectivity.
6. Check the sender's response/logs and verify that the expected test punch appears in the correct branch.
7. If a key may have been exposed, use **Rotate Key** and update the trusted sender immediately. The old key should no longer be used.

The endpoint accepts attendance data; protect the API key as a password and give it only to the intended integration.

## Method 6: Realtime FK Server (legacy ASP.NET / IIS)

This is a separate legacy application, not part of the SGPC Ledger Vercel deployment. In the repository it is under `Api_Realtime.com/FK_server`. It must be deployed and maintained separately on Windows IIS.

1. Ask your Windows/IIS administrator and Realtime vendor for a managed Windows Server, a reachable HTTPS address, the correct SQL Server configuration, and the required ASP.NET/.NET Framework components.
2. Ask Realtime for its written attendance API contract: exact URL path and HTTP method, authentication, request parameters, sample success/error responses, field/date-time formats, pagination, time zone, and employee-code mapping.
3. Have the administrator review the app before deployment. Its `web.config` targets .NET Framework 4.5 and includes machine-specific SQL/local-directory settings plus development-oriented debug/error settings. Configure compatible dependencies, production-safe errors/debugging, least-privilege IIS identity/file access, and HTTPS. Do not deploy the checked-in settings publicly as-is.
4. Have the administrator publish only `Api_Realtime.com/FK_server` as an IIS application, configure its approved SQL/network/storage access, and test that the base website responds.
5. In SGPC Ledger, open **6. Realtime FK Server**, enter the actual IIS base URL, then enter the attendance endpoint only if the vendor has documented that exact URL. Do not use a guessed `/api/attendance` path. If it is not confirmed, leave the endpoint blank.
6. Select **Save URLs (not connected)**. The page should say **URLs saved · not connected**.

The base page responding proves only basic website reachability. SGPC Ledger does not currently fetch attendance from this FK Server, test its API, or enable this source. Saving a URL is not a connection. Integration must wait until the vendor contract is confirmed and the corresponding code is implemented and tested. If you do not manage Windows Server, hand these steps to your organization's IIS administrator.

## Method 7: QR Kiosk (manual backup)

This is a manual staff self-punch fallback, not a fingerprint/face biometric scan.

1. Use an authorized, supervised device and open **7. QR Kiosk Terminal**.
2. Confirm the correct branch and identify the staff member using your organization's approved process.
3. Enter that staff member's Biometric ID or Employee Code, then select **Punch In**.
4. Confirm the on-screen result and check the attendance sheet for the punch.

Because this method relies on a person entering an ID, use it only under your organization's attendance policy. Do not treat it as proof that the named staff member's fingerprint or face was scanned.

## After any setup

- Check the **Attendance Matrix** for the selected branch, employee, date, and time.
- Resolve missing or unmapped employee IDs before payroll processing.
- Review duplicates and time-zone/date formatting with the attendance administrator.
- Keep credentials, API keys, database passwords, and staff logs private. Rotate exposed secrets promptly.
- If a method is unavailable or connection tests fail, stop and ask the device, network, database, or Realtime administrator responsible for that system. Do not guess endpoints or weaken network/security settings.
