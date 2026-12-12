'use client';

import { useCallback, useEffect, useState } from 'react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { useData } from '@/context/data-context';
import { PORTAL_REGISTRY, type PortalId } from '@/lib/portal-registry';

type InstitutionPolicy = { paused: boolean; localOnly: boolean; dailyDigest:boolean };
type KnowledgeDocument = { id: string; title: string; text: string; roles: PortalId[] };
type Institution = { policy: InstitutionPolicy; documents: KnowledgeDocument[]; digest?:{
  day:string;attempts:number;failed:number;reads:number;estimatedUsd:number;unpriced:number;
} };
type Call = (body: unknown) => Promise<unknown>;
const emptyDocument = (): KnowledgeDocument => ({ id: '', title: '', text: '', roles: [] });
const selectStyle = 'mt-1 block h-10 w-full rounded-md border border-input bg-background px-3 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring';

export function AiInstitutionSettings({ call }: { call: Call }) {
  const { selectedUserIdForAdmin } = useData();
  const [manual, setManual] = useState(false);
  const [input, setInput] = useState('');
  const [loadedId, setLoadedId] = useState('');
  const branch = manual ? loadedId : selectedUserIdForAdmin;
  return <div className="space-y-4">
    <label className="block">Institution scope<select className={selectStyle} value={manual ? 'manual' : 'current'} onChange={e => {
      setManual(e.target.value === 'manual');
      setInput('');
      setLoadedId('');
    }}>
      <option value="current">Current ERP branch selection</option>
      <option value="manual">Enter a branch ID</option>
    </select></label>
    {manual ? <div className="space-y-2"><label className="block">Firestore branch ID<Input value={input} onChange={e => { setInput(e.target.value); setLoadedId(''); }} /></label>
      <Button type="button" variant="outline" disabled={!input.trim() || input.trim() === loadedId} onClick={() => setLoadedId(input.trim())}>Open institution</Button></div>
      : !branch && <p className="text-muted-foreground">Select a branch in the ERP header or enter its Firestore ID.</p>}
    {branch && <><p className="break-all text-xs text-muted-foreground">Policy and knowledge access use this exact branch ID · <code>{branch}</code></p>
      <InstitutionEditor key={branch} branch={branch} call={call} /></>}
  </div>;
}
function InstitutionEditor({ branch, call }: { branch: string; call: Call }) {
  const [institution, setInstitution] = useState<Institution>();
  const [policy, setPolicy] = useState<InstitutionPolicy>();
  const [document, setDocument] = useState(emptyDocument);
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState('');
  const [error, setError] = useState('');
  const load = useCallback(async (loadPolicy: boolean) => {
    const data = await call({ action: 'institution', branch }) as Institution;
    setInstitution(data);
    if (loadPolicy) setPolicy(data.policy);
  }, [branch, call]);

  useEffect(() => {
    void load(true).catch(e => setError(e instanceof Error ? e.message : 'Institution settings unavailable.'));
  }, [load]);

  async function run(action: 'saveInstitution' | 'publish' | 'reload') {
    setBusy(true);
    setError('');
    setNotice('');
    try {
      if (action === 'reload') { await load(true); return; }
      if (action === 'saveInstitution') {
        await call({ action, branch, policy });
        await load(true);
        setNotice('Institution policy saved.');
      } else {
        const record = { ...document, id: document.id || crypto.randomUUID(), title: document.title.trim(), text: document.text.trim() };
        setDocument(record);
        await call({ action, branch, document: record });
        await load(false);
        setNotice('Knowledge document published.');
      }
    } catch (e) { setError(e instanceof Error ? e.message : 'Institution request failed.'); }
    finally { setBusy(false); }
  }

  return <fieldset disabled={busy} className="min-w-0 space-y-5">
    <legend className="sr-only">Institution policy and knowledge base</legend>
    {institution && policy && <>
      <div className="space-y-3 border-t pt-4">
        <h3 className="font-semibold">Institution policy</h3>
        <label className="flex items-center gap-2"><input type="checkbox" checked={policy.paused} onChange={e => setPolicy({ ...policy, paused: e.target.checked })} />Pause institution AI</label>
        <label className="flex items-center gap-2"><input type="checkbox" checked={policy.localOnly} onChange={e => setPolicy({ ...policy, localOnly: e.target.checked })} />Require local processing</label>
        <label className="flex items-center gap-2"><input type="checkbox" checked={policy.dailyDigest} onChange={e=>setPolicy({...policy,dailyDigest:e.target.checked})} />Generate a daily AI usage summary</label>
        {institution.digest && <p className="text-sm text-muted-foreground">{institution.digest.day} UTC · {institution.digest.attempts} provider attempts · {institution.digest.failed} failed · {institution.digest.reads} register reads · estimated USD {institution.digest.estimatedUsd.toFixed(4)} · {institution.digest.unpriced} attempts without a cost estimate</p>}
        <Button type="button" variant="outline" disabled={JSON.stringify(policy)===JSON.stringify(institution.policy)} onClick={() => run('saveInstitution')}>Save institution policy</Button>
      </div>
      <div className="space-y-3 border-t pt-4">
        <h3 className="font-semibold">Institutional knowledge base</h3>
        <label className="block">Document<select className={selectStyle} value={institution.documents.some(d => d.id === document.id) ? document.id : ''} onChange={e => {
          const selected = institution.documents.find(d => d.id === e.target.value);
          setDocument(selected || emptyDocument());
          setNotice('');
          setError('');
        }}>
          <option value="">New document</option>
          {institution.documents.map(d => <option value={d.id} key={d.id}>{d.title}</option>)}
        </select></label>
        <label className="block">Title<Input value={document.title} onChange={e => setDocument({ ...document, title: e.target.value })} /></label>
        <label className="block">Approved document text<Textarea rows={6} value={document.text} onChange={e => setDocument({ ...document, text: e.target.value })} /></label>
        <fieldset><legend className="font-medium">Portals with access</legend>
          <div className="mt-2 grid gap-2 sm:grid-cols-2">{Object.values(PORTAL_REGISTRY).map(({ id, label }) => <label key={id} className="flex items-center gap-2">
            <input type="checkbox" checked={document.roles.includes(id)} onChange={e => setDocument({ ...document, roles: e.target.checked ? [...document.roles, id] : document.roles.filter(role => role !== id) })} /> {label}
          </label>)}</div>
        </fieldset>
        <Button type="button" disabled={!document.title.trim() || !document.text.trim() || !document.roles.length} onClick={() => run('publish')}>Publish document</Button>
      </div>
    </>}
    {(!institution && !error || busy || notice) && <p role="status" className="text-sm text-muted-foreground">{busy ? 'Working…' : notice || 'Loading institution settings…'}</p>}
    {error && <div role="alert" className="space-y-2 text-sm text-destructive"><p>{error}</p>{!institution && <Button type="button" variant="outline" onClick={() => run('reload')}>Retry</Button>}</div>}
  </fieldset>;
}
