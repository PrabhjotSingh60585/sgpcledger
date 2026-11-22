/**
 * SGPC Ledger Desktop - Direct Biometric Hardware & Offline Queue Manager
 *
 * Runs inside Electron's privileged process (main.js).
 * Provides:
 * 1. Direct LAN TCP/IP socket connection to RealTime / Timewatch / BioMax biometric machines.
 * 2. Persistent offline attendance queue (userData/offline_biometric_queue.json).
 * 3. Automatic background cloud synchronization when internet is available.
 * 4. Zero dependencies on external third-party attendance apps, XAMPP, Python, or MySQL.
 */
'use strict';

const net = require('net');
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const http = require('http');
const https = require('https');

let queueFilePath = null;
let queueData = { pending: {}, delivered: {}, lastSyncTime: null, lastError: null };
let autoSyncInterval = null;

function initQueueStorage(userDataDir) {
  queueFilePath = path.join(userDataDir || process.cwd(), 'offline_biometric_queue.json');
  try {
    if (fs.existsSync(queueFilePath)) {
      const parsed = JSON.parse(fs.readFileSync(queueFilePath, 'utf8'));
      queueData = {
        pending: parsed.pending || {},
        delivered: parsed.delivered || {},
        lastSyncTime: parsed.lastSyncTime || null,
        lastError: parsed.lastError || null,
      };
    } else {
      saveQueueToDisk();
    }
  } catch (err) {
    console.warn('[Desktop Biometric Manager] Queue load notice, initializing clean queue:', err.message);
    queueData = { pending: {}, delivered: {}, lastSyncTime: null, lastError: null };
    saveQueueToDisk();
  }
}

function saveQueueToDisk() {
  if (!queueFilePath) return;
  try {
    const tmp = queueFilePath + '.tmp';
    fs.writeFileSync(tmp, JSON.stringify(queueData, null, 2), 'utf8');
    fs.renameSync(tmp, queueFilePath);
  } catch (err) {
    console.error('[Desktop Biometric Manager] Failed to persist queue to disk:', err.message);
  }
}

/**
 * Direct LAN TCP/IP Socket Connectivity Test
 */
function testTcpConnection(ip, port = 5005, timeoutMs = 4000) {
  return new Promise((resolve) => {
    if (!ip) {
      return resolve({ success: false, error: 'Machine IP address is required', ip, port });
    }

    const cleanIp = String(ip).trim();
    const cleanPort = Number(port) || 5005;
    const startTime = Date.now();
    const socket = new net.Socket();

    let resolved = false;

    socket.setTimeout(timeoutMs);

    socket.on('connect', () => {
      if (resolved) return;
      resolved = true;
      const latencyMs = Date.now() - startTime;
      socket.destroy();
      resolve({
        success: true,
        latencyMs,
        ip: cleanIp,
        port: cleanPort,
        message: `Biometric terminal responded over LAN TCP/IP in ${latencyMs}ms.`,
      });
    });

    socket.on('timeout', () => {
      if (resolved) return;
      resolved = true;
      socket.destroy();
      resolve({
        success: false,
        error: `Connection timed out after ${timeoutMs}ms. Verify machine IP and subnet.`,
        ip: cleanIp,
        port: cleanPort,
      });
    });

    socket.on('error', (err) => {
      if (resolved) return;
      resolved = true;
      socket.destroy();
      resolve({
        success: false,
        error: err.code === 'ECONNREFUSED'
          ? `Port ${cleanPort} refused connection. Ensure biometric terminal is powered on.`
          : err.message,
        ip: cleanIp,
        port: cleanPort,
      });
    });

    try {
      socket.connect(cleanPort, cleanIp);
    } catch (err) {
      if (!resolved) {
        resolved = true;
        resolve({ success: false, error: err.message, ip: cleanIp, port: cleanPort });
      }
    }
  });
}

/**
 * Enqueue a biometric punch into the persistent offline queue
 */
function enqueueOfflinePunch(punch) {
  if (!punch || !punch.biometricId || !punch.logDate || !punch.logTime) {
    return { success: false, duplicate: false, error: 'Missing required punch fields' };
  }

  const branchId = punch.branchId || 'central';
  const punchKey = crypto
    .createHash('sha256')
    .update(`${branchId}_${punch.biometricId}_${punch.logDate}_${punch.logTime}`)
    .digest('hex');

  if (queueData.delivered[punchKey] || queueData.pending[punchKey]) {
    return { success: true, duplicate: true, punchKey };
  }

  queueData.pending[punchKey] = {
    ...punch,
    id: punchKey,
    enqueuedAt: new Date().toISOString(),
    sourceConnectionType: punch.sourceConnectionType || 'desktop_direct_tcp',
  };

  saveQueueToDisk();
  return { success: true, duplicate: false, punchKey };
}

