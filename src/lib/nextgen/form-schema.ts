/**
 * SGPC Ledger — No-code form and register schema
 *
 * A published form or register is a small, declarative schema: a title, an
 * audience, and an ordered list of fields. Records are stored separately and
 * are validated against the schema that was published at the time.
 *
 * The builder may reference existing master records through a submit action,
 * but only actions from the automation allowlist are accepted. Money movement
 * and human approvals stay blocked.
 *
 * Framework-free so node:test can exercise it directly.
 */

import type { AutomationAction } from './action-registry';

export type FormFieldType = 'text' | 'textarea' | 'number' | 'date' | 'select' | 'checkbox';

export const FORM_FIELD_TYPES: { id: FormFieldType; label: string }[] = [
  { id: 'text', label: 'Short text' },
  { id: 'textarea', label: 'Long text' },
  { id: 'number', label: 'Number' },
  { id: 'date', label: 'Date' },
  { id: 'select', label: 'Single choice' },
  { id: 'checkbox', label: 'Yes / no' },
];

export type FormAudience = 'admin' | 'executive' | 'head_office' | 'branch' | 'staff';

export const FORM_AUDIENCES: { id: FormAudience; label: string }[] = [
  { id: 'admin', label: 'Admin / Auditor' },
  { id: 'executive', label: 'Executive' },
  { id: 'head_office', label: 'Head Office' },
  { id: 'branch', label: 'Branch login' },
  { id: 'staff', label: 'Staff' },
];

export type FormKind = 'form' | 'register';

export interface FormFieldDefinition {
  id: string;
  label: string;
  type: FormFieldType;
  required: boolean;
  /** Required for `select`: the choices a record may use. */
  options?: string[];
  helpText?: string;
}

export interface FormDefinition {
  id?: string;
  branchId?: string;
  title: string;
  description?: string;
  kind: FormKind;
  audience: FormAudience[];
  fields: FormFieldDefinition[];
  /** Optional allowlisted action that a submitted record may open. */
  submitActionId?: string | null;
  version?: number;
}

export interface FormValidationResult {
  valid: boolean;
  errors: string[];
  warnings: string[];
}

/** A string that is safe as a field id and stable in stored records. */
export const FORM_FIELD_ID_PATTERN = /^[a-z][a-z0-9_]{0,39}$/;

function isRecord(value: unknown): value is Record<string, unknown> {
  return Boolean(value) && typeof value === 'object' && !Array.isArray(value);
}

function normaliseText(value: unknown): string {
  return String(value ?? '').trim();
}

/**
 * Validate a form definition before it is saved or published.
 *
 * `actions` is the automation allowlist. `flags` is optional: when supplied,
 * the `nc` capability must be on. Pass `undefined` to validate the shape only.
 */
export function validateFormDefinition(
  definition: FormDefinition,
  actions: AutomationAction[],
  flags?: Record<string, boolean> | null
): FormValidationResult {
  const errors: string[] = [];
  const warnings: string[] = [];
  const form = isRecord(definition) ? (definition as unknown as FormDefinition) : ({} as FormDefinition);

  if (flags !== undefined && flags?.nc !== true) {
    errors.push('The No-Code App Builder capability (nc) is off. An administrator must enable it first.');
  }

  if (!normaliseText(form.title)) errors.push('A form needs a title.');
  if (normaliseText(form.title).length > 120) errors.push('The title must be 120 characters or fewer.');
  if (form.kind !== 'form' && form.kind !== 'register') {
    errors.push('A form must be either a form or a register.');
  }

  const audience = Array.isArray(form.audience) ? form.audience : [];
  if (audience.length === 0) errors.push('Choose at least one audience.');
  const knownAudiences = new Set(FORM_AUDIENCES.map((item) => item.id));
  for (const role of audience) {
    if (!knownAudiences.has(role)) errors.push(`Unknown audience: ${String(role)}.`);
  }

  const fields = Array.isArray(form.fields) ? form.fields : [];
  if (fields.length === 0) errors.push('A form needs at least one field.');
  if (fields.length > 60) errors.push('A form can have at most 60 fields.');

  const seen = new Set<string>();
  for (const field of fields) {
    const id = normaliseText(field?.id);
    const label = normaliseText(field?.label);
    const type = field?.type;
    if (!id) {
      errors.push('Every field needs an id.');
      continue;
    }
    if (!FORM_FIELD_ID_PATTERN.test(id)) {
      errors.push(`Field id "${id}" must start with a letter and use only a-z, 0-9 and _.`);
    }
    if (seen.has(id)) {
      errors.push(`Duplicate field id: ${id}.`);
      continue;
    }
    seen.add(id);

    if (!label) errors.push(`Field "${id}" needs a label.`);
    if (!FORM_FIELD_TYPES.some((item) => item.id === type)) {
      errors.push(`Field "${label || id}" has an unknown type: ${String(type)}.`);
    }
    if (type === 'select') {
      const options = (Array.isArray(field?.options) ? field.options : [])
        .map((option) => normaliseText(option))
        .filter(Boolean);
      if (options.length < 2) errors.push(`Choice field "${label || id}" needs at least two options.`);
      if (new Set(options).size !== options.length) errors.push(`Choice field "${label || id}" has duplicate options.`);
    }
  }

  const submitActionId = normaliseText(form.submitActionId);
  if (submitActionId) {
    const action = (actions || []).find((item) => item.id === submitActionId);
    if (!action) {
      errors.push(`Unknown submit action: ${submitActionId}.`);
    } else if (!action.allowedInWorkflow) {
      errors.push(`Submit action "${action.label}" is blocked: ${action.blockedReason || 'not allowlisted.'}`);
    }
  }

  if (form.kind === 'register' && fields.length > 0) {
    const hasDate = fields.some((field) => field?.type === 'date');
    if (!hasDate) warnings.push('A register usually records a date. No date field is present.');
  }

  return { valid: errors.length === 0, errors, warnings };
}

