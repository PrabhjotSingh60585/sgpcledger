'use client';

import * as React from 'react';
import {
  BarChart3,
  BookOpen,
  Building2,
  Bus,
  Calculator,
  CalendarCheck,
  Coins,
  FileCheck2,
  Layers,
  Package,
  Receipt,
  ShieldCheck,
  Users,
  Wallet,
} from 'lucide-react';
import './antigravity-ecosystem.css';

interface EcoNode {
  id: string;
  label: string;
  detail: string;
  x: number;
  y: number;
}

const ECO_NODES: EcoNode[] = [
  { id: 'accounting', label: 'Accounting & Ledgers', detail: 'Structured double-entry vouchers, Day Book, Cash Book & General Ledger.', x: 18, y: 18 },
  { id: 'fees', label: 'Fee Management', detail: 'Student fee demand, verified collection pathways & receipt lineage.', x: 50, y: 10 },
  { id: 'budget', label: 'Budget Control', detail: 'Institutional budget preparation, norms & revision tracking.', x: 82, y: 18 },
  { id: 'salary', label: 'Salary Management', detail: 'Payroll workflows, attendance review & authorised approvals.', x: 10, y: 50 },
  { id: 'grants', label: 'Grants', detail: 'Grant sanctions, utilisation monitoring & compliance documentation.', x: 90, y: 50 },
  { id: 'bills', label: 'Purchase & Bills', detail: 'Quotations, purchase orders, OCR verification & payment evidence.', x: 18, y: 82 },
  { id: 'inventory', label: 'Inventory', detail: 'Stock receipts, issues, assets & institutional store registers.', x: 38, y: 90 },
  { id: 'transport', label: 'Transport', detail: 'Fleet records, route management, drivers & maintenance logs.', x: 62, y: 90 },
  { id: 'attendance', label: 'Attendance', detail: 'Biometric-ready attendance & leave tracking records.', x: 82, y: 82 },
  { id: 'reports', label: 'Reports', detail: 'Consolidated financial, academic & institutional governance reporting.', x: 50, y: 74 },
];

const GOVERNANCE_STEPS = [
  { step: '01', title: 'Institutional Identity', desc: 'Unified platform framing governance, transparency & accountability.' },
  { step: '02', title: 'Branch Network', desc: 'Individual schools and institutions maintain source operational records.' },
  { step: '03', title: 'Head Office & Principal', desc: 'First-stage operational reviews and structured administrative oversight.' },
  { step: '04', title: 'Auditor Verification', desc: 'Reconciliation checks, voucher verification & exception tracking.' },
  { step: '05', title: 'Central Governance', desc: 'Policy-aligned final review & complete audit trail visibility.' },
];

const WORKFLOW_SHOWCASE = [
  { icon: BookOpen, title: 'Accounting', points: ['Balanced ledger structures', 'Voucher workflow lineage', 'Bank & Tally reconciliation'] },
  { icon: Receipt, title: 'Fee Management', points: ['Class-wise fee structures', 'Verified payment pathways', 'Concession & receipt records'] },
  { icon: Coins, title: 'Budget & Grants', points: ['Budget allocation norms', 'Revision request workflow', 'Grant utilisation tracking'] },
  { icon: Wallet, title: 'Salary & Advances', points: ['Attendance-linked payroll', 'Multi-stage approval chain', 'Advance & recovery ledger'] },
  { icon: Package, title: 'Inventory & Purchase', points: ['Purchase order tracking', 'Bill verification workflow', 'Asset & stock movement'] },
];

/**
 * SGPC Ledger — Anti-Gravity 3D Financial Ecosystem & Governance Story
 * Exclusively for SGPC Ledger. Additive section with ZERO fake figures,
 * ZERO scroll-trapping, and full prefers-reduced-motion compliance.
 */
