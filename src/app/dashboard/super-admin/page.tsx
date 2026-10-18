'use client';

import { useEffect, useState, Suspense, useMemo } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import Link from 'next/link';
import {
  ShieldCheck,
  Users,
  Database,
  Mail,
  Save,
  Settings2,
  LockKeyhole,
  Smartphone,
  AlertTriangle,
  KeyRound,
  Sparkles,
  Loader2,
  Cpu,
  Building2,
  Terminal,
  Radio,
  FileSpreadsheet,
  RefreshCw,
  MessageSquare,
  ClipboardList,
  ChevronRight,
  Layers,
  ArrowRight,
  ExternalLink,
} from 'lucide-react';
import { doc, setDoc, getDoc } from 'firebase/firestore';
import { useFirestore } from '@/firebase/provider';
import { useData } from '@/context/data-context';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Switch } from '@/components/ui/switch';
import { useToast } from '@/hooks/use-toast';
import { useLanguage } from '@/context/language-context';
import { TwoFactorPolicyTree, defaultTwoFactorPolicyTree } from '@/lib/types';
import { Universal2FADialog } from '@/components/auth/universal-2fa-dialog';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Badge } from '@/components/ui/badge';

import { WorkflowRoleManagement } from '@/components/super-admin/workflow-role-management';
import { RootWorkflowEngine } from '@/components/super-admin/root-workflow-engine';
import { ActivityLogStream } from '@/components/super-admin/activity-log-stream';
import { FirebaseDatabaseManager } from '@/components/super-admin/firebase-database-manager';
import { BranchOverlordManager } from '@/components/super-admin/branch-overlord-manager';
import { GlobalBroadcastManager } from '@/components/super-admin/global-broadcast-manager';
import { DeviceIpTracker } from '@/components/super-admin/device-ip-tracker';
import { FYERollover } from '@/components/super-admin/fye-rollover';
import { SecurityGeoFence } from '@/components/super-admin/security-geo-fence';
import { CustomReportBuilder } from '@/components/super-admin/custom-report-builder';
import { DisasterRecovery } from '@/components/super-admin/disaster-recovery';
import { SmtpSuperControl } from '@/components/super-admin/smtp-super-control';
import { WorkflowSmtpControl } from '@/components/super-admin/workflow-smtp-control';
import { StaffSelfServiceDashboard } from '@/components/dashboard/staff-self-service-dashboard';
import { SeedDemoBranchButton } from '@/components/super-admin/seed-demo-branch-button';

type SuperAdminConfig = {
  smtpHost: string;
  smtpPort: number;
  requireMfaForAdmins: boolean;
  requireMfaForBranches: boolean;
  invitationExpiryDays: number;
  sessionTimeoutMinutes: number;
  auditLogRetentionDays: number;
  logAllUserActions: boolean;
  logAuthenticationEvents: boolean;
  enabledFeatures: Record<string, boolean>;
  rolePermissions: Record<'admin' | 'branch', Record<string, boolean>>;
  globalSmtpEnabled: boolean;
  twoFactorPolicies: TwoFactorPolicyTree;
};

const defaultConfig: SuperAdminConfig = {
  smtpHost: 'smtp.gmail.com',
  smtpPort: 587,
  requireMfaForAdmins: true,
  requireMfaForBranches: false,
  invitationExpiryDays: 7,
  sessionTimeoutMinutes: 60,
  auditLogRetentionDays: 365,
  logAllUserActions: true,
  logAuthenticationEvents: true,
  enabledFeatures: {
    staffDossiers: true,
    beneficiaryLedger: true,
    gmailDispatch: true,
    offlineMode: true,
    budgetBuilder: false,
    feeManagement: false,
    communicationHub: true,
  },
  rolePermissions: {
    admin: {
      salary: true,
      advance: true,
      leave: true,
      procurement: true,
      inventory: true,
      grant: true,
      brs: true,
      cheque: true,
      bank: true,
      report: true,
      budget: true,
      fee: true,
      communication: true,
      staff_dossiers: true,
      user_permissions: true,
      beneficiaries: true,
      configuration: true,
      knowledge_base: true,
      fleet: true,
      budgets: true,
      workflows: true,
      feedback: true,
      timetable: true,
      digital_diary: true,
      id_cards: true,
      bus_pass: true,
      certificates: true,
    },
    branch: {
      salary: true,
      advance: true,
      leave: true,
      procurement: true,
      inventory: true,
      grant: true,
      brs: true,
      cheque: true,
      bank: true,
      report: true,
      budget: true,
      fee: true,
      communication: true,
      staff_dossiers: true,
      user_permissions: true,
      beneficiaries: true,
      configuration: true,
      knowledge_base: true,
      fleet: true,
      budgets: true,
      workflows: true,
      feedback: true,
      timetable: true,
      digital_diary: true,
      id_cards: true,
      bus_pass: true,
      certificates: true,
    },
  },
  globalSmtpEnabled: true,
  twoFactorPolicies: defaultTwoFactorPolicyTree,
};

type SlideMeta = {
  id: string;
  category: 'core' | 'security' | 'infra';
  categoryLabelEn: string;
  categoryLabelPa: string;
  titleEn: string;
  titlePa: string;
  descEn: string;
  descPa: string;
  icon: any;
  color: string;
  badgeEn?: string;
  badgePa?: string;
};

