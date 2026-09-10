'use client';

import * as React from 'react';
import { validatePasswordPolicy, MIN_PASSWORD_LENGTH } from '@/lib/password-policy';
import { Check, X, ShieldCheck, ShieldAlert } from 'lucide-react';
import { cn } from '@/lib/utils';
import { Progress } from '@/components/ui/progress';

interface PasswordPolicyChecklistProps {
  password: string;
  className?: string;
  showStrengthBar?: boolean;
}

export function PasswordPolicyChecklist({
  password = '',
  className,
  showStrengthBar = true,
}: PasswordPolicyChecklistProps) {
  const result = React.useMemo(() => validatePasswordPolicy(password), [password]);

  const items = [
    {
      id: 'length',
      label: `Minimum ${MIN_PASSWORD_LENGTH} characters`,
      met: result.criteria.hasMinLength,
    },
    {
      id: 'upper',
      label: 'At least one uppercase letter (A-Z)',
      met: result.criteria.hasUppercase,
    },
    {
      id: 'lower',
      label: 'At least one lowercase letter (a-z)',
      met: result.criteria.hasLowercase,
    },
    {
      id: 'number',
      label: 'At least one number (0-9)',
      met: result.criteria.hasNumber,
    },
    {
      id: 'symbol',
      label: 'At least one special symbol (!@#$%^&*)',
      met: result.criteria.hasSymbol,
    },
  ];

  return (
    <div className={cn('space-y-3 p-3.5 rounded-2xl bg-slate-50 dark:bg-slate-800/40 border border-slate-200 dark:border-slate-800', className)}>
      {showStrengthBar && (
        <div className="space-y-1.5">
          <div className="flex items-center justify-between text-[10px] font-black uppercase tracking-wider">
            <span className="flex items-center gap-1.5 text-muted-foreground">
              {result.isValid ? (
                <ShieldCheck className="h-3.5 w-3.5 text-emerald-500" />
              ) : (
                <ShieldAlert className="h-3.5 w-3.5 text-amber-500" />
              )}
              Security Strength
            </span>
            <span className={cn('font-bold', result.isValid ? 'text-emerald-500' : 'text-muted-foreground')}>
              {result.strengthLabel} ({result.score}%)
            </span>
          </div>
          <div className="w-full bg-slate-200 dark:bg-slate-700 h-1.5 rounded-full overflow-hidden">
            <div
              className={cn('h-full transition-all duration-300 rounded-full', result.strengthColor)}
              style={{ width: `${Math.max(5, result.score)}%` }}
            />
          </div>
        </div>
      )}

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5 pt-1">
        {items.map((item) => (
          <div
            key={item.id}
            className={cn(
              'flex items-center gap-2 text-[10px] font-bold transition-colors',
              item.met ? 'text-emerald-600 dark:text-emerald-400' : 'text-muted-foreground/70'
            )}
          >
            <div
              className={cn(
                'h-3.5 w-3.5 rounded-full flex items-center justify-center text-[9px] shrink-0 transition-colors',
                item.met
                  ? 'bg-emerald-500/20 text-emerald-600 dark:text-emerald-400 border border-emerald-500/30'
                  : 'bg-slate-200 dark:bg-slate-700 text-slate-400'
              )}
            >
              {item.met ? <Check className="h-2.5 w-2.5 stroke-[3]" /> : <X className="h-2 w-2" />}
            </div>
            <span className="truncate">{item.label}</span>
          </div>
        ))}
      </div>
    </div>
  );
}
