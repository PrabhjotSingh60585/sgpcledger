'use client';

import * as React from 'react';
import { useData } from '@/context/data-context';
import { useFirestore } from '@/firebase/provider';
import {
  addDoc,
  collection,
  deleteDoc,
  doc,
  onSnapshot,
  query,
  setDoc,
  updateDoc,
  where,
} from 'firebase/firestore';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Checkbox } from '@/components/ui/checkbox';
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { useToast } from '@/hooks/use-toast';
import { useNextgenCapabilities } from '@/hooks/use-nextgen-capabilities';
import { CapabilityOffCard } from '@/components/nextgen/capability-off-card';
import {
  AlertTriangle,
  ClipboardList,
  Database,
  FilePlus2,
  LayoutTemplate,
  Pencil,
  Plus,
  Save,
  Send,
  Trash2,
} from 'lucide-react';
import { listWorkflowActions, type AutomationAction } from '@/lib/nextgen/action-registry';
import {
  FORM_AUDIENCES,
  FORM_FIELD_TYPES,
  validateFormDefinition,
  validateFormRecord,
  type FormAudience,
  type FormDefinition,
  type FormFieldDefinition,
  type FormFieldType,
  type FormKind,
} from '@/lib/nextgen/form-schema';

type FormStatus = 'draft' | 'published';

interface FormDefinitionRecord extends FormDefinition {
  id: string;
  branchId: string;
  status: FormStatus;
  version: number;
  createdAt?: string;
  updatedAt?: string;
  publishedAt?: string;
}

interface FormRecordRow {
  id: string;
  formId: string;
  branchId: string;
  createdAt?: string;
}

function readErrorMessage(error: unknown): string {
  return error instanceof Error ? error.message : String(error || '');
}

function newField(type: FormFieldType, index: number): FormFieldDefinition {
  return {
    id: `field_${Date.now()}_${index}`,
    label: `Field ${index}`,
    type,
    required: true,
    ...(type === 'select' ? { options: ['Option 1', 'Option 2'] } : {}),
  };
}

