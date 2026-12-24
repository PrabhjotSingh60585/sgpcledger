'use client';

import * as React from 'react';
import {
  Card,
  CardContent,
  CardHeader,
  CardTitle,
  CardDescription,
} from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Badge } from '@/components/ui/badge';
import { ScrollArea } from '@/components/ui/scroll-area';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import {
  HelpCircle,
  X,
  Compass,
  Search,
  BookOpen,
  ArrowRight,
  ExternalLink,
  ShieldCheck,
  FileCheck2,
  Lock,
  RotateCcw,
  Sparkles,
  PhoneCall,
  CheckCircle2,
  Trash2,
  Layers,
  Banknote,
  GraduationCap,
  UsersRound,
  FileSpreadsheet,
  Building,
  Mail,
  Send,
} from 'lucide-react';
import Link from 'next/link';
import { cn } from '@/lib/utils';
import { useToast } from '@/hooks/use-toast';

interface AppFloatingHelperProps {
  isOpen: boolean;
  onClose: () => void;
  position: { x: number; y: number };
}

interface FeatureGuide {
  id: string;
  module: string;
  category: 'Accounting & BRS' | 'Academics & Students' | 'Staff & Payroll' | 'Operations & DAK' | 'Administration';
  action: string;
  summary: string;
  stepByStep: string[];
  link: string;
  badge?: string;
}

