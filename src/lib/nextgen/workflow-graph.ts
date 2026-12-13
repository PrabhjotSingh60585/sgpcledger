/**
 * SGPC Ledger — Workflow graph validation
 *
 * A workflow draft is a small directed graph: one event node, optional condition
 * nodes and action nodes from the automation allowlist. This module checks the
 * graph before it can be saved or published. It never executes a node.
 *
 * Framework-free: the action list is passed in, so node:test can run it without
 * the path alias loader.
 */

import type { AutomationAction } from './action-registry';

export type WorkflowNodeType = 'event' | 'condition' | 'action';

export type ConditionOperator = 'equals' | 'not_equals' | 'gte' | 'lte' | 'contains';

export interface WorkflowNode {
  id: string;
  type: WorkflowNodeType;
  label?: string;
  /** Required for action nodes. Must exist in the automation allowlist. */
  actionId?: string;
  /** Condition nodes: dot path into the event payload, for example `amount`. */
  field?: string;
  operator?: ConditionOperator;
  value?: string | number | boolean | null;
}

export interface WorkflowEdge {
  from: string;
  to: string;
}

export interface WorkflowGraph {
  nodes: WorkflowNode[];
  edges: WorkflowEdge[];
}

export interface WorkflowValidationResult {
  valid: boolean;
  errors: string[];
  warnings: string[];
  entryNodeId: string | null;
}

function describe(node: WorkflowNode | undefined): string {
  if (!node) return 'unknown node';
  return node.label || node.id;
}

/**
 * Validate a workflow graph against the action allowlist.
 *
 * Blocks: duplicate ids, missing or multiple event nodes, edges to unknown
 * nodes, action nodes with an unknown or forbidden action, and cycles.
 * Warns: nodes that no event can reach, and conditions with no outgoing edge.
 */
export function validateWorkflowGraph(
  graph: WorkflowGraph,
  actions: AutomationAction[]
): WorkflowValidationResult {
  const errors: string[] = [];
  const warnings: string[] = [];
  const nodes = Array.isArray(graph?.nodes) ? graph.nodes : [];
  const edges = Array.isArray(graph?.edges) ? graph.edges : [];
  const actionIndex = new Map((actions || []).map((action) => [action.id, action]));

  if (nodes.length === 0) {
    errors.push('A workflow needs at least one event node.');
    return { valid: false, errors, warnings, entryNodeId: null };
  }

  const nodeIndex = new Map<string, WorkflowNode>();
  for (const node of nodes) {
    const id = String(node?.id || '').trim();
    if (!id) {
      errors.push('Every node needs an id.');
      continue;
    }
    if (nodeIndex.has(id)) {
      errors.push(`Duplicate node id: ${id}.`);
      continue;
    }
    nodeIndex.set(id, node);
  }

  const eventNodes = nodes.filter((node) => node.type === 'event');
  if (eventNodes.length === 0) errors.push('A workflow needs exactly one event node.');
  if (eventNodes.length > 1) errors.push('A workflow can have only one event node.');

  for (const node of nodes) {
    if (node.type !== 'action') continue;
    const actionId = String(node.actionId || '').trim();
    if (!actionId) {
      errors.push(`Action node "${describe(node)}" has no action.`);
      continue;
    }
    const action = actionIndex.get(actionId);
    if (!action) {
      errors.push(`Action node "${describe(node)}" uses an unknown action: ${actionId}.`);
      continue;
    }
    if (!action.allowedInWorkflow) {
      errors.push(
        `Action "${action.label}" cannot run from a workflow: ${action.blockedReason || 'not allowlisted.'}`
      );
    }
  }

  const adjacency = new Map<string, string[]>();
  nodes.forEach((node) => adjacency.set(String(node.id), []));
  for (const edge of edges) {
    const from = String(edge?.from || '').trim();
    const to = String(edge?.to || '').trim();
    if (!nodeIndex.has(from)) {
      errors.push(`An edge starts at an unknown node: ${from}.`);
      continue;
    }
    if (!nodeIndex.has(to)) {
      errors.push(`An edge ends at an unknown node: ${to}.`);
      continue;
    }
    adjacency.get(from)!.push(to);
  }

  // Depth-first cycle scan.
  const state = new Map<string, 0 | 1 | 2>();
  const stack: string[] = [];
  const visit = (id: string): void => {
    const current = state.get(id) || 0;
    if (current === 1) {
      errors.push(`Circular dependency detected: ${[...stack, id].join(' -> ')}.`);
      return;
    }
    if (current === 2) return;
    state.set(id, 1);
    stack.push(id);
    for (const next of adjacency.get(id) || []) visit(next);
    stack.pop();
    state.set(id, 2);
  };
  Array.from(nodeIndex.keys()).forEach((id) => visit(id));

  // Reachability from the single event node.
  const entryNodeId = eventNodes.length === 1 ? String(eventNodes[0].id) : null;
  if (entryNodeId) {
    const reached = new Set<string>([entryNodeId]);
    const queue = [entryNodeId];
    while (queue.length > 0) {
      const current = queue.shift()!;
      for (const next of adjacency.get(current) || []) {
        if (!reached.has(next)) {
          reached.add(next);
          queue.push(next);
        }
      }
    }
    for (const id of nodeIndex.keys()) {
      if (!reached.has(id)) warnings.push(`Node "${describe(nodeIndex.get(id))}" is not reachable from the event.`);
    }
  }

  for (const node of nodes) {
    if (node.type === 'condition' && (adjacency.get(String(node.id)) || []).length === 0) {
      warnings.push(`Condition "${describe(node)}" has no outgoing path.`);
    }
  }

  return { valid: errors.length === 0, errors, warnings, entryNodeId };
}