export interface FormRecordValidationResult {
  valid: boolean;
  errors: string[];
  /** Values trimmed and narrowed to the schema; unknown keys are dropped. */
  values: Record<string, string | number | boolean>;
}

/**
 * Validate a record against a published form definition.
 *
 * Missing required values fail. Unknown keys fail, so a record never stores
 * data the schema does not declare. Numbers stay numbers.
 */
export function validateFormRecord(
  definition: FormDefinition,
  rawValues: Record<string, unknown> | null | undefined
): FormRecordValidationResult {
  const errors: string[] = [];
  const values: Record<string, string | number | boolean> = {};
  const fields = Array.isArray(definition?.fields) ? definition.fields : [];
  const source = isRecord(rawValues) ? rawValues : {};
  const known = new Set(fields.map((field) => normaliseText(field.id)));

  for (const key of Object.keys(source)) {
    if (!known.has(key)) errors.push(`Unknown field in record: ${key}.`);
  }

  for (const field of fields) {
    const id = normaliseText(field.id);
    const label = normaliseText(field.label) || id;
    const raw = source[id];

    if (raw === undefined || raw === null || (typeof raw === 'string' && raw.trim() === '')) {
      if (field.required) errors.push(`${label} is required.`);
      continue;
    }

    switch (field.type) {
      case 'number': {
        const numeric = typeof raw === 'number' ? raw : Number(String(raw).trim());
        if (!Number.isFinite(numeric)) {
          errors.push(`${label} must be a number.`);
          break;
        }
        values[id] = numeric;
        break;
      }
      case 'date': {
        const text = normaliseText(raw);
        if (!/^\d{4}-\d{2}-\d{2}$/.test(text) || Number.isNaN(new Date(`${text}T00:00:00Z`).getTime())) {
          errors.push(`${label} must be a date in YYYY-MM-DD form.`);
          break;
        }
        values[id] = text;
        break;
      }
      case 'checkbox': {
        if (typeof raw !== 'boolean') {
          errors.push(`${label} must be yes or no.`);
          break;
        }
        if (field.required && raw !== true) {
          errors.push(`${label} must be confirmed.`);
          break;
        }
        values[id] = raw;
        break;
      }
      case 'select': {
        const text = normaliseText(raw);
        const options = (Array.isArray(field.options) ? field.options : []).map((option) => normaliseText(option));
        if (!options.includes(text)) {
          errors.push(`${label} must be one of: ${options.join(', ')}.`);
          break;
        }
        values[id] = text;
        break;
      }
      case 'text':
      case 'textarea':
      default: {
        const text = normaliseText(raw);
        const limit = field.type === 'textarea' ? 5000 : 300;
        if (text.length > limit) {
          errors.push(`${label} must be ${limit} characters or fewer.`);
          break;
        }
        values[id] = text;
      }
    }
  }

  return { valid: errors.length === 0, errors, values };
}
