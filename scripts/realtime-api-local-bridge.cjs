/**
 * SGPC Ledger RealTime API bridge (Node 20+).
 * Runs on the same Windows PC as RealTime Attendance API Server.
 * No inbound ports, SQL access, XAMPP or Python required.
 *
 * Environment:
 * REALTIME_API_URL=http://127.0.0.1:PORT/ACTUAL_ATTENDANCE_ENDPOINT
 * REALTIME_API_KEY=...
 * REALTIME_API_KEY_HEADER=X-API-Key (adjust to vendor documentation)
 * SGPC_URL=https://www.sgpcledger.org
 * SGPC_BRANCH_ID=...
 * SGPC_API_KEY=... (SGPC biometric branch key, not vendor key)
 * Optional REALTIME_RECORDS_PATH=data (dot path to response array)
 * Optional REALTIME_METHOD=GET, REALTIME_POLL_MS=30000
 *
 * IMPORTANT: Confirm the actual vendor endpoint and field mapping before deployment.
 * This program does not assume that the vendor API supports a particular route.
 */
'use strict';
const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
const os = require('node:os');

const env = process.env;
const required = ['REALTIME_API_URL', 'SGPC_URL', 'SGPC_BRANCH_ID', 'SGPC_API_KEY'];
for (const name of required) if (!env[name]) throw new Error('Missing ' + name);
const source = new URL(env.REALTIME_API_URL);
if (!['localhost', '127.0.0.1', '::1'].includes(source.hostname))
  throw new Error('RealTime API must be local; remote access requires a separate reviewed configuration');
const destination = new URL(env.SGPC_URL);
if (destination.protocol !== 'https:' && !['localhost', '127.0.0.1', '::1'].includes(destination.hostname)) {
  throw new Error('SGPC_URL must use HTTPS, or HTTP localhost for local desktop app');
}
const stateDir = path.join(env.LOCALAPPDATA || path.join(os.homedir(), '.sgpc-ledger'), 'SGPC-Ledger', 'AttendanceBridge');
fs.mkdirSync(stateDir, { recursive: true });
const stateFile = path.join(stateDir, 'queue.json');
const pollMs = Math.max(10000, Number(env.REALTIME_POLL_MS) || 30000);
const recordsPath = env.REALTIME_RECORDS_PATH || '';
const pick = (row, keys) => keys.map(k => row[k]).find(v => v !== undefined && v !== null && String(v).trim() !== '');
function normalize(row) {
  const employee = pick(row, ['EmployeeCode', 'employeeCode', 'EmpCode', 'employee_id', 'UserId', 'PIN']);
  const rawDate = pick(row, ['LogDate', 'logDate', 'date', 'PunchDate', 'DateTime', 'timestamp']);
  const rawTime = pick(row, ['LogTime', 'logTime', 'time', 'PunchTime']);
  const dateTime = String(rawDate || '').replace('T', ' ');
  const date = dateTime.slice(0, 10);
  const time = String(rawTime || dateTime.slice(11)).slice(0, 8);
  if (!employee || !/^\\d{4}-\\d{2}-\\d{2}$/.test(date) || !/^\\d{2}:\\d{2}(:\\d{2})?$/.test(time)) return null;
  return {
    EmployeeCode: String(employee),
    LogDate: date,
    LogTime: time.length === 5 ? time + ':00' : time,
    Direction: String(pick(row, ['Direction', 'direction', 'InOut', 'status']) || 'In'),
    DeviceId: String(pick(row, ['DeviceId', 'deviceId', 'MachineNo', 'device']) || 'REALTIME_API'),
    EmployeeName: String(pick(row, ['EmployeeName', 'employeeName', 'Name']) || '')
  };
}
function id(p) {
  return crypto.createHash('sha256').update(JSON.stringify([env.SGPC_BRANCH_ID, p.EmployeeCode, p.LogDate, p.LogTime, p.Direction, p.DeviceId])).digest('hex');
}
function load() {
  try {
    const obj = JSON.parse(fs.readFileSync(stateFile, 'utf8'));
    return { pending: obj.pending || {}, delivered: obj.delivered || {} };
  } catch (e) {
    if (e.code === 'ENOENT') return { pending: {}, delivered: {} };
    throw new Error('Queue unreadable; refusing to discard pending records: ' + e.message);
  }
}
let state = load();
function save() {
  const temp = stateFile + '.tmp';
  fs.writeFileSync(temp, JSON.stringify(state), { mode: 0o600 });
  fs.renameSync(temp, stateFile);
}
async function collect() {
  const headers = { Accept: 'application/json' };
  if (env.REALTIME_API_KEY) headers[env.REALTIME_API_KEY_HEADER || 'X-API-Key'] = env.REALTIME_API_KEY;
  const res = await fetch(source, { method: env.REALTIME_METHOD || 'GET', headers, signal: AbortSignal.timeout(15000) });
  if (!res.ok) throw new Error('RealTime API returned HTTP ' + res.status);
  let data = await res.json();
  for (const segment of recordsPath.split('.').filter(Boolean)) data = data?.[segment];
  if (!Array.isArray(data)) throw new Error('Expected attendance array; configure REALTIME_RECORDS_PATH');
  let added = 0;
  for (const raw of data) {
    const p = normalize(raw);
    if (!p) continue;
    const key = id(p);
    if (!state.pending[key] && !state.delivered[key]) { state.pending[key] = p; added++; }
  }
  save();
  return added;
}
async function send() {
  const batch = Object.entries(state.pending).slice(0, 100);
  if (!batch.length) return 0;
  const res = await fetch(new URL('/api/biometric/sync', destination), {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'X-API-Key': env.SGPC_API_KEY },
    body: JSON.stringify({ branchId: env.SGPC_BRANCH_ID, source: 'REALTIME_API_BRIDGE', punches: batch.map(([, p]) => p) }),
    signal: AbortSignal.timeout(20000)
  });
  const result = await res.json().catch(() => ({}));
  if (!res.ok || !result.success) throw new Error('SGPC rejected batch: HTTP ' + res.status + ' ' + String(result.error || ''));
  // Only mark delivered when the server accounts for every submitted record.
  if (Number(result.saved || 0) + Number(result.duplicates || 0) < batch.length)
    throw new Error('SGPC did not confirm every record; batch retained for safe retry');
  for (const [key] of batch) { delete state.pending[key]; state.delivered[key] = Date.now(); }
  // Retain deduplication history; do not prune without a durable server cursor.
  save();
  return batch.length;
}
let busy = false;
async function cycle() {
  if (busy) return;
  busy = true;
  try {
    const added = await collect();
    let sent = 0;
    while (Object.keys(state.pending).length) sent += await send();
    console.log(new Date().toISOString(), 'new', added, 'confirmed', sent, 'queued', Object.keys(state.pending).length);
  } catch (e) { console.error(new Date().toISOString(), e.message); }
  finally { busy = false; }
}
cycle();
setInterval(cycle, pollMs);