function fnv1a(text: string, seed: number): string {
  let hash = seed >>> 0;
  for (let index = 0; index < text.length; index++) {
    hash ^= text.charCodeAt(index);
    hash = Math.imul(hash, 0x01000193) >>> 0;
  }
  return hash.toString(16).padStart(8, '0');
}

/**
 * Deterministic run key. A replayed event produces the same key, so the run
 * ledger can refuse a second execution (at-least-once delivery, exactly-once
 * effect).
 */
export function buildWorkflowRunKey(parts: {
  branchId: string;
  workflowId: string;
  workflowVersion: number | string;
  eventId: string;
  nodeId: string;
}): string {
  const text = [
    String(parts.branchId || '').trim(),
    String(parts.workflowId || '').trim(),
    String(parts.workflowVersion ?? '').trim(),
    String(parts.eventId || '').trim(),
    String(parts.nodeId || '').trim(),
  ].join('|');
  return `${fnv1a(text, 0x811c9dc5)}${fnv1a(text, 0x9e3779b9)}`;
}

export interface SimulationStep {
  nodeId: string;
  type: WorkflowNodeType;
  label: string;
  outcome: 'entered' | 'passed' | 'failed' | 'planned' | 'blocked';
  detail: string;
  actionId?: string;
  runKey?: string;
}

export interface SimulationResult {
  status: 'completed' | 'stopped' | 'blocked';
  steps: SimulationStep[];
  plannedActions: string[];
  error?: string;
}

function readPath(payload: Record<string, unknown>, path: string): unknown {
  return String(path || '')
    .split('.')
    .filter(Boolean)
    .reduce<unknown>((current, key) => {
      if (current && typeof current === 'object') return (current as Record<string, unknown>)[key];
      return undefined;
    }, payload);
}

