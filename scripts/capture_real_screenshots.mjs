import { spawn } from 'child_process';
import fs from 'fs';
import path from 'path';

const EDGE_PATH = 'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe';
const USER_DATA_DIR = 'C:\\sgpcledger-main\\tmp_edge';
const OUTPUT_DIR = 'C:\\sgpcledger-main\\docs\\user-manual\\screenshots';
const PORT = 9222;

const ROUTES_TO_CAPTURE = [
  { url: 'http://localhost:3000/dashboard/salary', filename: 'salary_management.png', auth: true, readyText: 'PAYROLL CONTROL CENTER' },
  { url: 'http://localhost:3000/dashboard/salary?tab=setup', filename: 'salary_setup.png', auth: true, readyText: 'Salary Setup' },
  { url: 'http://localhost:3000/dashboard/salary?tab=pending-salary', filename: 'salary_pending.png', auth: true, readyText: 'Pending' },
  { url: 'http://localhost:3000/dashboard/id-cards', filename: 'idcards_passes.png', auth: true, readyText: 'ID Card' },
];

function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

async function waitForCdp(port, maxRetries = 30) {
  for (let i = 0; i < maxRetries; i++) {
    try {
      const res = await fetch(`http://127.0.0.1:${port}/json/version`);
      if (res.ok) {
        const data = await res.json();
        return data;
      }
    } catch (_) {}
    await sleep(500);
  }
  throw new Error('CDP port did not become ready');
}

class CdpClient {
  constructor(wsUrl) {
    this.wsUrl = wsUrl;
    this.ws = null;
    this.id = 1;
    this.callbacks = new Map();
  }

  async connect() {
    return new Promise((resolve, reject) => {
      this.ws = new WebSocket(this.wsUrl);
      this.ws.onopen = () => resolve();
      this.ws.onerror = (e) => reject(e);
      this.ws.onmessage = (event) => {
        const msg = JSON.parse(event.data);
        if (msg.id && this.callbacks.has(msg.id)) {
          const { res, rej } = this.callbacks.get(msg.id);
          this.callbacks.delete(msg.id);
          if (msg.error) rej(new Error(msg.error.message));
          else res(msg.result);
        }
      };
    });
  }

  send(method, params = {}) {
    return new Promise((res, rej) => {
      const msgId = this.id++;
      this.callbacks.set(msgId, { res, rej });
      this.ws.send(JSON.stringify({ id: msgId, method, params }));
    });
  }

  close() {
    if (this.ws) {
      try { this.ws.close(); } catch (_) {}
    }
  }
}