const SLIDES_META: SlideMeta[] = [
  // CORE GOVERNANCE
  {
    id: 'smtp_super_control',
    category: 'core',
    categoryLabelEn: 'Core Governance',
    categoryLabelPa: 'ਮੁੱਖ ਪ੍ਰਬੰਧਕੀ ਨਿਯਮ',
    titleEn: 'Email Gateway & SMTP Master',
    titlePa: 'ਈਮੇਲ ਗੇਟਵੇ ਅਤੇ SMTP ਮਾਸਟਰ',
    descEn: 'Institutional SMTP relay servers, port policies, credentials and email delivery engine.',
    descPa: 'ਸੰਸਥਾਗਤ SMTP ਰੀਲੇਅ ਸਰਵਰ, ਪੋਰਟ ਨੀਤੀਆਂ, ਪ੍ਰਮਾਣ ਪੱਤਰ ਅਤੇ ਈਮੇਲ ਸਪੁਰਦਗੀ ਇੰਜਣ।',
    icon: Mail,
    color: 'from-amber-400 via-amber-500 to-amber-700',
    badgeEn: 'Email Hub',
    badgePa: 'ਈਮੇਲ ਹੱਬ',
  },
  {
    id: 'workflow_smtp_control',
    category: 'core',
    categoryLabelEn: 'Core Governance',
    categoryLabelPa: 'ਮੁੱਖ ਪ੍ਰਬੰਧਕੀ ਨਿਯਮ',
    titleEn: 'Workflow Alerts & Notification Triggers',
    titlePa: 'ਕਾਰਜ ਸੂਚਨਾਵਾਂ ਅਤੇ ਈਮੇਲ ਟ੍ਰਿਗਰ',
    descEn: 'Configurable real-time email dispatches for approvals, financial transactions, and alerts.',
    descPa: 'ਪ੍ਰਵਾਨਗੀਆਂ, ਵਿੱਤੀ ਲੈਣ-ਦੇਣ ਅਤੇ ਚੇਤਾਵਨੀਆਂ ਲਈ ਰੀਅਲ-ਟਾਈਮ ਈਮੇਲ ਸੂਚਨਾਵਾਂ।',
    icon: MessageSquare,
    color: 'from-violet-500 via-purple-600 to-indigo-800',
    badgeEn: 'Event Dispatch',
    badgePa: 'ਸੂਚਨਾ ਟ੍ਰਿਗਰ',
  },
  {
    id: 'workflow_management',
    category: 'core',
    categoryLabelEn: 'Core Governance',
    categoryLabelPa: 'ਮੁੱਖ ਪ੍ਰਬੰਧਕੀ ਨਿਯਮ',
    titleEn: 'Multi-Branch Approvals & Financial Hierarchies',
    titlePa: 'ਸ਼ਾਖਾ ਪ੍ਰਵਾਨਗੀਆਂ ਅਤੇ ਵਿੱਤੀ ਲੜੀ',
    descEn: 'Configure multilevel institutional approval pipelines for bills, leaves, and budgets.',
    descPa: 'ਬਿੱਲਾਂ, ਛੁੱਟੀਆਂ ਅਤੇ ਬਜਟਾਂ ਲਈ ਬਹੁ-ਪੱਧਰੀ ਸੰਸਥਾਗਤ ਪ੍ਰਵਾਨਗੀ ਲੜੀ ਸੈੱਟ ਕਰੋ।',
    icon: ShieldCheck,
    color: 'from-blue-500 via-indigo-600 to-blue-800',
    badgeEn: 'Hierarchy Engine',
    badgePa: 'ਪ੍ਰਵਾਨਗੀ ਇੰਜਣ',
  },
  {
    id: 'root_engine',
    category: 'core',
    categoryLabelEn: 'Core Governance',
    categoryLabelPa: 'ਮੁੱਖ ਪ੍ਰਬੰਧਕੀ ਨਿਯਮ',
    titleEn: 'Root Workflow Engine & Automation Rules',
    titlePa: 'ਰੂਟ ਇੰਜਣ ਅਤੇ ਸਵੈ-ਚਾਲਨ ਨਿਯਮ',
    descEn: 'Direct orchestration of system state transitions, automated escalation, and fallback handlers.',
    descPa: 'ਸਿਸਟਮ ਸਟੇਟ ਤਬਦੀਲੀਆਂ, ਆਟੋਮੈਟਿਕ ਏਸਕੇਲੇਸ਼ਨ ਅਤੇ ਫਾਲਬੈਕ ਹੈਂਡਲਰਜ਼ ਦਾ ਸਿੱਧਾ ਪ੍ਰਬੰਧਨ।',
    icon: Cpu,
    color: 'from-fuchsia-500 via-purple-600 to-pink-700',
    badgeEn: 'Root Level',
    badgePa: 'ਰੂਟ ਪੱਧਰ',
  },
  {
    id: 'branches',
    category: 'core',
    categoryLabelEn: 'Core Governance',
    categoryLabelPa: 'ਮੁੱਖ ਪ੍ਰਬੰਧਕੀ ਨਿਯਮ',
    titleEn: 'Branches & Gurdwara Registry (Overlord)',
    titlePa: 'ਸ਼ਾਖਾਵਾਂ ਅਤੇ ਗੁਰਦੁਆਰਾ ਰਜਿਸਟਰੀ',
    descEn: 'Institution-wide branch master, location assignments, manager logins, and operational status.',
    descPa: 'ਸੰਸਥਾਗਤ ਸ਼ਾਖਾ ਮਾਸਟਰ, ਸਥਾਨ ਨਿਰਧਾਰਨ, ਮੈਨੇਜਰ ਲੌਗਿਨ ਅਤੇ ਸੰਚਾਲਨ ਸਥਿਤੀ।',
    icon: Building2,
    color: 'from-emerald-400 via-teal-600 to-green-800',
    badgeEn: 'Branch Overlord',
    badgePa: 'ਸ਼ਾਖਾ ਕੰਟਰੋਲ',
  },
  {
    id: 'role_matrix',
    category: 'core',
    categoryLabelEn: 'Core Governance',
    categoryLabelPa: 'ਮੁੱਖ ਪ੍ਰਬੰਧਕੀ ਨਿਯਮ',
    titleEn: 'Global Role Slide Permissions Matrix',
    titlePa: 'ਗਲੋਬਲ ਰੋਲ ਸਲਾਈਡ ਅਧਿਕਾਰ ਮੈਟ੍ਰਿਕਸ',
    descEn: 'Control slide visibility and operational authorization for Institutional Admins and Branch Managers.',
    descPa: 'ਸੰਸਥਾਗਤ ਪ੍ਰਬੰਧਕਾਂ ਅਤੇ ਸ਼ਾਖਾ ਪ੍ਰਬੰਧਕਾਂ ਲਈ ਸਲਾਈਡ ਦ੍ਰਿਸ਼ਟੀ ਅਤੇ ਕਾਰਜਸ਼ੀਲ ਅਧਿਕਾਰ ਨਿਰਧਾਰਤ ਕਰੋ।',
    icon: Users,
    color: 'from-orange-400 via-rose-500 to-red-700',
    badgeEn: 'Access Matrix',
    badgePa: 'ਅਧਿਕਾਰ ਮੈਟ੍ਰਿਕਸ',
  },

  // SECURITY & POLICIES
  {
    id: 'auth',
    category: 'security',
    categoryLabelEn: 'Security & Policies',
    categoryLabelPa: 'ਸੁਰੱਖਿਆ ਅਤੇ ਨਿਯਮਾਵਲੀ',
    titleEn: 'Universal Dual 2FA Policy Tree',
    titlePa: 'ਦੋਹਰੀ 2FA ਸੁਰੱਖਿਆ ਨੀਤੀ ਟ੍ਰੀ',
    descEn: 'Enforce Google SMTP OTP and Authenticator TOTP across sensitive operations in every module.',
    descPa: 'ਹਰੇਕ ਮੌਡਿਊਲ ਵਿੱਚ ਸੰਵੇਦਨਸ਼ੀਲ ਕਾਰਵਾਈਆਂ ਉੱਤੇ ਗੂਗਲ SMTP OTP ਅਤੇ ਪ੍ਰਮਾਣਕ TOTP ਲਾਗੂ ਕਰੋ।',
    icon: KeyRound,
    color: 'from-rose-500 via-red-600 to-amber-700',
    badgeEn: 'Dual Shield',
    badgePa: 'ਦੋਹਰੀ ਸੁਰੱਖਿਆ',
  },
  {
    id: 'ip_tracking',
    category: 'security',
    categoryLabelEn: 'Security & Policies',
    categoryLabelPa: 'ਸੁਰੱਖਿਆ ਅਤੇ ਨਿਯਮਾਵਲੀ',
    titleEn: 'Authorized Terminals & Device IP Registry',
    titlePa: 'ਅਧਿਕਾਰਤ ਯੰਤਰ ਅਤੇ IP ਟ੍ਰੈਕਿੰਗ',
    descEn: 'Monitor active operator hardware, IP addresses, geolocations, and restrict rogue logins.',
    descPa: 'ਸਰਗਰਮ ਓਪਰੇਟਰ ਹਾਰਡਵੇਅਰ, IP ਪਤੇ ਅਤੇ ਭੂਗੋਲਿਕ ਸਥਾਨਾਂ ਦੀ ਨਿਗਰਾਨੀ ਕਰੋ।',
    icon: Smartphone,
    color: 'from-sky-400 via-blue-500 to-indigo-700',
    badgeEn: 'Terminals',
    badgePa: 'ਟਰਮੀਨਲ',
  },
  {
    id: 'geo_fence',
    category: 'security',
    categoryLabelEn: 'Security & Policies',
    categoryLabelPa: 'ਸੁਰੱਖਿਆ ਅਤੇ ਨਿਯਮਾਵਲੀ',
    titleEn: 'Institutional Security Geo-Fence',
    titlePa: 'ਸੰਸਥਾਗਤ ਜੀਓ-ਫੈਂਸ ਸੁਰੱਖਿਆ',
    descEn: 'Perimeter restriction allowing ERP operational logins solely from approved geographic radius.',
    descPa: 'ਸਿਰਫ਼ ਪ੍ਰਵਾਨਿਤ ਭੂਗੋਲਿਕ ਘੇਰੇ ਤੋਂ ERP ਲੌਗਿਨ ਦੀ ਆਗਿਆ ਦੇਣ ਵਾਲੀ ਸੁਰੱਖਿਆ ਨੀਤੀ।',
    icon: LockKeyhole,
    color: 'from-lime-400 via-emerald-500 to-teal-800',
    badgeEn: 'Geo-Lock',
    badgePa: 'ਜੀਓ ਲਾਕ',
  },
  {
    id: 'security',
    category: 'security',
    categoryLabelEn: 'Security & Policies',
    categoryLabelPa: 'ਸੁਰੱਖਿਆ ਅਤੇ ਨਿਯਮਾਵਲੀ',
    titleEn: 'Session Inactivity & Telemetry Governance',
    titlePa: 'ਸੈਸ਼ਨ ਅਤੇ ਆਡਿਟ ਸੁਰੱਖਿਆ ਨਿਯਮਾਵਲੀ',
    descEn: 'Control session timeout boundaries, audit retention windows, and biometric event telemetry.',
    descPa: 'ਸੈਸ਼ਨ ਸਮਾਪਤੀ ਸੀਮਾਵਾਂ, ਆਡਿਟ ਰੱਖ-ਰਖਾਅ ਸਮਾਂ ਅਤੇ ਬਾਇਓਮੈਟ੍ਰਿਕ ਟੈਲੀਮੈਟਰੀ ਕੰਟਰੋਲ ਕਰੋ।',
    icon: Settings2,
    color: 'from-slate-400 via-zinc-600 to-slate-800',
    badgeEn: 'Sessions',
    badgePa: 'ਸੈਸ਼ਨ',
  },

  // AUDIT & INFRASTRUCTURE
  {
    id: 'activity_trail',
    category: 'infra',
    categoryLabelEn: 'Audit & Infrastructure',
    categoryLabelPa: 'ਆਡਿਟ ਅਤੇ ਸਿਸਟਮ ਰਿਕਾਰਡ',
    titleEn: 'Unified Real-Time Audit Log & Trail',
    titlePa: 'ਕੇਂਦਰੀ ਰੀਅਲ-ਟਾਈਮ ਆਡਿਟ ਲੌਗ',
    descEn: 'Live immutable stream of every ledger edit, approval signature, user action, and login attempt.',
    descPa: 'ਹਰ ਖਾਤਾ ਤਬਦੀਲੀ, ਪ੍ਰਵਾਨਗੀ ਦਸਤਖਤ ਅਤੇ ਉਪਭੋਗਤਾ ਕਾਰਵਾਈ ਦੀ ਲਾਈਵ ਆਡਿਟ ਸਟ੍ਰੀਮ।',
    icon: Terminal,
    color: 'from-amber-500 via-orange-600 to-yellow-800',
    badgeEn: 'Audit Stream',
    badgePa: 'ਆਡਿਟ ਸਟ੍ਰੀਮ',
  },
  {
    id: 'database',
    category: 'infra',
    categoryLabelEn: 'Audit & Infrastructure',
    categoryLabelPa: 'ਆਡਿਟ ਅਤੇ ਸਿਸਟਮ ਰਿਕਾਰਡ',
    titleEn: 'Root Firestore Database Console',
    titlePa: 'ਰੂਟ ਫਾਇਰਸਟੋਰ ਡਾਟਾਬੇਸ ਕੰਸੋਲ',
    descEn: 'Inspect raw database collections, document records, ledger health, and schema indices.',
    descPa: 'ਕੱਚੇ ਡਾਟਾਬੇਸ ਸੰਗ੍ਰਹਿ, ਦਸਤਾਵੇਜ਼ ਰਿਕਾਰਡ, ਖਾਤਾ ਸਿਹਤ ਅਤੇ ਸੂਚਕਾਂਕ ਦੀ ਜਾਂਚ ਕਰੋ।',
    icon: Database,
    color: 'from-blue-600 via-indigo-700 to-violet-900',
    badgeEn: 'Database Root',
    badgePa: 'ਡਾਟਾਬੇਸ ਰੂਟ',
  },
  {
    id: 'broadcast',
    category: 'infra',
    categoryLabelEn: 'Audit & Infrastructure',
    categoryLabelPa: 'ਆਡਿਟ ਅਤੇ ਸਿਸਟਮ ਰਿਕਾਰਡ',
    titleEn: 'Institutional Circulars & Broadcast Terminal',
    titlePa: 'ਸੰਸਥਾਗਤ ਹੁਕਮਨਾਮੇ ਅਤੇ ਸਰਕੂਲਰ ਪ੍ਰਸਾਰਣ',
    descEn: 'Publish central official orders, advisory notices, emergency alerts across all branch displays.',
    descPa: 'ਸਾਰੀਆਂ ਸ਼ਾਖਾਵਾਂ ਵਿੱਚ ਕੇਂਦਰੀ ਸਰਕਾਰੀ ਹੁਕਮ, ਨੋਟਿਸ ਅਤੇ ਐਮਰਜੈਂਸੀ ਚੇਤਾਵਨੀਆਂ ਪ੍ਰਸਾਰਿਤ ਕਰੋ।',
    icon: Radio,
    color: 'from-rose-500 via-red-600 to-pink-800',
    badgeEn: 'Broadcast',
    badgePa: 'ਹੁਕਮਨਾਮੇ',
  },
  {
    id: 'report_builder',
    category: 'infra',
    categoryLabelEn: 'Audit & Infrastructure',
    categoryLabelPa: 'ਆਡਿਟ ਅਤੇ ਸਿਸਟਮ ਰਿਕਾਰਡ',
    titleEn: 'Central Custom Report Builder',
    titlePa: 'ਕੇਂਦਰੀ ਕਸਟਮ ਰਿਪੋਰਟ ਬਿਲਡਰ',
    descEn: 'Design bespoke financial, HR, inventory, and cross-branch analytical reports with instant export.',
    descPa: 'ਵਿੱਤੀ, ਐਚਆਰ, ਵਸਤੂ ਸੂਚੀ ਅਤੇ ਸ਼ਾਖਾ ਵਿਸ਼ਲੇਸ਼ਣਾਤਮਕ ਰਿਪੋਰਟਾਂ ਤਿਆਰ ਅਤੇ ਐਕਸਪੋਰਟ ਕਰੋ।',
    icon: FileSpreadsheet,
    color: 'from-teal-400 via-emerald-600 to-green-800',
    badgeEn: 'Analytics',
    badgePa: 'ਰਿਪੋਰਟਾਂ',
  },
  {
    id: 'fye_rollover',
    category: 'infra',
    categoryLabelEn: 'Audit & Infrastructure',
    categoryLabelPa: 'ਆਡਿਟ ਅਤੇ ਸਿਸਟਮ ਰਿਕਾਰਡ',
    titleEn: 'Financial Year-End (FYE) Closing & Rollover',
    titlePa: 'ਵਿੱਤੀ ਵਰ੍ਹੇ ਦੀ ਕਲੋਜ਼ਿੰਗ ਅਤੇ ਰੋਲਓਵਰ',
    descEn: 'Year-end ledger freeze, carry-forward of balances, balance sheet lock, and audit sign-off.',
    descPa: 'ਵਿੱਤੀ ਸਾਲ ਦੀ ਕਲੋਜ਼ਿੰਗ, ਬੈਲੇਂਸ ਅੱਗੇ ਲਿਜਾਣਾ, ਬੈਲੇਂਸ ਸ਼ੀਟ ਲਾਕ ਅਤੇ ਆਡਿਟ ਪ੍ਰਵਾਨਗੀ।',
    icon: RefreshCw,
    color: 'from-yellow-400 via-amber-600 to-orange-800',
    badgeEn: 'Annual Close',
    badgePa: 'ਸਾਲਾਨਾ ਕਲੋਜ਼',
  },
  {
    id: 'disaster_recovery',
    category: 'infra',
    categoryLabelEn: 'Audit & Infrastructure',
    categoryLabelPa: 'ਆਡਿਟ ਅਤੇ ਸਿਸਟਮ ਰਿਕਾਰਡ',
    titleEn: 'Disaster Recovery & Backup Archives',
    titlePa: 'ਆਫ਼ਤ ਰਿਕਵਰੀ ਅਤੇ ਡਾਟਾ ਬੈਕਅੱਪ',
    descEn: 'Manual snapshot generation, automated cloud cold-storage backups, and rapid ledger restoration.',
    descPa: 'ਸਨੈਪਸ਼ਾਟ ਤਿਆਰ ਕਰਨਾ, ਕਲਾਊਡ ਬੈਕਅੱਪ ਅਤੇ ਤੇਜ਼ੀ ਨਾਲ ਖਾਤਾ ਬਹਾਲੀ ਦੀ ਸਹੂਲਤ।',
    icon: AlertTriangle,
    color: 'from-orange-500 via-red-600 to-rose-800',
    badgeEn: 'Backup Vault',
    badgePa: 'ਬੈਕਅੱਪ ਵਾਲਟ',
  },
  {
    id: 'features',
    category: 'infra',
    categoryLabelEn: 'Audit & Infrastructure',
    categoryLabelPa: 'ਆਡਿਟ ਅਤੇ ਸਿਸਟਮ ਰਿਕਾਰਡ',
    titleEn: 'System Feature Flags & Modules',
    titlePa: 'ਸਿਸਟਮ ਫੀਚਰ ਫਲੈਗ ਅਤੇ ਮੌਡਿਊਲ',
    descEn: 'Instantly toggle institutional ERP capabilities, staff portals, fee suites, and beta features.',
    descPa: 'ਸੰਸਥਾਗਤ ERP ਸਮਰੱਥਾਵਾਂ, ਸਟਾਫ਼ ਪੋਰਟਲ ਅਤੇ ਨਵੇਂ ਮੌਡਿਊਲ ਤੁਰੰਤ ਚਾਲੂ/ਬੰਦ ਕਰੋ।',
    icon: Sparkles,
    color: 'from-purple-400 via-violet-600 to-indigo-800',
    badgeEn: 'Feature Flags',
    badgePa: 'ਫੀਚਰ ਫਲੈਗ',
  },
  {
    id: 'staff_portal',
    category: 'infra',
    categoryLabelEn: 'Staff Self-Service',
    categoryLabelPa: 'ਸਟਾਫ਼ ਸਵੈ-ਸੇਵਾ',
    titleEn: 'Staff Self-Service Portal Preview',
    titlePa: 'ਸਟਾਫ਼ ਸਵੈ-ਸੇਵਾ ਪੋਰਟਲ ਪ੍ਰੀਵਿਊ',
    descEn: 'Preview and inspect the employee self-service hub, leave requests, and teacher dossiers.',
    descPa: 'ਕਰਮਚਾਰੀ ਸਵੈ-ਸੇਵਾ ਹੱਬ, ਛੁੱਟੀ ਬੇਨਤੀਆਂ ਅਤੇ ਅਧਿਆਪਕ ਪ੍ਰੋਫਾਈਲਾਂ ਦੀ ਸਮੀਖਿਆ ਕਰੋ।',
    icon: Users,
    color: 'from-cyan-500 via-blue-600 to-indigo-700',
    badgeEn: 'Staff Portal',
    badgePa: 'ਸਟਾਫ਼ ਪੋਰਟਲ',
  },
];

