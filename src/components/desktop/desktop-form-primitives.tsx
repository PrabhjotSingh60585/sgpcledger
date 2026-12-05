'use client';

import * as React from 'react';
import { AlertCircle, CheckCircle2, HelpCircle, Lock, ShieldCheck } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { cn } from '@/lib/utils';

export function DesktopForm({
  onSubmit,
  children,
  className,
}: {
  onSubmit?: React.FormEventHandler<HTMLFormElement>;
  children: React.ReactNode;
  className?: string;
}) {
  return (
    <form onSubmit={onSubmit} className={cn('sgpc-v6-form space-y-3 text-xs', className)}>
      {children}
    </form>
  );
}

export function FieldGroup({
  label,
  id,
  required,
  hint,
  error,
  children,
}: {
  label: string;
  id?: string;
  required?: boolean;
  hint?: string;
  error?: string;
  children: React.ReactNode;
}) {
  const generatedId = React.useId();
  const singleChild = React.Children.count(children) === 1 && React.isValidElement(children) ? children : null;
  const singleControl = singleChild && singleChild.type !== React.Fragment ? singleChild : null;
  const existingControlId = singleControl
    ? (singleControl.props as { id?: string }).id
    : undefined;
  const controlId = id || existingControlId || `desktop-field-${generatedId}`;
  const labelId = `${controlId}-label`;
  const hintId = hint ? `${controlId}-hint` : undefined;
  const errorId = error ? `${controlId}-error` : undefined;
  const describedBy = [hintId, errorId].filter(Boolean).join(' ') || undefined;
  const control = singleControl
    ? React.cloneElement(singleControl as React.ReactElement<Record<string, unknown>>, {
        id: controlId,
        'aria-labelledby': (singleControl.props as { 'aria-labelledby'?: string })['aria-labelledby'] || labelId,
        'aria-describedby': [(singleControl.props as { 'aria-describedby'?: string })['aria-describedby'], describedBy]
          .filter(Boolean)
          .join(' ') || undefined,
        'aria-invalid': error ? true : (singleControl.props as { 'aria-invalid'?: boolean })['aria-invalid'],
        'aria-required': required ? true : (singleControl.props as { 'aria-required'?: boolean })['aria-required'],
      })
    : children;

  return (
    <div className="sgpc-v6-field grid grid-cols-1 sm:grid-cols-12 items-start gap-2 py-1 border-b border-slate-100 last:border-b-0">
      <div className="sm:col-span-4 pt-1">
        <label id={labelId} htmlFor={controlId} className="font-semibold text-slate-800 flex items-center gap-1">
          <span>{label}</span>
          {required && <span className="text-rose-600" aria-hidden="true">*</span>}
        </label>
        {hint && <p id={hintId} className="text-[11px] text-slate-500 leading-tight mt-0.5">{hint}</p>}
      </div>
      <div className="sm:col-span-8 space-y-1">
        {control}
        {error && (
          <p id={errorId} className="text-[11px] text-rose-700 flex items-center gap-1 font-medium" role="alert">
            <AlertCircle className="h-3 w-3 shrink-0" /> {error}
          </p>
        )}
      </div>
    </div>
  );
}

export function ValidationSummary({ errors }: { errors: string[] }) {
  if (!errors.length) return null;
  return (
    <div
      role="alert"
      className="rounded-[3px] border border-rose-300 bg-rose-50 px-3 py-2 text-xs text-rose-900 space-y-1"
    >
      <div className="font-bold flex items-center gap-1.5">
        <AlertCircle className="h-3.5 w-3.5 text-rose-700" />
        Please resolve {errors.length} validation issue(s) before continuing:
      </div>
      <ul className="list-disc pl-5 space-y-0.5">
        {errors.map((err, idx) => (
          <li key={idx}>{err}</li>
        ))}
      </ul>
    </div>
  );
}

/**
 * Standard Desktop 5.1 Transaction Action Footer (Foundation 09 & Visual 01):
 * Explicitly separates Validate, Save Draft, Submit / Post, and Cancel actions.
 */