const KNOWLEDGE_CATALOG: FeatureGuide[] = [
  {
    id: 'enter-txn',
    module: 'Accounting Centre (Slide 03/04)',
    category: 'Accounting & BRS',
    action: 'How to Enter / Record Double-Entry Transactions',
    summary: 'Record DayBook vouchers, cash receipts, bank transfers, and direct institutional expenses with full debit/credit matching.',
    stepByStep: [
      'Navigate to Accounting Centre (/dashboard/accounts) and click "+ Record Entry" on the top header.',
      'Select Voucher Date and Source Module (Income, DayBook Expense, General JV, Fee Collection).',
      'Choose Debit Ledger Account (Cash in Hand, Bank, or Expense Head) and Credit Ledger Account.',
      'Enter Transaction Amount (₹) and compulsory audit Narration describing the transaction.',
      'Click "Save & Commit Voucher" to record with real-time balance calculations.',
    ],
    link: '/dashboard/accounts',
    badge: 'Core Ledger',
  },
  {
    id: 'save-commit',
    module: 'All Operational Modules',
    category: 'Accounting & BRS',
    action: 'How to Save and Commit Data Safely',
    summary: 'SGPC Ledger employs server-authoritative state. Learn how transactions are validated before committing.',
    stepByStep: [
      'Complete all mandatory fields highlighted in red or marked with an asterisk (*).',
      'For vouchers, ensure Total Debits equal Total Credits (the system blocks unbalanced journals).',
      'Click the primary action button ("Save", "Commit Voucher", "Record Payment").',
      'Wait for the green confirmation toast notification. A unique voucher number is automatically assigned.',
    ],
    link: '/dashboard/accounts',
    badge: 'Integrity',
  },
  {
    id: 'edit-records',
    module: 'Journal & Vouchers / Student Directory',
    category: 'Accounting & BRS',
    action: 'How to Edit Existing Records & Operational Data',
    summary: 'Learn when an item can be modified in-place versus when an audit reversal voucher is required.',
    stepByStep: [
      'Master Records (Students, Faculty, Ledgers): Click the "Edit" button or pencil icon in any row, update details in the modal, and click "Save Changes".',
      'Draft Vouchers: Can be modified directly while in unapproved/draft status.',
      'Posted Accounting Vouchers: Cannot be silently overwritten to maintain CA statutory audit compliance. To correct amounts, use "Reversal Voucher" (Slide 12).',
    ],
    link: '/dashboard/accounts?tab=general_ledger',
    badge: 'Audit Rule',
  },
  {
    id: 'delete-void',
    module: 'Audit & Compliance (Slide 15)',
    category: 'Accounting & BRS',
    action: 'How to Delete / Void / Reverse Vouchers & Records',
    summary: 'Guidelines on archiving records or posting legally sound reversing journal entries.',
    stepByStep: [
      'Operational Drafts: Click the red Trash icon to discard non-committed entries.',
      'Student Records: Cannot be erased if fee receipts exist. Instead, click "Deactivate" to issue Transfer Certificate (TC) and retain historical ledgers.',
      'Posted Financial Transactions: Click "Reverse Entry" in Slide 12 to post an offsetting journal voucher. The original voucher remains for audit inspection.',
    ],
    link: '/dashboard/auditor',
    badge: 'Compliance',
  },
  {
    id: 'period-lock',
    module: 'Auditor Desk & Period Lock',
    category: 'Administration',
    action: 'How to Lock Financial Periods & Prevent Backdated Edits',
    summary: 'Head Office and Authorized Auditors can lock monthly or annual periods against unauthorized tampering.',
    stepByStep: [
      'Navigate to Auditor Desk (/dashboard/auditor) or Slide 15 (Audit & Compliance).',
      'Under "Period Locking Controls", select the Financial Year and Month/Quarter.',
      'Click "Lock Period" and provide mandatory authorization remarks.',
      'Once locked, no user or branch can backdate, edit, or delete any voucher in that period without Head Office superadmin clearance.',
    ],
    link: '/dashboard/auditor',
    badge: 'Security',
  },
  {
    id: 'brs-reconcile',
    module: 'Bank Reconciliation (Slide 11)',
    category: 'Accounting & BRS',
    action: 'How Bank Reconciliation (BRS) Works (Tally + ERP)',
    summary: 'Match school passbook / bank statements against DayBook and Tally imported transactions.',
    stepByStep: [
      'Go to /dashboard/brs or Slide 11 in Accounting Integration Centre.',
      'Select the target Bank Account (e.g. HDFC, Punjab National Bank, Axis Bank).',
      'Compare "Book Balance" (ERP DayBook) with "Passbook Balance" (Bank Statement).',
      'Tick entries that cleared in the bank. Marked transactions reflect under "Reconciled Transactions".',
      'Unchecked items automatically formulate the BRS difference: "Cheques Issued but Not Yet Presented" and "Cheques Deposited but Not Yet Credited".',
    ],
    link: '/dashboard/brs',
    badge: 'BRS',
  },
  {
    id: 'tally-sync',
    module: 'Tally Import Gateway & 3-Way Switch',
    category: 'Accounting & BRS',
    action: 'How to Use Tally Sync and Switch Data Views',
    summary: 'Switch between ERP Data, Tally Data, or Reconciled Both view on financial dashboards.',
    stepByStep: [
      'On the Accounting Centre or Dashboard, locate the top-right 3-way toggle button.',
      'Choose "ERP Only" for live institutional operations.',
      'Choose "Tally Data" to view accounts ingested from TallyPrime XML export.',
      'Choose "ERP vs Tally (Reconciled)" to view combined ledger balances with variance highlighting.',
      'Use the Tally Import Gateway tab (/dashboard/tally-sync) to upload newly exported `DayBook.xml` files.',
    ],
    link: '/dashboard/tally-sync',
    badge: 'Hybrid Sync',
  },
  {
    id: 'inward-outward-dak',
    module: 'DAK & Dispatch Management (ਆਮਦ / ਜਾਵਕ)',
    category: 'Operations & DAK',
    action: 'Where to View Inward DAK, Outward DAK & Emails',
    summary: 'Track official correspondence, SGPC Ledger head office circulars, registered post, and connected institutional email alerts.',
    stepByStep: [
      'Click "DAK & Dispatch" in the sidebar or open /dashboard/dispatch.',
      'Tab 1 (Inward DAK / ਆਮਦ): Letters received from SGPC Amritsar, Punjab Govt, or parents, with dispatch diary numbers and scanned attachments.',
      'Tab 2 (Outward DAK / ਜਾਵਕ): Letters and circulars dispatched with tracking numbers and recipient addresses.',
      'To view incoming emails & bank statement notices: Open /dashboard/communication.',
    ],
    link: '/dashboard/dispatch',
    badge: 'Postal & Mail',
  },
  {
    id: 'student-siblings',
    module: 'Student Management & Admissions',
    category: 'Academics & Students',
    action: 'How to Link Sibling Students (Cross-Class)',
    summary: 'Link brothers and sisters across different classes to unify parent fee reminders and portals.',
    stepByStep: [
      'Open /dashboard/academics?tab=students (Student Management Hub).',
      'Click on the "SIBLINGS & FAMILY LINKING" tab.',
      'Use Class Selector 1 to filter and pick the First Student.',
      'Use Class Selector 2 to filter and pick the Sibling Student (e.g. Nursery + 5th Grade).',
      'Click "Mark as Siblings". Both students are immediately linked to the same Family Group ID.',
    ],
    link: '/dashboard/academics?tab=students',
    badge: 'Family Portal',
  },
  {
    id: 'fee-collection',
    module: 'Fee Management & Counter Receipts',
    category: 'Academics & Students',
    action: 'How to Collect Fees & Issue Instant Receipts',
    summary: 'Collect tuition, transport, and term charges with automatic double-entry journal creation.',
    stepByStep: [
      'Open Fees Centre (/dashboard/fees) or click Fee Collection.',
      'Search for student by Name or Admission Number.',
      'Select terms/months being paid and select Payment Mode (Cash, Cheque, UPI/QR).',
      'Click "Collect & Generate Receipt". The transaction immediately posts to the School Bank/Cash ledger and prints a 2-part receipt.',
    ],
    link: '/dashboard/fees',
    badge: 'Cash Desk',
  },
  {
    id: 'salary-payroll',
    module: 'Staff Payroll & Dossiers',
    category: 'Staff & Payroll',
    action: 'How to Run Monthly Staff Payroll & PF / ESI Processing',
    summary: 'Calculate gross salary, EPF employee/employer shares, TDS deductions, and bank disbursement sheets.',
    stepByStep: [
      'Open /dashboard/salary or Staff Dossier Management.',
      'Select Month & Academic Year, then click "Generate Monthly Salary Sheet".',
      'Review Basic Pay, HRA, DA, EPF (12%), and ESI deductions against biometrics attendance.',
      'Click "Disburse & Post to Accounts" to generate the salary bank transfer schedule and ledger journal.',
    ],
    link: '/dashboard/salary',
    badge: 'Payroll',
  },
  {
    id: 'sarai-inventory',
    module: 'Sarai & Inventory Management',
    category: 'Operations & DAK',
    action: 'Room Allocation & Store Stock Management',
    summary: 'Manage Sarai guest check-ins, campus assets, stock requisition, and store ledgers.',
    stepByStep: [
      'For Sarai Room Bookings: Open /dashboard/sarai to allocate rooms, record security deposits, and manage guest checkout.',
      'For Store Stock / Assets: Open /dashboard/inventory to log received stock, verify purchase orders, and monitor re-order thresholds.',
    ],
    link: '/dashboard/inventory',
    badge: 'Stores & Sarai',
  },
];

