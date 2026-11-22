import { NextResponse } from 'next/server';
import { getAdminAuth } from '@/lib/firebase-admin';
import { getAdminDb } from '@/lib/firebase-admin';

export const dynamic = 'force-dynamic';
const MODULES = ['laboratory','sports','career','alumni','clubs','events','lost_found','canteen','scholarships','discipline','volunteering'] as const;
type Module = typeof MODULES[number];
const isModule = (value: string): value is Module => MODULES.includes(value as Module);
const centralRoles = new Set(['admin','auditor','executive','secretary_education','assistant_director','head_office','superadmin','super-admin','developer']);
const sensitiveRoles = new Set(['principal','branch_head','branch_admin','admin','executive','secretary_education','assistant_director','superadmin','super-admin','developer']);
const approverRoles = new Set(['principal','branch_head','branch_admin','admin','executive','secretary_education','assistant_director','superadmin','developer']);
const editorRoles = new Set(['admin','executive','secretary_education','assistant_director','principal','branch','branch_manager','branch_head','branch_admin','teacher','staff','superadmin','super-admin','developer']);
const clean = (value: unknown, max = 500) => String(value ?? '').trim().slice(0,max);
async function context(request: Request) {
  const db = getAdminDb();
  const auth = getAdminAuth();
  const authHeader = request.headers.get('authorization') || '';
  const token = authHeader.match(/^Bearer\s+(.+)$/i)?.[1]?.trim() || (authHeader.startsWith('Bearer ') ? authHeader.slice(7).trim() : '');
  if (!db || !auth || !token) return null;
  let decoded;
  try { decoded = await auth.verifyIdToken(token, true); } catch { return null; }
  const profile = await db.collection('users').doc(decoded.uid).get();
  if (!profile.exists || ['suspended','deleted','inactive'].includes(clean(profile.data()?.status).toLowerCase())) return null;
  if (profile.data()?.twoFactorEnabled) {
    const verifiedAt = Number((decoded as any).twoFactorVerifiedAt || 0);
    if (!verifiedAt || verifiedAt < Number((decoded as any).auth_time || 0) - 5) return null;
  }
  const role = clean(profile.data()?.role || profile.data()?.systemRole).toLowerCase().replace(/[\s-]+/g,'_');
  const branchId = clean(profile.data()?.branchId || profile.data()?.branchCode || profile.data()?.branch || profile.data()?.schoolId || decoded.uid, 120);
  if (!centralRoles.has(role) && !branchId) return null;
  return { db, uid: decoded.uid, role, branchId, central: centralRoles.has(role) };
}
function branchFor(c: NonNullable<Awaited<ReturnType<typeof context>>>, requested: string) {
  if (c.central) return requested || c.branchId;
  return requested || c.branchId;
}
function invalid(error: string, status = 400) { return NextResponse.json({success:false,error},{status}); }
export async function GET(request: Request) {
  const c = await context(request); if (!c) return invalid('Not authorized',401);
  const url = new URL(request.url); const module = clean(url.searchParams.get('module'),40);
  if (!isModule(module)) return invalid('Invalid module');
  if (module === 'discipline' && !sensitiveRoles.has(c.role)) return invalid('Restricted student records',403);
  const branchId = branchFor(c,clean(url.searchParams.get('branchId'),120));
  if (!c.central && !branchId) return invalid('Branch access denied',403);
  if (c.central && !branchId) return invalid('Select a branch to view records');
  try {
    const snap = await c.db.collection('school_program_records').where('branchId','==',branchId).where('module','==',module).limit(150).get();
    return NextResponse.json({success:true,records:snap.docs.map(d=>({id:d.id,...d.data()})).sort((a:any,b:any)=>String(b.createdAt).localeCompare(String(a.createdAt)))},{headers:{'Cache-Control':'no-store'}});
  } catch { return invalid('Unable to load records',500); }
}
export async function POST(request: Request) {
  const c = await context(request); if (!c) return invalid('Not authorized',401);
  if (!editorRoles.has(c.role)) return invalid('Read-only role',403);
  let body:any; try {body=await request.json();}catch{return invalid('Invalid JSON');}
  const module=clean(body.module,40); if(!isModule(module))return invalid('Invalid module');
  if(module==='discipline' && !sensitiveRoles.has(c.role))return invalid('Restricted student records',403);
  const branchId=branchFor(c,clean(body.branchId,120));if(!branchId || branchId==='ALL')return invalid('Select an authorized branch',403);
  const title=clean(body.title,160),description=clean(body.description,2000),category=clean(body.category,80),owner=clean(body.owner,120),date=clean(body.date,10);
  const detailsInput = body.details && typeof body.details==='object' && !Array.isArray(body.details) ? body.details : {};
  const fields: Record<Module, string[]> = {
    laboratory:['labRoom','equipmentId','experiment','className','safetyCheck'],
    sports:['sport','team','competition','venue','result'],
    career:['studentId','stream','careerPath','sessionType','followUp'],
    alumni:['graduationYear','contactConsent','profession','city','event'],
    clubs:['clubName','memberId','activity','coordinator','meetingDate'],
    events:['venue','participants','eventType','rehearsalDate','approvalRef'],
    lost_found:['itemType','foundAt','claimant','verification','handoverDate'],
    canteen:['menu','mealDate','foodSafety','quantity','supplier'],
    scholarships:['studentId','scheme','eligibility','awardAmount','decision'],
    discipline:['studentId','incidentDate','intervention','guardianNotified','reviewDate'],
    volunteering:['activity','participant','hours','location','certificateRef']
  };
  const details = Object.fromEntries(fields[module].map(k=>[k,clean(detailsInput[k],300)]).filter(([,v])=>v));
  if(title.length<3)return invalid('Title must have at least 3 characters');
  if(module==='scholarships' && (!details.studentId || !details.scheme || !details.eligibility || !Number.isFinite(Number(details.awardAmount)) || Number(details.awardAmount)<=0))return invalid('Scholarship requires student ID, scheme, eligibility and positive award amount');
  if(module==='volunteering' && details.hours && (!Number.isFinite(Number(details.hours)) || Number(details.hours)<0))return invalid('Invalid volunteering hours');
  if(date && (!/^\d{4}-\d{2}-\d{2}$/.test(date) || Number.isNaN(Date.parse(date))))return invalid('Invalid date');
  const now=new Date().toISOString();
  try {
    const ref=c.db.collection('school_program_records').doc();
    const batch=c.db.batch();
    batch.create(ref,{module,branchId,title,description,category,owner,date,details,status:['scholarships','events','discipline'].includes(module)?'pending_approval':'open',createdBy:c.uid,createdAt:now,updatedAt:now});
    batch.create(c.db.collection('audit_logs').doc(),{module:'school_programs',action:'CREATE',recordId:ref.id,branchId,actorUid:c.uid,createdAt:now});
    await batch.commit();return NextResponse.json({success:true,id:ref.id});
  }catch{return invalid('Unable to save record',500);}
}
export async function PATCH(request: Request) {
  const c=await context(request);if(!c)return invalid('Not authorized',401);
  if(!editorRoles.has(c.role))return invalid('Read-only role',403);
  let body:any;try{body=await request.json();}catch{return invalid('Invalid JSON');}
  const id=clean(body.id,150),module=clean(body.module,40),status=clean(body.status,30),reason=clean(body.reason,500);
  if(!/^[A-Za-z0-9_-]{1,150}$/.test(id)||!isModule(module)||!['in_progress','completed','cancelled','approved','rejected'].includes(status))return invalid('Invalid update');
  if(reason.length<8)return invalid('Provide an action reason of at least 8 characters');
  if(module==='discipline' && !sensitiveRoles.has(c.role))return invalid('Restricted student records',403);
  try {
    const ref=c.db.collection('school_program_records').doc(id);
    const result=await c.db.runTransaction(async tx=>{
      const snap=await tx.get(ref);if(!snap.exists)return 404;
      const data=snap.data()!;
      if(data.module!==module || (!c.central && data.branchId!==c.branchId))return 403;
      if(['completed','cancelled','rejected'].includes(data.status))return 409;
      if(['approved','rejected'].includes(status) && (!approverRoles.has(c.role) || data.createdBy===c.uid || data.status!=='pending_approval'))return 403;
      if(data.status==='pending_approval' && !['approved','rejected'].includes(status))return 409;
      const now=new Date().toISOString();
      tx.update(ref,{status,updatedAt:now,updatedBy:c.uid,statusReason:reason,...(['approved','rejected'].includes(status)?{reviewedBy:c.uid,reviewedAt:now}:{})});
      tx.create(c.db.collection('audit_logs').doc(),{module:'school_programs',action:'STATUS_'+status.toUpperCase(),recordId:id,branchId:data.branchId,actorUid:c.uid,reason,createdAt:now});
      return 200;
    });
    return result===200?NextResponse.json({success:true}):invalid(result===404?'Not found':result===409?'Already closed':'Branch access denied',result);
  }catch{return invalid('Unable to update record',500);}
}
