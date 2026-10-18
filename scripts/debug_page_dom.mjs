import { spawn } from 'child_process';
const EDGE_PATH = 'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe';
const USER_DATA_DIR = 'C:\\sgpcledger-main\\tmp_edge_debug';
const PORT = 9223;

function sleep(ms) { return new Promise(r => setTimeout(r, ms)); }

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

await sleep(2000);

const res = await fetch(`http://127.0.0.1:${PORT}/json/version`);
const versionData = await res.json();
const newTabRes = await fetch(`http://127.0.0.1:${PORT}/json/new?about:blank`, { method: 'PUT' });
const tabData = await newTabRes.json();

const ws = new WebSocket(tabData.webSocketDebuggerUrl);
await new Promise(r => ws.onopen = r);

let id = 1;
function send(method, params = {}) {
  return new Promise((res, rej) => {
    const curId = id++;
    const handler = (event) => {
      const msg = JSON.parse(event.data);
      if (msg.id === curId) {
        ws.removeEventListener('message', handler);
        if (msg.error) rej(new Error(msg.error.message));
        else res(msg.result);
      }
    };
    ws.addEventListener('message', handler);
    ws.send(JSON.stringify({ id: curId, method, params }));
  });
}

await send('Page.enable');
await send('Runtime.enable');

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

await send('Page.navigate', { url: 'http://localhost:3000/login' });
await sleep(2000);
await send('Runtime.evaluate', {
  expression: `
    localStorage.setItem('sgpc_active_offline_session', ${JSON.stringify(authPayload)});
    sessionStorage.setItem('sgpc_2fa_passed_iadesgpc@gmail.com', 'true');
  `
});

await send('Page.navigate', { url: 'http://localhost:3000/dashboard/salary' });

let ready = false;
for (let i = 0; i < 25; i++) {
  const check = await send('Runtime.evaluate', {
    expression: `Boolean(document.body && (document.body.innerText.includes('PAYROLL CONTROL CENTER') || document.body.innerText.includes('Salary Audit') || document.body.innerText.includes('Salary Setup')))`,
    returnByValue: true
  });
  if (check.result.value) {
    console.log('Found Salary UI after', i * 1000, 'ms');
    ready = true;
    break;
  }
  await sleep(1000);
}
await sleep(2000);

const dom = await send('Runtime.evaluate', {
  expression: `({
    url: window.location.href,
    title: document.title,
    bodyLength: document.body ? document.body.innerHTML.length : 0,
    hasPayroll: document.body ? document.body.innerText.includes('PAYROLL CONTROL CENTER') : false,
  })`,
  returnByValue: true,
});

console.log('DOM Evaluation:', dom.result.value);

const shot = await send('Page.captureScreenshot', { format: 'png' });
const buf = Buffer.from(shot.data, 'base64');
import fs from 'fs';
fs.writeFileSync('C:\\sgpcledger-main\\docs\\user-manual\\screenshots\\salary_management.png', buf);
console.log('Captured salary_management.png size:', buf.length, 'bytes');

ws.close();
browserProc.kill();
