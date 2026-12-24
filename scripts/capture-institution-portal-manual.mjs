import { spawn } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';

const root = process.cwd();
const chromePath = 'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe';
const outputDir = path.join(root, 'docs', 'user-manual', 'institution-portal-shots');
const profileDir = path.join(root, 'docs', 'user-manual', '.chrome-capture-profile');
const port = 9331;
const baseUrl = 'http://localhost:3000';
const routes = [
  ['institution_login.png', '/login/branch'],
  ['institution_dashboard.png', '/dashboard'],
  ['hr_command_centre.png', '/dashboard/hr-command-centre'],
  ['staff_directory.png', '/dashboard/staff-documents?tab=directory'],
  ['attendance_leave.png', '/dashboard/attendance'],
  ['salary_management.png', '/dashboard/salary'],
  ['salary_pending.png', '/dashboard/salary?tab=pending-salary'],
  ['accounts_centre.png', '/dashboard/accounts'],
  ['fee_management.png', '/dashboard/fee-management'],
  ['budget_management.png', '/dashboard/budgets'],
  ['grant_management.png', '/dashboard/admin-grant-management'],
  ['advance_management.png', '/dashboard/advances'],
  ['purchase_management.png', '/dashboard/bill-management'],
  ['inventory_management.png', '/dashboard/inventory'],
  ['transport_management.png', '/dashboard/fleet'],
  ['student_management.png', '/dashboard/student-management'],
  ['timetable.png', '/dashboard/timetable'],
  ['examinations.png', '/dashboard/examinations'],
  ['student_id_cards.png', '/dashboard/id-cards'],
  ['certificates.png', '/dashboard/certificates'],
  ['dak_dispatch.png', '/dashboard/dispatch'],
  ['surveys.png', '/dashboard/surveys'],
  ['reports.png', '/dashboard/reports'],
  ['profile_settings.png', '/dashboard/profile'],
  ['user_access.png', '/dashboard/user-management'],
  ['help_support.png', '/dashboard/help'],
  ['bus_passes.png', '/dashboard/bus-pass'],
  ['class_management.png', '/dashboard/class-management'],
  ['digital_diary.png', '/dashboard/digital-diary'],
  ['library.png', '/dashboard/library'],
  ['e_learning.png', '/dashboard/e-learning'],
  ['reception.png', '/dashboard/reception'],
];

const sleep = ms => new Promise(resolve => setTimeout(resolve, ms));
async function waitForCdp() {
  for (let attempt = 0; attempt < 80; attempt++) {
    try {
      const response = await fetch(`http://127.0.0.1:${port}/json/version`);
      if (response.ok) return response.json();
    } catch {}
    await sleep(250);
  }
  throw new Error('Chrome remote debugging endpoint did not start.');
}
class CdpClient {
  constructor(url) { this.url = url; this.id = 0; this.pending = new Map(); }
  async connect() {
    this.ws = new WebSocket(this.url);
    await new Promise((resolve, reject) => {
      this.ws.onopen = resolve;
      this.ws.onerror = reject;
    });
    this.ws.onmessage = event => {
      const message = JSON.parse(event.data);
      if (!message.id) return;
      const item = this.pending.get(message.id);
      if (!item) return;
      this.pending.delete(message.id);
      message.error ? item.reject(new Error(message.error.message)) : item.resolve(message.result);
    };
  }
  send(method, params = {}) {
    const id = ++this.id;
    return new Promise((resolve, reject) => {
      this.pending.set(id, { resolve, reject });
      this.ws.send(JSON.stringify({ id, method, params }));
    });
  }
  close() { this.ws?.close(); }
}

async function main() {
  if (!fs.existsSync(chromePath)) throw new Error(`Chrome executable not found at ${chromePath}`);
  fs.mkdirSync(outputDir, { recursive: true });
  const browser = spawn(chromePath, [
    '--headless=new', `--remote-debugging-port=${port}`, '--disable-gpu', '--no-first-run',
    '--no-default-browser-check', '--hide-scrollbars', '--window-size=1440,1000',
    `--user-data-dir=${profileDir}`, 'about:blank',
  ], { stdio: 'ignore', windowsHide: true });
  try {
    await waitForCdp();
    const tab = await fetch(`http://127.0.0.1:${port}/json/new?about:blank`, { method: 'PUT' }).then(r => r.json());
    const cdp = new CdpClient(tab.webSocketDebuggerUrl);
    await cdp.connect();
    await cdp.send('Page.enable');
    await cdp.send('Runtime.enable');
    await cdp.send('Emulation.setDeviceMetricsOverride', { width: 1440, height: 1000, deviceScaleFactor: 1, mobile: false });

    // Use an isolated, synthetic branch profile only for documentation screenshots.
    // No live branch identity or student/staff data is used in the capture session.
    await cdp.send('Page.navigate', { url: `${baseUrl}/login/branch` });
    await sleep(4500);
    const profile = {
      uid: 'manual-institution-user', email: 'institution.manual@example.test',
      displayName: 'Institution User', name: 'Institution User', role: 'branch', status: 'active',
      designation: 'Institution Administrator', branchId: 'manual-institution-branch',
      twoFactorEnabled: false,
    };
    const session = JSON.stringify({ profile, timestamp: Date.now() });
    await cdp.send('Runtime.evaluate', { expression: `sessionStorage.setItem('sgpc_active_offline_session', ${JSON.stringify(session)});` });

    const forceRecapture = process.argv.includes('--force');
    const results = [];
    for (const [filename, route] of routes.filter(([filename]) => forceRecapture || !fs.existsSync(path.join(outputDir, filename)))) {
      await cdp.send('Page.navigate', { url: `${baseUrl}${route}` });
      await sleep(route === '/dashboard' ? 5500 : 3200);
      const state = await cdp.send('Runtime.evaluate', {
        expression: '({url: location.href, title: document.title, text: document.body?.innerText?.slice(0,1200) || "", width: document.documentElement.scrollWidth, height: document.documentElement.scrollHeight})',
        returnByValue: true,
      });
      const info = state.result.value || {};
      // Refresh isolated authentication on each navigation in case the app replaced it.
      const nowSession = JSON.stringify({ profile, timestamp: Date.now() });
      await cdp.send('Runtime.evaluate', { expression: `sessionStorage.setItem('sgpc_active_offline_session', ${JSON.stringify(nowSession)});` });
      const shot = await cdp.send('Page.captureScreenshot', { format: 'png', captureBeyondViewport: false, fromSurface: true });
      const outputFile = path.join(outputDir, filename);
      fs.writeFileSync(outputFile, Buffer.from(shot.data, 'base64'));
      results.push({ filename, requestedRoute: route, finalUrl: info.url, title: info.title, sampleText: info.text, viewportWidth: 1440, documentHeight: info.height });
      console.log(`${filename}: ${info.url} | ${info.title} | ${info.height}px`);
    }
    const completeInventory = routes
      .filter(([filename]) => fs.existsSync(path.join(outputDir, filename)))
      .map(([filename, requestedRoute]) => ({ filename, requestedRoute, finalUrl: `${baseUrl}${requestedRoute}`, captured: true }));
    fs.writeFileSync(path.join(outputDir, 'capture-manifest.json'), JSON.stringify({ capturedAt: new Date().toISOString(), role: 'branch', screenshotCount: completeInventory.length, note: 'Screenshots were captured from the running application using an isolated synthetic example account and contain no live institution data.', results: completeInventory }, null, 2));
    cdp.close();
  } finally {
    browser.kill();
  }
}

main().catch(error => { console.error(error); process.exitCode = 1; });
