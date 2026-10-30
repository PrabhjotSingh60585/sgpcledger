import { NextResponse } from 'next/server';
import { randomUUID } from 'crypto';
import { getAdminDb } from '@/lib/firebase-admin';
import { getAdminRequestContext } from '@/lib/api-auth';
import type { PosConnectionType, PosDevice } from '@/lib/pos/types';
import { posProviderRegistry } from '@/lib/pos/registry';

export const dynamic = 'force-dynamic';
const CONNECTIONS = new Set<PosConnectionType>(['ANDROID_SDK','APP_TO_APP','LAN_ECR','WIFI_ECR','USB','SERIAL','CLOUD_API','MANUAL']);

function permittedBranch(context: NonNullable<Awaited<ReturnType<typeof getAdminRequestContext>>>, requested?: string | null): string | null {
  const ownBranch = String(context.profile.branchId || context.profile.branchCode || '').trim();
  if (context.isBranch) return ownBranch && (!requested || requested === ownBranch) ? ownBranch : null;
  return requested?.trim() || null;
}

export async function GET(request: Request) {
  const context = await getAdminRequestContext(request);
  if (!context) return NextResponse.json({ success:false, error:'Authentication required.' }, { status:401 });
  const { searchParams } = new URL(request.url);
  const branchId = permittedBranch(context, searchParams.get('branchId'));
  if (context.isBranch && !branchId) return NextResponse.json({success:false,error:'Your account is not mapped to a branch.'},{status:403});
  const db = getAdminDb();
  if (!db) return NextResponse.json({success:false,error:'Database service unavailable.'},{status:503});
  try {
    let query: FirebaseFirestore.Query = db.collection('pos_devices');
    if (branchId) query = query.where('branchId','==',branchId);
    const snap = await query.limit(200).get();
    const devices = snap.docs.map(doc => {
      const data = doc.data();
      return { id:doc.id, branchId:data.branchId, providerId:data.providerId, displayName:data.displayName, model:data.model || '', connectionType:data.connectionType, enabled:data.enabled === true, merchantId:data.merchantId || '', terminalId:data.terminalId || '', createdAt:data.createdAt, updatedAt:data.updatedAt };
    });
    return NextResponse.json({success:true,devices,providers:posProviderRegistry.list()});
  } catch (error) {
    return NextResponse.json({success:false,error:error instanceof Error?error.message:'Unable to load POS devices.'},{status:500});
  }
}

export async function POST(request: Request) {
  const context = await getAdminRequestContext(request);
  if (!context) return NextResponse.json({success:false,error:'Authentication required.'},{status:401});
  if (!context.isAdmin && !context.isSuperAdmin && !context.isExecutive && !context.isBranch) return NextResponse.json({success:false,error:'Only authorized administrators can register POS devices.'},{status:403});
  const db = getAdminDb();
  if (!db) return NextResponse.json({success:false,error:'Database service unavailable.'},{status:503});
  try {
    const body = await request.json();
    const branchId = permittedBranch(context, String(body.branchId || '').trim());
    if (!branchId) return NextResponse.json({success:false,error:'Select a branch assigned to your account.'},{status:403});
    const displayName = String(body.displayName || '').trim().slice(0,80);
    const providerId = String(body.providerId || '').trim().toLowerCase().replace(/[^a-z0-9_-]/g,'-').slice(0,50);
    const connectionType = String(body.connectionType || '') as PosConnectionType;
    if (!displayName || !providerId || !CONNECTIONS.has(connectionType)) return NextResponse.json({success:false,error:'Device name, provider ID and a supported connection type are required.'},{status:400});
    const id = randomUUID();
    const now = new Date().toISOString();
    const device: PosDevice = {
      id, branchId, providerId, displayName,
      model:String(body.model || '').trim().slice(0,100) || undefined,
      connectionType, enabled:false,
      merchantId:String(body.merchantId || '').trim().slice(0,100) || undefined,
      terminalId:String(body.terminalId || '').trim().slice(0,100) || undefined,
      config:{ registrationStatus:'PENDING_PROVIDER_ADAPTER', createdBy:context.uid },
    };
    await db.collection('pos_devices').doc(id).create({...device, createdAt:now,updatedAt:now,createdBy:context.uid});
    await db.collection('pos_audit_logs').add({action:'POS_DEVICE_REGISTERED',deviceId:id,branchId,providerId,connectionType,actorUid:context.uid,actorRole:context.profile.role || 'unknown',createdAt:now});
    return NextResponse.json({success:true,device,message:'Device registered in disabled state. Enable it only after the provider adapter is certified.'},{status:201});
  } catch (error) {
    return NextResponse.json({success:false,error:error instanceof Error?error.message:'Unable to register POS device.'},{status:500});
  }
}


/** Device activation is permitted only when a real provider adapter is registered. */
export async function PATCH(request: Request) {
  const context = await getAdminRequestContext(request);
  if (!context) return NextResponse.json({success:false,error:'Authentication required.'},{status:401});
  if (!context.isAdmin && !context.isSuperAdmin && !context.isExecutive && !context.isBranch) return NextResponse.json({success:false,error:'You are not authorized to change POS device status.'},{status:403});
  const db = getAdminDb();
  if (!db) return NextResponse.json({success:false,error:'Database service unavailable.'},{status:503});
  try {
    const body = await request.json();
    const deviceId = String(body.deviceId || '').trim();
    const enabled = body.enabled === true;
    if (!deviceId) return NextResponse.json({success:false,error:'deviceId is required.'},{status:400});
    const ref = db.collection('pos_devices').doc(deviceId);
    const snap = await ref.get();
    if (!snap.exists) return NextResponse.json({success:false,error:'POS device not found.'},{status:404});
    const device = snap.data() as PosDevice;
    if (context.isBranch && device.branchId !== String(context.profile.branchId || context.profile.branchCode || '').trim()) {
      return NextResponse.json({success:false,error:'This POS device belongs to another branch.'},{status:403});
    }
    if (enabled) {
      let adapter;
      try { adapter = posProviderRegistry.get(device.providerId); }
      catch { return NextResponse.json({success:false,error:'No certified provider adapter is installed for this provider. Device remains disabled.'},{status:409}); }
      if (!adapter.capabilities.includes('INITIATE') || !adapter.supportedConnections.includes(device.connectionType)) {
        return NextResponse.json({success:false,error:'Provider adapter does not certify payment initiation for this connection type.'},{status:409});
      }
    }
    const now = new Date().toISOString();
    await ref.update({enabled,updatedAt:now,activationStatus:enabled?'ADAPTER_REGISTERED':'DISABLED',updatedBy:context.uid});
    await db.collection('pos_audit_logs').add({action:enabled?'POS_DEVICE_ENABLED':'POS_DEVICE_DISABLED',deviceId,branchId:device.branchId,providerId:device.providerId,actorUid:context.uid,actorRole:context.profile.role || 'unknown',createdAt:now});
    return NextResponse.json({success:true,enabled,message:enabled?'Device enabled after provider capability check.':'Device disabled.'});
  } catch (error) {
    return NextResponse.json({success:false,error:error instanceof Error?error.message:'Unable to update POS device.'},{status:500});
  }
}