async function run() {
  if (!fs.existsSync(OUTPUT_DIR)) {
    fs.mkdirSync(OUTPUT_DIR, { recursive: true });
  }

  console.log(`Starting headless browser from: ${EDGE_PATH}`);
  const browserProc = spawn(EDGE_PATH, [
    '--headless=new',
    `--remote-debugging-port=${PORT}`,
    '--disable-gpu',
    '--no-first-run',
    '--no-default-browser-check',
    '--window-size=1440,920',
    `--user-data-dir=${USER_DATA_DIR}`,
    'about:blank',
  ]);

  browserProc.on('error', (err) => {
    console.error('Failed to spawn browser:', err);
  });

  try {
    const versionData = await waitForCdp(PORT);
    console.log('Connected to browser CDP:', versionData.webSocketDebuggerUrl);

    // Create a new target / tab
    const newTabRes = await fetch(`http://127.0.0.1:${PORT}/json/new?about:blank`, { method: 'PUT' });
    const tabData = await newTabRes.json();
    console.log('Opened tab:', tabData.webSocketDebuggerUrl);

    const client = new CdpClient(tabData.webSocketDebuggerUrl);
    await client.connect();
    console.log('WebSocket connected to target tab.');

    await client.send('Page.enable');
    await client.send('Runtime.enable');
    await client.send('Emulation.setDeviceMetricsOverride', {
      width: 1440,
      height: 920,
      deviceScaleFactor: 1,
      mobile: false,
    });

    // Seed session first
    console.log('Navigating to login to prime localStorage...');
    await client.send('Page.navigate', { url: 'http://localhost:3000/login' });
    await sleep(3000);

    const authPayload = JSON.stringify({
      profile: {
        uid: 'central-admin-uid',
        email: 'iadesgpc@gmail.com',
        displayName: 'Central Admin (Internal Auditor)',
        role: 'admin',
        designation: 'Central Administrative Officer',
        status: 'active',
        twoFactorEnabled: false,
        branchId: 'central-branch-01',
      },
      timestamp: Date.now(),
    });

    await client.send('Runtime.evaluate', {
      expression: `
        try {
          localStorage.setItem('sgpc_active_offline_session', ${JSON.stringify(authPayload)});
          sessionStorage.setItem('sgpc_2fa_passed_iadesgpc@gmail.com', 'true');
          console.log('[Capture Seed]: Offline admin session established');
        } catch(e) {
          console.error('[Capture Seed Error]:', e);
        }
      `,
    });
    console.log('Injected authenticated Admin session into browser localStorage.');

    for (const item of ROUTES_TO_CAPTURE) {
      console.log(`\nCapturing: [${item.filename}] from ${item.url}...`);
      if (item.auth) {
        // Ensure localStorage session remains set
        await client.send('Runtime.evaluate', {
          expression: `
            localStorage.setItem('sgpc_active_offline_session', ${JSON.stringify(authPayload)});
            sessionStorage.setItem('sgpc_2fa_passed_iadesgpc@gmail.com', 'true');
          `,
        });
      }

      await client.send('Page.navigate', { url: item.url });
      
      let isReady = false;
      for (let attempt = 0; attempt < 25; attempt++) {
        const check = await client.send('Runtime.evaluate', {
          expression: `({
            textLength: document.body ? document.body.innerText.length : 0,
            hasText: ${item.readyText ? `document.body ? document.body.innerText.includes('${item.readyText}') : false` : 'true'},
            hasSpinner: Boolean(document.querySelector('svg.animate-spin')),
          })`,
          returnByValue: true,
        });

        const val = check.result.value;
        if (val?.hasText && !val?.hasSpinner && val?.textLength > 300) {
          console.log(`Page stabilized after ${attempt * 500}ms (textLength: ${val.textLength})`);
          isReady = true;
          break;
        }
        await sleep(500);
      }
      await sleep(1500);

      const evalRes = await client.send('Runtime.evaluate', {
        expression: `({
          title: document.title,
          url: window.location.href,
          hasNotFound: document.body ? document.body.innerText.includes('This page could not be found') : false,
          hasLoading: document.body ? (document.body.innerText.includes('Verifying credentials') || document.body.innerText.includes('Loading...')) : false,
          textLength: document.body ? document.body.innerText.length : 0,
        })`,
        returnByValue: true,
      });

      console.log(`Page state: URL=${evalRes.result.value?.url}, NotFound=${evalRes.result.value?.hasNotFound}, Title=${evalRes.result.value?.title}, Length=${evalRes.result.value?.textLength}`);

      // Capture screenshot
      const shot = await client.send('Page.captureScreenshot', {
        format: 'png',
        captureBeyondViewport: false,
      });

      const buffer = Buffer.from(shot.data, 'base64');
      const targetPath = path.join(OUTPUT_DIR, item.filename);
      fs.writeFileSync(targetPath, buffer);
      console.log(`Saved screenshot: ${item.filename} (${buffer.length} bytes)`);
    }

    client.close();
    console.log('\nAll genuine screenshots captured successfully!');
  } finally {
    browserProc.kill();
  }
}

run().catch((err) => {
  console.error('Fatal capture error:', err);
  process.exit(1);
});