function conditionMatches(
  node: WorkflowNode,
  payload: Record<string, unknown>
): { passed: boolean; detail: string } {
  const actual = readPath(payload, String(node.field || ''));
  const operator = (node.operator || 'equals') as ConditionOperator;
  const expected = node.value;

  if (actual === undefined || actual === null) {
    return { passed: false, detail: `Field "${node.field}" is missing in the event.` };
  }

  const asNumber = (value: unknown) => (Number.isFinite(Number(value)) ? Number(value) : NaN);
  let passed = false;
  switch (operator) {
    case 'not_equals':
      passed = String(actual) !== String(expected);
      break;
    case 'gte':
      passed = asNumber(actual) >= asNumber(expected);
      break;
    case 'lte':
      passed = asNumber(actual) <= asNumber(expected);
      break;
    case 'contains':
      passed = String(actual).toLowerCase().includes(String(expected ?? '').toLowerCase());
      break;
    case 'equals':
    default:
      passed = String(actual) === String(expected);
  }

  return {
    passed,
    detail: `${node.field} ${operator} ${String(expected ?? '')} (got ${String(actual)}).`,
  };
}

/**
 * Deterministic dry run. No side effect, no database write, no notification.
 * It walks the chain from the event, stops at the first failed condition, and
 * lists the actions that would run with their idempotency keys.
 */
export function simulateWorkflowGraph(
  graph: WorkflowGraph,
  actions: AutomationAction[],
  input: {
    event: Record<string, unknown>;
    workflow: { branchId: string; workflowId: string; workflowVersion: number | string; eventId: string };
  }
): SimulationResult {
  const validation = validateWorkflowGraph(graph, actions);
  if (!validation.valid || !validation.entryNodeId) {
    return { status: 'blocked', steps: [], plannedActions: [], error: validation.errors.join(' ') };
  }

  const nodeIndex = new Map((graph.nodes || []).map((node) => [String(node.id), node]));
  const next = new Map<string, string[]>();
  (graph.edges || []).forEach((edge) => {
    const list = next.get(String(edge.from)) || [];
    list.push(String(edge.to));
    next.set(String(edge.from), list);
  });

  const actionIndex = new Map((actions || []).map((action) => [action.id, action]));
  const steps: SimulationStep[] = [];
  const plannedActions: string[] = [];
  const seen = new Set<string>();
  let current: string | undefined = validation.entryNodeId;

  while (current) {
    if (seen.has(current)) {
      return { status: 'blocked', steps, plannedActions, error: `Replay loop at node ${current}.` };
    }
    seen.add(current);
    const node = nodeIndex.get(current);
    if (!node) break;
    const label = node.label || node.id;

    if (node.type === 'event') {
      steps.push({ nodeId: node.id, type: node.type, label, outcome: 'entered', detail: 'Event received.' });
    } else if (node.type === 'condition') {
      const match = conditionMatches(node, input.event || {});
      steps.push({
        nodeId: node.id,
        type: node.type,
        label,
        outcome: match.passed ? 'passed' : 'failed',
        detail: match.detail,
      });
      if (!match.passed) return { status: 'stopped', steps, plannedActions };
    } else {
      const action = actionIndex.get(String(node.actionId || ''));
      if (!action || !action.allowedInWorkflow) {
        steps.push({
          nodeId: node.id,
          type: node.type,
          label,
          outcome: 'blocked',
          detail: action ? action.blockedReason || 'Action is not allowlisted.' : 'Unknown action.',
        });
        return { status: 'blocked', steps, plannedActions, error: 'A workflow node uses a blocked action.' };
      }
      const runKey = buildWorkflowRunKey({
        branchId: input.workflow.branchId,
        workflowId: input.workflow.workflowId,
        workflowVersion: input.workflow.workflowVersion,
        eventId: input.workflow.eventId,
        nodeId: node.id,
      });
      plannedActions.push(action.id);
      steps.push({
        nodeId: node.id,
        type: node.type,
        label,
        outcome: 'planned',
        detail: `Would run: ${action.label}`,
        actionId: action.id,
        runKey,
      });
    }

    current = (next.get(current) || [])[0];
  }

  return { status: 'completed', steps, plannedActions };
}