/**
 * Get Offline Queue Health and Metrics
 */
function getQueueStatus() {
  const pendingKeys = Object.keys(queueData.pending);
  const deliveredKeys = Object.keys(queueData.delivered);
  const samples = pendingKeys.map((k) => queueData.pending[k]);
  samples.sort((a, b) => (a.logDate + a.logTime).localeCompare(b.logDate + b.logTime));

  return {
    pendingCount: pendingKeys.length,
    deliveredCount: deliveredKeys.length,
    totalQueued: pendingKeys.length,
    lastSyncTime: queueData.lastSyncTime,
    lastError: queueData.lastError,
    oldestPunch: samples.length > 0 ? `${samples[0].logDate} ${samples[0].logTime}` : null,
    newestPunch: samples.length > 0 ? `${samples[samples.length - 1].logDate} ${samples[samples.length - 1].logTime}` : null,
    pendingSamples: samples.slice(0, 10),
  };
}

/**
 * Flush Offline Queue to Cloud Attendance Engine
 */
async function flushQueueToCloud(cloudUrl, apiKey, branchId) {
  const pendingEntries = Object.entries(queueData.pending);
  if (pendingEntries.length === 0) {
    return { success: true, count: 0, remaining: 0, message: 'Queue is clean; no pending punches.' };
  }

  if (!cloudUrl) {
    return { success: false, error: 'Cloud server URL is required for synchronization.' };
  }

  const batch = pendingEntries.slice(0, 100);
  const targetUrl = new URL('/api/biometric/sync', cloudUrl).toString();

  const payload = {
    branchId: branchId || 'central',
    sourceConnectionType: 'desktop_direct_tcp',
    punches: batch.map(([, p]) => p),
  };

  try {
    const isHttps = targetUrl.startsWith('https://');
    const client = isHttps ? https : http;

    const responseBody = await new Promise((resolve, reject) => {
      const u = new URL(targetUrl);
      const req = client.request(
        {
          hostname: u.hostname,
          port: u.port || (isHttps ? 443 : 80),
          path: u.pathname + u.search,
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            'X-API-Key': apiKey || '',
          },
          timeout: 10000,
        },
        (res) => {
          let data = '';
          res.on('data', (c) => (data += c));
          res.on('end', () => {
            if (res.statusCode >= 200 && res.statusCode < 300) {
              try {
                resolve(JSON.parse(data));
              } catch (_) {
                resolve({ success: true, raw: data });
              }
            } else {
              reject(new Error(`Server returned HTTP ${res.statusCode}: ${data}`));
            }
          });
        }
      );

      req.on('error', reject);
      req.on('timeout', () => {
        req.destroy();
        reject(new Error('Cloud synchronization request timed out'));
      });

      req.write(JSON.stringify(payload));
      req.end();
    });

    // Mark synced items as delivered
    for (const [key, punch] of batch) {
      delete queueData.pending[key];
      queueData.delivered[key] = {
        syncedAt: new Date().toISOString(),
        biometricId: punch.biometricId,
        logDate: punch.logDate,
        logTime: punch.logTime,
      };
    }

    // Keep delivered history capped to recent 3,000 items
    const deliveredKeys = Object.keys(queueData.delivered);
    if (deliveredKeys.length > 3000) {
      const keysToRemove = deliveredKeys.slice(0, deliveredKeys.length - 3000);
      for (const k of keysToRemove) delete queueData.delivered[k];
    }

    queueData.lastSyncTime = new Date().toISOString();
    queueData.lastError = null;
    saveQueueToDisk();

    const remaining = Object.keys(queueData.pending).length;
    return {
      success: true,
      count: batch.length,
      remaining,
      message: `Successfully synchronized ${batch.length} offline punches to cloud (${remaining} remaining).`,
      details: responseBody,
    };
  } catch (err) {
    queueData.lastError = err.message;
    saveQueueToDisk();
    return {
      success: false,
      error: err.message,
      remaining: Object.keys(queueData.pending).length,
    };
  }
}

/**
 * Start Background Auto-Sync
 */
function startAutoSyncWorker(cloudUrl, apiKey, branchId, intervalMs = 60000) {
  if (autoSyncInterval) clearInterval(autoSyncInterval);
  autoSyncInterval = setInterval(() => {
    const pendingCount = Object.keys(queueData.pending).length;
    if (pendingCount > 0) {
      flushQueueToCloud(cloudUrl, apiKey, branchId).catch((err) => {
        console.warn('[Desktop Biometric AutoSync] Retry notice:', err.message);
      });
    }
  }, intervalMs);
}

module.exports = {
  initQueueStorage,
  testTcpConnection,
  enqueueOfflinePunch,
  enqueuePunch: enqueueOfflinePunch,
  getQueueStatus,
  flushQueueToCloud,
  startAutoSyncWorker,
};