export function SuperAdminPageContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const currentTabParam = searchParams?.get('tab') || 'workflow_management';
  const [activeTab, setActiveTab] = useState(currentTabParam);

  const db = useFirestore();
  const { toast } = useToast();
  const { currentUserProfile, allUsers, isSuperAdmin, executeSecureAction } = useData();
  const { isPunjabi } = useLanguage();
  const [config, setConfig] = useState<SuperAdminConfig>(defaultConfig);
  const [isSaving, setIsSaving] = useState(false);
  const [test2FaOpen, setTest2FaOpen] = useState(false);

  // Sync tab if URL changes (e.g. from sidebar slide clicks)
  useEffect(() => {
    if (currentTabParam && currentTabParam !== activeTab) {
      setActiveTab(currentTabParam);
    }
  }, [currentTabParam]);

  const handleTabChange = (val: string) => {
    setActiveTab(val);
    router.replace(`/dashboard/super-admin?tab=${val}`, { scroll: false });
  };

  // Find active slide metadata
  const currentSlide = useMemo(() => {
    return SLIDES_META.find((s) => s.id === activeTab) || SLIDES_META[2]; // Default to approvals
  }, [activeTab]);

  // Load existing config on mount
  useEffect(() => {
    if (!db) return;
    getDoc(doc(db, 'system_settings', 'super_admin_config'))
      .then((snap) => {
        if (snap.exists()) {
          const data = snap.data();
          setConfig((prev) => ({
            ...prev,
            ...data,
            rolePermissions: {
              admin: data.rolePermissions?.admin || prev.rolePermissions.admin,
              branch: data.rolePermissions?.branch || prev.rolePermissions.branch,
            },
            twoFactorPolicies: {
              ...defaultTwoFactorPolicyTree,
              ...(data.twoFactorPolicies || {}),
            },
          }));
        }
      })
      .catch((err) => console.warn('Could not load super_admin_config:', err));
  }, [db]);

  useEffect(() => {
    if (currentUserProfile && !isSuperAdmin) router.replace('/dashboard');
  }, [currentUserProfile, isSuperAdmin, router]);

  if (!isSuperAdmin) return null;

  const admins = allUsers.filter((user) => user.role === 'admin');
  const branches = allUsers.filter((user) => user.role === 'branch');
  const suspended = allUsers.filter((user) => user.status === 'suspended');
  const pending = allUsers.filter((user) => user.inviteStatus === 'pending');

  const updateConfig = <K extends keyof SuperAdminConfig>(key: K, value: SuperAdminConfig[K]) =>
    setConfig((current) => ({ ...current, [key]: value }));
  const updateFeature = (key: string, value: boolean) =>
    setConfig((current) => ({ ...current, enabledFeatures: { ...current.enabledFeatures, [key]: value } }));
  const update2FaPolicy = <K extends keyof TwoFactorPolicyTree>(key: K, value: TwoFactorPolicyTree[K]) => {
    setConfig((current) => ({
      ...current,
      twoFactorPolicies: {
        ...(current.twoFactorPolicies || defaultTwoFactorPolicyTree),
        [key]: value,
      },
    }));
  };

  const saveConfig = async () => {
    if (!db) return;
    await executeSecureAction(
      'superAdminPolicyChange',
      {
        title: isPunjabi ? 'ਪ੍ਰਬੰਧਕੀ ਨਿਯਮ ਪ੍ਰਵਾਨਗੀ' : 'Super Admin Policy Authorization',
        description: isPunjabi
          ? 'ਦੋਹਰੀ ਸੁਰੱਖਿਆ ਨਿਯਮਾਵਲੀ ਅਤੇ ਪ੍ਰਬੰਧਕੀ ਨਿਯਮਾਂ ਵਿੱਚ ਤਬਦੀਲੀ ਦੀ ਪੁਸ਼ਟੀ ਕਰੋ।'
          : 'Authorize changes to the Universal 2FA Policy Tree and governance rules.',
      },
      async () => {
        setIsSaving(true);
        try {
          await setDoc(
            doc(db, 'system_settings', 'super_admin_config'),
            { ...config, updatedAt: new Date().toISOString(), updatedBy: currentUserProfile?.uid },
            { merge: true }
          );
          toast({
            title: isPunjabi ? 'ਸੰਰਚਨਾ ਸੁਰੱਖਿਅਤ ਕੀਤੀ ਗਈ' : 'Configuration saved',
            description: isPunjabi
              ? 'ਕੇਂਦਰੀ ਸੁਰੱਖਿਆ ਨਿਯਮ ਸਫਲਤਾਪੂਰਵਕ ਲਾਗੂ ਹੋ ਗਏ ਹਨ।'
              : 'Super Admin Universal 2FA policies are now active across the institution.',
          });
        } catch (error: any) {
          toast({
            variant: 'destructive',
            title: isPunjabi ? 'ਸੁਰੱਖਿਅਤ ਨਹੀਂ ਹੋ ਸਕਿਆ' : 'Save failed',
            description: error?.message || 'Could not save configuration.',
          });
        } finally {
          setIsSaving(false);
        }
      }
    );
  };

  const SlideIcon = currentSlide.icon;
  const isSecurityOrConfigSlide = ['auth', 'features', 'security', 'role_matrix'].includes(activeTab);

  return (
    <div className="space-y-6 max-w-[1700px] mx-auto pb-16">
      {/* EXECUTIVE TOP BAR & SLIDE CONNECTION BREADCRUMB */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 p-5 rounded-3xl bg-gradient-to-r from-slate-900 via-slate-850 to-indigo-950 text-white shadow-xl border border-white/10 relative overflow-hidden">
        <div className="absolute top-0 right-0 w-96 h-96 bg-amber-500/10 rounded-full blur-3xl pointer-events-none" />
        <div className="flex items-start md:items-center gap-4 relative z-10">
          <div className={`rounded-2xl p-3.5 bg-gradient-to-br ${currentSlide.color} text-white shadow-lg ring-2 ring-white/20 shrink-0`}>
            <SlideIcon className="h-7 w-7 text-white" />
          </div>
          <div className="space-y-1">
            <div className="flex flex-wrap items-center gap-2">
              <span className="text-[10px] font-black uppercase tracking-[0.25em] text-amber-400">
                {isPunjabi ? 'ਕੇਂਦਰੀ ਸੁਪਰ ਐਡਮਿਨ ਸਲਾਈਡ ਕੰਟਰੋਲ' : 'Super Admin Slide Connection'}
              </span>
              <span className="text-white/30">•</span>
              <Badge variant="outline" className="text-[9px] font-black uppercase tracking-wider text-slate-300 border-white/20 bg-white/5 px-2 py-0.5">
                {isPunjabi ? currentSlide.categoryLabelPa : currentSlide.categoryLabelEn}
              </Badge>
              {currentSlide.badgeEn && (
                <Badge className="bg-amber-400 text-slate-950 text-[9px] font-black uppercase px-2 py-0.5">
                  {isPunjabi ? currentSlide.badgePa : currentSlide.badgeEn}
                </Badge>
              )}
            </div>
            <h1 className="text-2xl md:text-3xl font-black tracking-tight text-white flex items-center gap-2">
              {isPunjabi ? currentSlide.titlePa : currentSlide.titleEn}
            </h1>
            <p className="text-xs md:text-sm text-slate-300 font-medium max-w-3xl leading-relaxed">
              {isPunjabi ? currentSlide.descPa : currentSlide.descEn}
            </p>
          </div>
        </div>

        {/* QUICK SLIDE SELECTOR & ACTION */}
        <div className="flex flex-wrap items-center gap-2.5 relative z-10 shrink-0">
          <div className="flex items-center gap-2 bg-white/10 border border-white/15 backdrop-blur-md rounded-2xl px-3 py-1.5">
            <Layers className="h-4 w-4 text-amber-400" />
            <span className="text-[10px] font-black uppercase tracking-wider text-white/80">
              {isPunjabi ? 'ਸਲਾਈਡ ਬਦਲੋ' : 'Slide'}:
            </span>
            <Select value={activeTab} onValueChange={handleTabChange}>
              <SelectTrigger className="h-8 border-none bg-transparent text-white font-black text-xs focus:ring-0 w-[200px] md:w-[230px]">
                <SelectValue />
              </SelectTrigger>
              <SelectContent className="max-h-[380px] rounded-2xl border-slate-700 bg-slate-900 text-white">
                <div className="px-2 py-1.5 text-[9px] font-black uppercase tracking-widest text-amber-400">
                  {isPunjabi ? 'ਮੁੱਖ ਪ੍ਰਬੰਧਕੀ ਨਿਯਮ' : 'CORE GOVERNANCE'}
                </div>
                {SLIDES_META.filter((s) => s.category === 'core').map((s) => (
                  <SelectItem key={s.id} value={s.id} className="text-xs font-bold hover:bg-white/10 focus:bg-white/15">
                    {isPunjabi ? s.titlePa : s.titleEn}
                  </SelectItem>
                ))}
                <div className="px-2 py-1.5 text-[9px] font-black uppercase tracking-widest text-rose-400 mt-2 border-t border-white/10">
                  {isPunjabi ? 'ਸੁਰੱਖਿਆ ਅਤੇ ਨਿਯਮਾਵਲੀ' : 'SECURITY & POLICIES'}
                </div>
                {SLIDES_META.filter((s) => s.category === 'security').map((s) => (
                  <SelectItem key={s.id} value={s.id} className="text-xs font-bold hover:bg-white/10 focus:bg-white/15">
                    {isPunjabi ? s.titlePa : s.titleEn}
                  </SelectItem>
                ))}
                <div className="px-2 py-1.5 text-[9px] font-black uppercase tracking-widest text-sky-400 mt-2 border-t border-white/10">
                  {isPunjabi ? 'ਆਡਿਟ ਅਤੇ ਸਿਸਟਮ ਰਿਕਾਰਡ' : 'AUDIT & INFRASTRUCTURE'}
                </div>
                {SLIDES_META.filter((s) => s.category === 'infra').map((s) => (
                  <SelectItem key={s.id} value={s.id} className="text-xs font-bold hover:bg-white/10 focus:bg-white/15">
                    {isPunjabi ? s.titlePa : s.titleEn}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>

          <SeedDemoBranchButton />

          <Link href="/dashboard/surveys">
            <Button
              variant="outline"
              size="sm"
              className="h-9 rounded-xl border-white/20 bg-white/5 hover:bg-white/15 text-white text-xs font-bold gap-1.5"
            >
              <ClipboardList className="h-3.5 w-3.5 text-indigo-400" />
              <span>{isPunjabi ? 'ਫਾਰਮ / ਸਰਵੇਖਣ' : 'Surveys'}</span>
              <ExternalLink className="h-3 w-3 text-white/50" />
            </Button>
          </Link>
        </div>
      </div>

      {/* COMPACT INSTITUTIONAL STATS STRIP (Clean & Non-Intrusive) */}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
        {[
          [isPunjabi ? 'ਮੁੱਖ ਪ੍ਰਬੰਧਕ' : 'Central Administrators', admins.length, Users, 'text-blue-600', 'bg-blue-500/10'],
          [isPunjabi ? 'ਸ਼ਾਖਾਵਾਂ / ਗੁਰਦੁਆਰਾ ਦਫ਼ਤਰ' : 'Gurdwaras & Section Offices', branches.length, Building2, 'text-emerald-600', 'bg-emerald-500/10'],
          [isPunjabi ? 'ਰੋਕੇ ਗਏ ਖਾਤੇ' : 'Suspended Accounts', suspended.length, LockKeyhole, 'text-rose-600', 'bg-rose-500/10'],
          [isPunjabi ? 'ਬਕਾਇਆ ਸੱਦੇ' : 'Pending Invitations', pending.length, Mail, 'text-amber-600', 'bg-amber-500/10'],
        ].map(([label, count, Icon, textColor, bgColor]: any) => (
          <div
            key={label}
            className="rounded-2xl border bg-card/80 backdrop-blur-sm p-4 shadow-sm flex items-center justify-between transition-all hover:shadow-md"
          >
            <div>
              <p className="text-[10px] font-black uppercase tracking-wider text-muted-foreground">{label}</p>
              <span className="text-2xl font-black text-slate-900 dark:text-slate-100">{count}</span>
            </div>
            <div className={`rounded-xl p-2.5 ${bgColor}`}>
              <Icon className={`h-5 w-5 ${textColor}`} />
            </div>
          </div>
        ))}
      </div>

      {/* DEDICATED SINGLE-SLIDE WORKSPACE */}
      <div className="rounded-3xl border bg-card p-6 md:p-8 shadow-sm relative min-h-[520px]">
        {/* SLIDE 1: STAFF PORTAL */}
        {activeTab === 'staff_portal' && (
          <div className="space-y-4">
            <div className="bg-white dark:bg-slate-950 rounded-2xl p-6 border shadow-sm">
              <StaffSelfServiceDashboard />
            </div>
          </div>
        )}

        {/* SLIDE 2: CENTRAL SMTP ROOT CONTROL */}
        {activeTab === 'smtp_super_control' && (
          <div className="space-y-4">
            <SmtpSuperControl />
          </div>
        )}

        {/* SLIDE 3: WORKFLOW EVENT SMTP CONTROL */}
        {activeTab === 'workflow_smtp_control' && (
          <div className="space-y-4">
            <WorkflowSmtpControl />
          </div>
        )}

        {/* SLIDE 4: CENTRAL WORKFLOW & ROLE MANAGEMENT (Approvals) */}
        {activeTab === 'workflow_management' && (
          <div className="space-y-4">
            <WorkflowRoleManagement />
          </div>
        )}

        {/* SLIDE 5: ROOT WORKFLOW ENGINE */}
        {activeTab === 'root_engine' && (
          <div className="space-y-4">
            <RootWorkflowEngine />
          </div>
        )}

        {/* SLIDE 6: BRANCH OVERLORD */}
        {activeTab === 'branches' && (
          <div className="space-y-4">
            <BranchOverlordManager />
          </div>
        )}

        {/* SLIDE 7: AUDIT TRAIL */}
        {activeTab === 'activity_trail' && (
          <div className="space-y-4">
            <ActivityLogStream />
          </div>
        )}

        {/* SLIDE 8: DATABASE CONSOLE */}
        {activeTab === 'database' && (
          <div className="space-y-4">
            <FirebaseDatabaseManager />
          </div>
        )}

        {/* SLIDE 9: GLOBAL BROADCAST */}
        {activeTab === 'broadcast' && (
          <div className="space-y-4">
            <GlobalBroadcastManager />
          </div>
        )}

        {/* SLIDE 10: DEVICE IP TRACKER */}
        {activeTab === 'ip_tracking' && (
          <div className="space-y-4">
            <DeviceIpTracker />
          </div>
        )}

        {/* SLIDE 11: FYE ROLLOVER */}
        {activeTab === 'fye_rollover' && (
          <div className="space-y-4">
            <FYERollover />
          </div>
        )}

        {/* SLIDE 12: SECURITY GEO FENCE */}
        {activeTab === 'geo_fence' && (
          <div className="space-y-4">
            <SecurityGeoFence />
          </div>
        )}

        {/* SLIDE 13: REPORT BUILDER */}
        {activeTab === 'report_builder' && (
          <div className="space-y-4">
            <CustomReportBuilder />
          </div>
        )}

        {/* SLIDE 14: DISASTER RECOVERY */}
        {activeTab === 'disaster_recovery' && (
          <div className="space-y-4">
            <DisasterRecovery />
          </div>
        )}

        {/* SLIDE 15: ROLE MATRIX */}
        {activeTab === 'role_matrix' && (
          <div className="space-y-5 overflow-x-auto">
            <Heading icon={ShieldCheck} title="Role Slide Permissions (Global Master)" />
            <p className="text-xs text-muted-foreground mb-4">
              Configure global slide visibility for Institutional Admin and Branch Manager roles. Branch managers control visibility for staff in their own branch.
            </p>
            <div className="border rounded-2xl overflow-hidden bg-white dark:bg-slate-950">
              <table className="w-full text-left text-sm">
                <thead className="bg-muted/50 border-b">
                  <tr>
                    <th className="px-4 py-3 font-black uppercase text-xs tracking-wider text-muted-foreground">Slide / Module</th>
                    <th className="px-4 py-3 font-black uppercase text-xs tracking-wider text-center text-indigo-600">Institutional Admin</th>
                    <th className="px-4 py-3 font-black uppercase text-xs tracking-wider text-center text-teal-600">Branch Manager</th>
                  </tr>
                </thead>
                <tbody className="divide-y">
                  {[
                    { id: 'salary', label: 'Salary Desk & Audit' },
                    { id: 'advance', label: 'Advance Hub & Audit' },
                    { id: 'leave', label: 'Leave Hub' },
                    { id: 'procurement', label: 'Procurement Hub' },
                    { id: 'inventory', label: 'Inventory Management' },
                    { id: 'grant', label: 'Grant Portfolio' },
                    { id: 'brs', label: 'BRS Terminal' },
                    { id: 'cheque', label: 'Instrument Registry' },
                    { id: 'bank', label: 'Bank Registry' },
                    { id: 'report', label: 'Audit Reports' },
                    { id: 'budgets', label: 'Budget Builder' },
                    { id: 'fee', label: 'Fee Management' },
                    { id: 'communication', label: 'Communication Hub' },
                    { id: 'staff_dossiers', label: 'Staff Data' },
                    { id: 'user_permissions', label: 'User Permissions' },
                    { id: 'beneficiaries', label: 'Beneficiaries (Parties)' },
                    { id: 'configuration', label: 'Configuration (Settings)' },
                    { id: 'knowledge_base', label: 'Knowledge Base (Help)' },
                  ].map((slide) => (
                    <tr key={slide.id} className="hover:bg-muted/30 transition-colors">
                      <td className="px-4 py-3 font-bold text-slate-800 dark:text-slate-200">{slide.label}</td>
                      <td className="px-4 py-3 text-center">
                        <input
                          type="checkbox"
                          className="h-5 w-5 accent-indigo-600 rounded border-slate-300 cursor-pointer"
                          checked={
                            config.rolePermissions?.admin?.[slide.id] !== false &&
                            (slide.id !== 'budgets' || config.rolePermissions?.admin?.['budget'] !== false)
                          }
                          onChange={(e) => {
                            const newAdminPerms = { ...(config.rolePermissions?.admin || {}) };
                            newAdminPerms[slide.id] = e.target.checked;
                            if (slide.id === 'budgets') newAdminPerms['budget'] = e.target.checked;
                            if (slide.id === 'fee') newAdminPerms['feeManagement'] = e.target.checked;
                            updateConfig('rolePermissions', { ...config.rolePermissions, admin: newAdminPerms });
                          }}
                        />
                      </td>
                      <td className="px-4 py-3 text-center">
                        <input
                          type="checkbox"
                          className="h-5 w-5 accent-teal-600 rounded border-slate-300 cursor-pointer"
                          checked={
                            config.rolePermissions?.branch?.[slide.id] !== false &&
                            (slide.id !== 'budgets' || config.rolePermissions?.branch?.['budget'] !== false)
                          }
                          onChange={(e) => {
                            const newBranchPerms = { ...(config.rolePermissions?.branch || {}) };
                            newBranchPerms[slide.id] = e.target.checked;
                            if (slide.id === 'budgets') newBranchPerms['budget'] = e.target.checked;
                            if (slide.id === 'fee') newBranchPerms['feeManagement'] = e.target.checked;
                            updateConfig('rolePermissions', { ...config.rolePermissions, branch: newBranchPerms });
                          }}
                        />
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {/* SLIDE 16: UNIVERSAL DUAL 2FA */}
        {activeTab === 'auth' && (
          <div className="space-y-6">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b pb-4">
              <div>
                <Heading icon={LockKeyhole} title="Universal Dual 2FA Policy Tree" />
                <p className="text-xs text-muted-foreground mt-1">
                  Enforce Google SMTP OTP and Google Authenticator TOTP across sensitive operations in every module.
                </p>
              </div>
              <Button
                type="button"
                variant="outline"
                onClick={() => setTest2FaOpen(true)}
                className="rounded-xl border-amber-300 dark:border-amber-700 text-amber-700 dark:text-amber-300 hover:bg-amber-50 dark:hover:bg-amber-950 font-bold gap-2 self-start text-xs shadow-sm"
              >
                <Sparkles className="h-3.5 w-3.5 text-amber-500" /> Test Dual 2FA Dialog
              </Button>
            </div>

            {/* MASTER SYSTEM TOGGLE */}
            <div className="rounded-2xl border-2 border-primary/30 bg-primary/5 p-5 flex items-center justify-between shadow-sm">
              <div className="space-y-1 pr-4">
                <div className="flex items-center gap-2">
                  <span className="text-sm font-black uppercase tracking-wider text-primary">Master System Switch</span>
                  <Badge className="bg-primary text-white text-[9px] font-bold">Universal Security</Badge>
                </div>
                <p className="text-sm font-bold text-slate-900 dark:text-slate-100">
                  Enforce Universal Dual 2FA Engine Across SGPC Ledger
                </p>
                <p className="text-xs text-muted-foreground">
                  When enabled, functions selected below require dual verification (Gmail OTP or Google Authenticator TOTP).
                </p>
              </div>
              <Switch
                checked={config.twoFactorPolicies?.master2FAEnabled !== false}
                onCheckedChange={(v) => update2FaPolicy('master2FAEnabled', v)}
              />
            </div>

            {/* SESSION GRACE WINDOW */}
            <div className="rounded-2xl border p-4 bg-muted/20 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div>
                <Label className="text-xs font-black uppercase tracking-wider">Session Security Grace Period</Label>
                <p className="text-xs text-muted-foreground mt-0.5">
                  Remember authorization so verified administrators do not have to re-enter OTP for each rapid sub-action.
                </p>
              </div>
              <Select
                value={String(config.twoFactorPolicies?.sessionGraceMinutes ?? 10)}
                onValueChange={(v) => update2FaPolicy('sessionGraceMinutes', Number(v))}
              >
                <SelectTrigger className="w-[200px] rounded-xl font-bold text-xs bg-card">
                  <SelectValue placeholder="Grace period" />
                </SelectTrigger>
                <SelectContent className="rounded-xl">
                  <SelectItem value="0" className="text-xs font-bold">Require 2FA Every Action</SelectItem>
                  <SelectItem value="5" className="text-xs font-bold">5 Minutes Grace</SelectItem>
                  <SelectItem value="10" className="text-xs font-bold">10 Minutes (Recommended)</SelectItem>
                  <SelectItem value="15" className="text-xs font-bold">15 Minutes Grace</SelectItem>
                  <SelectItem value="30" className="text-xs font-bold">30 Minutes Grace</SelectItem>
                </SelectContent>
              </Select>
            </div>

            {/* THE HIERARCHICAL FUNCTION TREE */}
            <div className="space-y-3 pt-2">
              <p className="text-xs font-black uppercase tracking-widest text-muted-foreground">
                Function-Level Verification Branches (The 2FA Tree)
              </p>

              <div className="grid gap-3 sm:grid-cols-2">
                {/* Branch 1: Login */}
                <div className="rounded-2xl border p-4 bg-card hover:border-primary/40 transition-all flex items-start justify-between gap-3">
                  <div className="space-y-1">
                    <div className="flex items-center gap-1.5 text-xs font-bold text-slate-800 dark:text-slate-200">
                      <KeyRound className="h-4 w-4 text-primary" /> Session Login Dual 2FA
                    </div>
                    <p className="text-[11px] text-muted-foreground">
                      Require Gmail OTP or Google Authenticator when logging in to protected accounts.
                    </p>
                  </div>
                  <Switch
                    checked={config.twoFactorPolicies?.enforceOnLogin !== false}
                    onCheckedChange={(v) => update2FaPolicy('enforceOnLogin', v)}
                    disabled={!config.twoFactorPolicies?.master2FAEnabled}
                  />
                </div>

                {/* Branch 2: Payroll */}
                <div className="rounded-2xl border p-4 bg-card hover:border-primary/40 transition-all flex items-start justify-between gap-3">
                  <div className="space-y-1">
                    <div className="flex items-center gap-1.5 text-xs font-bold text-slate-800 dark:text-slate-200">
                      <ShieldCheck className="h-4 w-4 text-emerald-600" /> Payroll & Salary Disbursal
                    </div>
                    <p className="text-[11px] text-muted-foreground">
                      Require 2FA authorization before approving monthly salary bills or releasing payroll.
                    </p>
                  </div>
                  <Switch
                    checked={config.twoFactorPolicies?.payrollSalaryDisbursal !== false}
                    onCheckedChange={(v) => update2FaPolicy('payrollSalaryDisbursal', v)}
                    disabled={!config.twoFactorPolicies?.master2FAEnabled}
                  />
                </div>

                {/* Branch 3: Procurement */}
                <div className="rounded-2xl border p-4 bg-card hover:border-primary/40 transition-all flex items-start justify-between gap-3">
                  <div className="space-y-1">
                    <div className="flex items-center gap-1.5 text-xs font-bold text-slate-800 dark:text-slate-200">
                      <ShieldCheck className="h-4 w-4 text-blue-600" /> Purchase Orders & Payment Release
                    </div>
                    <p className="text-[11px] text-muted-foreground">
                      Require 2FA authorization when approving Purchase Orders (PO) or releasing vendor funds.
                    </p>
                  </div>
                  <Switch
                    checked={config.twoFactorPolicies?.procurementPOApproval !== false}
                    onCheckedChange={(v) => update2FaPolicy('procurementPOApproval', v)}
                    disabled={!config.twoFactorPolicies?.master2FAEnabled}
                  />
                </div>

                {/* Branch 4: Leave Override */}
                <div className="rounded-2xl border p-4 bg-card hover:border-primary/40 transition-all flex items-start justify-between gap-3">
                  <div className="space-y-1">
                    <div className="flex items-center gap-1.5 text-xs font-bold text-slate-800 dark:text-slate-200">
                      <ShieldCheck className="h-4 w-4 text-amber-600" /> Branch Executive Override of Leaves
                    </div>
                    <p className="text-[11px] text-muted-foreground">
                      Require 2FA authorization when a Branch Manager overrides HR duties on Stage 1 leaves.
                    </p>
                  </div>
                  <Switch
                    checked={config.twoFactorPolicies?.leaveExecutiveOverride !== false}
                    onCheckedChange={(v) => update2FaPolicy('leaveExecutiveOverride', v)}
                    disabled={!config.twoFactorPolicies?.master2FAEnabled}
                  />
                </div>

                {/* Branch 5: User Management */}
                <div className="rounded-2xl border p-4 bg-card hover:border-primary/40 transition-all flex items-start justify-between gap-3">
                  <div className="space-y-1">
                    <div className="flex items-center gap-1.5 text-xs font-bold text-slate-800 dark:text-slate-200">
                      <Users className="h-4 w-4 text-rose-600" /> User Account Deletion & Suspension
                    </div>
                    <p className="text-[11px] text-muted-foreground">
                      Require 2FA authorization before permanently deleting or suspending any user account.
                    </p>
                  </div>
                  <Switch
                    checked={config.twoFactorPolicies?.userAccountDeletion !== false}
                    onCheckedChange={(v) => update2FaPolicy('userAccountDeletion', v)}
                    disabled={!config.twoFactorPolicies?.master2FAEnabled}
                  />
                </div>

                {/* Branch 6: Super Admin Settings */}
                <div className="rounded-2xl border p-4 bg-card hover:border-primary/40 transition-all flex items-start justify-between gap-3">
                  <div className="space-y-1">
                    <div className="flex items-center gap-1.5 text-xs font-bold text-slate-800 dark:text-slate-200">
                      <Settings2 className="h-4 w-4 text-purple-600" /> Super Admin Policy Modification
                    </div>
                    <p className="text-[11px] text-muted-foreground">
                      Require 2FA authorization before committing changes to Super Admin policies or SMTP settings.
                    </p>
                  </div>
                  <Switch
                    checked={config.twoFactorPolicies?.superAdminPolicyChange !== false}
                    onCheckedChange={(v) => update2FaPolicy('superAdminPolicyChange', v)}
                    disabled={!config.twoFactorPolicies?.master2FAEnabled}
                  />
                </div>
              </div>
            </div>
          </div>
        )}

        {/* SLIDE 17: FEATURE FLAGS */}
        {activeTab === 'features' && (
          <div className="space-y-4">
            <Heading icon={Settings2} title="System Feature Flags" />
            <div className="grid gap-3 sm:grid-cols-2">
              {Object.entries(config.enabledFeatures).map(([key, value]) => (
                <Toggle
                  key={key}
                  label={key.replace(/[A-Z]/g, (l) => ` ${l}`).replace(/^./, (l) => l.toUpperCase())}
                  checked={value}
                  onChange={(v) => updateFeature(key, v)}
                />
              ))}
            </div>
          </div>
        )}

        {/* SLIDE 18: SECURITY & SESSIONS */}
        {activeTab === 'security' && (
          <div className="space-y-5">
            <Heading icon={LockKeyhole} title="System Security & Session Governance" />
            <div className="grid gap-4 sm:grid-cols-2">
              <Field label="Audit Retention Period (Days)">
                <Input
                  type="number"
                  value={config.auditLogRetentionDays}
                  onChange={(e) => updateConfig('auditLogRetentionDays', Number(e.target.value))}
                />
              </Field>
              <Field label="Session Inactivity Timeout (Minutes)">
                <Input
                  type="number"
                  min="5"
                  value={config.sessionTimeoutMinutes}
                  onChange={(e) => updateConfig('sessionTimeoutMinutes', Number(e.target.value))}
                />
              </Field>
            </div>
            <Toggle
              label="Log authentication and biometric event telemetry"
              checked={config.logAuthenticationEvents}
              onChange={(v) => updateConfig('logAuthenticationEvents', v)}
            />
            <Toggle
              label="Log all administrative and institutional user lifecycle actions"
              checked={config.logAllUserActions}
              onChange={(v) => updateConfig('logAllUserActions', v)}
            />
          </div>
        )}

        {/* BOTTOM SAVE BAR FOR SLIDES WITH EDITABLE POLICIES */}
        {isSecurityOrConfigSlide && (
          <div className="mt-8 pt-6 border-t flex flex-wrap items-center justify-between gap-4">
            <div className="flex items-center gap-2 text-xs text-muted-foreground font-medium">
              <ShieldCheck className="h-4 w-4 text-emerald-600" />
              <span>
                {isPunjabi
                  ? 'ਤਬਦੀਲੀਆਂ ਸੁਰੱਖਿਅਤ ਕਰਨ ਲਈ ਹੇਠਾਂ ਦਿੱਤੇ ਬਟਨ ਨੂੰ ਦਬਾਓ।'
                  : 'Changes to this slide require Super Admin authorization.'}
              </span>
            </div>
            <Button
              onClick={saveConfig}
              disabled={isSaving}
              className="gap-2 h-11 px-7 rounded-2xl font-black bg-primary text-white shadow-lg hover:shadow-xl transition-all active:scale-95"
            >
              <Save className="h-4 w-4" />
              {isSaving
                ? isPunjabi
                  ? 'ਸੁਰੱਖਿਅਤ ਕੀਤਾ ਜਾ ਰਿਹਾ ਹੈ...'
                  : 'Saving Policies...'
                : isPunjabi
                ? 'ਨੀਤੀਆਂ ਸੁਰੱਖਿਅਤ ਕਰੋ'
                : 'Save Slide Configuration'}
            </Button>
          </div>
        )}
      </div>

      {/* Live Test Modal */}
      <Universal2FADialog
        open={test2FaOpen}
        onOpenChange={setTest2FaOpen}
        actionTitle="Super Admin Security Verification Test"
        actionDescription="Testing live Google SMTP OTP & Authenticator TOTP verification pipeline."
        targetEmail={currentUserProfile?.email || 'babaajapalsingh@gmail.com'}
        totpSecret={currentUserProfile?.twoFactorSecret}
        onSuccess={() => {
          toast({
            title: 'Test Verification Succeeded 🟢',
            description: 'The Universal Dual 2FA verification pipeline is fully operational!',
          });
        }}
      />
    </div>
  );
}

function Heading({ icon: Icon, title }: { icon: typeof Mail; title: string }) {
  return (
    <div className="flex items-center gap-3">
      <Icon className="h-5 w-5 text-primary" />
      <h2 className="text-lg font-black">{title}</h2>
    </div>
  );
}

function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="space-y-2">
      <Label className="text-xs font-black uppercase tracking-wider">{label}</Label>
      {children}
    </div>
  );
}

function Toggle({ label, checked, onChange }: { label: string; checked: boolean; onChange: (value: boolean) => void }) {
  return (
    <div className="flex items-center justify-between rounded-xl border p-4">
      <Label className="font-bold">{label}</Label>
      <Switch checked={checked} onCheckedChange={onChange} />
    </div>
  );
}

export default function SuperAdminPage() {
  return (
    <Suspense
      fallback={
        <div className="flex h-[60svh] w-full items-center justify-center">
          <div className="flex flex-col items-center gap-4 text-slate-900 dark:text-slate-100">
            <Loader2 className="h-10 w-10 animate-spin text-primary opacity-30" />
            <p className="text-[10px] font-black uppercase tracking-[0.2em] text-muted-foreground animate-pulse">
              Loading Super Admin Control Plane...
            </p>
          </div>
        </div>
      }
    >
      <SuperAdminPageContent />
    </Suspense>
  );
}