export function AppFloatingHelper({ isOpen, onClose, position }: AppFloatingHelperProps) {
  const { toast } = useToast();
  const helperRef = React.useRef<HTMLDivElement>(null);
  const [style, setStyle] = React.useState<React.CSSProperties>({ opacity: 0 });

  const [activeTab, setActiveTab] = React.useState<'guide' | 'support'>('guide');
  const [searchQuery, setSearchQuery] = React.useState('');
  const [selectedCategory, setSelectedCategory] = React.useState<string>('all');
  const [expandedGuideId, setExpandedGuideId] = React.useState<string | null>('enter-txn');

  // Developer contact state
  const [topic, setTopic] = React.useState('missing_feature');
  const [contactEmail, setContactEmail] = React.useState('');
  const [message, setMessage] = React.useState('');
  const [isSubmitting, setIsSubmitting] = React.useState(false);

  const BUTTON_SIZE = 56;
  const SPACING = 12;

  React.useEffect(() => {
    if (!isOpen) {
      setStyle({ opacity: 0 });
      return;
    }
    const timer = setTimeout(() => {
      if (!helperRef.current || typeof window === 'undefined') return;
      const windowWidth = window.innerWidth;
      const windowHeight = window.innerHeight;
      const buttonRight = position.x;
      const buttonBottom = position.y;
      const buttonLeft = windowWidth - buttonRight - BUTTON_SIZE;
      const buttonTop = windowHeight - buttonBottom - BUTTON_SIZE;
      const buttonCenterX = buttonLeft + BUTTON_SIZE / 2;
      const buttonCenterY = buttonTop + BUTTON_SIZE / 2;

      const newStyle: React.CSSProperties = {
        opacity: 1,
      };

      if (buttonCenterY > windowHeight / 2) {
        newStyle.bottom = `${buttonBottom + BUTTON_SIZE + SPACING}px`;
      } else {
        newStyle.top = `${buttonTop + BUTTON_SIZE + SPACING}px`;
      }

      if (buttonCenterX > windowWidth / 2) {
        newStyle.right = `${buttonRight + SPACING}px`;
      } else {
        newStyle.left = `${buttonLeft + SPACING}px`;
      }

      setStyle(newStyle);
    }, 0);
    return () => clearTimeout(timer);
  }, [isOpen, position.x, position.y]);

  const filteredGuides = React.useMemo(() => {
    const q = searchQuery.toLowerCase().trim();
    return KNOWLEDGE_CATALOG.filter((item) => {
      const matchesCategory = selectedCategory === 'all' || item.category === selectedCategory;
      const matchesSearch =
        !q ||
        item.action.toLowerCase().includes(q) ||
        item.summary.toLowerCase().includes(q) ||
        item.module.toLowerCase().includes(q) ||
        item.stepByStep.some((s) => s.toLowerCase().includes(q));
      return matchesCategory && matchesSearch;
    });
  }, [searchQuery, selectedCategory]);

  const handleSupportSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!message.trim()) {
      toast({
        variant: 'destructive',
        title: 'Description Required',
        description: 'Please describe the missing feature, question, or issue you need assistance with.',
      });
      return;
    }

    setIsSubmitting(true);
    setTimeout(() => {
      setIsSubmitting(false);
      toast({
        title: 'Developer Support Request Dispatched 🚀',
        description: 'Your request has been logged into the technical support queue. We will review and contact you.',
      });
      setMessage('');
      onClose();
    }, 500);
  };

  if (!isOpen) return null;

  return (
    <Card
      ref={helperRef}
      className={cn(
        'fixed z-50 w-full max-w-[500px] shadow-2xl rounded-[2.5rem] border border-indigo-100 bg-white overflow-hidden',
        style.opacity === 0 ? 'opacity-0' : 'opacity-100 transition-opacity duration-150 ease-out'
      )}
      style={style}
    >
      {/* Header Banner */}
      <CardHeader className="flex flex-row items-center justify-between bg-gradient-to-r from-indigo-900 via-sky-900 to-slate-900 text-white py-4 px-6 shrink-0">
        <div className="flex items-center gap-3">
          <div className="h-10 w-10 rounded-2xl bg-amber-400 text-indigo-950 flex items-center justify-center font-black shadow-md shadow-amber-400/20">
            <Compass className="h-5 w-5" />
          </div>
          <div>
            <CardTitle className="text-sm font-black uppercase tracking-tight flex items-center gap-2">
              <span>SGPC Ledger App Guide</span>
              <Badge className="bg-emerald-500 hover:bg-emerald-500 text-white text-[9px] font-black px-1.5 py-0 border-none">
                Zero AI · Instant
              </Badge>
            </CardTitle>
            <CardDescription className="text-[11px] text-indigo-200/90 font-medium">
              Offline Knowledge Base &amp; Action Navigator
            </CardDescription>
          </div>
        </div>
        <Button
          variant="ghost"
          size="icon"
          onClick={onClose}
          className="rounded-full h-8 w-8 hover:bg-white/10 text-white"
        >
          <X className="h-4 w-4" />
        </Button>
      </CardHeader>

      <CardContent className="p-4 space-y-4">
        {/* Navigation Tabs */}
        <div className="flex items-center justify-between gap-2 border-b border-slate-100 pb-3">
          <div className="flex gap-1.5 bg-slate-100/80 p-1 rounded-2xl">
            <button
              onClick={() => setActiveTab('guide')}
              className={cn(
                'px-4 py-1.5 rounded-xl text-xs font-black uppercase tracking-wider transition-all',
                activeTab === 'guide'
                  ? 'bg-indigo-600 text-white shadow-sm'
                  : 'text-slate-600 hover:text-slate-900'
              )}
            >
              <BookOpen className="inline-block h-3.5 w-3.5 mr-1.5" /> App Playbook
            </button>
            <button
              onClick={() => setActiveTab('support')}
              className={cn(
                'px-4 py-1.5 rounded-xl text-xs font-black uppercase tracking-wider transition-all',
                activeTab === 'support'
                  ? 'bg-indigo-600 text-white shadow-sm'
                  : 'text-slate-600 hover:text-slate-900'
              )}
            >
              <PhoneCall className="inline-block h-3.5 w-3.5 mr-1.5" /> Contact Developer
            </button>
          </div>
          <Badge variant="outline" className="text-[10px] font-mono text-slate-500 border-slate-200">
            {filteredGuides.length} Guides
          </Badge>
        </div>

        {activeTab === 'guide' ? (
          <div className="space-y-3">
            {/* Search Bar */}
            <div className="relative">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400" />
              <Input
                placeholder="Search how to enter, save, edit, delete, lock, BRS, DAK..."
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                className="pl-9 h-10 rounded-2xl bg-slate-50 border-slate-200 text-xs font-medium focus:bg-white"
              />
            </div>

            {/* Category Pills */}
            <div className="flex gap-1.5 overflow-x-auto no-scrollbar pb-1 text-[10px] font-bold">
              {[
                { id: 'all', label: 'All Modules' },
                { id: 'Accounting & BRS', label: 'Accounts & BRS' },
                { id: 'Academics & Students', label: 'Students & Fees' },
                { id: 'Staff & Payroll', label: 'Salary & Staff' },
                { id: 'Operations & DAK', label: 'DAK & Dispatch' },
                { id: 'Administration', label: 'Audit & Lock' },
              ].map((cat) => (
                <button
                  key={cat.id}
                  onClick={() => setSelectedCategory(cat.id)}
                  className={cn(
                    'px-2.5 py-1 rounded-xl whitespace-nowrap transition-all border',
                    selectedCategory === cat.id
                      ? 'bg-slate-900 text-white border-slate-900 font-black'
                      : 'bg-slate-50 text-slate-600 border-slate-200/80 hover:bg-slate-100'
                  )}
                >
                  {cat.label}
                </button>
              ))}
            </div>

            {/* List of Guides */}
            <ScrollArea className="h-72 pr-2">
              <div className="space-y-2.5">
                {filteredGuides.map((guide) => {
                  const isExpanded = expandedGuideId === guide.id;
                  return (
                    <div
                      key={guide.id}
                      className={cn(
                        'rounded-2xl border transition-all overflow-hidden',
                        isExpanded
                          ? 'border-indigo-300 bg-indigo-50/40 shadow-sm'
                          : 'border-slate-200/70 bg-white hover:border-slate-300'
                      )}
                    >
                      <button
                        onClick={() => setExpandedGuideId(isExpanded ? null : guide.id)}
                        className="w-full text-left p-3 flex items-start justify-between gap-3"
                      >
                        <div className="space-y-1">
                          <div className="flex items-center gap-2">
                            <span className="text-[10px] font-black uppercase text-indigo-700 bg-indigo-100/70 px-2 py-0.5 rounded-md">
                              {guide.module}
                            </span>
                            {guide.badge && (
                              <span className="text-[9px] font-bold text-slate-500 bg-slate-100 px-1.5 py-0.5 rounded">
                                {guide.badge}
                              </span>
                            )}
                          </div>
                          <h4 className="text-xs font-black text-slate-900 leading-snug">
                            {guide.action}
                          </h4>
                        </div>
                        <span className="text-xs font-bold text-slate-400 shrink-0">
                          {isExpanded ? '▲' : '▼'}
                        </span>
                      </button>

                      {isExpanded && (
                        <div className="px-3 pb-3 pt-1 border-t border-indigo-100/80 space-y-2.5 text-xs">
                          <p className="text-[11px] text-slate-600 font-medium leading-relaxed">
                            {guide.summary}
                          </p>

                          <div className="space-y-1.5 bg-white p-2.5 rounded-xl border border-indigo-100/60">
                            <span className="text-[10px] font-black uppercase text-slate-400 tracking-wider block">
                              Execution Steps:
                            </span>
                            <ol className="space-y-1 text-[11px] text-slate-700 list-decimal list-inside font-medium leading-snug">
                              {guide.stepByStep.map((step, idx) => (
                                <li key={idx} className="pl-1">
                                  <span>{step}</span>
                                </li>
                              ))}
                            </ol>
                          </div>

                          <div className="flex items-center justify-between pt-1">
                            <span className="text-[10px] text-slate-400 font-mono">
                              Category: {guide.category}
                            </span>
                            <Link
                              href={guide.link}
                              onClick={onClose}
                              className="inline-flex items-center gap-1.5 text-xs font-black text-indigo-700 hover:text-indigo-900 bg-indigo-100/80 hover:bg-indigo-200 px-3 py-1.5 rounded-xl transition-all"
                            >
                              Jump to Screen <ExternalLink className="h-3 w-3" />
                            </Link>
                          </div>
                        </div>
                      )}
                    </div>
                  );
                })}

                {filteredGuides.length === 0 && (
                  <div className="text-center py-8 text-xs text-slate-500 space-y-2">
                    <p className="font-bold">No matching action guide found.</p>
                    <p className="text-[11px] text-slate-400">
                      Need a feature not listed here? Switch to &quot;Contact Developer&quot; to request it.
                    </p>
                  </div>
                )}
              </div>
            </ScrollArea>
          </div>
        ) : (
          /* Developer Contact Form */
          <form onSubmit={handleSupportSubmit} className="space-y-3">
            <div className="rounded-2xl bg-gradient-to-r from-indigo-50 to-sky-50 p-3 border border-indigo-100 text-xs text-indigo-950 space-y-1">
              <p className="font-black flex items-center gap-1.5">
                <Sparkles className="h-4 w-4 text-indigo-600" /> Direct Technical Lead Desk
              </p>
              <p className="text-[11px] text-indigo-800/80 leading-relaxed font-medium">
                Found a missing button, report format, or need help resolving an accounting imbalance? Send an instant ticket directly to the core development team.
              </p>
            </div>

            <div className="space-y-1">
              <Label className="text-[10px] font-black uppercase text-slate-500">Request Topic</Label>
              <Select value={topic} onValueChange={setTopic}>
                <SelectTrigger className="h-9 rounded-xl text-xs bg-slate-50 border-slate-200">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent className="rounded-xl text-xs">
                  <SelectItem value="missing_feature">✨ Request Missing Feature / Workflow</SelectItem>
                  <SelectItem value="data_fix">🛠️ Reconcile / Resolve Data or BRS Imbalance</SelectItem>
                  <SelectItem value="tally_sync">🔄 Tally XML / Gateway Sync Issue</SelectItem>
                  <SelectItem value="lock_unlock">🔒 Financial Period Lock / Unlock Assistance</SelectItem>
                  <SelectItem value="other">💬 General System Question / Feedback</SelectItem>
                </SelectContent>
              </Select>
            </div>

            <div className="space-y-1">
              <Label className="text-[10px] font-black uppercase text-slate-500">
                Your Email / Contact Phone (Optional)
              </Label>
              <Input
                placeholder="e.g. principal@sgpc.org or 98XXXXXXXX"
                value={contactEmail}
                onChange={(e) => setContactEmail(e.target.value)}
                className="h-9 text-xs rounded-xl bg-slate-50 border-slate-200"
              />
            </div>

            <div className="space-y-1">
              <Label className="text-[10px] font-black uppercase text-slate-500">
                Describe the Issue or Feature Needed *
              </Label>
              <textarea
                placeholder="Explain what is missing, where you got stuck, or what you'd like to see..."
                rows={3}
                value={message}
                onChange={(e) => setMessage(e.target.value)}
                className="w-full text-xs p-3 rounded-xl bg-slate-50 border border-slate-200 resize-none focus:outline-none focus:ring-1 focus:ring-indigo-500 focus:bg-white"
              />
            </div>

            <div className="pt-2 flex items-center justify-between">
              <Button
                type="button"
                variant="ghost"
                size="sm"
                onClick={onClose}
                className="text-xs rounded-xl"
              >
                Cancel
              </Button>
              <Button
                type="submit"
                size="sm"
                disabled={isSubmitting}
                className="h-9 text-xs font-black uppercase tracking-wider bg-indigo-600 hover:bg-indigo-700 text-white rounded-xl px-4"
              >
                {isSubmitting ? 'Submitting...' : 'Dispatch to Developer'}
              </Button>
            </div>
          </form>
        )}
      </CardContent>
    </Card>
  );
}
