import { NextResponse } from 'next/server';
import { getAdminDb } from '@/lib/firebase-admin';
import { getAdminRequestContext } from '@/lib/api-auth';
import { validatePublicFeePayment } from '@/lib/payments/server-fee-validation';
import { createPosOrder } from '@/lib/pos/payment-engine';
import type { PosDevice } from '@/lib/pos/types';

export const dynamic = 'force-dynamic';

function ownBranch(context: NonNullable<Awaited<ReturnType<typeof getAdminRequestContext>>>) {
  return String(context.profile.branchId || context.profile.branchCode || '').trim();
}

export async function GET(request: Request) {
  const context = await getAdminRequestContext(request);
  if (!context) return NextResponse.json({success:false,error:'Authentication required.'},{status:401});
  const db = getAdminDb();
  if (!db) return NextResponse.json({success:false,error:'Database service unavailable.'},{status:503});
  const requested = new URL(request.url).searchParams.get('branchId')?.trim() || '';
  const branchId = context.isBranch ? ownBranch(context) : requested;
  if (context.isBranch && (!branchId || (requested && requested !== branchId))) return NextResponse.json({success:false,error:'Branch access denied.'},{status:403});
  try {
    let query: FirebaseFirestore.Query = db.collection('pos_payment_orders');
    if (branchId) query = query.where('branchId','==',branchId);
    const snap = await query.limit(250).get();
    const orders = snap.docs.map(d=>({id:d.id,...d.data()})).sort((a:any,b:any)=>String(b.createdAt||'').localeCompare(String(a.createdAt||''))).slice(0,100);
    return NextResponse.json({success:true,orders});
  } catch (error) {
    return NextResponse.json({success:false,error:error instanceof Error?error.message:'Unable to load POS transactions.'},{status:500});
  }
}

/** Creates a server-validated POS intent only. No terminal is charged by this endpoint. */
export async function POST(request: Request) {
  const context = await getAdminRequestContext(request);
  if (!context) return NextResponse.json({success:false,error:'Authentication required.'},{status:401});
  if (!context.isAdmin && !context.isSuperAdmin && !context.isExecutive && !context.isBranch) return NextResponse.json({success:false,error:'You are not authorized to create POS payment intents.'},{status:403});
  const db = getAdminDb();
  if (!db) return NextResponse.json({success:false,error:'Database service unavailable.'},{status:503});
  try {
    const body = await request.json();
    const studentId = String(body.studentId || '').trim();
    const deviceId = String(body.deviceId || '').trim();
    const idempotencyKey = String(body.idempotencyKey || '').trim();
    const amountPaise = Math.round(Number(body.amountPaise));
    if (!studentId || !deviceId || !idempotencyKey || !Number.isSafeInteger(amountPaise) || amountPaise <= 0) return NextResponse.json({success:false,error:'Student, device, idempotency key and positive amount in paise are required.'},{status:400});
    const deviceSnap = await db.collection('pos_devices').doc(deviceId).get();
    if (!deviceSnap.exists) return NextResponse.json({success:false,error:'POS device not found.'},{status:404});
    const device = {id:deviceSnap.id,...deviceSnap.data()} as PosDevice;
    if (context.isBranch && device.branchId !== ownBranch(context)) return NextResponse.json({success:false,error:'This POS device belongs to another branch.'},{status:403});
    if (!device.enabled) return NextResponse.json({success:false,error:'This device is disabled or awaiting provider certification. No payment was initiated.'},{status:409});
    const feeValidation = await validatePublicFeePayment(db,{studentId,amount:amountPaise/100,branchId:device.branchId});
    if (!feeValidation.ok) return NextResponse.json({success:false,error:feeValidation.error},{status:feeValidation.status});
    const result = await createPosOrder(db,{
      idempotencyKey, branchId:feeValidation.branchId, studentId:feeValidation.student.id,
      feeReference:String(body.feeReference || `POS-${idempotencyKey}`).slice(0,120),
      amountPaise, device,
    });
    return NextResponse.json({success:true,order:result.order,created:result.created,providerReady:false,message:'Payment intent saved. A certified provider adapter is required before terminal initiation.'},{status:201});
  } catch (error) {
    return NextResponse.json({success:false,error:error instanceof Error?error.message:'Unable to create POS payment intent.'},{status:400});
  }
}