export function AntiGravityEcosystem() {
  const [activeId, setActiveId] = React.useState(ECO_NODES[0].id);
  const [govStep, setGovStep] = React.useState(0);
  const activeNode = ECO_NODES.find((n) => n.id === activeId) || ECO_NODES[0];

  return (
    <section
      id="antigravity-ecosystem"
      className="sgpc-ag-section py-20"
      aria-label="SGPC Ledger Anti-Gravity Financial Ecosystem"
    >
      <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8 space-y-16">
        {/* Phase 2: Anti-Gravity Orbital Financial Ecosystem */}
        <div className="space-y-6 text-center">
          <div className="inline-flex items-center gap-2 rounded-full border border-[#d4a843]/40 bg-[#d4a843]/10 px-4 py-1 font-mono text-[11px] uppercase tracking-widest text-[#f5d98b]">
            <Layers className="h-3.5 w-3.5" />
            Anti-Gravity Financial Ecosystem
          </div>
          <h2 className="text-3xl sm:text-4xl lg:text-5xl font-black tracking-tight">
            Ten Core Systems.{' '}
            <span className="font-serif italic font-normal text-[#f5d98b]">One Golden Architecture.</span>
          </h2>
          <p className="mx-auto max-w-2xl text-sm text-[#9ab0bf]">
            Select any module floating in the orbital architecture to inspect how SGPC Ledger connects operations, finance, and governance without duplicating records.
          </p>

          <div className="sgpc-ag-orbit-wrap">
            <svg
              className="sgpc-ag-lines pointer-events-none absolute inset-0 h-full w-full"
              viewBox="0 0 100 100"
              preserveAspectRatio="none"
              aria-hidden="true"
            >
              {ECO_NODES.map((n) => (
                <path
                  key={n.id}
                  d={`M 50 50 Q ${(50 + n.x) / 2} ${(50 + n.y) / 2 - 4} ${n.x} ${n.y}`}
                  fill="none"
                  stroke={n.id === activeId ? 'rgba(245,217,139,0.9)' : 'rgba(212,168,67,0.28)'}
                  strokeWidth={n.id === activeId ? '0.6' : '0.32'}
                />
              ))}
            </svg>

            <div className="sgpc-ag-core">
              <ShieldCheck className="h-7 w-7 text-[#f5d98b]" />
              <span className="text-xs font-black tracking-tight text-white">SGPC Ledger</span>
              <span className="font-mono text-[9px] uppercase tracking-widest text-[#f5d98b]">
                Central Engine
              </span>
            </div>

            {ECO_NODES.map((node, i) => (
              <button
                key={node.id}
                type="button"
                onClick={() => setActiveId(node.id)}
                className={`sgpc-ag-node ${node.id === activeId ? 'is-active' : ''}`}
                style={{ left: `${node.x}%`, top: `${node.y}%`, '--d': i } as React.CSSProperties}
              >
                {node.label}
              </button>
            ))}
          </div>

          <div className="mx-auto max-w-xl rounded-2xl border border-[#d4a843]/35 bg-[#0b2842]/75 px-5 py-4 backdrop-blur-md">
            <div className="font-mono text-[10px] uppercase tracking-widest text-[#f5d98b]">
              Selected System
            </div>
            <div className="mt-1 text-base font-bold text-white">{activeNode.label}</div>
            <p className="mt-1 text-xs text-[#b8c8d1]">{activeNode.detail}</p>
          </div>
        </div>

        {/* Phase 3: Institutional Governance Story */}
        <div className="space-y-6">
          <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3">
            <div>
              <div className="inline-flex items-center gap-2 font-mono text-[11px] uppercase tracking-widest text-[#f5d98b]">
                <Building2 className="h-3.5 w-3.5" />
                Institutional Governance Story
              </div>
              <h3 className="mt-2 text-2xl sm:text-3xl font-black tracking-tight">
                From Branch Entry to{' '}
                <span className="font-serif italic font-normal text-[#f5d98b]">Verified Oversight</span>
              </h3>
            </div>
            <span className="font-mono text-[11px] text-[#9ab0bf]">
              Interactive sequence · Zero scroll locking
            </span>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3">
            {GOVERNANCE_STEPS.map((g, idx) => (
              <button
                key={g.step}
                type="button"
                onClick={() => setGovStep(idx)}
                className={`sgpc-ag-wf-card text-left rounded-2xl border p-4 backdrop-blur-md ${
                  govStep === idx
                    ? 'border-[#d4a843] bg-[#d4a843]/15'
                    : 'border-white/10 bg-[#0b2842]/60'
                }`}
              >
                <div className="font-mono text-xs font-bold text-[#f5d98b]">{g.step}</div>
                <div className="mt-2 text-sm font-bold text-white">{g.title}</div>
                <p className="mt-1 text-xs text-[#b8c8d1] leading-relaxed">{g.desc}</p>
              </button>
            ))}
          </div>
        </div>

        {/* Phase 4: Financial Control Workflow Showcase (Zero Fake Figures) */}
        <div className="space-y-6">
          <div className="inline-flex items-center gap-2 font-mono text-[11px] uppercase tracking-widest text-[#f5d98b]">
            <Calculator className="h-3.5 w-3.5" />
            Financial Control Workflows
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-4">
            {WORKFLOW_SHOWCASE.map((wf) => {
              const Icon = wf.icon;
              return (
                <div
                  key={wf.title}
                  className="sgpc-ag-wf-card rounded-2xl border border-white/10 bg-[#0b2842]/65 p-5 backdrop-blur-md space-y-3"
                >
                  <div className="inline-flex h-10 w-10 items-center justify-center rounded-xl border border-[#d4a843]/40 bg-[#d4a843]/10 text-[#f5d98b]">
                    <Icon className="h-5 w-5" />
                  </div>
                  <h4 className="text-sm font-bold text-white">{wf.title}</h4>
                  <ul className="space-y-1.5 text-xs text-[#b8c8d1]">
                    {wf.points.map((pt) => (
                      <li key={pt} className="flex items-start gap-1.5">
                        <span className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full bg-[#27c489]" />
                        <span>{pt}</span>
                      </li>
                    ))}
                  </ul>
                </div>
              );
            })}
          </div>
          <div className="flex flex-wrap items-center justify-center gap-3 pt-1 text-[11px] text-[#9ab0bf]">
            <span className="inline-flex items-center gap-1"><FileCheck2 className="h-3.5 w-3.5 text-[#f5d98b]" /> Abstract workflow architecture only</span>
            <span>·</span>
            <span className="inline-flex items-center gap-1"><Users className="h-3.5 w-3.5 text-[#f5d98b]" /> Role-scoped access</span>
            <span>·</span>
            <span className="inline-flex items-center gap-1"><Bus className="h-3.5 w-3.5 text-[#f5d98b]" /> <CalendarCheck className="h-3.5 w-3.5 text-[#f5d98b]" /> <BarChart3 className="h-3.5 w-3.5 text-[#f5d98b]" /> Zero fabricated figures</span>
          </div>
        </div>
      </div>
    </section>
  );
}
