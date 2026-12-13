'use client';

import * as React from 'react';
import { useData } from '@/context/data-context';
import { useFirestore } from '@/firebase/provider';
import {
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
  ArrowRight,
  GitBranch,
  PauseCircle,
  PlayCircle,
  Plus,
  Save,
  Send,
  Trash2,
  Zap,
} from 'lucide-react';
import {
  listWorkflowActions,
  type AutomationAction,
} from '@/lib/nextgen/action-registry';
import {
  simulateWorkflowGraph,
  validateWorkflowGraph,
  type ConditionOperator,
  type SimulationResult,
  type WorkflowEdge,
  type WorkflowGraph,
  type WorkflowNode,
} from '@/lib/nextgen/workflow-graph';

type WorkflowStatus = 'draft' | 'published' | 'paused';

interface AutomationGraphRecord extends WorkflowGraph {
  id: string;
  branchId: string;
  title: string;
  eventId: string;
  status: WorkflowStatus;
  version: number;
  createdAt?: string;
  updatedAt?: string;
  publishedAt?: string;
}

const EVENTS = [
  { id: 'leave.approved', label: 'Leave approved', module: 'Leaves' },
  { id: 'attendance.verified', label: 'Attendance verified', module: 'Attendance' },
  { id: 'purchase.request.created', label: 'Purchase request created', module: 'Purchase' },
  { id: 'maintenance.ticket.created', label: 'Maintenance ticket created', module: 'Infrastructure' },
  { id: 'salary.draft.prepared', label: 'Salary draft prepared', module: 'Salary' },
];

function readErrorMessage(error: unknown): string {
  return error instanceof Error ? error.message : String(error || '');
}

const OPERATORS: { id: ConditionOperator; label: string }[] = [
  { id: 'equals', label: 'equals' },
  { id: 'not_equals', label: 'does not equal' },
  { id: 'gte', label: 'is at least' },
  { id: 'lte', label: 'is at most' },
  { id: 'contains', label: 'contains' },
];

