import { createHash } from 'node:crypto';
import { z } from 'zod';
import { getAdminDb } from '@/lib/firebase-admin';
import type { PortalId } from '@/lib/portal-registry';

export const branch = z.string().trim().min(1).max(180).refine(v => !/[/\\\x00-\x1f]/.test(v) && !['.','..'].includes(v));
export const institutionPolicy = z.object({paused:z.boolean(),localOnly:z.boolean(),dailyDigest:z.boolean().default(false)});
const role = z.enum(['developer','secretary_education','assistant_director','auditor','head_office','principal','branch','staff','student']);
export const knowledgeDocument = z.object({
  id:z.string().regex(/^[a-zA-Z0-9_-]{1,80}$/).optional(), title:z.string().trim().min(1).max(180),
  text:z.string().trim().min(1).max(16000), roles:z.array(role).min(1).max(role.options.length),
});

function institution(id:string) {
  const db = getAdminDb();
  if (!db) throw new Error('Database unavailable');
  return db.doc('ai_private/policy').collection('institutions').doc(branch.parse(id));
}
export async function loadInstitutionPolicy(id:string) {
  const snapshot = await institution(id).get();
  return institutionPolicy.parse(snapshot.exists ? snapshot.data() : {paused:false,localOnly:false});
}
export async function institutionSettings(id:string) {
  const [policy, documents] = await Promise.all([
    loadInstitutionPolicy(id), institution(id).collection('knowledge').orderBy('title').limit(100).get(),
  ]);
  const digest = await institution(id).collection('usageDigests').orderBy('day','desc').limit(1).get();
  return {policy,digest:digest.docs[0]?.data() ?? null,documents:documents.docs.map(d=>knowledgeDocument.parse({...d.data(),id:d.id}))};
}
export async function updateInstitution(id:string, actor:string, change:
  {policy:z.infer<typeof institutionPolicy>} | {document:z.infer<typeof knowledgeDocument>}) {
  const ref = institution(id);
  const batch = ref.firestore.batch();
  const action = 'policy' in change ? 'policy' : 'publish';
  if ('policy' in change) batch.set(ref,change.policy);
  else {
    const doc = change.document;
    const key = doc.id || createHash('sha256').update(doc.title).digest('hex');
    batch.set(ref.collection('knowledge').doc(key), {title:doc.title,text:doc.text,roles:doc.roles,
      terms:words(doc.title+' '+doc.text).slice(0,400),updatedAt:new Date().toISOString()});
  }
  batch.create(ref.firestore.doc('ai_private/policy').collection('activity').doc(),
    {actor,institution:id,module:'institution',status:action,at:new Date().toISOString()});
  await batch.commit();
}
function words(text:string) {
  return [...new Set((text.toLocaleLowerCase().match(/[\p{L}\p{M}\p{N}]+/gu) || [])
    .filter(w=>w.length>2 && !['the','are','for','and','how','what','our','from','can','policy','show'].includes(w)))];
}
export async function retrieveKnowledge(id:string, portal:PortalId, query:string) {
  const terms = words(query).slice(0,10);
  if (!terms.length || !branch.safeParse(id).success) return [];
  // Read only texts explicitly published to this portal in the authorized branch.
  const docs = await institution(id).collection('knowledge').where('roles','array-contains',portal).limit(100).get();
  return docs.docs.flatMap(doc=>{
    const data = doc.data();
    if (!Array.isArray(data.terms) || !terms.some(t=>data.terms.includes(t))) return [];
    const passages = String(data.text).match(/[\s\S]{1,700}/g) || [];
    return passages.map(excerpt=>({id:doc.id,title:String(data.title),excerpt,
      score:terms.filter(t=>words(data.title+' '+excerpt).includes(t)).length}));
  }).filter(p=>p.score>0).sort((a,b)=>b.score-a.score).slice(0,3);
}
