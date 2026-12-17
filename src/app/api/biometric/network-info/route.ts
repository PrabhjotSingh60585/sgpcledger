import { NextResponse } from 'next/server';
import os from 'node:os';
import net from 'node:net';
import fs from 'node:fs';
import path from 'node:path';
import { getAdminDb } from '@/lib/firebase-admin';
import { authorizeBiometricSetupRequest } from '@/lib/biometric-setup-auth';
import { readDiskBiometricConfig, getConfiguredBiometricApiKey } from '@/lib/biometric-auth';
import { fetchDirectMachinePunches } from '@/lib/local-biometric-db';
import { ingestBiometricPunches } from '@/lib/attendance-ingest';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

function getLocalLanInterfaces(): Array<{ name: string; address: string; family: string }> {
  const interfaces = os.networkInterfaces();
  const list: Array<{ name: string; address: string; family: string }> = [];
  for (const name of Object.keys(interfaces)) {
    for (const iface of interfaces[name] || []) {
      if (iface.family === 'IPv4' && !iface.internal) {
        list.push({
          name,
          address: iface.address,
          family: iface.family,
        });
      }
    }
  }
  return list;
}

function isPrivateOrLocalIp(ip: string): boolean {
  const clean = ip.trim();
  if (net.isIP(clean) !== 4) return false;
  return (
    clean.startsWith('192.168.') ||
    clean.startsWith('10.') ||
    clean.startsWith('127.') ||
    /^172\.(1[6-9]|2[0-9]|3[0-1])\./.test(clean)
  );
}

function probeTcpSocket(
  ip: string,
  port: number,
  timeoutMs = 3500
): Promise<{ success: boolean; latencyMs?: number; error?: string }> {
  return new Promise((resolve) => {
    const start = Date.now();
    const socket = new net.Socket();
    let settled = false;
    socket.setTimeout(timeoutMs);

    socket.on('connect', () => {
      if (settled) return;
      settled = true;
      const latencyMs = Date.now() - start;
      socket.destroy();
      resolve({ success: true, latencyMs });
    });

    socket.on('timeout', () => {
      if (settled) return;
      settled = true;
      socket.destroy();
      resolve({
        success: false,
        error: `Timed out after ${timeoutMs}ms. Check terminal power, IP (${ip}:${port}), and LAN subnet.`,
      });
    });

    socket.on('error', (err: any) => {
      if (settled) return;
      settled = true;
      socket.destroy();
      resolve({
        success: false,
        error:
          err?.code === 'ECONNREFUSED'
            ? `Port ${port} refused connection on ${ip}. Verify RealTime/ZK port (5005 or 4370).`
            : err?.message || 'TCP connection error',
      });
    });

    try {
      socket.connect(port, ip);
    } catch (err: unknown) {
      if (!settled) {
        settled = true;
        resolve({ success: false, error: (err instanceof Error ? err.message : String(err)) || 'Socket connect failed' });
      }
    }
  });
}

export async function GET(req: Request) {
  try {
    const { searchParams } = new URL(req.url);
    const authorization = await authorizeBiometricSetupRequest(req, searchParams.get('branchId'));
    if (!authorization.authorized) return authorization.response;
    const { branchId } = authorization;

    const isCloudHosted = !!(process.env.VERCEL || process.env.FIREBASE_APP_HOSTING || process.env.K_SERVICE);
    const lanInterfaces = isCloudHosted ? [] : getLocalLanInterfaces();
    const diskConfig = readDiskBiometricConfig();
    let apiKey = getConfiguredBiometricApiKey();

    // Check Firestore for branch's active API key if local key is absent
    try {
      const db = getAdminDb();
      if (db && branchId) {
        const keySnap = await db.collection('api_keys').where('branchId', '==', branchId).get();
        const active = keySnap.docs.find((d: any) => d.data()?.status === 'active');
        if (active?.data()?.key) {
          apiKey = String(active.data().key);
        }
      }
    } catch (_) {}

    const reqUrl = new URL(req.url);
    const serverPort = process.env.PORT || reqUrl.port || (reqUrl.protocol === 'https:' ? '443' : '80');
    const primaryLanIp = lanInterfaces[0]?.address || '';
    const recommendedPushUrl = primaryLanIp
      ? `http://${primaryLanIp}:${serverPort}/index.php${apiKey ? `?apiKey=${apiKey}` : ''}`
      : `${reqUrl.origin}/index.php${apiKey ? `?apiKey=${apiKey}` : ''}`;

    // Also include locally saved machine config from biometric.config.json if present
    let localMachine: { ip?: string; port?: number } | null = null;
    try {
      const fullConfigPath = path.join(process.cwd(), 'biometric.config.json');
      if (fs.existsSync(fullConfigPath)) {
        const parsed = JSON.parse(fs.readFileSync(fullConfigPath, 'utf-8'));
        if (parsed?.machine?.ip) {
          localMachine = {
            ip: String(parsed.machine.ip),
            port: Number(parsed.machine.port) || 5005,
          };
        }
      }
    } catch (_) {}

    return NextResponse.json({
      success: true,
      branchId,
      isCloudHosted,
      hostname: os.hostname(),
      serverPort,
      lanInterfaces,
      primaryLanIp,
      apiKey,
      hasApiKey: Boolean(apiKey),
      recommendedPushPath: `/index.php${apiKey ? `?apiKey=${apiKey}` : ''}`,
      recommendedPushUrl,
      localMachine: localMachine || (diskConfig as any)?.machine || null,
    });
  } catch (error: unknown) {
    return NextResponse.json({ success: false, error: (error instanceof Error ? error.message : String(error)) || 'Could not inspect network info' }, { status: 500 });
  }
}

