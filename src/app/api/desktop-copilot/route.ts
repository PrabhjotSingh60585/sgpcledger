import { NextResponse } from 'next/server';
import OpenAI from 'openai';
import { getRequestPrincipal } from '@/lib/api-auth';

export const dynamic = 'force-dynamic';

function buildDeterministicCopilotReply(query: string, ctx: Record<string, any>) {
  const q = query.toLowerCase();
  const links: Array<{ label: string; route: string }> = [];
  let answer = '';

  if (q.includes('salary') || q.includes('payroll') || q.includes('voucher')) {
    answer =
      `In branch ${ctx.branchId || 'active branch'}, payment vouchers remain blocked until bank disbursement evidence (UTR / bank statement match) and required approvals are verified. ` +
      `Current pending audit items: ${ctx.criticalCount || 0} critical findings and ${ctx.pendingSalaries || 0} salary record(s) awaiting action.`;
    links.push(
      { label: 'Open Salary Desk', route: '/dashboard/salary' },
      { label: 'Open Accounting Connectors', route: '/dashboard/accounting-integration?workspace=tally&tab=connectors-5' }
    );
  } else if (q.includes('reconcil') || q.includes('tally') || q.includes('bank') || q.includes('brs')) {
    answer =
      `Three-way reconciliation matches Tally vouchers, ERP expenses/salaries, and imported bank transactions. ` +
      `Bank reconciliation completeness is currently ${ctx.bankPct ?? 100}% and account mapping completeness is ${ctx.mappingPct ?? 100}%.`;
    links.push(
      { label: 'Open 3-Way Recon', route: '/dashboard/accounting-integration?workspace=tally&tab=three-way-recon' },
      { label: 'Open Account Mapping', route: '/dashboard/accounting-integration?workspace=tally&tab=account-mapping' }
    );
  } else if (q.includes('exam') || q.includes('paper') || q.includes('question')) {
    answer =
      `Examination Centre 5.0 uses a mandatory workflow: Textbook OCR → Extract/Verify Questions → Live 3-Panel A4 Paper Studio → AI Textbook Correction & Blueprint Validation → Moderator Verification → Principal Approval → Confidential PDF Print.`;
    links.push(
      { label: 'Open Paper Studio 5.0', route: '/dashboard/examinations?tab=paper_studio' },
      { label: 'Open Exam Operations', route: '/dashboard/examinations?tab=operations' }
    );
  } else if (q.includes('backup') || q.includes('offline') || q.includes('sync')) {
    answer =
      `Desktop 5.0 stores authorized offline snapshots in the encrypted IndexedDB vault (72h session policy) and supports local encrypted checkpoints via the Backup & Disaster Recovery panel. Official financial postings always require online server verification.`;
    links.push({ label: 'Open Backup & Vault', route: '/dashboard/desktop-os?tab=backup' });
  } else if (q.includes('report') || q.includes('tally') || q.includes('trial balance')) {
    answer =
      `Report Centre 5.0 links every financial and operational report to a permanent Report ID and Firestore template, with direct PDF, Excel, Print, and Preview actions while preserving Advance Summary and Salary Desk formats.`;
    links.push({ label: 'Open Report Centre 5.0', route: '/dashboard/reports' });
  } else {
    answer =
      `SGPC Copilot inspected your authorized workspace (${ctx.branchId || 'main branch'}): ` +
      `${ctx.criticalCount || 0} critical audit flags, ${ctx.reviewCount || 0} review flags, evidence completeness ${ctx.evidencePct ?? 100}%, and ${ctx.totalTasks || 0} pending institutional tasks. Ask about salary vouchers, 3-way reconciliation, examination papers, reports, or backups.`;
    links.push(
      { label: 'Approvals Inbox', route: '/dashboard/approvals' },
      { label: 'Audit Centre 5.0', route: '/dashboard/accounting-integration?workspace=tally&tab=audit-centre-5' }
    );
  }

  return { answer, links, advisoryOnly: true, provider: 'deterministic-copilot' };
}

export async function POST(request: Request) {
  const principal = await getRequestPrincipal(request);
  if (!principal) {
    return NextResponse.json({ error: 'Authentication required.' }, { status: 401 });
  }

  let body: any;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: 'Invalid JSON payload.' }, { status: 400 });
  }

  const query = String(body.query || '').trim();
  const context = typeof body.context === 'object' && body.context ? body.context : {};
  if (!query) {
    return NextResponse.json({ error: 'Enter a question for SGPC Copilot.' }, { status: 400 });
  }

  const fallback = buildDeterministicCopilotReply(query, {
    ...context,
    branchId: principal.branchId || context.branchId,
  });

  const apiKey = process.env.OPENAI_API_KEY;
  if (apiKey) {
    try {
      const openai = new OpenAI({ apiKey });
      const completion = await openai.chat.completions.create({
        model: 'gpt-4o-mini',
        messages: [
          {
            role: 'system',
            content:
              'You are SGPC Copilot for SGPC Ledger Desktop 5.0. Give concise, accurate guidance referencing only provided context and ERP workflows. Never claim to approve salaries, sanction advances, alter marks, or post journals yourself.',
          },
          {
            role: 'user',
            content: `Role: ${principal.role}, Branch: ${principal.branchId || context.branchId}\nLive metrics: ${JSON.stringify(context)}\nQuestion: ${query}`,
          },
        ],
        temperature: 0.2,
      });
      const text = completion.choices[0]?.message?.content?.trim();
      if (text) {
        return NextResponse.json({
          success: true,
          answer: text,
          links: fallback.links,
          advisoryOnly: true,
          provider: 'openai',
        });
      }
    } catch {
      // Fall back gracefully
    }
  }

  return NextResponse.json({ success: true, ...fallback });
}