export function AutomationBuilder() {
  const { currentUser, currentUserProfile, currentBranchId } = useData();
  const db = useFirestore();
  const { toast } = useToast();
  const { flags, loading: capabilityLoading, error: capabilityError } = useNextgenCapabilities();

  const branchId = String(
    currentBranchId || currentUserProfile?.branchId || currentUser?.uid || 'central'
  );

  const workflowActionList: AutomationAction[] = React.useMemo(() => listWorkflowActions(), []);

  const [graphs, setGraphs] = React.useState<AutomationGraphRecord[]>([]);
  const [loading, setLoading] = React.useState(true);
  const [loadError, setLoadError] = React.useState<string | null>(null);

  const [editingId, setEditingId] = React.useState<string | null>(null);
  const [title, setTitle] = React.useState('');
  const [eventId, setEventId] = React.useState(EVENTS[0].id);
  const [useCondition, setUseCondition] = React.useState(false);
  const [conditionField, setConditionField] = React.useState('amount');
  const [conditionOperator, setConditionOperator] = React.useState<ConditionOperator>('gte');
  const [conditionValue, setConditionValue] = React.useState('0');
  const [selectedActions, setSelectedActions] = React.useState<string[]>([]);
  const [saving, setSaving] = React.useState(false);
  const [busyId, setBusyId] = React.useState<string | null>(null);

  const [simulateEventText, setSimulateEventText] = React.useState(
    '{\n  "amount": 25000,\n  "module": "Leave"\n}'
  );
  const [simulation, setSimulation] = React.useState<SimulationResult | null>(null);

  React.useEffect(() => {
    if (!db) return;
    setLoading(true);
    const graphsQuery = query(collection(db, 'workflow_graphs'), where('branchId', '==', branchId));
    const unsubscribe = onSnapshot(
      graphsQuery,
      (snapshot) => {
        const rows = snapshot.docs.map((item) => {
          const data = item.data() as Omit<AutomationGraphRecord, 'id'>;
          return { ...data, id: item.id } as AutomationGraphRecord;
        });
        rows.sort((left, right) => String(right.updatedAt || '').localeCompare(String(left.updatedAt || '')));
        setGraphs(rows);
        setLoading(false);
        setLoadError(null);
      },
      (error) => {
        setLoading(false);
        setLoadError(error.message || 'Automation workflows could not be loaded.');
      }
    );
    return () => unsubscribe();
  }, [db, branchId]);

  const buildGraph = React.useCallback((): WorkflowGraph => {
    const event = EVENTS.find((item) => item.id === eventId);
    const nodes: WorkflowNode[] = [
      { id: 'event', type: 'event', label: event?.label || eventId },
    ];
    const edges: WorkflowEdge[] = [];
    let previous = 'event';

    if (useCondition) {
      nodes.push({
        id: 'condition',
        type: 'condition',
        label: `${conditionField} ${conditionOperator} ${conditionValue}`,
        field: conditionField,
        operator: conditionOperator,
        value: conditionValue,
      });
      edges.push({ from: previous, to: 'condition' });
      previous = 'condition';
    }

    selectedActions.forEach((actionId, index) => {
      const action = workflowActionList.find((item) => item.id === actionId);
      const nodeId = `action-${index + 1}`;
      nodes.push({ id: nodeId, type: 'action', label: action?.label || actionId, actionId });
      edges.push({ from: previous, to: nodeId });
      previous = nodeId;
    });

    return { nodes, edges };
  }, [eventId, useCondition, conditionField, conditionOperator, conditionValue, selectedActions, workflowActionList]);

  const draftGraph = React.useMemo(() => buildGraph(), [buildGraph]);
  const validation = React.useMemo(
    () => validateWorkflowGraph(draftGraph, workflowActionList),
    [draftGraph, workflowActionList]
  );

  const resetForm = () => {
    setEditingId(null);
    setTitle('');
    setEventId(EVENTS[0].id);
    setUseCondition(false);
    setConditionField('amount');
    setConditionOperator('gte');
    setConditionValue('0');
    setSelectedActions([]);
    setSimulation(null);
  };

  const loadForEdit = (record: AutomationGraphRecord) => {
    setEditingId(record.id);
    setTitle(record.title);
    setEventId(record.eventId);
    const condition = (record.nodes || []).find((node) => node.type === 'condition');
    setUseCondition(Boolean(condition));
    if (condition) {
      setConditionField(condition.field || 'amount');
      setConditionOperator((condition.operator as ConditionOperator) || 'equals');
      setConditionValue(String(condition.value ?? ''));
    }
    setSelectedActions(
      (record.nodes || [])
        .filter((node) => node.type === 'action' && node.actionId)
        .map((node) => String(node.actionId))
    );
    setSimulation(null);
  };

  const toggleAction = (actionId: string) => {
    setSelectedActions((current) =>
      current.includes(actionId) ? current.filter((id) => id !== actionId) : [...current, actionId]
    );
  };

  const runSimulation = () => {
    let payload: Record<string, unknown>;
    try {
      payload = JSON.parse(simulateEventText || '{}');
    } catch {
      toast({
        variant: 'destructive',
        title: 'Invalid test event',
        description: 'The test event must be valid JSON.',
      });
      return;
    }
    const eventKey = eventId;
    setSimulation(
      simulateWorkflowGraph(draftGraph, workflowActionList, {
        event: payload,
        workflow: {
          branchId,
          workflowId: editingId || 'draft',
          workflowVersion: 'draft',
          eventId: `${eventKey}:${new Date().toISOString()}`,
        },
      })
    );
  };

  const saveWorkflow = async (status: WorkflowStatus) => {
    if (!db || !currentUser) {
      toast({ variant: 'destructive', title: 'Sign in required', description: 'Please sign in again.' });
      return;
    }
    if (!title.trim()) {
      toast({ variant: 'destructive', title: 'Title required', description: 'Give the workflow a name.' });
      return;
    }
    if (!validation.valid) {
      toast({
        variant: 'destructive',
        title: 'Workflow needs attention',
        description: validation.errors[0] || 'Fix the validation errors first.',
      });
      return;
    }

    setSaving(true);
    try {
      const id = editingId || `wfgraph_${branchId}_${Date.now()}`;
      const existing = graphs.find((item) => item.id === id);
      const now = new Date().toISOString();
      const payload = {
        branchId,
        title: title.trim(),
        eventId,
        nodes: draftGraph.nodes,
        edges: draftGraph.edges,
        status,
        version: status === 'published' ? (existing?.version || 0) + 1 : existing?.version || 0,
        updatedAt: now,
        updatedBy: currentUser.uid,
        ...(status === 'published' ? { publishedAt: now, publishedBy: currentUser.uid } : {}),
      };

      if (existing) {
        await updateDoc(doc(db, 'workflow_graphs', id), payload);
      } else {
        await setDoc(doc(db, 'workflow_graphs', id), {
          ...payload,
          createdAt: now,
          createdBy: currentUser.uid,
        });
      }

      toast({
        title: status === 'published' ? 'Workflow published' : status === 'paused' ? 'Workflow paused' : 'Draft saved',
        description:
          status === 'published'
            ? 'The workflow is published. A published workflow still uses the normal approval services.'
            : 'Saved. Nothing runs until the workflow is published.',
      });
      resetForm();
    } catch (error) {
      toast({
        variant: 'destructive',
        title: 'Save failed',
        description: readErrorMessage(error) || 'The workflow could not be saved.',
      });
    } finally {
      setSaving(false);
    }
  };

  const setStatus = async (record: AutomationGraphRecord, status: WorkflowStatus) => {
    if (!db) return;
    setBusyId(record.id);
    try {
      const now = new Date().toISOString();
      await updateDoc(doc(db, 'workflow_graphs', record.id), {
        status,
        updatedAt: now,
        ...(status === 'published'
          ? { version: Number(record.version || 0) + 1, publishedAt: now, publishedBy: currentUser?.uid || '' }
          : {}),
      });
      toast({
        title: status === 'paused' ? 'Workflow paused' : 'Workflow published',
        description:
          status === 'paused'
            ? 'No new events will start this workflow.'
            : 'The workflow is active again.',
      });
    } catch (error) {
      toast({ variant: 'destructive', title: 'Update failed', description: readErrorMessage(error) || 'Try again.' });
    } finally {
      setBusyId(null);
    }
  };

  const removeWorkflow = async (record: AutomationGraphRecord) => {
    if (!db) return;
    if (!window.confirm(`Delete the workflow "${record.title}"? Draft history is removed.`)) return;
    setBusyId(record.id);
    try {
      await deleteDoc(doc(db, 'workflow_graphs', record.id));
      if (editingId === record.id) resetForm();
      toast({ title: 'Workflow deleted', description: `"${record.title}" was removed.` });
    } catch (error) {
      toast({ variant: 'destructive', title: 'Delete failed', description: readErrorMessage(error) || 'Try again.' });
    } finally {
      setBusyId(null);
    }
  };

  if (capabilityLoading || flags.wf !== true) {
    return (
      <CapabilityOffCard
        title="Automation Builder"
        capabilityId="wf"
        loading={capabilityLoading}
        error={capabilityError}
      />
    );
  }

  const eventLabel = EVENTS.find((item) => item.id === eventId)?.label || eventId;

  return (
    <div className="grid gap-4 xl:grid-cols-[minmax(0,1fr)_380px]">
      <Card className="border border-slate-200 shadow-sm">
        <CardHeader className="pb-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <CardTitle className="flex items-center gap-2 text-base font-bold">
                <GitBranch className="h-4 w-4 text-brand-600" />
                {editingId ? 'Edit automation workflow' : 'New automation workflow'}
              </CardTitle>
              <CardDescription className="text-xs">
                An event, an optional condition, then allowlisted actions. Nothing runs until the workflow is published.
              </CardDescription>
            </div>
            <Badge variant="outline" className="border-amber-300 bg-amber-50 text-[10px] font-bold text-amber-900">
              Phase 2 · off by default
            </Badge>
          </div>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="grid gap-3 sm:grid-cols-2">
            <div className="space-y-1.5">
              <Label className="text-xs font-bold">Workflow name</Label>
              <Input
                value={title}
                onChange={(event) => setTitle(event.target.value)}
                placeholder="For example: Substitute cover for approved leave"
                className="h-9 text-xs"
              />
            </div>
            <div className="space-y-1.5">
              <Label className="text-xs font-bold">Starting event</Label>
              <Select value={eventId} onValueChange={setEventId}>
                <SelectTrigger className="h-9 text-xs">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {EVENTS.map((item) => (
                    <SelectItem key={item.id} value={item.id} className="text-xs">
                      {item.label} · {item.module}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          </div>

          <div className="rounded-xl border bg-slate-50/70 p-3">
            <label className="flex items-center gap-2 text-xs font-bold text-slate-800">
              <Checkbox checked={useCondition} onCheckedChange={(value) => setUseCondition(Boolean(value))} />
              Add a condition before the actions
            </label>
            {useCondition && (
              <div className="mt-3 grid gap-2 sm:grid-cols-3">
                <Input
                  value={conditionField}
                  onChange={(event) => setConditionField(event.target.value)}
                  placeholder="Field, e.g. amount"
                  className="h-8 text-xs"
                />
                <Select value={conditionOperator} onValueChange={(value) => setConditionOperator(value as ConditionOperator)}>
                  <SelectTrigger className="h-8 text-xs">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {OPERATORS.map((item) => (
                      <SelectItem key={item.id} value={item.id} className="text-xs">
                        {item.label}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
                <Input
                  value={conditionValue}
                  onChange={(event) => setConditionValue(event.target.value)}
                  placeholder="Value"
                  className="h-8 text-xs"
                />
              </div>
            )}
          </div>

          <div className="space-y-2">
            <div className="text-xs font-bold text-slate-800">Allowed actions</div>
            <div className="grid gap-2 sm:grid-cols-2">
              {workflowActionList.map((action) => (
                <label
                  key={action.id}
                  className="flex cursor-pointer items-start gap-2 rounded-lg border bg-white p-2 text-xs hover:border-brand-300"
                >
                  <Checkbox
                    checked={selectedActions.includes(action.id)}
                    onCheckedChange={() => toggleAction(action.id)}
                  />
                  <span>
                    <span className="block font-semibold text-slate-800">{action.label}</span>
                    <span className="block text-[11px] text-muted-foreground">
                      {action.module} · {action.permission}
                    </span>
                  </span>
                </label>
              ))}
            </div>
          </div>

          <div className="rounded-xl border bg-white p-3">
            <div className="mb-2 text-xs font-bold text-slate-800">Preview</div>
            <div className="flex flex-wrap items-center gap-1.5 text-[11px]">
              <span className="rounded-md bg-brand-600 px-2 py-1 font-bold text-white">{eventLabel}</span>
              {useCondition && (
                <>
                  <ArrowRight className="h-3 w-3 text-slate-400" />
                  <span className="rounded-md bg-amber-100 px-2 py-1 font-bold text-amber-900">
                    {conditionField} {conditionOperator} {conditionValue}
                  </span>
                </>
              )}
              {selectedActions.map((actionId) => {
                const action = workflowActionList.find((item) => item.id === actionId);
                return (
                  <React.Fragment key={actionId}>
                    <ArrowRight className="h-3 w-3 text-slate-400" />
                    <span className="rounded-md bg-emerald-100 px-2 py-1 font-bold text-emerald-900">
                      {action?.label || actionId}
                    </span>
                  </React.Fragment>
                );
              })}
              {selectedActions.length === 0 && (
                <span className="text-muted-foreground">Add at least one action.</span>
              )}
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
          </div>

          <div className="rounded-xl border bg-slate-50/70 p-3">
            <div className="mb-2 flex items-center justify-between">
              <div className="text-xs font-bold text-slate-800">Test event (no side effects)</div>
              <Button type="button" size="sm" variant="outline" className="h-7 text-[11px]" onClick={runSimulation}>
                <PlayCircle className="mr-1 h-3.5 w-3.5" /> Run test
              </Button>
            </div>
            <textarea
              value={simulateEventText}
              onChange={(event) => setSimulateEventText(event.target.value)}
              rows={4}
              spellCheck={false}
              className="w-full rounded-lg border bg-white p-2 font-mono text-[11px] outline-none focus:ring-2 focus:ring-brand-200"
            />
            {simulation && (
              <div className="mt-2 space-y-1 text-[11px]">
                <div className="font-bold">
                  Result: {simulation.status}
                  {simulation.error ? ` — ${simulation.error}` : ''}
                </div>
                {simulation.steps.map((step) => (
                  <div key={step.nodeId} className="flex items-start gap-1.5">
                    <Zap
                      className={`mt-0.5 h-3 w-3 shrink-0 ${
                        step.outcome === 'failed' || step.outcome === 'blocked'
                          ? 'text-rose-600'
                          : step.outcome === 'planned'
                            ? 'text-emerald-600'
                            : 'text-slate-400'
                      }`}
                    />
                    <span>
                      <span className="font-semibold">{step.label}</span> — {step.detail}
                      {step.runKey ? <span className="text-slate-500"> (run key {step.runKey})</span> : null}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <Button
              type="button"
              size="sm"
              variant="outline"
              disabled={saving || !validation.valid}
              onClick={() => void saveWorkflow('draft')}
            >
              <Save className="mr-1.5 h-3.5 w-3.5" /> Save draft
            </Button>
            <Button
              type="button"
              size="sm"
              disabled={saving || !validation.valid || selectedActions.length === 0}
              onClick={() => void saveWorkflow('published')}
            >
              <Send className="mr-1.5 h-3.5 w-3.5" /> {editingId ? 'Publish new version' : 'Publish'}
            </Button>
            {(editingId || title || selectedActions.length > 0) && (
              <Button type="button" size="sm" variant="ghost" onClick={resetForm} disabled={saving}>
                Clear
              </Button>
            )}
          </div>
        </CardContent>
      </Card>

      <Card className="h-fit border border-slate-200 shadow-sm">
        <CardHeader className="pb-3">
          <CardTitle className="text-sm font-bold">Saved workflows</CardTitle>
          <CardDescription className="text-xs">
            {loading ? 'Loading…' : `${graphs.length} workflow(s) for this institution`}
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-2">
          {loadError && (
            <div className="rounded-lg border border-amber-200 bg-amber-50 p-2 text-[11px] text-amber-900">
              {loadError} No totals or counts are shown until the data loads.
            </div>
          )}
          {!loading && !loadError && graphs.length === 0 && (
            <p className="py-6 text-center text-xs text-muted-foreground">
              No automation workflow yet. Create the first one on the left.
            </p>
          )}
          {graphs.map((record) => (
            <div key={record.id} className="rounded-xl border bg-white p-3">
              <div className="flex items-start justify-between gap-2">
                <div>
                  <div className="text-xs font-bold text-slate-900">{record.title}</div>
                  <div className="text-[11px] text-muted-foreground">
                    {EVENTS.find((item) => item.id === record.eventId)?.label || record.eventId} · v
                    {record.version || 0}
                  </div>
                </div>
                <Badge
                  className={
                    record.status === 'published'
                      ? 'bg-emerald-100 text-emerald-800'
                      : record.status === 'paused'
                        ? 'bg-amber-100 text-amber-900'
                        : 'bg-slate-100 text-slate-700'
                  }
                >
                  {record.status === 'published' ? 'Published' : record.status === 'paused' ? 'Paused' : 'Draft'}
                </Badge>
              </div>
              <div className="mt-2 flex flex-wrap gap-1.5">
                <Button type="button" size="sm" variant="outline" className="h-7 text-[11px]" onClick={() => loadForEdit(record)}>
                  <Plus className="mr-1 h-3 w-3" /> Edit
                </Button>
                {record.status === 'published' ? (
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    className="h-7 text-[11px]"
                    disabled={busyId === record.id}
                    onClick={() => void setStatus(record, 'paused')}
                  >
                    <PauseCircle className="mr-1 h-3 w-3" /> Pause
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
                    <PlayCircle className="mr-1 h-3 w-3" /> Publish
                  </Button>
                )}
                <Button
                  type="button"
                  size="sm"
                  variant="ghost"
                  className="h-7 text-[11px] text-rose-700"
                  disabled={busyId === record.id}
                  onClick={() => void removeWorkflow(record)}
                >
                  <Trash2 className="mr-1 h-3 w-3" /> Delete
                </Button>
              </div>
            </div>
          ))}
        </CardContent>
      </Card>
    </div>
  );
}