export async function POST(req: Request) {
  try {
    const { searchParams } = new URL(req.url);
    const authorization = await authorizeBiometricSetupRequest(req, searchParams.get('branchId'));
    if (!authorization.authorized) return authorization.response;

    const isCloudHosted = !!(process.env.VERCEL || process.env.FIREBASE_APP_HOSTING || process.env.K_SERVICE);
    if (isCloudHosted) {
      return NextResponse.json({
        success: false,
        connected: false,
        error: 'Cloud web server cannot open direct LAN TCP sockets to private 192.168.x.x terminals. Run the SGPC Ledger Desktop App on your branch PC for Direct LAN TCP probes.',
      });
    }

    const body = await req.json().catch(() => ({}));
    const action = String(body?.action || 'probe').trim();
    const ip = String(body?.ip || '').trim();
    const port = Math.max(1, Math.min(65535, Number(body?.port) || 5005));
    const timeoutMs = Math.max(500, Math.min(8000, Number(body?.timeoutMs) || 3500));

    if (!isPrivateOrLocalIp(ip)) {
      return NextResponse.json(
        { success: false, connected: false, error: 'Enter a valid local LAN IPv4 address (e.g. 192.168.18.198 or 10.x.x.x).' },
        { status: 400 }
      );
    }

    const result = await probeTcpSocket(ip, port, timeoutMs);
    const deviceId = String(body?.deviceId || '').trim();
    let pulledCount = 0;
    let savedCount = 0;
    let duplicateCount = 0;
    let pullError: string | undefined;

    if (result.success && action === 'pull') {
      try {
        const pulled = await fetchDirectMachinePunches({
          config: { host: ip, port },
        });
        pulledCount = pulled.length;
        if (pulled.length > 0) {
          const ingestRes = await ingestBiometricPunches({
            branchId: authorization.branchId,
            punches: pulled.map((p) => ({
              biometricId: p.biometricId,
              logDate: p.logDate,
              logTime: p.logTime,
              direction: p.direction,
              deviceNo: deviceId || p.deviceNo || ip,
              staffName: p.staffName,
            })),
            sourceConnectionType: 'desktop_direct_tcp',
          });
          savedCount = ingestRes.saved;
          duplicateCount = ingestRes.duplicates;
        }
      } catch (err: unknown) {
        pullError = (err instanceof Error ? err.message : String(err)) || 'TCP connected, but ZKTeco pull protocol returned no readable buffer.';
      }
    }

    // If a deviceId/serialNumber was supplied, persist connection status in Firestore
    if (deviceId) {
      try {
        const db = getAdminDb();
        if (db) {
          const ref = db.collection('biometric_devices').doc(deviceId);
          const snap = await ref.get();
          if (snap.exists && snap.data()?.branchId === authorization.branchId) {
            const now = new Date().toISOString();
            const updateFields: Record<string, unknown> = {
              status: result.success ? 'online' : 'offline',
              ipAddress: ip,
              updatedAt: now,
            };
            if (result.success) {
              updateFields.lastSeenAt = now;
            }
            if (savedCount > 0) {
              updateFields.lastPunchAt = now;
              updateFields.totalPunchesReceived = Number(snap.data()?.totalPunchesReceived || 0) + savedCount;
            }
            await ref.update(updateFields);
          }
        }
      } catch (_) {}
    }

    return NextResponse.json({
      success: result.success,
      connected: result.success,
      latencyMs: result.latencyMs,
      ip,
      port,
      pulledCount,
      savedCount,
      duplicateCount,
      pullError,
      message:
        action === 'pull' && result.success
          ? pulledCount > 0
            ? `Connected (${result.latencyMs}ms) & pulled ${pulledCount} punches (${savedCount} new, ${duplicateCount} existing).`
            : `Connected (${result.latencyMs}ms). ${pullError || 'Terminal responded; 0 new buffered punches found.'}`
          : result.success
          ? `Connected to ${ip}:${port} in ${result.latencyMs}ms.`
          : result.error,
      error: result.error,
    });
  } catch (error: unknown) {
    return NextResponse.json({ success: false, connected: false, error: (error instanceof Error ? error.message : String(error)) || 'Probe failed' }, { status: 500 });
  }
}