export function FormRegisterBuilder() {
  const { currentUser, currentUserProfile, currentBranchId } = useData();
  const db = useFirestore();
  const { toast } = useToast();
  const { flags, loading: capabilityLoading, error: capabilityError } = useNextgenCapabilities();

  const branchId = String(
    currentBranchId || currentUserProfile?.branchId || currentUser?.uid || 'central'
  );

  const actionList: AutomationAction[] = React.useMemo(() => listWorkflowActions(), []);

  const [definitions, setDefinitions] = React.useState<FormDefinitionRecord[]>([]);
  const [records, setRecords] = React.useState<FormRecordRow[]>([]);
  const [loading, setLoading] = React.useState(true);
  const [loadError, setLoadError] = React.useState<string | null>(null);

  const [editingId, setEditingId] = React.useState<string | null>(null);
  const [title, setTitle] = React.useState('');
  const [description, setDescription] = React.useState('');
  const [kind, setKind] = React.useState<FormKind>('form');
  const [audience, setAudience] = React.useState<FormAudience[]>(['branch']);
  const [fields, setFields] = React.useState<FormFieldDefinition[]>([newField('text', 1)]);
  const [submitActionId, setSubmitActionId] = React.useState('none');
  const [saving, setSaving] = React.useState(false);
  const [busyId, setBusyId] = React.useState<string | null>(null);

  const [recordForm, setRecordForm] = React.useState<FormDefinitionRecord | null>(null);
  const [recordValues, setRecordValues] = React.useState<Record<string, string | boolean>>({});
  const [recordErrors, setRecordErrors] = React.useState<string[]>([]);
  const [submittingRecord, setSubmittingRecord] = React.useState(false);

  React.useEffect(() => {
    if (!db) return;
    setLoading(true);
    const unsubscribe = onSnapshot(
      query(collection(db, 'form_definitions'), where('branchId', '==', branchId)),
      (snapshot) => {
        const rows = snapshot.docs.map((item) => {
          const data = item.data() as Omit<FormDefinitionRecord, 'id'>;
          return { ...data, id: item.id } as FormDefinitionRecord;
        });
        rows.sort((left, right) => String(right.updatedAt || '').localeCompare(String(left.updatedAt || '')));
        setDefinitions(rows);
        setLoading(false);
        setLoadError(null);
      },
      (error) => {
        setLoading(false);
        setLoadError(error.message || 'Forms and registers could not be loaded.');
      }
    );
    return () => unsubscribe();
  }, [db, branchId]);

  React.useEffect(() => {
    if (!db) return;
    const unsubscribe = onSnapshot(
      query(collection(db, 'form_records'), where('branchId', '==', branchId)),
      (snapshot) => {
        setRecords(
          snapshot.docs.map((item) => {
            const data = item.data() as Omit<FormRecordRow, 'id'>;
            return { ...data, id: item.id } as FormRecordRow;
          })
        );
      },
      () => {
        // A missing form_records collection is not an error: no record exists yet.
        setRecords([]);
      }
    );
    return () => unsubscribe();
  }, [db, branchId]);

  const draftDefinition: FormDefinition = React.useMemo(
    () => ({
      title,
      description,
      kind,
      audience,
      fields,
      submitActionId: submitActionId === 'none' ? null : submitActionId,
    }),
    [title, description, kind, audience, fields, submitActionId]
  );

  const validation = React.useMemo(
    () => validateFormDefinition(draftDefinition, actionList),
    [draftDefinition, actionList]
  );

  const resetForm = () => {
    setEditingId(null);
    setTitle('');
    setDescription('');
    setKind('form');
    setAudience(['branch']);
    setFields([newField('text', 1)]);
    setSubmitActionId('none');
  };

  const loadForEdit = (record: FormDefinitionRecord) => {
    setEditingId(record.id);
    setTitle(record.title);
    setDescription(record.description || '');
    setKind(record.kind);
    setAudience(Array.isArray(record.audience) ? record.audience : []);
    setFields(
      Array.isArray(record.fields)
        ? record.fields.map((field) => ({ ...field, options: field.options ? [...field.options] : undefined }))
        : []
    );
    setSubmitActionId(record.submitActionId || 'none');
  };

  const toggleAudience = (role: FormAudience) => {
    setAudience((current) => (current.includes(role) ? current.filter((item) => item !== role) : [...current, role]));
  };

  const updateField = (fieldId: string, patch: Partial<FormFieldDefinition>) => {
    setFields((current) => current.map((field) => (field.id === fieldId ? { ...field, ...patch } : field)));
  };

  const addField = (type: FormFieldType) => {
    setFields((current) => [...current, newField(type, current.length + 1)]);
  };

  const removeField = (fieldId: string) => {
    setFields((current) => current.filter((field) => field.id !== fieldId));
  };

  const moveField = (index: number, direction: -1 | 1) => {
    setFields((current) => {
      const target = index + direction;
      if (target < 0 || target >= current.length) return current;
      const next = [...current];
      const [item] = next.splice(index, 1);
      next.splice(target, 0, item);
      return next;
    });
  };

  const saveDefinition = async (status: FormStatus) => {
    if (!db || !currentUser) {
      toast({ variant: 'destructive', title: 'Sign in required', description: 'Please sign in again.' });
      return;
    }
    if (!validation.valid) {
      toast({
        variant: 'destructive',
        title: 'Form needs attention',
        description: validation.errors[0] || 'Fix the validation errors first.',
      });
      return;
    }

    setSaving(true);
    try {
      const id = editingId || `formdef_${branchId}_${Date.now()}`;
      const existing = definitions.find((item) => item.id === id);
      const now = new Date().toISOString();
      const payload = {
        branchId,
        title: title.trim(),
        description: description.trim(),
        kind,
        audience,
        fields,
        submitActionId: submitActionId === 'none' ? null : submitActionId,
        status,
        version: status === 'published' ? (existing?.version || 0) + 1 : existing?.version || 0,
        updatedAt: now,
        updatedBy: currentUser.uid,
        ...(status === 'published' ? { publishedAt: now, publishedBy: currentUser.uid } : {}),
      };

      if (existing) {
        await updateDoc(doc(db, 'form_definitions', id), payload);
      } else {
        await setDoc(doc(db, 'form_definitions', id), {
          ...payload,
          createdAt: now,
          createdBy: currentUser.uid,
        });
      }

      toast({
        title: status === 'published' ? 'Form published' : 'Draft saved',
        description:
          status === 'published'
            ? 'The form is published. Its schema is now fixed for new records.'
            : 'Saved. Nothing is available for data entry until it is published.',
      });
      resetForm();
    } catch (error) {
      toast({
        variant: 'destructive',
        title: 'Save failed',
        description: readErrorMessage(error) || 'The form could not be saved.',
      });
    } finally {
      setSaving(false);
    }
  };

  const setStatus = async (record: FormDefinitionRecord, status: FormStatus) => {
    if (!db) return;
    setBusyId(record.id);
    try {
      const now = new Date().toISOString();
      await updateDoc(doc(db, 'form_definitions', record.id), {
        status,
        updatedAt: now,
        ...(status === 'published'
          ? { version: Number(record.version || 0) + 1, publishedAt: now, publishedBy: currentUser?.uid || '' }
          : {}),
      });
      toast({
        title: status === 'published' ? 'Form published' : 'Form moved to draft',
        description: status === 'published' ? 'New records can now be entered.' : 'No new record can be entered.',
      });
    } catch (error) {
      toast({ variant: 'destructive', title: 'Update failed', description: readErrorMessage(error) || 'Try again.' });
    } finally {
      setBusyId(null);
    }
  };

  const removeDefinition = async (record: FormDefinitionRecord) => {
    if (!db) return;
    if (!window.confirm(`Delete the form "${record.title}"? Saved records stay in the register.`)) return;
    setBusyId(record.id);
    try {
      await deleteDoc(doc(db, 'form_definitions', record.id));
      if (editingId === record.id) resetForm();
      toast({ title: 'Form deleted', description: `"${record.title}" was removed.` });
    } catch (error) {
      toast({ variant: 'destructive', title: 'Delete failed', description: readErrorMessage(error) || 'Try again.' });
    } finally {
      setBusyId(null);
    }
  };

  const openRecordForm = (record: FormDefinitionRecord) => {
    setRecordForm(record);
    setRecordValues({});
    setRecordErrors([]);
  };

  const submitRecord = async () => {
    if (!db || !currentUser || !recordForm) return;
    const result = validateFormRecord(recordForm, recordValues);
    if (!result.valid) {
      setRecordErrors(result.errors);
      return;
    }
    setSubmittingRecord(true);
    try {
      const now = new Date().toISOString();
      await addDoc(collection(db, 'form_records'), {
        branchId,
        formId: recordForm.id,
        formTitle: recordForm.title,
        formKind: recordForm.kind,
        formVersion: Number(recordForm.version || 1),
        values: result.values,
        submittedBy: currentUser.uid,
        submittedByName: currentUserProfile?.displayName || '',
        createdAt: now,
      });
      toast({
        title: recordForm.kind === 'register' ? 'Register entry saved' : 'Form response saved',
        description: `"${recordForm.title}" was recorded.`,
      });
      setRecordForm(null);
      setRecordValues({});
      setRecordErrors([]);
    } catch (error) {
      setRecordErrors([readErrorMessage(error) || 'The record could not be saved.']);
    } finally {
      setSubmittingRecord(false);
    }
  };

  const recordCount = (formId: string) => records.filter((item) => item.formId === formId).length;

  if (capabilityLoading || flags.nc !== true) {
    return (
      <CapabilityOffCard
        title="Forms and Registers"
        capabilityId="nc"
        loading={capabilityLoading}
        error={capabilityError}
      />
    );
  }

  return (
    <div className="grid gap-4 xl:grid-cols-[minmax(0,1fr)_380px]">
      <Card className="border border-slate-200 shadow-sm">
        <CardHeader className="pb-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <CardTitle className="flex items-center gap-2 text-base font-bold">
                <LayoutTemplate className="h-4 w-4 text-brand-600" />
                {editingId ? 'Edit form or register' : 'New form or register'}
              </CardTitle>
              <CardDescription className="text-xs">
                Build a published form. A register stores dated entries. Records are checked against the schema you publish.
              </CardDescription>
            </div>
            <Badge variant="outline" className="border-amber-300 bg-amber-50 text-[10px] font-bold text-amber-900">
              Phase 2 · nc off by default
            </Badge>
          </div>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="grid gap-3 sm:grid-cols-2">
            <div className="space-y-1.5">
              <Label className="text-xs font-bold">Name</Label>
              <Input
                value={title}
                onChange={(event) => setTitle(event.target.value)}
                placeholder="For example: Branch infrastructure census"
                className="h-9 text-xs"
              />
            </div>
            <div className="space-y-1.5">
              <Label className="text-xs font-bold">Type</Label>
              <Select value={kind} onValueChange={(value) => setKind(value as FormKind)}>
                <SelectTrigger className="h-9 text-xs">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="form" className="text-xs">Form (single response)</SelectItem>
                  <SelectItem value="register" className="text-xs">Register (dated entries)</SelectItem>
                </SelectContent>
              </Select>
            </div>
          </div>

          <div className="space-y-1.5">
            <Label className="text-xs font-bold">Description</Label>
            <textarea
              value={description}
              onChange={(event) => setDescription(event.target.value)}
              rows={2}
              className="w-full rounded-lg border bg-white p-2 text-xs outline-none focus:ring-2 focus:ring-brand-200"
              placeholder="What this form collects and who should fill it"
            />
          </div>

          <div className="rounded-xl border bg-slate-50/70 p-3">
            <div className="mb-2 text-xs font-bold text-slate-800">Audience</div>
            <div className="flex flex-wrap gap-3">
              {FORM_AUDIENCES.map((role) => (
                <label key={role.id} className="flex items-center gap-1.5 text-xs">
                  <Checkbox
                    checked={audience.includes(role.id)}
                    onCheckedChange={() => toggleAudience(role.id)}
                  />
                  {role.label}
                </label>
              ))}
            </div>
          </div>

          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <div className="text-xs font-bold text-slate-800">Fields</div>
              <div className="flex flex-wrap gap-1">
                {FORM_FIELD_TYPES.map((type) => (
                  <Button
                    key={type.id}
                    type="button"
                    size="sm"
                    variant="outline"
                    className="h-7 text-[11px]"
                    onClick={() => addField(type.id)}
                  >
                    <Plus className="mr-1 h-3 w-3" /> {type.label}
                  </Button>
                ))}
              </div>
            </div>

            {fields.length === 0 && (
              <p className="rounded-lg border border-dashed p-4 text-center text-xs text-muted-foreground">
                Add at least one field.
              </p>
            )}

            <div className="space-y-2">
              {fields.map((field, index) => (
                <div key={field.id} className="rounded-xl border bg-white p-3">
                  <div className="grid gap-2 sm:grid-cols-[minmax(0,1fr)_140px_auto]">
                    <Input
                      value={field.label}
                      onChange={(event) => updateField(field.id, { label: event.target.value })}
                      placeholder="Field label"
                      className="h-8 text-xs"
                    />
                    <Select
                      value={field.type}
                      onValueChange={(value) => updateField(field.id, { type: value as FormFieldType })}
                    >
                      <SelectTrigger className="h-8 text-xs">
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        {FORM_FIELD_TYPES.map((type) => (
                          <SelectItem key={type.id} value={type.id} className="text-xs">
                            {type.label}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                    <div className="flex items-center gap-1">
                      <label className="flex items-center gap-1 text-[11px]">
                        <Checkbox
                          checked={field.required}
                          onCheckedChange={(value) => updateField(field.id, { required: Boolean(value) })}
                        />
                        Required
                      </label>
                      <Button
                        type="button"
                        size="sm"
                        variant="ghost"
                        className="h-7 w-7 p-0"
                        disabled={index === 0}
                        onClick={() => moveField(index, -1)}
                        title="Move up"
                      >
                        ↑
                      </Button>
                      <Button
                        type="button"
                        size="sm"
                        variant="ghost"
                        className="h-7 w-7 p-0"
                        disabled={index === fields.length - 1}
                        onClick={() => moveField(index, 1)}
                        title="Move down"
                      >
                        ↓
                      </Button>
                      <Button
                        type="button"
                        size="sm"
                        variant="ghost"
                        className="h-7 w-7 p-0 text-rose-700"
                        onClick={() => removeField(field.id)}
                        title="Remove field"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </Button>
                    </div>
                  </div>
                  <div className="mt-1 text-[10px] text-muted-foreground">id: {field.id}</div>
                  {field.type === 'select' && (
                    <Input
                      value={(field.options || []).join(', ')}
                      onChange={(event) =>
                        updateField(field.id, {
                          options: event.target.value.split(',').map((option) => option.trim()).filter(Boolean),
                        })
                      }
                      placeholder="Options, comma separated"
                      className="mt-2 h-8 text-xs"
                    />
                  )}
                </div>
              ))}
            </div>
          </div>

          <div className="space-y-1.5">
            <Label className="text-xs font-bold">On submit (optional)</Label>
            <Select value={submitActionId} onValueChange={setSubmitActionId}>
              <SelectTrigger className="h-9 text-xs">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="none" className="text-xs">Do nothing beyond saving the record</SelectItem>
                {actionList.map((action) => (
                  <SelectItem key={action.id} value={action.id} className="text-xs">
                    {action.label}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
            <p className="text-[11px] text-muted-foreground">
              Only allowlisted actions are offered. Money movement and human approvals cannot be attached to a form.
            </p>
          </div>

          <div className="rounded-xl border bg-white p-3">
            <div className="mb-2 flex items-center justify-between">
              <div className="text-xs font-bold text-slate-800">Preview</div>
              {validation.errors.length === 0 && validation.warnings.length === 0 && (
                <span className="text-[11px] font-semibold text-emerald-700">Ready</span>
              )}
            </div>
            <div className="space-y-1.5 text-[11px]">
              {fields.map((field) => (
                <div key={field.id} className="flex items-start justify-between gap-2 rounded-lg bg-slate-50 px-2 py-1.5">
                  <span className="font-semibold text-slate-800">{field.label || field.id}</span>
                  <span className="text-muted-foreground">
                    {FORM_FIELD_TYPES.find((type) => type.id === field.type)?.label || field.type}
                    {field.required ? ' · required' : ''}
                  </span>
                </div>
              ))}
            </div>
            {validation.errors.length > 0 && (
              <ul className="mt-2 space-y-1 text-[11px] text-rose-700">
                {validation.errors.map((error) => (
                  <li key={error} className="flex items-start gap-1">
                    <AlertTriangle className="mt-0.5 h-3 w-3 shrink-0" /> {error}
                  </li>
                ))}
              </ul>
            )}
            {validation.warnings.length > 0 && (
              <ul className="mt-2 space-y-1 text-[11px] text-amber-800">
                {validation.warnings.map((warning) => (
                  <li key={warning} className="flex items-start gap-1">
                    <AlertTriangle className="mt-0.5 h-3 w-3 shrink-0" /> {warning}
                  </li>
                ))}
              </ul>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <Button
              type="button"
              size="sm"
              variant="outline"
              disabled={saving || !validation.valid}
              onClick={() => void saveDefinition('draft')}
            >
              <Save className="mr-1.5 h-3.5 w-3.5" /> Save draft
            </Button>
            <Button
              type="button"
              size="sm"
              disabled={saving || !validation.valid}
              onClick={() => void saveDefinition('published')}
            >
              <Send className="mr-1.5 h-3.5 w-3.5" /> {editingId ? 'Publish new version' : 'Publish'}
            </Button>
            {(editingId || title) && (
              <Button type="button" size="sm" variant="ghost" disabled={saving} onClick={resetForm}>
                Clear
              </Button>
            )}
          </div>
        </CardContent>
      </Card>

      <Card className="h-fit border border-slate-200 shadow-sm">
        <CardHeader className="pb-3">
          <CardTitle className="text-sm font-bold">Published forms and registers</CardTitle>
          <CardDescription className="text-xs">
            {loading ? 'Loading…' : `${definitions.length} definition(s) for this institution`}
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-2">
          {loadError && (
            <div className="rounded-lg border border-amber-200 bg-amber-50 p-2 text-[11px] text-amber-900">
              {loadError} No counts are shown until the data loads.
            </div>
          )}
          {!loading && !loadError && definitions.length === 0 && (
            <p className="py-6 text-center text-xs text-muted-foreground">
              No form or register yet. Create the first one on the left.
            </p>
          )}
          {definitions.map((record) => (
            <div key={record.id} className="rounded-xl border bg-white p-3">
              <div className="flex items-start justify-between gap-2">
                <div>
                  <div className="flex items-center gap-1.5 text-xs font-bold text-slate-900">
                    {record.kind === 'register' ? <Database className="h-3.5 w-3.5" /> : <ClipboardList className="h-3.5 w-3.5" />}
                    {record.title}
                  </div>
                  <div className="text-[11px] text-muted-foreground">
                    {record.kind === 'register' ? 'Register' : 'Form'} · v{record.version || 0} ·{' '}
                    {recordCount(record.id)} record(s)
                  </div>
                </div>
                <Badge
                  className={
                    record.status === 'published' ? 'bg-emerald-100 text-emerald-800' : 'bg-slate-100 text-slate-700'
                  }
                >
                  {record.status === 'published' ? 'Published' : 'Draft'}
                </Badge>
              </div>
              <div className="mt-2 flex flex-wrap gap-1.5">
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  className="h-7 text-[11px]"
                  disabled={record.status !== 'published'}
                  onClick={() => openRecordForm(record)}
                >
                  <FilePlus2 className="mr-1 h-3 w-3" /> Add entry
                </Button>
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  className="h-7 text-[11px]"
                  onClick={() => loadForEdit(record)}
                >
                  <Pencil className="mr-1 h-3 w-3" /> Edit
                </Button>
                {record.status === 'published' ? (
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    className="h-7 text-[11px]"
                    disabled={busyId === record.id}
                    onClick={() => void setStatus(record, 'draft')}
                  >
                    Unpublish
                  </Button>
                ) : (
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    className="h-7 text-[11px]"
                    disabled={busyId === record.id}
                    onClick={() => void setStatus(record, 'published')}
                  >
                    Publish
                  </Button>
                )}
                <Button
                  type="button"
                  size="sm"
                  variant="ghost"
                  className="h-7 text-[11px] text-rose-700"
                  disabled={busyId === record.id}
                  onClick={() => void removeDefinition(record)}
                >
                  <Trash2 className="mr-1 h-3 w-3" /> Delete
                </Button>
              </div>
            </div>
          ))}
        </CardContent>
      </Card>

      <Dialog open={Boolean(recordForm)} onOpenChange={(open) => !open && setRecordForm(null)}>
        <DialogContent className="max-h-[85vh] overflow-y-auto sm:max-w-lg">
          <DialogHeader>
            <DialogTitle className="text-sm font-bold">{recordForm?.title || 'New entry'}</DialogTitle>
            <DialogDescription className="text-xs">
              {recordForm?.kind === 'register' ? 'Register entry' : 'Form response'} · version{' '}
              {recordForm?.version || 0}. Values are checked against the published schema.
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-3">
            {(recordForm?.fields || []).map((field) => {
              const value = recordValues[field.id];
              return (
                <div key={field.id} className="space-y-1">
                  <Label className="text-xs font-bold">
                    {field.label}
                    {field.required ? <span className="text-rose-600"> *</span> : null}
                  </Label>
                  {field.type === 'textarea' ? (
                    <textarea
                      value={typeof value === 'string' ? value : ''}
                      onChange={(event) => setRecordValues((current) => ({ ...current, [field.id]: event.target.value }))}
                      rows={3}
                      className="w-full rounded-lg border bg-white p-2 text-xs outline-none focus:ring-2 focus:ring-brand-200"
                    />
                  ) : field.type === 'select' ? (
                    <Select
                      value={typeof value === 'string' ? value : ''}
                      onValueChange={(next) => setRecordValues((current) => ({ ...current, [field.id]: next }))}
                    >
                      <SelectTrigger className="h-9 text-xs">
                        <SelectValue placeholder="Choose" />
                      </SelectTrigger>
                      <SelectContent>
                        {(field.options || []).map((option) => (
                          <SelectItem key={option} value={option} className="text-xs">
                            {option}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  ) : field.type === 'checkbox' ? (
                    <label className="flex items-center gap-2 text-xs">
                      <Checkbox
                        checked={value === true}
                        onCheckedChange={(next) => setRecordValues((current) => ({ ...current, [field.id]: Boolean(next) }))}
                      />
                      {field.label}
                    </label>
                  ) : (
                    <Input
                      type={field.type === 'number' ? 'number' : field.type === 'date' ? 'date' : 'text'}
                      value={typeof value === 'string' ? value : ''}
                      onChange={(event) => setRecordValues((current) => ({ ...current, [field.id]: event.target.value }))}
                      className="h-9 text-xs"
                    />
                  )}
                  {field.helpText && <p className="text-[11px] text-muted-foreground">{field.helpText}</p>}
                </div>
              );
            })}
            {recordErrors.length > 0 && (
              <ul className="space-y-1 rounded-lg border border-rose-200 bg-rose-50 p-2 text-[11px] text-rose-800">
                {recordErrors.map((error) => (
                  <li key={error}>{error}</li>
                ))}
              </ul>
            )}
            <div className="flex justify-end gap-2">
              <Button type="button" size="sm" variant="ghost" onClick={() => setRecordForm(null)}>
                Cancel
              </Button>
              <Button type="button" size="sm" disabled={submittingRecord} onClick={() => void submitRecord()}>
                <Save className="mr-1.5 h-3.5 w-3.5" /> Save entry
              </Button>
            </div>
          </div>
        </DialogContent>
      </Dialog>
    </div>
  );
}
