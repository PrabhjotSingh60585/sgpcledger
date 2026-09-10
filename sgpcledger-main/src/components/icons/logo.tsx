import React from 'react';
import { cn } from '@/lib/utils';
import { Shield } from 'lucide-react';

export function Logo(props: React.ComponentProps<'div'>) {
  const { className, ...rest } = props;

  return (
    <div 
      {...rest}
      className={cn(
        "inline-flex items-center gap-2.5 px-3.5 py-1.5 rounded-xl transition-all duration-300",
        "bg-gradient-to-r from-amber-500/15 via-amber-500/10 to-transparent border border-amber-500/30 shadow-sm",
        className
      )}
    >
      <div className="h-7 w-7 rounded-lg bg-gradient-to-br from-amber-400 to-amber-600 flex items-center justify-center text-slate-950 font-black text-xs shadow-md shrink-0">
        <Shield className="h-4 w-4 fill-slate-950 text-slate-950" />
      </div>
      <div className="flex flex-col text-left">
        <span 
          className="text-xs font-black tracking-tight text-amber-400 uppercase leading-none whitespace-nowrap"
          style={{ 
            textShadow: '0 1px 2px rgba(0,0,0,0.4)',
            fontFamily: 'system-ui, -apple-system, sans-serif'
          }}
        >
          SGPC LEDGER
        </span>
        <span className="text-[9px] font-bold text-slate-300 tracking-wider uppercase leading-tight">
          ERP Platform
        </span>
      </div>
    </div>
  );
}