export function TransactionFooter({
  onHelp,
  onValidate,
  onSaveDraft,
  onSubmit,
  onCancel,
  submitLabel = 'Submit',
  busy = false,
  canSubmit = true,
  isPosted = false,
}: {
  onHelp?: () => void;
  onValidate?: () => void;
  onSaveDraft?: () => void;
  onSubmit?: () => void;
  onCancel?: () => void;
  submitLabel?: string;
  busy?: boolean;
  canSubmit?: boolean;
  isPosted?: boolean;
}) {
  return (
    <div className="sgpc-v6-transaction-footer flex flex-wrap items-center justify-between gap-2 w-full">
      <div>
        {onHelp && (
          <Button type="button" size="sm" variant="ghost" onClick={onHelp} className="h-7 text-[11px]">
            <HelpCircle className="h-3.5 w-3.5 mr-1" /> F1 Help
          </Button>
        )}
      </div>
      <div className="flex items-center gap-1.5">
        {onValidate && (
          <Button type="button" size="sm" variant="outline" onClick={onValidate} disabled={busy} className="h-7 text-[11px]">
            <CheckCircle2 className="h-3.5 w-3.5 mr-1 text-sky-700" /> Validate
          </Button>
        )}
        {onSaveDraft && !isPosted && (
          <Button
            type="button"
            size="sm"
            variant="secondary"
            onClick={onSaveDraft}
            disabled={busy}
            className="h-7 text-[11px]"
          >
            Save Draft
          </Button>
        )}
        {onSubmit && !isPosted && (
          <Button
            type="button"
            size="sm"
            onClick={onSubmit}
            disabled={busy || !canSubmit}
            className="h-7 text-[11px] bg-[#0A1D37] hover:bg-[#13325C] text-white"
          >
            <ShieldCheck className="h-3.5 w-3.5 mr-1 text-[#D4A843]" /> {submitLabel}
          </Button>
        )}
        {isPosted && (
          <span className="inline-flex items-center gap-1 px-2 py-1 text-[11px] font-semibold bg-emerald-50 border border-emerald-300 text-emerald-800 rounded-[2px]">
            <Lock className="h-3 w-3" /> Read-only Posted Record
          </span>
        )}
        {onCancel && (
          <Button type="button" size="sm" variant="outline" onClick={onCancel} disabled={busy} className="h-7 text-[11px]">
            Cancel
          </Button>
        )}
      </div>
    </div>
  );
}

/**
 * Right-hand Record Inspector Rail matching VisualWireframes & Visual 06.
 */
export function RecordInspector({
  title = 'RECORD INSPECTOR',
  subtitle,
  items,
  footer,
}: {
  title?: string;
  subtitle?: string;
  items: Array<{ label: string; value: React.ReactNode }>;
  footer?: React.ReactNode;
}) {
  return (
    <aside className="sgpc-desktop-panel border border-slate-200 bg-slate-50/70 p-3 flex flex-col gap-2 text-xs">
      <div className="border-b border-slate-200 pb-1.5">
        <div className="text-[11px] font-black tracking-wide uppercase text-[#0A1D37]">{title}</div>
        {subtitle && <div className="text-[11px] text-slate-500 mt-0.5">{subtitle}</div>}
      </div>
      <dl className="space-y-1.5">
        {items.map((item, idx) => (
          <div key={idx} className="bg-white border border-slate-200 rounded-[2px] px-2.5 py-1.5">
            <dt className="text-[10px] font-semibold uppercase tracking-wide text-slate-500">{item.label}</dt>
            <dd className="text-xs font-medium text-slate-900 mt-0.5 break-words">{item.value}</dd>
          </div>
        ))}
      </dl>
      {footer && <div className="pt-1 border-t border-slate-200 mt-auto">{footer}</div>}
    </aside>
  );
}

/**
 * Side-by-side Split Evidence & Approval Layout (Visual 06).
 */
export function SplitEvidenceLayout({
  leftTitle = 'REQUEST DETAILS',
  rightTitle = 'SUPPORTING EVIDENCE',
  left,
  right,
}: {
  leftTitle?: string;
  rightTitle?: string;
  left: React.ReactNode;
  right: React.ReactNode;
}) {
  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-3">
      <section className="lg:col-span-6 sgpc-desktop-panel border border-slate-200 bg-white p-3 space-y-2">
        <div className="text-[11px] font-black uppercase tracking-wide text-[#0E7490] border-b border-slate-200 pb-1">
          {leftTitle}
        </div>
        {left}
      </section>
      <section className="lg:col-span-6 sgpc-desktop-panel border border-slate-200 bg-slate-50 p-3 space-y-2">
        <div className="text-[11px] font-black uppercase tracking-wide text-[#0E7490] border-b border-slate-200 pb-1">
          {rightTitle}
        </div>
        {right}
      </section>
    </div>
  );
}
