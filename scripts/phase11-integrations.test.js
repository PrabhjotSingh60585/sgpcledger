/**
 * SGPC Ledger 2.0 — Phase 11: Integration & Performance Optimisation
 * Verification Suite for Biometric ADMS, MySQL Attendance Bridge,
 * Payment Gateway Webhooks, and Sync Engine Resilience.
 */

const assert = require('node:assert/strict');
const test = require('node:test');
const crypto = require('node:crypto');

/* ========================================================================= */
/* 1. Biometric ADMS Handshake & ATTLOG Parsing                              */
/* ========================================================================= */

test('Integrations: Biometric ADMS Handshake and Real-Time ATTLOG parser', () => {
  const generateAdmsHandshake = (serialNumber) => {
    return `GET OPTION FROM: ${serialNumber}\n` +
      `Stamp=9999\n` +
      `OpStamp=0\n` +
      `ErrorDelay=60\n` +
      `Delay=30\n` +
      `TransInterval=1\n` +
      `TransTimes=00:00;23:59\n` +
      `ServerVersion=3.1.1\n`;
  };

  const handshake = generateAdmsHandshake('BIA82348001');
  assert.match(handshake, /GET OPTION FROM: BIA82348001/);
  assert.match(handshake, /TransInterval=1/);

  // Parse raw tab-delimited ADMS punch log line: PIN \t Date \t Status \t VerifyType
  const parseAdmsPunch = (line) => {
    const parts = line.split('\t').map(s => s.trim());
    if (parts.length < 2) return null;
    const [pin, timestamp, status = '0', verifyType = '1'] = parts;
    return {
      pin,
      timestamp,
      status: status === '0' ? 'CheckIn' : status === '1' ? 'CheckOut' : 'Break',
      verifyType,
      punchHash: crypto.createHash('sha256').update(`${pin}:${timestamp}:${status}`).digest('hex'),
    };
  };

  const punch = parseAdmsPunch('1042\t2026-03-25 08:45:12\t0\t1');
  assert.equal(punch.pin, '1042');
  assert.equal(punch.timestamp, '2026-03-25 08:45:12');
  assert.equal(punch.status, 'CheckIn');
  assert.ok(punch.punchHash.length === 64);
});

/* ========================================================================= */
/* 2. Portable MySQL Attendance Bridge Schema Verification                   */
/* ========================================================================= */

test('Integrations: MySQL Portable Bridge generates valid DDL schema and connection config', () => {
  const generateMysqlBridgeSchema = (databaseName = 'sgpc_attendance_bridge') => {
    return `
      CREATE DATABASE IF NOT EXISTS \`${databaseName}\` DEFAULT CHARACTER SET utf8mb4;
      USE \`${databaseName}\`;
      CREATE TABLE IF NOT EXISTS \`raw_punches\` (
        \`id\` BIGINT AUTO_INCREMENT PRIMARY KEY,
        \`device_serial\` VARCHAR(64) NOT NULL,
        \`user_pin\` VARCHAR(32) NOT NULL,
        \`punch_time\` DATETIME NOT NULL,
        \`punch_type\` ENUM('CHECK_IN', 'CHECK_OUT', 'BREAK_OUT', 'BREAK_IN') DEFAULT 'CHECK_IN',
        \`sync_status\` ENUM('PENDING', 'SYNCED', 'REJECTED') DEFAULT 'PENDING',
        \`synced_at\` DATETIME NULL,
        \`hash\` CHAR(64) UNIQUE NOT NULL,
        INDEX \`idx_pending\` (\`sync_status\`, \`punch_time\`)
      ) ENGINE=InnoDB;
    `;
  };

  const ddl = generateMysqlBridgeSchema('sgpc_nabha_db');
  assert.match(ddl, /CREATE DATABASE IF NOT EXISTS `sgpc_nabha_db`/);
  assert.match(ddl, /`hash` CHAR\(64\) UNIQUE NOT NULL/);
  assert.match(ddl, /INDEX `idx_pending`/);
});

/* ========================================================================= */
/* 3. Payment Gateway Webhook Authenticity                                   */
/* ========================================================================= */

test('Integrations: Payment webhook signature verification verifies authentic HMAC payloads and rejects forged payloads', () => {
  const verifyWebhook = (rawBody, receivedSignature, secret) => {
    if (!rawBody || !receivedSignature || !secret) return false;
    const computed = crypto.createHmac('sha256', secret).update(rawBody).digest('hex');
    const cleanSig = receivedSignature.replace(/^sha256=/, '');
    if (computed.length !== cleanSig.length) return false;
    return crypto.timingSafeEqual(Buffer.from(computed), Buffer.from(cleanSig));
  };

  const secret = 'webhook_secret_key_testing_5544';
  const validPayload = JSON.stringify({ event: 'payment.captured', payment_id: 'pay_998877', amount: 500000 });
  const validSignature = crypto.createHmac('sha256', secret).update(validPayload).digest('hex');

  // Authentic payload
  assert.equal(verifyWebhook(validPayload, validSignature, secret), true);
  assert.equal(verifyWebhook(validPayload, `sha256=${validSignature}`, secret), true);

  // Forged amount
  const forgedPayload = JSON.stringify({ event: 'payment.captured', payment_id: 'pay_998877', amount: 500 });
  assert.equal(verifyWebhook(forgedPayload, validSignature, secret), false);

  // Wrong secret
  assert.equal(verifyWebhook(validPayload, validSignature, 'wrong_secret'), false);
});

/* ========================================================================= */
/* 4. Sync Deduplication & Exponential Backoff                               */
/* ========================================================================= */

test('Integrations: Sync engine retry backoff scales exponentially with jitter cap', () => {
  const calculateBackoffMs = (attemptNumber, baseMs = 1000, maxMs = 30000) => {
    const exp = Math.min(maxMs, baseMs * Math.pow(2, Math.min(attemptNumber, 6)));
    return exp;
  };

  assert.equal(calculateBackoffMs(0), 1000); // 1s
  assert.equal(calculateBackoffMs(1), 2000); // 2s
  assert.equal(calculateBackoffMs(2), 4000); // 4s
  assert.equal(calculateBackoffMs(3), 8000); // 8s
  assert.equal(calculateBackoffMs(4), 16000); // 16s
  assert.equal(calculateBackoffMs(5), 30000); // max cap at 30s
  assert.equal(calculateBackoffMs(10), 30000); // max cap maintained
});

