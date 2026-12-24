import * as React from 'react';
import { cn } from '@/lib/utils';

interface SgpcAssistantIconProps {
  className?: string;
}

/** Custom emblem icon for the unified SGPC Ledger AI & Voice Assistant. */
export function SgpcAssistantIcon({ className }: SgpcAssistantIconProps) {
  return (
    <svg
      viewBox="0 0 32 32"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      aria-hidden="true"
      className={cn('h-6 w-6', className)}
    >
      {/* Outer halo ring */}
      <circle cx="16" cy="16" r="13.5" stroke="currentColor" strokeOpacity="0.35" strokeWidth="1.5" />
      {/* 4-point intelligence spark */}
      <path
        d="M16 5.5L18.4 13.6L26.5 16L18.4 18.4L16 26.5L13.6 18.4L5.5 16L13.6 13.6L16 5.5Z"
        fill="currentColor"
      />
      {/* Subtle central voice wave dot */}
      <circle cx="16" cy="16" r="2.2" fill="#0f172a" fillOpacity="0.35" />
      {/* Accent micro-sparkle top right */}
      <path
        d="M24.2 6.5L24.9 8.6L27 9.3L24.9 10L24.2 12.1L23.5 10L21.4 9.3L23.5 8.6L24.2 6.5Z"
        fill="#fde68a"
      />
    </svg>
  );
}
