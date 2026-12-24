'use client';

import * as React from 'react';
import { useData } from '@/context/data-context';
import { useLanguage } from '@/context/language-context';
import { cn } from '@/lib/utils';
import { Card, CardContent, CardDescription, CardHeader, CardTitle, CardFooter } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Badge } from '@/components/ui/badge';
import { Textarea } from '@/components/ui/textarea';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Switch } from '@/components/ui/switch';
import { Progress } from '@/components/ui/progress';
import { useToast } from '@/hooks/use-toast';
import { GoogleFormsIntegrationCard } from './google-forms-integration-card';
import {
  ClipboardList,
  Plus,
  Search,
  Download,
  Printer,
  Calendar,
  Building2,
  CheckCircle2,
  Clock,
  AlertTriangle,
  FileText,
  Trash2,
  Eye,
  Send,
  Save,
  RotateCcw,
  Sparkles,
  Paperclip,
  Check,
  ChevronRight,
  Filter,
  BarChart3,
  Layers,
  ArrowUpDown,
  BookOpen,
  Share2,
  FileCheck2,
  UploadCloud,
  FileSpreadsheet,
  ExternalLink,
  Cloud,
} from 'lucide-react';
import type {
  SurveyForm,
  SurveyQuestion,
  SurveyQuestionType,
  SurveyResponse,
  SurveyRepeatFrequency,
  SurveyAttachment,
} from '@/lib/types';
import {
  getSurveys,
  saveSurvey,
  deleteSurvey,
  getSurveyResponses,
  saveSurveyResponse,
  exportSurveyResponsesCSV,
  clearAllSurveyData,
  PREBUILT_SURVEY_TEMPLATES,
} from '@/lib/surveys-store';

function StaffSurveyRows({
  survey,
  responses,
  statusFilter,
  onView,
}: {
  survey: SurveyForm;
  responses: SurveyResponse[];
  statusFilter: string;
  onView: (resp: SurveyResponse) => void;
}) {
  const staffRows = responses.filter((r) => r.surveyId === survey.id);
  const filtered =
    statusFilter === 'all'
      ? staffRows
      : staffRows.filter((r) =>
          statusFilter === 'submitted'
            ? r.status === 'submitted'
            : statusFilter === 'draft'
              ? r.status === 'draft'
              : r.status !== 'submitted'
        );
  if (!filtered.length) {
    return (
      <TableRow>
        <TableCell colSpan={8} className="text-center py-8 text-xs text-muted-foreground">
          No staff responses yet. Staff members of this branch fill the form from their login.
        </TableCell>
      </TableRow>
    );
  }
  return (
    <>
      {filtered.map((resp) => (
        <TableRow
          key={resp.id}
          className="hover:bg-slate-50 dark:hover:bg-slate-900/50 transition-colors text-xs cursor-pointer group"
          onClick={() => onView(resp)}
        >
          <TableCell className="font-bold py-3.5">
            <div className="flex items-center gap-2.5">
              <div
                className={`h-2.5 w-2.5 rounded-full ${
                  resp.status === 'submitted'
                    ? 'bg-emerald-500 ring-2 ring-emerald-300'
                    : 'bg-amber-400'
                }`}
              />
              <div>
                <p className="font-bold text-slate-900 dark:text-slate-100 group-hover:text-indigo-600 transition-colors">
                  {(resp as any).staffName || resp.submittedByName || 'Staff Member'}
                </p>
                <p className="text-[10px] text-slate-400 font-mono">{resp.branchName}</p>
              </div>
            </div>
          </TableCell>
          <TableCell className="text-center">
            {resp.status === 'submitted' ? (
              <Badge className="bg-emerald-500/15 text-emerald-700 dark:text-emerald-400 border-emerald-300 font-black text-[11px] gap-1 px-2.5 py-0.5">
                ✅ Completed
              </Badge>
            ) : (
              <Badge className="bg-amber-500/15 text-amber-700 dark:text-amber-400 border-amber-300 font-bold text-[11px] gap-1 px-2.5 py-0.5">
                📝 Draft
              </Badge>
            )}
          </TableCell>
          {survey.questions.slice(0, 4).map((q) => {
            const ans = resp?.answers?.[q.id];
            let displayVal = '—';
            if (ans !== undefined && ans !== null && ans !== '') {
              if (typeof ans === 'boolean') displayVal = ans ? 'Yes' : 'No';
              else if (Array.isArray(ans)) displayVal = ans.join(', ');
              else displayVal = String(ans);
            }
            return (
              <TableCell key={q.id} className="text-center font-bold text-slate-700 dark:text-slate-300">
                <span className="px-2 py-1 rounded-lg bg-slate-100 dark:bg-slate-800">{displayVal}</span>
              </TableCell>
            );
          })}
          <TableCell className="text-center font-medium text-slate-500">
            {resp.submittedAt ? new Date(resp.submittedAt).toLocaleDateString() : '—'}
          </TableCell>
          <TableCell className="text-right">
            <span className="text-[11px] font-bold text-indigo-600">View →</span>
          </TableCell>
        </TableRow>
      ))}
    </>
  );
}

export function SurveysClient() {
  const { isPunjabi } = useLanguage();
  const { toast } = useToast();
  const {
    currentUserRole,
    currentUserProfile,
    currentUser,
    branches,
    safeNonAdminUsers,
    selectedUserIdForAdmin,
    isSuperAdmin,
  } = useData();

  // Role detection
  const userEmail = (currentUser?.email || currentUserProfile?.email || '').toLowerCase().trim();
  const isCentralAdmin = userEmail === 'iadesgpc@gmail.com';
  const effectiveRole = currentUserRole || currentUserProfile?.role || (isCentralAdmin ? 'admin' : 'user');
  const isSuper = isSuperAdmin || ['superadmin', 'super-admin', 'super_admin'].includes(String(effectiveRole || '').toLowerCase());
  const normalizedRole = String(effectiveRole || '').toLowerCase().replace(/[\s-]+/g, '_');
  const isAdmin = isSuper || ['admin', 'superadmin', 'super_admin', 'head_office', 'secretary', 'secretary_education', 'assistant_director', 'executive'].includes(normalizedRole) || isCentralAdmin;
  const isBranchUser = !isAdmin && (effectiveRole === 'branch' || effectiveRole === 'user');

  // Resolved branch ID for current user
  const resolvedBranch = React.useMemo(
    () =>
      (branches || []).find(
        (branch: any) =>
          branch.id === currentUserProfile?.branchId ||
          branch.code === currentUserProfile?.branchId ||
          branch.id === currentUserProfile?.branchCode ||
          branch.code === currentUserProfile?.branchCode,
      ),
    [branches, currentUserProfile?.branchId, currentUserProfile?.branchCode],
  );
  const currentBranchId = String(
    currentUserProfile?.branchId || currentUserProfile?.branchCode || currentUser?.uid || 'branch_default',
  );
  const currentBranchName = String(
    (resolvedBranch as any)?.name ||
      (resolvedBranch as any)?.branchName ||
      currentUserProfile?.branchName ||
      currentUserProfile?.displayName ||
      currentUser?.displayName ||
      'My Branch / School',
  );

  // State
  const [activeTab, setActiveTab] = React.useState<string>('forms');
  const [surveys, setSurveys] = React.useState<SurveyForm[]>([]);
  const [responses, setResponses] = React.useState<SurveyResponse[]>([]);
  const [isLoading, setIsLoading] = React.useState<boolean>(true);
  const [isSyncingGoogleResponses, setIsSyncingGoogleResponses] = React.useState<boolean>(false);
  const [googleFormResponses, setGoogleFormResponses] = React.useState<any[]>([]);
  const [googleResponseBranchSelections, setGoogleResponseBranchSelections] = React.useState<Record<string, string>>({});
  const [verifyingGoogleResponseId, setVerifyingGoogleResponseId] = React.useState<string>('');

  // Search & Filtering
  const [searchQuery, setSearchQuery] = React.useState<string>('');
  const [statusFilter, setStatusFilter] = React.useState<'all' | 'submitted' | 'pending' | 'draft'>('all');
  const [categoryFilter, setCategoryFilter] = React.useState<string>('all');
  const [selectedSurveyId, setSelectedSurveyId] = React.useState<string>('');

  // Form filling modal state
  const [fillSurveyModalOpen, setFillSurveyModalOpen] = React.useState<boolean>(false);
  const [activeFillSurvey, setActiveFillSurvey] = React.useState<SurveyForm | null>(null);
  const [activeFillAnswers, setActiveFillAnswers] = React.useState<Record<string, any>>({});
  const [activeFillAttachments, setActiveFillAttachments] = React.useState<Record<string, SurveyAttachment[]>>({});
  const [activeResponseStatus, setActiveResponseStatus] = React.useState<'draft' | 'submitted'>('draft');
  const [isSubmittingResponse, setIsSubmittingResponse] = React.useState<boolean>(false);

  // Response viewer modal
  const [viewResponseModalOpen, setViewResponseModalOpen] = React.useState<boolean>(false);
  const [viewingResponse, setViewingResponse] = React.useState<{
    branchId: string;
    branchName: string;
    response?: SurveyResponse;
    survey?: SurveyForm;
  } | null>(null);

  // Form builder state
  const [builderId, setBuilderId] = React.useState<string>('');
  const [builderAudience, setBuilderAudience] = React.useState<'branches' | 'staff'>('branches');
  const [builderTitle, setBuilderTitle] = React.useState<string>('');
  const [builderPunjabiTitle, setBuilderPunjabiTitle] = React.useState<string>('');
  const [builderDescription, setBuilderDescription] = React.useState<string>('');
  const [builderInstructions, setBuilderInstructions] = React.useState<string>('');
  const [builderCategory, setBuilderCategory] = React.useState<'Infrastructure' | 'Academic' | 'Audit & Inventory' | 'Religious & Langar' | 'General'>('Infrastructure');
  const [builderDeadline, setBuilderDeadline] = React.useState<string>('');
  const [builderRepeat, setBuilderRepeat] = React.useState<SurveyRepeatFrequency>('none');
  const [builderTargetAll, setBuilderTargetAll] = React.useState<boolean>(true);
  const [builderTargetBranches, setBuilderTargetBranches] = React.useState<string[]>([]);
  const [builderQuestions, setBuilderQuestions] = React.useState<SurveyQuestion[]>([]);

  // Available branches list
  const availableBranches = React.useMemo(() => {
    const seen = new Set<string>();
    const registered = (branches || [])
      .map((branch: any) => ({
        id: String(branch.id || branch.code || ""),
        name: String(branch.name || branch.branchName || branch.code || branch.id || "Branch Office"),
        email: String(branch.email || ""),
      }))
      .filter((branch) => Boolean(branch.id) && !seen.has(branch.id) && Boolean(seen.add(branch.id)));
    if (registered.length > 0) return registered;
    // Fall back to branch-scoped directory accounts only when no branch register is loaded.
    const fromDirectory = new Map<string, { id: string; name: string; email: string }>();
    for (const user of safeNonAdminUsers || []) {
      if (!user.branchId || fromDirectory.has(user.branchId)) continue;
      fromDirectory.set(user.branchId, {
        id: user.branchId,
        name: user.branchName || user.displayName || user.email || "Branch Office",
        email: user.email || "",
      });
    }
    return Array.from(fromDirectory.values());
  }, [branches, safeNonAdminUsers]);

  // Load surveys and responses
  const refreshData = React.useCallback(async () => {
    setIsLoading(true);
    try {
      const [allSurveys, allResponses] = await Promise.all([
        getSurveys(),
        getSurveyResponses(),
      ]);
      setSurveys(allSurveys);
      let combinedResponses: SurveyResponse[] = [...allResponses];
      const selectedGoogleSurvey = selectedSurveyId
        ? allSurveys.find((survey) => survey.id === selectedSurveyId && survey.googleFormId)
        : allSurveys.find((survey) => Boolean(survey.googleFormId));
      if (selectedGoogleSurvey && currentUser) {
        try {
          const idToken = await currentUser.getIdToken();
          const response = await fetch(`/api/forms/google/responses?branchId=${encodeURIComponent(isAdmin ? 'central' : currentBranchId)}&surveyId=${encodeURIComponent(selectedGoogleSurvey.id)}`, {
            headers: { Authorization: `Bearer ${idToken}` },
            cache: 'no-store',
          });
          const result = await response.json().catch(() => ({}));
          const remoteRows = response.ok && result.success && Array.isArray(result.responses) ? result.responses : [];
          setGoogleFormResponses(remoteRows);
          const verifiedRows: SurveyResponse[] = remoteRows
            .filter((item: any) => item.branchVerificationStatus === 'verified' && item.verifiedBranchId)
            .map((item: any) => ({
              id: `google_${item.documentId}`,
              surveyId: selectedGoogleSurvey.id,
              branchId: String(item.verifiedBranchId),
              branchName: String(item.verifiedBranchName || item.verifiedBranchId),
              status: 'submitted' as const,
              answers: Object.fromEntries(Object.entries(item.answers || {}).map(([key, value]: [string, any]) => [key, Array.isArray(value) && value.length === 1 ? value[0] : value])),
              submittedBy: String(item.respondentEmail || item.documentId),
              submittedByName: String(item.respondentEmail || 'Google Forms respondent'),
              submittedByRole: 'google_forms',
              notes: 'Imported from Google Forms; branch identity verified by Head Office.',
              createdAt: String(item.createTime || item.lastSubmittedTime || new Date().toISOString()),
              updatedAt: String(item.syncedAt || new Date().toISOString()),
              submittedAt: String(item.lastSubmittedTime || item.createTime || new Date().toISOString()),
            }));
          combinedResponses = [...verifiedRows, ...allResponses];
        } catch (googleError) {
          console.warn('Google Forms responses could not be loaded:', googleError);
          setGoogleFormResponses([]);
        }
      } else {
        setGoogleFormResponses([]);
      }
      setResponses(combinedResponses);

      if (allSurveys.length > 0 && !selectedSurveyId) {
        setSelectedSurveyId(allSurveys[0].id);
      }
    } catch (err) {
      console.error('Failed to load surveys:', err);
    } finally {
      setIsLoading(false);
    }
  }, [selectedSurveyId, currentUser, isAdmin, currentBranchId]);

  React.useEffect(() => {
    refreshData();
  }, [refreshData]);

  // Target survey currently selected in responses tab
  const currentSelectedSurvey = React.useMemo(() => {
    return surveys.find((s) => s.id === selectedSurveyId) || surveys[0] || null;
  }, [surveys, selectedSurveyId]);

  const effectiveRoleLower = String(effectiveRole || '').toLowerCase();
  // Staff-level login: directory user linked to a roster employee (role user/staff) — fills branch staff forms.
  const staffBranchId = currentUserProfile?.branchId || currentBranchId;
  const staffKey = currentUser?.uid || currentUserProfile?.uid || userEmail || 'staff_self';
  const staffName = currentUserProfile?.displayName || currentUser?.displayName || currentUserProfile?.email || userEmail || 'Staff Member';
  const isStaffUser = !isAdmin && !isBranchUser && ['user', 'staff'].includes(effectiveRoleLower);
  const canBuildForms = isAdmin || isBranchUser;

  // Filtered surveys list for "My Forms" tab
  const visibleSurveys = React.useMemo(() => {
    return surveys.filter((s) => {
      const audience = (s as any).audience || 'branches';
      if (isStaffUser) {
        // Staff login: only staff-audience forms of own branch.
        if (audience !== 'staff') return false;
        const owner = (s as any).ownerBranchId;
        if (owner && owner !== staffBranchId) return false;
        if (s.status === 'draft') return false;
        return true;
      }
      if (!isAdmin) {
        // Branch login: admin branch-forms targeted to it + own staff-forms.
        if (audience === 'staff') {
          const owner = (s as any).ownerBranchId;
          if (owner && owner !== currentBranchId) return false;
          if (s.status === 'draft') return false;
          return true;
        }
        // Branch user: only assigned surveys
        const isTargeted = s.targetBranchIds.includes('all') || s.targetBranchIds.includes(currentBranchId);
        if (!isTargeted || s.status === 'draft') return false;
      }
      if (categoryFilter === 'staff') {
        const text = (s.title + ' ' + (s.description || '') + ' ' + (s.category || '')).toLowerCase();
        return text.includes('staff') || text.includes('employee') || text.includes('biometric') || text.includes('teacher') || text.includes('hr');
      }
      if (categoryFilter === 'inspection') {
        const text = (s.title + ' ' + (s.description || '') + ' ' + (s.category || '')).toLowerCase();
        return text.includes('infrastructure') || text.includes('building') || text.includes('inspect') || text.includes('safety') || text.includes('cctv');
      }
      if (categoryFilter === 'finance') {
        const text = (s.title + ' ' + (s.description || '') + ' ' + (s.category || '')).toLowerCase();
        return text.includes('fee') || text.includes('account') || text.includes('audit') || text.includes('bank') || text.includes('cash');
      }
      if (categoryFilter === 'pending') {
        if ((s as any).audience === 'staff' && isStaffUser) {
          const mine = responses.find(
            (r) => r.surveyId === s.id && r.branchId === staffBranchId && (r as any).staffKey === staffKey
          );
          return !mine || mine.status === 'draft';
        }
        const resp = responses.find((r) => r.surveyId === s.id && r.branchId === currentBranchId);
        return !resp || resp.status === 'draft';
      }
      return true;
    });
  }, [surveys, isAdmin, isBranchUser, isStaffUser, currentBranchId, staffBranchId, staffKey, categoryFilter, responses]);

  // Helper: check response status for a specific branch & survey
  const getBranchResponse = React.useCallback(
    (surveyId: string, branchId: string): SurveyResponse | undefined => {
      return responses.find((r) => r.surveyId === surveyId && r.branchId === branchId);
    },
    [responses]
  );

  // Helper: check if survey is overdue
  const isSurveyOverdue = (deadlineStr: string) => {
    if (!deadlineStr) return false;
    const deadline = new Date(deadlineStr).getTime();
    return deadline < Date.now();
  };

  // Open Form Filler for current branch / staff member
  const handleOpenFillForm = (survey: SurveyForm) => {
    setActiveFillSurvey(survey);
    const audience = (survey as any).audience || 'branches';
    const branch = audience === 'staff' && isStaffUser ? staffBranchId : currentBranchId;
    const existing =
      audience === 'staff' && isStaffUser
        ? responses.find((r) => r.surveyId === survey.id && r.branchId === branch && (r as any).staffKey === staffKey)
        : getBranchResponse(survey.id, branch);
    if (existing) {
      setActiveFillAnswers({ ...existing.answers });
      setActiveFillAttachments({ ...(existing.attachments || {}) });
      setActiveResponseStatus(existing.status);
    } else {
      setActiveFillAnswers({});
      setActiveFillAttachments({});
      setActiveResponseStatus('draft');
    }
    setFillSurveyModalOpen(true);
  };

  // Save Response (Draft or Submit)
  const handleSaveResponse = async (status: 'draft' | 'submitted') => {
    if (!activeFillSurvey) return;

    // If submitting, validate required fields
    if (status === 'submitted') {
      const missingRequired = activeFillSurvey.questions.filter((q) => {
        if (!q.required) return false;
        const val = activeFillAnswers[q.id];
        if (val === undefined || val === null || val === '') return true;
        if (q.type === 'checkbox' && Array.isArray(val) && val.length === 0) return true;
        return false;
      });

      if (missingRequired.length > 0) {
        toast({
          title: isPunjabi ? 'ਅਧੂਰੇ ਪ੍ਰਸ਼ਨ' : 'Required Questions Missing',
          description: isPunjabi
            ? `ਕਿਰਪਾ ਕਰਕੇ ਸਾਰੇ ਜ਼ਰੂਰੀ ਪ੍ਰਸ਼ਨ ਭਰੋ: "${missingRequired[0].label}"`
            : `Please answer required question: "${missingRequired[0].label}"`,
          variant: 'destructive',
        });
        return;
      }
    }

    setIsSubmittingResponse(true);
    try {
      const audience = ((activeFillSurvey as any).audience || 'branches') as 'branches' | 'staff';
      const branch = audience === 'staff' && isStaffUser ? staffBranchId : currentBranchId;
      const branchLabel = audience === 'staff' && isStaffUser ? currentBranchName : currentBranchName;
      const respId =
        audience === 'staff' && isStaffUser
          ? `${activeFillSurvey.id}_${branch}_${staffKey}`
          : `${activeFillSurvey.id}_${branch}`;
      const payload: SurveyResponse = {
        id: respId,
        surveyId: activeFillSurvey.id,
        branchId: branch,
        branchName: branchLabel,
        ...(audience === 'staff' && isStaffUser ? { staffKey, staffName } : {}),
        status,
        answers: activeFillAnswers,
        attachments: activeFillAttachments,
        submittedBy: currentUser?.uid || 'branch_user',
        submittedByName: (audience === 'staff' && isStaffUser ? staffName : currentUserProfile?.displayName || currentUser?.displayName || 'Branch Staff') as string,
        submittedByRole: effectiveRole,
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString(),
        submittedAt: status === 'submitted' ? new Date().toISOString() : undefined,
      };

      await saveSurveyResponse(payload);
      await refreshData();

      toast({
        title: status === 'submitted'
          ? (isPunjabi ? 'ਸਰਵੇਖਣ ਜਮ੍ਹਾਂ ਹੋ ਗਿਆ ✅' : 'Survey Submitted Successfully ✅')
          : (isPunjabi ? 'ਡਰਾਫਟ ਸੁਰੱਖਿਅਤ ਹੋਇਆ 📝' : 'Draft Saved 📝'),
        description: status === 'submitted'
          ? (isPunjabi ? 'ਤੁਹਾਡਾ ਜਵਾਬ ਕੇਂਦਰੀ ਦਫ਼ਤਰ ਨੂੰ ਭੇਜ ਦਿੱਤਾ ਗਿਆ ਹੈ।' : 'Your response has been recorded and submitted to Head Office.')
          : (isPunjabi ? 'ਤੁਸੀਂ ਬਾਅਦ ਵਿੱਚ ਇਸਨੂੰ ਮੁਕੰਮਲ ਕਰ ਸਕਦੇ ਹੋ।' : 'You can return and finish your submission before the deadline.'),
      });

      setFillSurveyModalOpen(false);
    } catch (err: unknown) {
      toast({
        title: 'Error Saving Response',
        description: (err instanceof Error ? err.message : String(err)) || 'Could not record survey response.',
        variant: 'destructive',
      });
    } finally {
      setIsSubmittingResponse(false);
    }
  };

  // Mock / Local File Uploader
  const handleFileUpload = (questionId: string, e: React.ChangeEvent<HTMLInputElement>) => {
    const files = e.target.files;
    if (!files || files.length === 0) return;

    const file = files[0];
    const newAttachment: SurveyAttachment = {
      name: file.name,
      size: file.size,
      type: file.type,
      uploadedAt: new Date().toISOString(),
      dataUrl: URL.createObjectURL(file),
    };

    setActiveFillAttachments((prev) => {
      const currentList = prev[questionId] || [];
      return {
        ...prev,
        [questionId]: [...currentList, newAttachment],
      };
    });

    toast({
      title: isPunjabi ? 'ਫਾਈਲ ਅੱਪਲੋਡ ਹੋਈ' : 'File Attached',
      description: `${file.name} (${(file.size / 1024).toFixed(1)} KB)`,
    });
  };

  // Pre-load Form Builder with Template or Blank
  const initFormBuilder = (template?: typeof PREBUILT_SURVEY_TEMPLATES[0]) => {
    if (template) {
      setBuilderId(`srv_${Date.now()}`);
      setBuilderAudience(((template as any).audience || 'branches') as 'branches' | 'staff');
      setBuilderTitle(template.title);
      setBuilderPunjabiTitle(template.punjabiTitle || '');
      setBuilderDescription(template.description);
      setBuilderInstructions(template.instructions || '');
      setBuilderCategory(template.category || 'Infrastructure');
      setBuilderDeadline(template.deadline);
      setBuilderRepeat(template.repeatFrequency || 'none');
      setBuilderTargetAll(template.targetBranchIds.includes('all'));
      setBuilderTargetBranches(template.targetBranchIds.filter((id) => id !== 'all'));
      setBuilderQuestions([...template.questions]);
    } else {
      setBuilderId(`srv_${Date.now()}`);
      // Branch logins default to staff forms; admins default to branch forms.
      setBuilderAudience(isAdmin ? 'branches' : 'staff');
      setBuilderTitle('');
      setBuilderPunjabiTitle('');
      setBuilderDescription('');
      setBuilderInstructions('');
      setBuilderCategory('Infrastructure');
      setBuilderDeadline(new Date(Date.now() + 14 * 24 * 60 * 60 * 1000).toISOString().split('T')[0]);
      setBuilderRepeat('none');
      setBuilderTargetAll(true);
      setBuilderTargetBranches([]);
      setBuilderQuestions([
        {
          id: `q_1`,
          type: 'text',
          label: 'Primary Reporting Question',
          punjabiLabel: 'ਮੁੱਖ ਸਵਾਲ',
          required: true,
          placeholder: 'Enter response...',
        },
      ]);
    }
    setActiveTab('builder');
  };

  // Add Question to Form Builder
  const handleAddQuestion = (type: SurveyQuestionType = 'text') => {
    const qCount = builderQuestions.length + 1;
    const newQ: SurveyQuestion = {
      id: `q_${Date.now()}_${qCount}`,
      type,
      label: `Question ${qCount}`,
      required: true,
      placeholder: type === 'number' ? 'e.g. 100' : 'Enter response...',
      options: ['radio', 'dropdown', 'checkbox'].includes(type) ? ['Option 1', 'Option 2', 'Option 3'] : undefined,
    };
    setBuilderQuestions([...builderQuestions, newQ]);
  };

  // Save Form from Builder
  const handleSaveFormBuilder = async (publish: boolean = true) => {
    if (!isAdmin && builderAudience !== 'staff') {
      toast({
        title: 'Branch forms are staff-only',
        description: 'Branch login can only create Branch → Staff forms. Admin creates Admin → Branch forms.',
        variant: 'destructive',
      });
      return;
    }
    if (!builderTitle.trim()) {
      toast({
        title: isPunjabi ? 'ਟਾਈਟਲ ਲਾਜ਼ਮੀ ਹੈ' : 'Title Required',
        description: isPunjabi ? 'ਕਿਰਪਾ ਕਰਕੇ ਫਾਰਮ ਦਾ ਟਾਈਟਲ ਦਰਜ ਕਰੋ।' : 'Please enter a title for the survey form.',
        variant: 'destructive',
      });
      return;
    }

    if (builderQuestions.length === 0) {
      toast({
        title: isPunjabi ? 'ਪ੍ਰਸ਼ਨ ਸ਼ਾਮਲ ਕਰੋ' : 'Add Questions',
        description: isPunjabi ? 'ਘੱਟੋ-ਘੱਟ ਇੱਕ ਪ੍ਰਸ਼ਨ ਸ਼ਾਮਲ ਕਰੋ।' : 'Please add at least one question to the survey.',
        variant: 'destructive',
      });
      return;
    }

    const audience = builderAudience;
    const newForm: SurveyForm = {
      id: builderId || `srv_${Date.now()}`,
      title: builderTitle.trim(),
      punjabiTitle: builderPunjabiTitle.trim() || undefined,
      description: builderDescription.trim(),
      instructions: builderInstructions.trim() || undefined,
      category: builderCategory,
      audience,
      createdByRole: (isAdmin ? 'admin' : 'branch') as any,
      ownerBranchId: audience === 'staff' ? currentBranchId : undefined,
      ownerBranchName: audience === 'staff' ? currentBranchName : undefined,
      deadline: builderDeadline || new Date(Date.now() + 14 * 24 * 60 * 60 * 1000).toISOString().split('T')[0],
      repeatFrequency: builderRepeat,
      status: publish ? 'published' : 'draft',
      targetBranchIds: isAdmin ? (builderTargetAll ? ['all'] : builderTargetBranches) : [currentBranchId],
      questions: builderQuestions,
      createdBy: currentUser?.uid || 'admin',
      createdByName: currentUserProfile?.displayName || 'SGPC Ledger Central Office',
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    };

    try {
      const existingLinkedForm = surveys.find((item) => item.id === newForm.id && item.googleFormId);
      const idToken = await currentUser?.getIdToken();
      if (!idToken) throw new Error('Your session has expired. Sign in again before creating a Google Form.');
      const googleResponse = await fetch(existingLinkedForm ? '/api/forms/google/update' : '/api/forms/google/create', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${idToken}` },
        body: JSON.stringify({ branchId: isAdmin ? 'central' : currentBranchId, survey: newForm }),
      });
      const googleResult = await googleResponse.json().catch(() => ({}));
      if (!googleResponse.ok || !googleResult.success) {
        throw new Error(googleResult.error || 'Google Forms could not create or update this form.');
      }
      const linkedForm: SurveyForm = {
        ...newForm,
        provider: 'google_forms',
        googleFormId: googleResult.formId,
        googleFormUrl: googleResult.responderUri,
        googleEditorUrl: googleResult.editorUri,
        googleConnectionId: googleResult.connectionId,
        googleQuestionIdMap: googleResult.questionIdMap || {},
        googleItemIdMap: googleResult.itemIdMap || {},
        googleSyncStatus: 'pending',
      };
      await saveSurvey(linkedForm);
      await refreshData();
      setSelectedSurveyId(newForm.id);

      toast({
        title: publish
          ? (isPunjabi ? 'ਫਾਰਮ ਜਾਰੀ ਕੀਤਾ ਗਿਆ 🚀' : 'Survey Published 🚀')
          : (isPunjabi ? 'ਫਾਰਮ ਡਰਾਫਟ ਸੇਵ ਹੋਇਆ 📝' : 'Form Draft Saved 📝'),
        description: isPunjabi
          ? `ਫਾਰਮ "${newForm.title}" ਸ਼ਾਖਾਵਾਂ ਨੂੰ ਉਪਲਬਧ ਹੋ ਗਿਆ ਹੈ।`
          : `Survey "${newForm.title}" is now active and ready for branch responses.`,
      });

      setActiveTab('forms');
    } catch (err: unknown) {
      toast({
        title: 'Error Saving Form',
        description: (err instanceof Error ? err.message : String(err)) || 'Could not save survey form.',
        variant: 'destructive',
      });
    }
  };

  // Delete Form
  const handleDeleteSurvey = async (surveyId: string, title: string) => {
    if (!confirm(`Are you sure you want to delete survey "${title}"? This cannot be undone.`)) return;
    try {
      await deleteSurvey(surveyId);
      await refreshData();
      toast({
        title: isPunjabi ? 'ਫਾਰਮ ਮਿਟਾਇਆ ਗਿਆ' : 'Survey Deleted',
        description: `"${title}" has been removed.`,
      });
    } catch (err: unknown) {
      toast({
        title: 'Delete Failed',
        description: (err instanceof Error ? err.message : String(err)),
        variant: 'destructive',
      });
    }
  };

  const handleSyncGoogleResponses = async () => {
    if (!currentSelectedSurvey?.googleFormId) return;
    setIsSyncingGoogleResponses(true);
    try {
      const idToken = await currentUser?.getIdToken();
      if (!idToken) throw new Error('Sign in again to synchronize Google Forms responses.');
      const response = await fetch('/api/forms/google/sync', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${idToken}` },
        body: JSON.stringify({ branchId: isAdmin ? 'central' : currentBranchId, surveyId: currentSelectedSurvey.id }),
      });
      const result = await response.json().catch(() => ({}));
      if (!response.ok || !result.success) throw new Error(result.error || 'Google Forms response synchronization failed.');
      await refreshData();
      toast({
        title: 'Google Forms synchronized',
        description: `${result.synced} responses synchronized from ${result.total} Google Forms submissions. Branch identity remains unverified until matched to SGPC records.`,
      });
    } catch (error: unknown) {
      toast({ title: 'Synchronization failed', description: (error instanceof Error ? error.message : String(error)) || 'Could not synchronize Google Forms responses.', variant: 'destructive' });
    } finally {
      setIsSyncingGoogleResponses(false);
    }
  };

  const handleVerifyGoogleResponse = async (responseDocumentId: string) => {
    const branchId = googleResponseBranchSelections[responseDocumentId];
    if (!branchId) {
      toast({ title: 'Select a branch', description: 'Choose the verified SGPC Ledger branch before approving this response.', variant: 'destructive' });
      return;
    }
    setVerifyingGoogleResponseId(responseDocumentId);
    try {
      const idToken = await currentUser?.getIdToken();
      if (!idToken) throw new Error('Sign in again to verify this response.');
      const response = await fetch('/api/forms/google/verify-response', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${idToken}` },
        body: JSON.stringify({ surveyId: currentSelectedSurvey?.id, responseDocumentId, verifiedBranchId: branchId }),
      });
      const result = await response.json().catch(() => ({}));
      if (!response.ok || !result.success) throw new Error(result.error || 'Response verification failed.');
      await refreshData();
      toast({ title: 'Branch identity verified', description: 'This Google Forms response is now assigned to the selected SGPC Ledger branch.' });
    } catch (error: unknown) {
      toast({ title: 'Verification failed', description: (error instanceof Error ? error.message : String(error)) || 'Could not verify response identity.', variant: 'destructive' });
    } finally {
      setVerifyingGoogleResponseId('');
    }
  };

  const handleToggleGoogleFormResponses = async (accepting: boolean) => {
    if (!currentSelectedSurvey?.googleFormId) return;
    try {
      const idToken = await currentUser?.getIdToken();
      if (!idToken) throw new Error('Sign in again to manage Google Form responses.');
      const response = await fetch('/api/forms/google/response-state', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${idToken}` },
        body: JSON.stringify({ branchId: isAdmin ? 'central' : currentBranchId, surveyId: currentSelectedSurvey.id, accepting }),
      });
      const result = await response.json().catch(() => ({}));
      if (!response.ok || !result.success) throw new Error(result.error || 'Could not update Google Form response settings.');
      await refreshData();
      toast({ title: accepting ? 'Form reopened' : 'Form closed', description: accepting ? 'Google Form is accepting responses again.' : 'Google Form remains published but no longer accepts responses.' });
    } catch (error: unknown) {
      toast({ title: 'Google Form update failed', description: (error instanceof Error ? error.message : String(error)) || 'Could not update response settings.', variant: 'destructive' });
    }
  };

  // Calculate Metrics for Current Selected Survey
  const surveyMetrics = React.useMemo(() => {
    if (!currentSelectedSurvey) return null;

    // Determine target branches
    let targeted: { id: string; name: string }[] = [];
    if (currentSelectedSurvey.targetBranchIds.includes('all')) {
      targeted = availableBranches;
    } else {
      targeted = availableBranches.filter((b) => currentSelectedSurvey.targetBranchIds.includes(b.id));
    }

    const currentSurveyResponses = responses.filter((r) => r.surveyId === currentSelectedSurvey.id);
    const completedCount = currentSurveyResponses.filter((r) => r.status === 'submitted').length;
    const draftCount = currentSurveyResponses.filter((r) => r.status === 'draft').length;
    const pendingCount = Math.max(0, targeted.length - completedCount);
    const overdue = isSurveyOverdue(currentSelectedSurvey.deadline);

    const completionRate = targeted.length > 0 ? Math.round((completedCount / targeted.length) * 100) : 0;

    // Aggregate numeric questions
    const numericAggregates: Record<string, { label: string; total: number; avg: number; unit?: string }> = {};
    currentSelectedSurvey.questions
      .filter((q) => q.type === 'number')
      .forEach((q) => {
        let sum = 0;
        let count = 0;
        currentSurveyResponses
          .filter((r) => r.status === 'submitted')
          .forEach((r) => {
            const val = Number(r.answers[q.id]);
            if (!isNaN(val) && val > 0) {
              sum += val;
              count++;
            }
          });
        numericAggregates[q.id] = {
          label: q.label,
          total: sum,
          avg: count > 0 ? Math.round(sum / count) : 0,
          unit: q.unit,
        };
      });

    return {
      targetedBranches: targeted,
      totalTargeted: targeted.length,
      completedCount,
      draftCount,
      pendingCount,
      completionRate,
      overdue,
      numericAggregates,
      currentSurveyResponses,
    };
  }, [currentSelectedSurvey, availableBranches, responses]);

  return (
    <div className="space-y-6 max-w-7xl mx-auto pb-16">
      {/* Top Header Card */}
      <div className="relative overflow-hidden rounded-3xl bg-gradient-to-r from-slate-900 via-indigo-950 to-slate-900 border border-white/10 shadow-2xl p-6 md:p-8 text-white">
        <div className="absolute top-0 right-0 p-8 opacity-10 pointer-events-none">
          <ClipboardList className="h-44 w-44" />
        </div>
        <div className="relative z-10 flex flex-col md:flex-row md:items-center justify-between gap-6">
          <div className="space-y-2">
            <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-indigo-500/20 border border-indigo-400/30 text-indigo-300 text-xs font-semibold uppercase tracking-wider">
              <Sparkles className="h-3.5 w-3.5 text-amber-300" />
              {isPunjabi ? '' : 'SGPC Ledger Central Administration'}
            </div>
            <h1 className="text-2xl md:text-4xl font-extrabold tracking-tight">
              {isPunjabi ? 'ਗੂਗਲ ਫਾਰਮ ਅਤੇ ਸੰਸਥਾਗਤ ਪ੍ਰਸ਼ਨਾਵਲੀ' : 'Google Forms & Institutional Surveys'}
            </h1>
            <p className="text-sm md:text-base text-slate-300 max-w-2xl">
              {isPunjabi
                ? 'ਗੂਗਲ ਫਾਰਮ ਰਾਹੀਂ ਸਮੂਹ ਸ਼ਾਖਾਵਾਂ, ਸਕੂਲਾਂ ਅਤੇ ਗੁਰਦੁਆਰਾ ਸਾਹਿਬਾਨ ਤੋਂ ਅੰਕੜੇ, ਰਿਪੋਰਟਾਂ ਅਤੇ ਲੋੜੀਂਦੀ ਜਾਣਕਾਰੀ ਇਕੱਤਰ ਕਰਨ ਲਈ ਕੇਂਦਰੀ ਪ੍ਰਣਾਲੀ।'
                : 'Decentralized institutional data collection, compliance audits, infrastructure census, and automated Google Forms synchronization across all SGPC Ledger branches.'}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-3">
            {(isAdmin || isBranchUser) && (
              <>
                <Button
                  onClick={() => initFormBuilder()}
                  className="bg-gradient-to-r from-amber-500 to-amber-600 hover:from-amber-600 hover:to-amber-700 text-slate-950 font-bold shadow-lg shadow-amber-500/20 gap-2 rounded-2xl h-11 px-5"
                >
                  <Plus className="h-4 w-4" />
                  {isPunjabi ? 'ਨਵਾਂ ਫਾਰਮ ਬਣਾਓ' : isAdmin ? 'Create Form' : 'Create Staff Form'}
                </Button>
                <Button
                  variant="outline"
                  onClick={() => setActiveTab('templates')}
                  className="border-white/20 bg-white/5 hover:bg-white/10 text-white font-semibold rounded-2xl h-11 gap-2"
                >
                  <Sparkles className="h-4 w-4 text-amber-400" />
                  {isPunjabi ? 'ਟੈਂਪਲੇਟਸ' : 'Templates'}
                </Button>
              </>
            )}

            <Button
              variant="outline"
              onClick={async () => {
                if (window.confirm('Clear all demo survey and response data? This will reset surveys to an empty state.')) {
                  await clearAllSurveyData();
                  setSurveys([]);
                  setResponses([]);
                  setSelectedSurveyId('');
                  toast({
                    title: 'Demo Data Cleared',
                    description: 'All demo surveys and responses have been cleared.',
                  });
                }
              }}
              className="border-red-500/30 bg-red-500/10 hover:bg-red-500/20 text-red-200 font-semibold rounded-2xl h-11 gap-2 text-xs"
              title="Clear Demo Data"
            >
              <Trash2 className="h-4 w-4 text-red-400" />
              <span>Clear Demo Data</span>
            </Button>

            <Button
              variant="outline"
              onClick={refreshData}
              className="border-white/20 bg-white/5 hover:bg-white/10 text-white font-semibold rounded-2xl h-11 gap-2"
              title="Refresh"
            >
              <RotateCcw className="h-4 w-4" />
            </Button>
          </div>
        </div>

        {/* Role Identity Badge */}
        <div className="mt-6 pt-4 border-t border-white/10 flex flex-wrap items-center justify-between text-xs text-slate-300">
          <div className="flex items-center gap-2">
            <span className="font-semibold text-white">
              {isSuper ? 'Super Admin' : isAdmin ? 'Admin' : 'Branch / School'}:
            </span>
            <span className="text-amber-300 font-medium">
              {isAdmin
                ? 'Central Headquarters (Full Survey Creation & Response Control)'
                : `${currentBranchName} (${currentBranchId})`}
            </span>
          </div>
          <div className="flex items-center gap-4 text-slate-400">
            <span>{surveys.length} Forms Active</span>
            <span>•</span>
            <span>{responses.length} Total Submissions</span>
          </div>
        </div>
      </div>

      <GoogleFormsIntegrationCard />

      {/* Main Tabs Navigation */}
      <Tabs value={activeTab} onValueChange={setActiveTab} className="space-y-6">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 border-b border-slate-200 dark:border-slate-800 pb-3">
          <TabsList className="bg-slate-100 dark:bg-slate-900 p-1.5 rounded-2xl h-auto flex flex-wrap gap-1">
            <TabsTrigger
              value="forms"
              className="rounded-xl px-4 py-2 font-bold text-xs gap-2 data-[state=active]:bg-white dark:data-[state=active]:bg-slate-800 data-[state=active]:shadow-md"
            >
              <FileCheck2 className="h-4 w-4 text-indigo-500" />
              {isAdmin ? (isPunjabi ? 'ਸਾਰੇ ਫਾਰਮ' : 'My Forms') : (isPunjabi ? 'ਮੇਰੇ ਸਰਵੇਖਣ' : 'Assigned Surveys')}
              <Badge variant="secondary" className="ml-1 px-1.5 py-0 text-[10px]">
                {visibleSurveys.length}
              </Badge>
            </TabsTrigger>

            <TabsTrigger
              value="responses"
              className="rounded-xl px-4 py-2 font-bold text-xs gap-2 data-[state=active]:bg-white dark:data-[state=active]:bg-slate-800 data-[state=active]:shadow-md"
            >
              <Table className="h-4 w-4 text-emerald-500" />
              {isPunjabi ? 'ਸ਼ਾਖਾ ਰਿਪੋਰਟਿੰਗ ਮੈਟ੍ਰਿਕਸ' : 'Branch Responses'}
            </TabsTrigger>

            <TabsTrigger
              value="reports"
              className="rounded-xl px-4 py-2 font-bold text-xs gap-2 data-[state=active]:bg-white dark:data-[state=active]:bg-slate-800 data-[state=active]:shadow-md"
            >
              <BarChart3 className="h-4 w-4 text-blue-500" />
              {isPunjabi ? 'ਵਿਸ਼ਲੇਸ਼ਣ ਅਤੇ ਰਿਪੋਰਟਾਂ' : 'Analytics & Charts'}
            </TabsTrigger>

            {(isAdmin || isBranchUser) && (
              <TabsTrigger
                value="builder"
                className="rounded-xl px-4 py-2 font-bold text-xs gap-2 data-[state=active]:bg-white dark:data-[state=active]:bg-slate-800 data-[state=active]:shadow-md"
              >
                <Plus className="h-4 w-4 text-amber-500" />
                {isPunjabi ? 'ਫਾਰਮ ਬਣਾਓ' : isAdmin ? 'Create Form' : 'Staff Form Builder'}
              </TabsTrigger>
            )}

            {isAdmin && (
              <TabsTrigger
                value="templates"
                className="rounded-xl px-4 py-2 font-bold text-xs gap-2 data-[state=active]:bg-white dark:data-[state=active]:bg-slate-800 data-[state=active]:shadow-md"
              >
                <Sparkles className="h-4 w-4 text-purple-500" />
                {isPunjabi ? 'ਟੈਂਪਲੇਟਸ' : 'Templates'}
              </TabsTrigger>
            )}
          </TabsList>
        </div>

        {/* ========================================================================= */}
        {/* TAB 1: MY FORMS / ASSIGNED SURVEYS */}
        {/* ========================================================================= */}
        <TabsContent value="forms" className="space-y-5 m-0">
          <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-3 flex-1">
              <div className="relative w-full sm:w-80">
                <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400" />
                <Input
                  placeholder={isPunjabi ? 'ਫਾਰਮ ਖੋਜੋ...' : 'Search surveys & forms...'}
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  className="pl-9 rounded-2xl border-slate-200 dark:border-slate-800 font-bold text-xs"
                />
              </div>

              {/* Category Filter Chips */}
              <div className="flex flex-wrap items-center gap-1.5">
                {[
                  { id: 'all', label: 'All Forms' },
                  { id: 'staff', label: 'Staff & HR' },
                  { id: 'inspection', label: 'Inspection' },
                  { id: 'finance', label: 'Accounts & Fees' },
                  { id: 'pending', label: 'Pending My Action' },
                ].map((chip) => (
                  <Button
                    key={chip.id}
                    type="button"
                    size="sm"
                    variant={categoryFilter === chip.id ? 'default' : 'outline'}
                    onClick={() => setCategoryFilter(chip.id)}
                    className={cn(
                      'rounded-xl text-[11px] font-bold h-8 px-3 transition-all',
                      categoryFilter === chip.id
                        ? 'bg-slate-900 text-white shadow-xs'
                        : 'border-slate-200 text-slate-600 hover:bg-slate-100 dark:border-slate-800'
                    )}
                  >
                    {chip.label}
                  </Button>
                ))}
              </div>
            </div>

            <div className="flex items-center gap-2">
              <Button
                variant="outline"
                size="sm"
                onClick={() => window.location.href = '/dashboard/dispatch'}
                className="rounded-xl font-bold text-xs gap-1.5 h-9 border-sky-300 text-sky-800 bg-sky-50/70 hover:bg-sky-100 shadow-xs"
              >
                <Send className="h-3.5 w-3.5 text-sky-600" />
                Communication &amp; DAK
              </Button>
              {isAdmin && (
                <Button
                  onClick={() => initFormBuilder()}
                  size="sm"
                  className="bg-indigo-600 hover:bg-indigo-700 text-white font-bold rounded-xl gap-2 h-9 shadow-md"
                >
                  <Plus className="h-4 w-4" />
                  {isPunjabi ? 'ਨਵਾਂ ਸਰਵੇਖਣ ਸ਼ੁਰੂ ਕਰੋ' : 'New Survey'}
                </Button>
              )}
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
            {visibleSurveys
              .filter((s) => s.title.toLowerCase().includes(searchQuery.toLowerCase()))
              .map((survey) => {
                const audience = ((survey as any).audience || 'branches') as 'branches' | 'staff';
                const branchResp =
                  audience === 'staff' && isStaffUser
                    ? responses.find(
                        (r) => r.surveyId === survey.id && r.branchId === staffBranchId && (r as any).staffKey === staffKey
                      )
                    : getBranchResponse(survey.id, currentBranchId);
                const isCompleted = branchResp?.status === 'submitted';
                const isDraft = branchResp?.status === 'draft';
                const isOverdue = isSurveyOverdue(survey.deadline);
                const currentSurveyResps = responses.filter((r) => r.surveyId === survey.id);
                const submittedCount = currentSurveyResps.filter((r) => r.status === 'submitted').length;

                return (
                  <Card
                    key={survey.id}
                    className="group border border-slate-200 dark:border-slate-800 rounded-3xl hover:shadow-xl transition-all duration-300 flex flex-col justify-between overflow-hidden bg-card"
                  >
                    <div>
                      {/* Top Banner Accent */}
                      <div className="h-2 w-full bg-gradient-to-r from-indigo-500 via-purple-500 to-amber-500" />

                      <CardHeader className="pb-3">
                        <div className="flex items-start justify-between gap-2">
                          <Badge
                            variant="secondary"
                            className="text-[10px] font-bold uppercase tracking-wider bg-slate-100 dark:bg-slate-800"
                          >
                            {survey.category || 'General'}
                          </Badge>

                          <div className="flex items-center gap-1.5">
                            {survey.repeatFrequency !== 'none' && (
                              <Badge className="bg-amber-500/10 text-amber-700 dark:text-amber-400 border-amber-200 text-[10px] font-bold">
                                🔄 {survey.repeatFrequency}
                              </Badge>
                            )}
                            <Badge
                              className={
                                survey.status === 'published'
                                  ? 'bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border-emerald-200'
                                  : 'bg-slate-100 text-slate-600'
                              }
                            >
                              {survey.status}
                            </Badge>
                          </div>
                        </div>

                        <CardTitle className="text-lg font-bold group-hover:text-indigo-600 transition-colors mt-2">
                          {survey.title}
                        </CardTitle>
                        {survey.punjabiTitle && (
                          <p className="text-xs font-semibold text-amber-600 dark:text-amber-400">
                            {survey.punjabiTitle}
                          </p>
                        )}
                        <CardDescription className="line-clamp-2 text-xs mt-1 text-slate-500">
                          {survey.description}
                        </CardDescription>
                      </CardHeader>

                      <CardContent className="space-y-3 pb-3 text-xs">
                        <div className="flex items-center justify-between text-slate-600 dark:text-slate-400 pt-2 border-t border-slate-100 dark:border-slate-800/60">
                          <span className="flex items-center gap-1.5 font-medium">
                            <Clock className="h-3.5 w-3.5 text-slate-400" />
                            {isPunjabi ? 'ਆਖ਼ਰੀ ਮਿਤੀ' : 'Deadline'}:
                          </span>
                          <span className={`font-bold ${isOverdue ? 'text-rose-600 dark:text-rose-400' : ''}`}>
                            {survey.deadline ? new Date(survey.deadline).toLocaleDateString() : 'No limit'}
                            {isOverdue && ' (Overdue)'}
                          </span>
                        </div>

                        <div className="flex items-center justify-between text-slate-600 dark:text-slate-400">
                          <span className="flex items-center gap-1.5 font-medium">
                            <ClipboardList className="h-3.5 w-3.5 text-slate-400" />
                            {isPunjabi ? 'ਕੁੱਲ ਪ੍ਰਸ਼ਨ' : 'Questions'}:
                          </span>
                          <span className="font-bold">{survey.questions.length} Questions</span>
                        </div>
                        <div className="flex items-center gap-1.5">
                          <Badge
                            variant="outline"
                            className={
                              audience === 'staff'
                                ? 'text-[9px] font-black uppercase tracking-wider border-emerald-300 text-emerald-700'
                                : 'text-[9px] font-black uppercase tracking-wider border-indigo-300 text-indigo-700'
                            }
                          >
                            {audience === 'staff' ? 'Branch → Staff' : 'Admin → Branch'}
                          </Badge>
                          {(survey as any).ownerBranchName && audience === 'staff' && (
                            <span className="text-[10px] font-semibold text-slate-500 truncate">
                              {(survey as any).ownerBranchName}
                            </span>
                          )}
                        </div>

                        {/* Admin Stats vs Branch User status */}
                        {isAdmin ? (
                          <div className="p-2.5 rounded-xl bg-slate-50 dark:bg-slate-900 border border-slate-100 dark:border-slate-800 flex items-center justify-between">
                            <span className="text-[11px] font-semibold text-slate-500">
                              {isPunjabi ? 'ਸ਼ਾਖਾ ਜਵਾਬ' : 'Branch Responses'}:
                            </span>
                            <span className="font-black text-xs text-indigo-600 dark:text-indigo-400">
                              {submittedCount} Submitted
                            </span>
                          </div>
                        ) : (
                          <div className="p-2.5 rounded-xl border flex items-center justify-between bg-slate-50 dark:bg-slate-900">
                            <span className="text-[11px] font-semibold">
                              {isPunjabi ? 'ਤੁਹਾਡੀ ਸਥਿਤੀ' : 'Submission Status'}:
                            </span>
                            {isCompleted ? (
                              <Badge className="bg-emerald-600 text-white font-bold text-[10px] gap-1">
                                <CheckCircle2 className="h-3 w-3" /> Completed
                              </Badge>
                            ) : isDraft ? (
                              <Badge className="bg-amber-500 text-white font-bold text-[10px] gap-1">
                                <FileText className="h-3 w-3" /> Draft Saved
                              </Badge>
                            ) : (
                              <Badge variant="outline" className="text-rose-600 border-rose-300 font-bold text-[10px] gap-1">
                                <Clock className="h-3 w-3" /> Pending
                              </Badge>
                            )}
                          </div>
                        )}
                      </CardContent>
                    </div>

                    <CardFooter className="pt-3 border-t border-slate-100 dark:border-slate-800/80 flex items-center justify-between gap-2">
                      {isAdmin ? (
                        <>
                          <Button
                            variant="default"
                            size="sm"
                            onClick={() => {
                              setSelectedSurveyId(survey.id);
                              setActiveTab('responses');
                            }}
                            className="bg-slate-900 hover:bg-slate-800 dark:bg-slate-100 dark:hover:bg-white dark:text-slate-900 text-white text-xs font-bold rounded-xl flex-1 gap-1.5"
                          >
                            <Eye className="h-3.5 w-3.5" />
                            {isPunjabi ? 'ਜਵਾਬ ਦੇਖੋ' : 'View Responses'}
                          </Button>
                          {survey.googleFormUrl && (
                            <Button
                              variant="outline"
                              size="sm"
                              onClick={() => window.open(survey.googleFormUrl, '_blank')}
                              className="text-xs font-bold rounded-xl border-purple-200 text-purple-700 hover:bg-purple-50"
                              title="Open Live Google Form"
                            >
                              <ExternalLink className="h-3.5 w-3.5" />
                            </Button>
                          )}
                          <Button
                            variant="ghost"
                            size="sm"
                            onClick={() => handleDeleteSurvey(survey.id, survey.title)}
                            className="text-rose-600 hover:text-rose-700 hover:bg-rose-50 dark:hover:bg-rose-950/40 rounded-xl px-2"
                            title="Delete Survey"
                          >
                            <Trash2 className="h-4 w-4" />
                          </Button>
                        </>
                      ) : (
                        <div className="flex items-center gap-2 w-full">
                          {survey.googleFormUrl ? (
                            <Button
                              variant="default"
                              size="sm"
                              onClick={() => window.open(survey.googleFormUrl, '_blank')}
                              className="w-full rounded-xl text-xs font-bold bg-purple-600 hover:bg-purple-700 text-white gap-1.5 shadow-md shadow-purple-500/20"
                            >
                              <ExternalLink className="h-3.5 w-3.5" />
                              {isPunjabi ? 'ਗੂਗਲ ਫਾਰਮ ਖੋਲ੍ਹੋ ਅਤੇ ਭਰੋ' : 'Open Google Form & Submit'}
                            </Button>
                          ) : (
                            <Button
                              variant={isCompleted ? 'outline' : 'default'}
                              size="sm"
                              onClick={() => handleOpenFillForm(survey)}
                              className={
                                isCompleted
                                  ? 'w-full rounded-xl text-xs font-bold border-emerald-300 text-emerald-700 dark:text-emerald-400 gap-1.5'
                                  : 'w-full rounded-xl text-xs font-bold bg-indigo-600 hover:bg-indigo-700 text-white gap-1.5 shadow-md shadow-indigo-500/20'
                              }
                            >
                              {isCompleted ? (
                                <>
                                  <Eye className="h-3.5 w-3.5" />
                                  {isPunjabi ? 'ਜਮ੍ਹਾਂ ਜਵਾਬ ਦੇਖੋ' : 'View Submitted Response'}
                                </>
                              ) : isDraft ? (
                                <>
                                  <Send className="h-3.5 w-3.5" />
                                  {isPunjabi ? 'ਡਰਾਫਟ ਪੂਰਾ ਕਰੋ' : 'Complete Draft & Submit'}
                                </>
                              ) : (
                                <>
                                  <Send className="h-3.5 w-3.5" />
                                  {isPunjabi ? 'ਫਾਰਮ ਭਰੋ' : 'Fill & Submit'}
                                </>
                              )}
                            </Button>
                          )}
                        </div>
                      )}
                    </CardFooter>
                  </Card>
                );
              })}
          </div>

          {visibleSurveys.length === 0 && (
            <div className="text-center py-16 bg-slate-50 dark:bg-slate-900/40 rounded-3xl border border-dashed border-slate-300 dark:border-slate-800">
              <ClipboardList className="h-12 w-12 text-slate-400 mx-auto mb-3" />
              <h3 className="text-lg font-bold text-slate-700 dark:text-slate-300">
                {isPunjabi ? 'ਕੋਈ ਸਰਵੇਖਣ ਉਪਲਬਧ ਨਹੀਂ' : 'No Surveys Found'}
              </h3>
              <p className="text-sm text-slate-500 max-w-md mx-auto mt-1">
                {isAdmin
                  ? 'Create a new survey or pick a pre-built institutional template to begin data collection.'
                  : 'There are no active surveys assigned to your branch at this time.'}
              </p>
              {isAdmin && (
                <Button
                  onClick={() => initFormBuilder()}
                  className="mt-4 bg-indigo-600 hover:bg-indigo-700 text-white font-bold rounded-xl"
                >
                  <Plus className="h-4 w-4 mr-2" />
                  {isPunjabi ? 'ਪਹਿਲਾ ਫਾਰਮ ਬਣਾਓ' : 'Create First Survey'}
                </Button>
              )}
            </div>
          )}
        </TabsContent>

        {/* ========================================================================= */}
        {/* TAB 2: RESPONSES & GOOGLE FORMS-STYLE REPORTING MATRIX */}
        {/* ========================================================================= */}
        <TabsContent value="responses" className="space-y-6 m-0">
          {/* Survey Selector and Actions Bar */}
          <Card className="rounded-3xl border-slate-200 dark:border-slate-800 shadow-sm">
            <CardContent className="p-4 md:p-6 space-y-4">
              <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
                <div className="space-y-1">
                  <span className="text-xs font-black uppercase text-indigo-600 tracking-wider">
                    {isPunjabi ? 'ਚੁਣਿਆ ਗਿਆ ਸਰਵੇਖਣ' : 'Active Reporting Survey'}
                  </span>
                  <div className="w-full sm:w-96">
                    <Select value={selectedSurveyId} onValueChange={setSelectedSurveyId}>
                      <SelectTrigger className="font-bold text-sm h-11 rounded-xl">
                        <SelectValue placeholder="Select Survey to Inspect" />
                      </SelectTrigger>
                      <SelectContent>
                        {surveys.map((s) => (
                          <SelectItem key={s.id} value={s.id} className="font-semibold text-xs">
                            {s.title}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <Button
                    variant="outline"
                    onClick={() => {
                      if (!currentSelectedSurvey) return;
                      if (((currentSelectedSurvey as any).audience || 'branches') === 'staff') {
                        const rows = responses.filter((r) => r.surveyId === currentSelectedSurvey.id);
                        const headers = [
                          'Staff Name',
                          'Branch Name',
                          'Status',
                          'Submission Date',
                          'Submitted By',
                          ...currentSelectedSurvey.questions.map((q) => `"${q.label.replace(/"/g, '""')}"`),
                        ];
                        const lines = [headers.join(',')];
                        rows.forEach((r) => {
                          const vals = currentSelectedSurvey.questions.map((q) => {
                            const v = (r.answers || {})[q.id];
                            if (v === undefined || v === null || v === '') return '"—"';
                            if (typeof v === 'boolean') return v ? '"Yes"' : '"No"';
                            if (Array.isArray(v)) return `"${v.join('; ').replace(/"/g, '""')}"`;
                            return `"${String(v).replace(/"/g, '""')}"`;
                          });
                          lines.push(
                            [
                              `"${String((r as any).staffName || r.submittedByName || '').replace(/"/g, '""')}"`,
                              `"${String(r.branchName || '').replace(/"/g, '""')}"`,
                              `"${r.status}"`,
                              `"${r.submittedAt ? new Date(r.submittedAt).toLocaleDateString() : '—'}"`,
                              `"${String(r.submittedByName || r.submittedBy || '').replace(/"/g, '""')}"`,
                              ...vals,
                            ].join(',')
                          );
                        });
                        const csvContent = 'data:text/csv;charset=utf-8,\uFEFF' + encodeURIComponent(lines.join('\n'));
                        const link = document.createElement('a');
                        link.setAttribute('href', csvContent);
                        link.setAttribute('download', `${currentSelectedSurvey.title.replace(/[^a-zA-Z0-9_-]/g, '_')}_Staff_Responses.csv`);
                        document.body.appendChild(link);
                        link.click();
                        link.remove();
                      } else {
                        exportSurveyResponsesCSV(currentSelectedSurvey, availableBranches, responses);
                      }
                      toast({
                        title: 'Export Generated',
                        description: 'CSV spreadsheet downloaded successfully.',
                      });
                    }}
                    className="rounded-xl h-10 font-bold text-xs gap-1.5 border-emerald-500/40 text-emerald-700 dark:text-emerald-400 hover:bg-emerald-50 dark:hover:bg-emerald-950/30"
                  >
                    <FileSpreadsheet className="h-4 w-4" />
                    {isPunjabi ? 'ਐਕਸਲ / CSV ਐਕਸਪੋਰਟ' : 'Export Excel / CSV'}
                  </Button>

                  <Button
                    variant="outline"
                    onClick={() => window.print()}
                    className="rounded-xl h-10 font-bold text-xs gap-1.5"
                  >
                    <Printer className="h-4 w-4" />
                    {isPunjabi ? 'ਪ੍ਰਿੰਟ ਰਿਪੋਰਟ' : 'Print Report'}
                  </Button>
                </div>
              </div>

              {/* KPI Badges for Active Survey */}
              {surveyMetrics && (
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 pt-3 border-t border-slate-100 dark:border-slate-800">
                  <div className="p-3 rounded-2xl bg-indigo-50/50 dark:bg-indigo-950/20 border border-indigo-100 dark:border-indigo-900/40">
                    <p className="text-[10px] font-bold text-indigo-600 dark:text-indigo-400 uppercase tracking-wider">
                      {isPunjabi ? 'ਕੁੱਲ ਸ਼ਾਖਾਵਾਂ' : 'Assigned Branches'}
                    </p>
                    <p className="text-xl font-black text-slate-900 dark:text-white mt-0.5">
                      {surveyMetrics.totalTargeted}
                    </p>
                  </div>

                  <div className="p-3 rounded-2xl bg-emerald-50/50 dark:bg-emerald-950/20 border border-emerald-100 dark:border-emerald-900/40">
                    <p className="text-[10px] font-bold text-emerald-600 dark:text-emerald-400 uppercase tracking-wider">
                      {isPunjabi ? 'ਜਮ੍ਹਾਂ ਜਵਾਬ' : 'Completed (✅)'}
                    </p>
                    <p className="text-xl font-black text-emerald-700 dark:text-emerald-400 mt-0.5">
                      {surveyMetrics.completedCount} ({surveyMetrics.completionRate}%)
                    </p>
                  </div>

                  <div className="p-3 rounded-2xl bg-amber-50/50 dark:bg-amber-950/20 border border-amber-100 dark:border-amber-900/40">
                    <p className="text-[10px] font-bold text-amber-600 dark:text-amber-400 uppercase tracking-wider">
                      {isPunjabi ? 'ਬਕਾਇਆ ਸ਼ਾਖਾਵਾਂ' : 'Pending (⏳)'}
                    </p>
                    <p className="text-xl font-black text-amber-700 dark:text-amber-400 mt-0.5">
                      {surveyMetrics.pendingCount}
                    </p>
                  </div>

                  <div className="p-3 rounded-2xl bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-800">
                    <p className="text-[10px] font-bold text-slate-500 uppercase tracking-wider">
                      {isPunjabi ? 'ਆਖ਼ਰੀ ਮਿਤੀ' : 'Deadline'}
                    </p>
                    <p className="text-sm font-extrabold text-slate-900 dark:text-white mt-1">
                      {currentSelectedSurvey?.deadline
                        ? new Date(currentSelectedSurvey.deadline).toLocaleDateString()
                        : 'Open'}
                    </p>
                  </div>
                </div>
              )}
            </CardContent>
          </Card>

          {currentSelectedSurvey?.googleFormId && (
            <Card className="rounded-2xl border-indigo-200 dark:border-indigo-900">
              <CardContent className="p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div className="min-w-0">
                  <p className="font-bold text-sm flex items-center gap-2"><Cloud className="h-4 w-4 text-indigo-600" /> Google Forms linked</p>
                  <p className="text-xs text-muted-foreground mt-1">Google Form ID: {currentSelectedSurvey.googleFormId} · Synced responses: {currentSelectedSurvey.googleResponseCount ?? 0}</p>
                  <div className="flex flex-wrap gap-3 mt-2 text-xs font-semibold">
                    {currentSelectedSurvey.googleFormUrl && <a href={currentSelectedSurvey.googleFormUrl} target="_blank" rel="noreferrer" className="text-indigo-600 hover:underline">Open responder form ↗</a>}
                    {currentSelectedSurvey.googleEditorUrl && isAdmin && <a href={currentSelectedSurvey.googleEditorUrl} target="_blank" rel="noreferrer" className="text-indigo-600 hover:underline">Open Google editor ↗</a>}
                  </div>
                </div>
                {currentSelectedSurvey.status !== 'draft' && (
                  <Button type="button" size="sm" variant="outline" onClick={() => void handleToggleGoogleFormResponses(currentSelectedSurvey.status === 'closed')} className="shrink-0">
                    {currentSelectedSurvey.status === 'closed' ? 'Reopen responses' : 'Close responses'}
                  </Button>
                )}
                <Button type="button" size="sm" variant="outline" onClick={handleSyncGoogleResponses} disabled={isSyncingGoogleResponses} className="shrink-0">
                  <RotateCcw className={cn('h-3.5 w-3.5 mr-1.5', isSyncingGoogleResponses && 'animate-spin')} />
                  {isSyncingGoogleResponses ? 'Syncing…' : 'Sync responses'}
                </Button>
              </CardContent>
            </Card>
          )}

          {currentSelectedSurvey?.googleFormId && (
            <Card className="rounded-2xl border-indigo-200 dark:border-indigo-900">
              <CardHeader className="pb-2">
                <CardTitle className="text-sm">Google Forms submissions</CardTitle>
                <CardDescription className="text-xs">
                  {googleFormResponses.length} synchronized submissions. Unverified respondent-entered branch names are never treated as official SGPC Ledger identity.
                </CardDescription>
              </CardHeader>
              <CardContent className="space-y-3">
                {googleFormResponses.length === 0 ? (
                  <p className="text-xs text-muted-foreground py-3">No Google submissions have been synchronized yet. Use “Sync responses” to fetch the latest submissions.</p>
                ) : googleFormResponses.map((item: any) => (
                  <div key={item.documentId} className="rounded-xl border p-3 space-y-2">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="min-w-0">
                        <p className="text-xs font-bold truncate">{item.respondentEmail || 'Google Forms respondent'}</p>
                        <p className="text-[11px] text-muted-foreground">{item.lastSubmittedTime ? new Date(item.lastSubmittedTime).toLocaleString() : 'Submission time unavailable'}</p>
                      </div>
                      <Badge variant={item.branchVerificationStatus === 'verified' ? 'default' : 'outline'}>
                        {item.branchVerificationStatus === 'verified' ? `Verified: ${item.verifiedBranchName || item.verifiedBranchId}` : 'Branch identity unverified'}
                      </Badge>
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-xs">
                      {currentSelectedSurvey.questions.slice(0, 6).map((question) => {
                        const answer = item.answers?.[question.id];
                        const value = Array.isArray(answer) ? answer.join(', ') : answer == null ? '—' : String(answer);
                        return <div key={question.id} className="min-w-0"><span className="text-muted-foreground">{question.label}: </span><span className="font-medium break-words">{value || '—'}</span></div>;
                      })}
                    </div>
                    {isAdmin && item.branchVerificationStatus !== 'verified' && (
                      <div className="flex flex-col sm:flex-row gap-2 pt-1">
                        <Select value={googleResponseBranchSelections[item.documentId] || ''} onValueChange={(value) => setGoogleResponseBranchSelections(previous => ({ ...previous, [item.documentId]: value }))}>
                          <SelectTrigger className="h-9 text-xs"><SelectValue placeholder="Assign verified SGPC Ledger branch" /></SelectTrigger>
                          <SelectContent>
                            {availableBranches.map((branch) => <SelectItem key={branch.id} value={branch.id}>{branch.name}</SelectItem>)}
                          </SelectContent>
                        </Select>
                        <Button type="button" size="sm" onClick={() => void handleVerifyGoogleResponse(item.documentId)} disabled={verifyingGoogleResponseId === item.documentId || !googleResponseBranchSelections[item.documentId]}>
                          {verifyingGoogleResponseId === item.documentId ? 'Verifying…' : 'Verify branch'}
                        </Button>
                      </div>
                    )}
                  </div>
                ))}
              </CardContent>
            </Card>
          )}

          {/* GOOGLE FORMS-STYLE RESPONSE MATRIX TABLE */}
          {currentSelectedSurvey && surveyMetrics && (
            <Card className="rounded-3xl border-slate-200 dark:border-slate-800 shadow-lg overflow-hidden">
              <CardHeader className="bg-slate-50/50 dark:bg-slate-900/50 border-b border-slate-100 dark:border-slate-800 pb-4">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div>
                    <CardTitle className="text-base font-extrabold flex items-center gap-2">
                      <Table className="h-4 w-4 text-emerald-600" />
                      {isPunjabi ? 'ਸ਼ਾਖਾ-ਵਾਰ ਮੁਕੰਮਲ ਰਿਪੋਰਟਿੰਗ ਸੂਚੀ' : 'Institutional Response Matrix by Branch'}
                    </CardTitle>
                    <CardDescription className="text-xs">
                      {isPunjabi
                        ? 'ਹਰ ਸ਼ਾਖਾ ਦੀ ਸਥਿਤੀ ਅਤੇ ਮੁੱਖ ਉੱਤਰਾਂ ਦਾ ਵੇਰਵਾ। ਪੂਰਾ ਜਵਾਬ ਦੇਖਣ ਲਈ ਕਲਿੱਕ ਕਰੋ।'
                        : 'Real-time branch submission status and primary numerical breakdown. Click any branch to view full questionnaire.'}
                    </CardDescription>
                  </div>

                  {/* Filter by Status */}
                  <div className="flex items-center gap-2">
                    <Filter className="h-3.5 w-3.5 text-slate-400" />
                    <Select
                      value={statusFilter}
                      onValueChange={(val: any) => setStatusFilter(val)}
                    >
                      <SelectTrigger className="h-9 w-36 text-xs font-bold rounded-xl">
                        <SelectValue placeholder="Status Filter" />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="all">All Branches</SelectItem>
                        <SelectItem value="submitted">Completed (✅)</SelectItem>
                        <SelectItem value="pending">Pending (⏳)</SelectItem>
                        <SelectItem value="draft">Draft in Progress</SelectItem>
                      </SelectContent>
                    </Select>
                  </div>
                </div>
              </CardHeader>

              <div className="overflow-x-auto">
                <Table className="w-full">
                  <TableHeader className="bg-slate-100/70 dark:bg-slate-900/80">
                    <TableRow className="text-xs">
                      <TableHead className="font-black text-slate-800 dark:text-slate-200 min-w-[220px]">
                        Branch / School
                      </TableHead>
                      <TableHead className="font-black text-center w-28">Status</TableHead>

                      {/* Display first 3-4 key questions as dynamic summary columns */}
                      {currentSelectedSurvey.questions.slice(0, 4).map((q) => (
                        <TableHead key={q.id} className="font-bold text-center min-w-[110px]">
                          {q.label}
                          {q.unit && <span className="block text-[10px] text-slate-400 font-normal">({q.unit})</span>}
                        </TableHead>
                      ))}

                      <TableHead className="font-black text-center min-w-[120px]">Submitted Date</TableHead>
                      <TableHead className="font-black text-right min-w-[140px]">Action</TableHead>
                    </TableRow>
                  </TableHeader>

                  <TableBody>
                    {((currentSelectedSurvey as any).audience || 'branches') === 'staff' ? (
                      <StaffSurveyRows
                        survey={currentSelectedSurvey}
                        responses={responses}
                        statusFilter={statusFilter}
                        onView={(resp: any) => {
                          setViewingResponse({
                            branchId: resp.branchId,
                            branchName: `${resp.staffName || resp.submittedByName || 'Staff'} · ${resp.branchName}`,
                            response: resp,
                            survey: currentSelectedSurvey,
                          });
                          setViewResponseModalOpen(true);
                        }}
                      />
                    ) : (
                      surveyMetrics.targetedBranches
                      .filter((branch) => {
                        const resp = getBranchResponse(currentSelectedSurvey.id, branch.id);
                        if (statusFilter === 'submitted') return resp?.status === 'submitted';
                        if (statusFilter === 'draft') return resp?.status === 'draft';
                        if (statusFilter === 'pending') return !resp || resp.status !== 'submitted';
                        return true;
                      })
                      .map((branch) => {
                        const resp = getBranchResponse(currentSelectedSurvey.id, branch.id);
                        const isCompleted = resp?.status === 'submitted';
                        const isDraft = resp?.status === 'draft';
                        const isPending = !resp;

                        return (
                          <TableRow
                            key={branch.id}
                            className="hover:bg-slate-50 dark:hover:bg-slate-900/50 transition-colors text-xs cursor-pointer group"
                            onClick={() => {
                              setViewingResponse({
                                branchId: branch.id,
                                branchName: branch.name,
                                response: resp,
                                survey: currentSelectedSurvey,
                              });
                              setViewResponseModalOpen(true);
                            }}
                          >
                            <TableCell className="font-bold py-3.5">
                              <div className="flex items-center gap-2.5">
                                <div
                                  className={`h-2.5 w-2.5 rounded-full ${
                                    isCompleted
                                      ? 'bg-emerald-500 ring-2 ring-emerald-300'
                                      : isDraft
                                      ? 'bg-amber-400'
                                      : 'bg-slate-300 dark:bg-slate-600'
                                  }`}
                                />
                                <div>
                                  <p className="font-bold text-slate-900 dark:text-slate-100 group-hover:text-indigo-600 transition-colors">
                                    {branch.name}
                                  </p>
                                  <p className="text-[10px] text-slate-400 font-mono">{branch.id}</p>
                                </div>
                              </div>
                            </TableCell>

                            {/* Status Column */}
                            <TableCell className="text-center">
                              {isCompleted ? (
                                <Badge className="bg-emerald-500/15 text-emerald-700 dark:text-emerald-400 border-emerald-300 font-black text-[11px] gap-1 px-2.5 py-0.5">
                                  ✅ Completed
                                </Badge>
                              ) : isDraft ? (
                                <Badge className="bg-amber-500/15 text-amber-700 dark:text-amber-400 border-amber-300 font-bold text-[11px] gap-1 px-2.5 py-0.5">
                                  📝 Draft
                                </Badge>
                              ) : (
                                <Badge
                                  variant="outline"
                                  className="text-slate-500 dark:text-slate-400 border-slate-300 font-medium text-[11px] gap-1 px-2.5 py-0.5"
                                >
                                  ⏳ Pending
                                </Badge>
                              )}
                            </TableCell>

                            {/* Key Dynamic Answer Columns */}
                            {currentSelectedSurvey.questions.slice(0, 4).map((q) => {
                              const ans = resp?.answers?.[q.id];
                              let displayVal = '—';
                              if (ans !== undefined && ans !== null && ans !== '') {
                                if (typeof ans === 'boolean') {
                                  displayVal = ans ? 'Yes' : 'No';
                                } else if (Array.isArray(ans)) {
                                  displayVal = ans.join(', ');
                                } else {
                                  displayVal = String(ans);
                                }
                              }

                              return (
                                <TableCell
                                  key={q.id}
                                  className="text-center font-bold text-slate-700 dark:text-slate-300"
                                >
                                  {isCompleted ? (
                                    <span className="px-2 py-1 rounded-lg bg-slate-100 dark:bg-slate-800">
                                      {displayVal}
                                    </span>
                                  ) : (
                                    <span className="text-slate-400">—</span>
                                  )}
                                </TableCell>
                              );
                            })}

                            {/* Submission Date */}
                            <TableCell className="text-center font-medium text-slate-500">
                              {resp?.submittedAt
                                ? new Date(resp.submittedAt).toLocaleDateString()
                                : isDraft
                                ? 'Unsubmitted'
                                : '—'}
                            </TableCell>

                            {/* Action */}
                            <TableCell className="text-right">
                              <Button
                                variant="outline"
                                size="sm"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  setViewingResponse({
                                    branchId: branch.id,
                                    branchName: branch.name,
                                    response: resp,
                                    survey: currentSelectedSurvey,
                                  });
                                  setViewResponseModalOpen(true);
                                }}
                                className="h-8 text-xs font-bold rounded-xl border-slate-200 dark:border-slate-700 gap-1.5 group-hover:border-indigo-500"
                              >
                                <Eye className="h-3.5 w-3.5" />
                                {isCompleted ? 'View Response' : isDraft ? 'Inspect Draft' : 'Inspect'}
                              </Button>
                            </TableCell>
                          </TableRow>
                        );
                      })
                    )}
                  </TableBody>
                </Table>
              </div>
            </Card>
          )}
        </TabsContent>

        {/* ========================================================================= */}
        {/* TAB 3: CREATE / EDIT FORM BUILDER */}
        {/* ========================================================================= */}
        {(isAdmin || isBranchUser) && (
          <TabsContent value="builder" className="space-y-6 m-0">
            <Card className="rounded-3xl border-slate-200 dark:border-slate-800 shadow-xl overflow-hidden">
              <div className="h-2 w-full bg-gradient-to-r from-amber-500 via-indigo-600 to-emerald-500" />
              <CardHeader className="pb-4">
                <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
                  <div>
                    <CardTitle className="text-xl font-extrabold flex items-center gap-2">
                      <Plus className="h-5 w-5 text-amber-500" />
                      {isPunjabi ? 'ਨਵਾਂ ਸੰਸਥਾਗਤ ਫਾਰਮ ਤਿਆਰ ਕਰੋ' : 'Form & Survey Studio'}
                    </CardTitle>
                    <CardDescription className="text-xs">
                      {isPunjabi
                        ? 'ਫਾਰਮ ਟਾਈਟਲ, ਨਿਰਦੇਸ਼, ਪ੍ਰਸ਼ਨ ਕਿਸਮਾਂ ਅਤੇ ਨਿਰਧਾਰਤ ਸ਼ਾਖਾਵਾਂ ਚੁਣੋ।'
                        : 'Define questions, question types (text, numbers, files, choices), target branches, and recurring schedule.'}
                    </CardDescription>
                  </div>

                  <div className="flex items-center gap-2">
                    <Button
                      variant="outline"
                      onClick={() => handleSaveFormBuilder(false)}
                      className="rounded-xl h-10 font-bold text-xs gap-1.5"
                    >
                      <Save className="h-4 w-4" />
                      {isPunjabi ? 'ਡਰਾਫਟ ਸੇਵ ਕਰੋ' : 'Save as Draft'}
                    </Button>

                    <Button
                      onClick={() => handleSaveFormBuilder(true)}
                      className="bg-gradient-to-r from-indigo-600 to-indigo-700 hover:from-indigo-700 hover:to-indigo-800 text-white font-bold rounded-xl h-10 gap-2 shadow-lg shadow-indigo-500/20"
                    >
                      <Send className="h-4 w-4" />
                      {isPunjabi ? 'ਫਾਰਮ ਜਾਰੀ ਕਰੋ' : 'Publish Survey'}
                    </Button>
                  </div>
                </div>
              </CardHeader>

              <CardContent className="space-y-6">
                {/* Audience: Admin->Branches vs Branch->Staff (Google-Form style) */}
                <div className="grid grid-cols-1 md:grid-cols-2 gap-3 p-4 rounded-2xl bg-indigo-50/70 dark:bg-indigo-950/30 border border-indigo-200 dark:border-indigo-900">
                  <div className="space-y-1.5">
                    <Label className="text-xs font-black uppercase tracking-wider text-indigo-700 dark:text-indigo-300">
                      Who will fill this form?
                    </Label>
                    <Select
                      value={builderAudience}
                      onValueChange={(val: any) => setBuilderAudience(val)}
                      disabled={!isAdmin}
                    >
                      <SelectTrigger className="text-xs font-bold rounded-xl bg-white dark:bg-slate-900">
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="branches">Branches (Admin → Branch)</SelectItem>
                        <SelectItem value="staff">Staff (Branch → Staff)</SelectItem>
                      </SelectContent>
                    </Select>
                    {!isAdmin && (
                      <p className="text-[10px] font-semibold text-indigo-600 dark:text-indigo-300">
                        Branch login: this form opens for your own staff ({currentBranchName}).
                      </p>
                    )}
                  </div>
                  <div className="text-[11px] font-semibold text-indigo-900 dark:text-indigo-200 bg-white/60 dark:bg-slate-900/50 rounded-xl p-3 leading-relaxed">
                    {builderAudience === 'staff'
                      ? 'Branch → Staff: each staff member submits their own response. Branch sees all staff answers in one matrix.'
                      : 'Admin → Branches: each branch submits one consolidated response. Head office tracks branch-wise completion.'}
                  </div>
                </div>
                {/* Meta details */}
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4 p-5 rounded-2xl bg-slate-50 dark:bg-slate-900/60 border border-slate-100 dark:border-slate-800">
                  <div className="space-y-1.5">
                    <Label className="text-xs font-bold">
                      {isPunjabi ? 'ਫਾਰਮ ਦਾ ਨਾਮ (English Title) *' : 'Survey Title (English) *'}
                    </Label>
                    <Input
                      placeholder="e.g. Annual Infrastructure Report 2026"
                      value={builderTitle}
                      onChange={(e) => setBuilderTitle(e.target.value)}
                      className="font-bold text-sm rounded-xl"
                    />
                  </div>

                  <div className="space-y-1.5">
                    <Label className="text-xs font-bold">
                      {isPunjabi ? 'ਪੰਜਾਬੀ ਸਿਰਲੇਖ (Gurmukhi Title)' : 'Punjabi Title (Optional)'}
                    </Label>
                    <Input
                      placeholder="ਜਿਵੇਂ ਸਾਲਾਨਾ ਬੁਨਿਆਦੀ ਢਾਂਚਾ ਰਿਪੋਰਟ ੨੦੨੬"
                      value={builderPunjabiTitle}
                      onChange={(e) => setBuilderPunjabiTitle(e.target.value)}
                      className="font-bold text-sm rounded-xl"
                    />
                  </div>

                  <div className="space-y-1.5 md:col-span-2">
                    <Label className="text-xs font-bold">
                      {isPunjabi ? 'ਵੇਰਵਾ / ਉਦੇਸ਼' : 'Description / Purpose'}
                    </Label>
                    <Input
                      placeholder="Brief overview explaining what this survey covers..."
                      value={builderDescription}
                      onChange={(e) => setBuilderDescription(e.target.value)}
                      className="text-xs rounded-xl"
                    />
                  </div>

                  <div className="space-y-1.5 md:col-span-2">
                    <Label className="text-xs font-bold">
                      {isPunjabi ? 'ਸ਼ਾਖਾ ਲਈ ਨਿਰਦੇਸ਼' : 'Instructions for Branches'}
                    </Label>
                    <Textarea
                      placeholder="Specific instructions on how to fill, documents to keep ready, verification guidelines..."
                      value={builderInstructions}
                      onChange={(e) => setBuilderInstructions(e.target.value)}
                      className="text-xs rounded-xl h-18 resize-none"
                    />
                  </div>

                  <div className="space-y-1.5">
                    <Label className="text-xs font-bold">
                      {isPunjabi ? 'ਸ਼੍ਰੇਣੀ' : 'Category'}
                    </Label>
                    <Select
                      value={builderCategory}
                      onValueChange={(val: any) => setBuilderCategory(val)}
                    >
                      <SelectTrigger className="text-xs font-bold rounded-xl">
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="Infrastructure">Infrastructure & Buildings</SelectItem>
                        <SelectItem value="Academic">Academic & Schools</SelectItem>
                        <SelectItem value="Audit & Inventory">Audit & Inventory</SelectItem>
                        <SelectItem value="Religious & Langar">Religious & Langar</SelectItem>
                        <SelectItem value="General">General Administrative</SelectItem>
                      </SelectContent>
                    </Select>
                  </div>

                  <div className="space-y-1.5">
                    <Label className="text-xs font-bold">
                      {isPunjabi ? 'ਆਖ਼ਰੀ ਮਿਤੀ (Deadline)' : 'Response Deadline'}
                    </Label>
                    <Input
                      type="date"
                      value={builderDeadline}
                      onChange={(e) => setBuilderDeadline(e.target.value)}
                      className="text-xs font-bold rounded-xl"
                    />
                  </div>

                  {/* Repeat Schedule */}
                  <div className="space-y-1.5">
                    <Label className="text-xs font-bold flex items-center gap-1.5">
                      <RotateCcw className="h-3.5 w-3.5 text-amber-500" />
                      {isPunjabi ? 'ਦੁਹਰਾਓ (Repeat Survey)' : 'Repeat Survey Frequency'}
                    </Label>
                    <Select
                      value={builderRepeat}
                      onValueChange={(val: any) => setBuilderRepeat(val)}
                    >
                      <SelectTrigger className="text-xs font-bold rounded-xl">
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="none">One-time Survey (No recurrence)</SelectItem>
                        <SelectItem value="monthly">Monthly Recurring</SelectItem>
                        <SelectItem value="quarterly">Quarterly (Every 3 months)</SelectItem>
                        <SelectItem value="yearly">Yearly / Annual Audit</SelectItem>
                      </SelectContent>
                    </Select>
                  </div>

                  {/* Target Branches */}
                  <div className="space-y-1.5">
                    <div className="flex items-center justify-between">
                      <Label className="text-xs font-bold">
                        {isPunjabi ? 'ਸ਼ਾਖਾਵਾਂ ਚੁਣੋ' : 'Target Branches'}
                      </Label>
                      <div className="flex items-center gap-1.5">
                        <span className="text-[10px] text-slate-500 font-semibold">
                          {builderTargetAll ? 'All Branches' : 'Selected'}
                        </span>
                        <Switch
                          checked={builderTargetAll}
                          onCheckedChange={setBuilderTargetAll}
                        />
                      </div>
                    </div>

                    {!builderTargetAll && (
                      <div className="p-2 max-h-32 overflow-y-auto rounded-xl border border-slate-200 dark:border-slate-800 space-y-1 text-xs">
                        {availableBranches.map((b) => {
                          const checked = builderTargetBranches.includes(b.id);
                          return (
                            <label
                              key={b.id}
                              className="flex items-center gap-2 p-1 hover:bg-slate-100 dark:hover:bg-slate-800 rounded cursor-pointer"
                            >
                              <input
                                type="checkbox"
                                checked={checked}
                                onChange={(e) => {
                                  if (e.target.checked) {
                                    setBuilderTargetBranches([...builderTargetBranches, b.id]);
                                  } else {
                                    setBuilderTargetBranches(builderTargetBranches.filter((id) => id !== b.id));
                                  }
                                }}
                                className="rounded"
                              />
                              <span className="font-semibold text-slate-800 dark:text-slate-200">{b.name}</span>
                            </label>
                          );
                        })}
                      </div>
                    )}
                  </div>
                </div>

                {/* Questions Builder Section */}
                <div className="space-y-4">
                  <div className="flex items-center justify-between">
                    <div>
                      <h3 className="text-base font-extrabold text-slate-900 dark:text-white flex items-center gap-2">
                        <ClipboardList className="h-4 w-4 text-indigo-600" />
                        {isPunjabi ? 'ਫਾਰਮ ਦੇ ਪ੍ਰਸ਼ਨ' : 'Survey Questions'} ({builderQuestions.length})
                      </h3>
                      <p className="text-xs text-slate-500">
                        Customize question types, mandatory requirements, and measurement units.
                      </p>
                    </div>

                    <div className="flex items-center gap-2">
                      <Select
                        onValueChange={(val: SurveyQuestionType) => handleAddQuestion(val)}
                      >
                        <SelectTrigger className="h-9 w-44 text-xs font-bold rounded-xl border-dashed border-indigo-400">
                          <Plus className="h-3.5 w-3.5 mr-1 text-indigo-600" />
                          <span>+ Add Question</span>
                        </SelectTrigger>
                        <SelectContent>
                          <SelectItem value="text">📝 Short Text</SelectItem>
                          <SelectItem value="textarea">📄 Long Text / Remarks</SelectItem>
                          <SelectItem value="number">🔢 Number</SelectItem>
                          <SelectItem value="date">📅 Date</SelectItem>
                          <SelectItem value="boolean">🔘 Yes / No (Boolean)</SelectItem>
                          <SelectItem value="radio">⭕ Multiple Choice (Radio)</SelectItem>
                          <SelectItem value="dropdown">🔽 Dropdown List</SelectItem>
                          <SelectItem value="checkbox">☑️ Checkbox (Multi-select)</SelectItem>
                          <SelectItem value="file">📎 File / Photo Upload</SelectItem>
                        </SelectContent>
                      </Select>
                    </div>
                  </div>

                  <div className="space-y-3">
                    {builderQuestions.map((q, idx) => (
                      <div
                        key={q.id}
                        className="p-4 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900/80 shadow-sm space-y-3"
                      >
                        <div className="flex items-center justify-between gap-3">
                          <div className="flex items-center gap-2">
                            <span className="h-6 w-6 rounded-full bg-indigo-50 dark:bg-indigo-950 text-indigo-600 font-black text-xs flex items-center justify-center">
                              {idx + 1}
                            </span>
                            <Badge variant="outline" className="text-[10px] font-bold uppercase">
                              {q.type}
                            </Badge>
                          </div>

                          <div className="flex items-center gap-3">
                            <label className="flex items-center gap-1.5 text-xs font-semibold cursor-pointer">
                              <Switch
                                checked={q.required}
                                onCheckedChange={(val) => {
                                  const updated = [...builderQuestions];
                                  updated[idx] = { ...q, required: val };
                                  setBuilderQuestions(updated);
                                }}
                              />
                              <span className={q.required ? 'text-rose-600 font-bold' : 'text-slate-400'}>
                                Required *
                              </span>
                            </label>

                            <Button
                              variant="ghost"
                              size="sm"
                              onClick={() => {
                                setBuilderQuestions(builderQuestions.filter((_, i) => i !== idx));
                              }}
                              className="h-7 w-7 p-0 text-rose-500 hover:bg-rose-50 rounded-lg"
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                            </Button>
                          </div>
                        </div>

                        <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                          <div className="md:col-span-2 space-y-1">
                            <Label className="text-[11px] font-bold text-slate-600">Question Label (English) *</Label>
                            <Input
                              value={q.label}
                              onChange={(e) => {
                                const updated = [...builderQuestions];
                                updated[idx] = { ...q, label: e.target.value };
                                setBuilderQuestions(updated);
                              }}
                              className="font-bold text-xs rounded-xl"
                            />
                          </div>

                          <div className="space-y-1">
                            <Label className="text-[11px] font-bold text-slate-600">Punjabi Label (Optional)</Label>
                            <Input
                              value={q.punjabiLabel || ''}
                              onChange={(e) => {
                                const updated = [...builderQuestions];
                                updated[idx] = { ...q, punjabiLabel: e.target.value };
                                setBuilderQuestions(updated);
                              }}
                              placeholder="ਪੰਜਾਬੀ ਵਿੱਚ ਸਵਾਲ..."
                              className="text-xs rounded-xl"
                            />
                          </div>
                        </div>

                        {/* Extra configurations per type */}
                        {q.type === 'number' && (
                          <div className="w-48 space-y-1">
                            <Label className="text-[11px] font-bold text-slate-600">Unit of Measurement</Label>
                            <Input
                              value={q.unit || ''}
                              onChange={(e) => {
                                const updated = [...builderQuestions];
                                updated[idx] = { ...q, unit: e.target.value };
                                setBuilderQuestions(updated);
                              }}
                              placeholder="e.g. Students, Rooms, ₹, Quintals"
                              className="text-xs rounded-xl"
                            />
                          </div>
                        )}

                        {['radio', 'dropdown', 'checkbox'].includes(q.type) && (
                          <div className="space-y-1.5 pt-1">
                            <Label className="text-[11px] font-bold text-slate-600">
                              Options (Comma-separated)
                            </Label>
                            <Input
                              value={(q.options || []).join(', ')}
                              onChange={(e) => {
                                const opts = e.target.value.split(',').map((s) => s.trim()).filter(Boolean);
                                const updated = [...builderQuestions];
                                updated[idx] = { ...q, options: opts };
                                setBuilderQuestions(updated);
                              }}
                              placeholder="Option 1, Option 2, Option 3..."
                              className="text-xs rounded-xl"
                            />
                          </div>
                        )}
                      </div>
                    ))}
                  </div>
                </div>
              </CardContent>

              <CardFooter className="bg-slate-50/50 dark:bg-slate-900/50 border-t border-slate-100 dark:border-slate-800 flex justify-end gap-3 p-4">
                <Button
                  variant="outline"
                  onClick={() => handleSaveFormBuilder(false)}
                  className="rounded-xl font-bold text-xs"
                >
                  Save as Draft
                </Button>
                <Button
                  onClick={() => handleSaveFormBuilder(true)}
                  className="bg-indigo-600 hover:bg-indigo-700 text-white font-bold rounded-xl text-xs gap-2"
                >
                  <Send className="h-4 w-4" />
                  Publish Survey Now
                </Button>
              </CardFooter>
            </Card>
          </TabsContent>
        )}

        {/* ========================================================================= */}
        {/* TAB 4: ANALYTICS, CHARTS & SUMMARY REPORTS */}
        {/* ========================================================================= */}
        <TabsContent value="reports" className="space-y-6 m-0">
          {surveyMetrics && currentSelectedSurvey && (
            <div className="space-y-6">
              {/* Header Card */}
              <div className="p-6 rounded-3xl bg-slate-900 text-white border border-slate-800 space-y-4">
                <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
                  <div>
                    <Badge className="bg-amber-500/20 text-amber-300 border-amber-400/30 text-[10px] font-bold">
                      {currentSelectedSurvey.category}
                    </Badge>
                    <h2 className="text-xl md:text-2xl font-black mt-1">
                      {currentSelectedSurvey.title} — Analytics Summary
                    </h2>
                    <p className="text-xs text-slate-300 mt-0.5">
                      Aggregated institutional totals, response ratios, and comparative metrics across branches.
                    </p>
                  </div>

                  <div className="flex items-center gap-4 text-center">
                    <div className="px-4 py-2 rounded-2xl bg-white/5 border border-white/10">
                      <p className="text-[10px] uppercase font-bold text-slate-400">Response Rate</p>
                      <p className="text-2xl font-black text-emerald-400">
                        {surveyMetrics.completionRate}%
                      </p>
                    </div>
                    <div className="px-4 py-2 rounded-2xl bg-white/5 border border-white/10">
                      <p className="text-[10px] uppercase font-bold text-slate-400">Submissions</p>
                      <p className="text-2xl font-black text-amber-400">
                        {surveyMetrics.completedCount} / {surveyMetrics.totalTargeted}
                      </p>
                    </div>
                  </div>
                </div>

                <div className="space-y-1.5">
                  <div className="flex justify-between text-xs font-semibold text-slate-300">
                    <span>Institutional Progress</span>
                    <span>{surveyMetrics.completedCount} of {surveyMetrics.totalTargeted} branches submitted</span>
                  </div>
                  <Progress value={surveyMetrics.completionRate} className="h-2.5 rounded-full bg-white/10" />
                </div>
              </div>

              {/* Numerical Aggregates Cards (e.g. Students, Classrooms, Computers) */}
              <div>
                <h3 className="text-sm font-extrabold uppercase text-slate-500 tracking-wider mb-3">
                  {isPunjabi ? 'ਕੁੱਲ ਸੰਸਥਾਗਤ ਅੰਕੜੇ' : 'Aggregated Institutional Totals'}
                </h3>
                <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-4 gap-4">
                  {Object.entries(surveyMetrics.numericAggregates).map(([qId, agg]) => (
                    <Card key={qId} className="rounded-2xl border-slate-200 dark:border-slate-800 shadow-sm p-4">
                      <p className="text-xs font-bold text-slate-500 truncate" title={agg.label}>
                        {agg.label}
                      </p>
                      <div className="flex items-baseline gap-2 mt-2">
                        <span className="text-3xl font-black text-indigo-600 dark:text-indigo-400">
                          {agg.total.toLocaleString()}
                        </span>
                        {agg.unit && (
                          <span className="text-xs font-bold text-slate-400 uppercase">
                            {agg.unit}
                          </span>
                        )}
                      </div>
                      <p className="text-[11px] text-slate-400 mt-1">
                        Average: <span className="font-bold text-slate-700 dark:text-slate-300">{agg.avg}</span> per reporting branch
                      </p>
                    </Card>
                  ))}
                </div>
              </div>

              {/* Branch Comparison Cards */}
              <Card className="rounded-3xl border-slate-200 dark:border-slate-800 shadow-sm p-6">
                <CardTitle className="text-base font-extrabold mb-1">
                  {isPunjabi ? 'ਸ਼ਾਖਾਵਾਂ ਦੀ ਆਪਸੀ ਤੁਲਨਾ' : 'Branch-by-Branch Comparison'}
                </CardTitle>
                <CardDescription className="text-xs mb-4">
                  Comparing key reported figures across responding institutions.
                </CardDescription>

                <div className="space-y-4">
                  {surveyMetrics.targetedBranches.map((branch) => {
                    const resp = getBranchResponse(currentSelectedSurvey.id, branch.id);
                    const isCompleted = resp?.status === 'submitted';

                    return (
                      <div
                        key={branch.id}
                        className="p-4 rounded-2xl border border-slate-100 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-900/40 flex flex-col md:flex-row md:items-center justify-between gap-4"
                      >
                        <div className="space-y-1 min-w-[200px]">
                          <div className="flex items-center gap-2">
                            <Building2 className="h-4 w-4 text-indigo-600" />
                            <span className="font-bold text-xs text-slate-900 dark:text-white">
                              {branch.name}
                            </span>
                          </div>
                          <span className="text-[10px] text-slate-400 font-mono">{branch.id}</span>
                        </div>

                        {isCompleted ? (
                          <div className="flex flex-wrap items-center gap-4">
                            {currentSelectedSurvey.questions
                              .filter((q) => q.type === 'number')
                              .slice(0, 3)
                              .map((q) => {
                                const val = resp?.answers?.[q.id];
                                return (
                                  <div key={q.id} className="text-center px-3 py-1.5 rounded-xl bg-white dark:bg-slate-800 border shadow-xs">
                                    <p className="text-[10px] text-slate-400 font-medium truncate max-w-[100px]">
                                      {q.label}
                                    </p>
                                    <p className="text-sm font-black text-slate-900 dark:text-white">
                                      {val !== undefined ? val : '—'} {q.unit}
                                    </p>
                                  </div>
                                );
                              })}
                            <Badge className="bg-emerald-500/15 text-emerald-700 dark:text-emerald-400 border-emerald-300 font-bold text-[10px]">
                              ✅ Verified
                            </Badge>
                          </div>
                        ) : (
                          <Badge variant="outline" className="text-slate-400 font-medium text-xs">
                            Awaiting Response (⏳)
                          </Badge>
                        )}
                      </div>
                    );
                  })}
                </div>
              </Card>
            </div>
          )}
        </TabsContent>

        {/* ========================================================================= */}
        {/* TAB 5: PRE-BUILT INSTITUTIONAL TEMPLATES */}
        {/* ========================================================================= */}
        {isAdmin && (
          <TabsContent value="templates" className="space-y-6 m-0">
            <div>
              <h2 className="text-xl font-black text-slate-900 dark:text-white">
                {isPunjabi ? 'ਸ਼੍ਰੋਮਣੀ ਕਮੇਟੀ ਸੰਸਥਾਗਤ ਟੈਂਪਲੇਟਸ' : 'Institutional Pre-Built Templates'}
              </h2>
              <p className="text-xs text-slate-500 mt-1">
                One-click templates configured with standard SGPC Ledger questions, compliance indicators, and document checklists.
              </p>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
              {PREBUILT_SURVEY_TEMPLATES.map((tmpl, idx) => (
                <Card
                  key={idx}
                  className="rounded-3xl border border-slate-200 dark:border-slate-800 shadow-md hover:shadow-xl transition-all duration-300 flex flex-col justify-between overflow-hidden"
                >
                  <CardHeader className="space-y-2">
                    <div className="flex items-center justify-between">
                      <Badge className="bg-indigo-500/10 text-indigo-700 dark:text-indigo-400 border-indigo-200 text-[10px] font-bold">
                        {tmpl.category}
                      </Badge>
                      <Badge variant="outline" className="text-[10px] font-bold">
                        🔄 {tmpl.repeatFrequency}
                      </Badge>
                    </div>

                    <CardTitle className="text-lg font-black text-slate-900 dark:text-white">
                      {tmpl.title}
                    </CardTitle>
                    {tmpl.punjabiTitle && (
                      <p className="text-xs font-semibold text-amber-600 dark:text-amber-400">
                        {tmpl.punjabiTitle}
                      </p>
                    )}
                    <CardDescription className="text-xs line-clamp-2">
                      {tmpl.description}
                    </CardDescription>
                  </CardHeader>

                  <CardContent className="space-y-2 text-xs">
                    <p className="font-bold text-slate-600 dark:text-slate-300">
                      Included Questions ({tmpl.questions.length}):
                    </p>
                    <ul className="space-y-1 text-slate-500 dark:text-slate-400 pl-4 list-disc">
                      {tmpl.questions.slice(0, 4).map((q) => (
                        <li key={q.id} className="truncate">
                          <span className="font-semibold text-slate-700 dark:text-slate-300">{q.label}</span> ({q.type})
                        </li>
                      ))}
                      {tmpl.questions.length > 4 && (
                        <li className="text-[11px] font-bold text-indigo-500">
                          + {tmpl.questions.length - 4} more questions
                        </li>
                      )}
                    </ul>
                  </CardContent>

                  <CardFooter className="pt-4 border-t border-slate-100 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-900/50 flex justify-end">
                    <Button
                      onClick={() => initFormBuilder(tmpl)}
                      className="bg-indigo-600 hover:bg-indigo-700 text-white font-bold rounded-xl text-xs gap-2 shadow-md shadow-indigo-500/20"
                    >
                      <Sparkles className="h-3.5 w-3.5 text-amber-300" />
                      {isPunjabi ? 'ਇਹ ਟੈਂਪਲੇਟ ਵਰਤੋ' : 'Use This Template'}
                    </Button>
                  </CardFooter>
                </Card>
              ))}
            </div>
          </TabsContent>
        )}
      </Tabs>

      {/* ========================================================================= */}
      {/* MODAL 1: BRANCH FORM FILLER (WITH DRAFT & FINAL SUBMIT) */}
      {/* ========================================================================= */}
      <Dialog open={fillSurveyModalOpen} onOpenChange={setFillSurveyModalOpen}>
        <DialogContent className="max-w-3xl max-h-[90vh] overflow-y-auto rounded-3xl p-6 sm:p-8">
          {activeFillSurvey && (
            <div className="space-y-6">
              {/* Form Header */}
              <div className="border-b border-slate-100 dark:border-slate-800 pb-4">
                <div className="flex items-center justify-between gap-2">
                  <Badge className="bg-indigo-500/10 text-indigo-600 text-[10px] font-bold">
                    {activeFillSurvey.category}
                  </Badge>
                  <span className="text-xs text-slate-400 font-semibold">
                    Deadline: {new Date(activeFillSurvey.deadline).toLocaleDateString()}
                  </span>
                </div>
                <h2 className="text-2xl font-black text-slate-900 dark:text-white mt-1">
                  {activeFillSurvey.title}
                </h2>
                {activeFillSurvey.punjabiTitle && (
                  <p className="text-sm font-bold text-amber-600 dark:text-amber-400">
                    {activeFillSurvey.punjabiTitle}
                  </p>
                )}
                {activeFillSurvey.instructions && (
                  <div className="mt-3 p-3 rounded-2xl bg-amber-500/10 border border-amber-500/20 text-xs text-amber-800 dark:text-amber-300 font-medium">
                    📌 {activeFillSurvey.instructions}
                  </div>
                )}
              </div>

              {/* Already Submitted Notice */}
              {activeResponseStatus === 'submitted' && (
                <div className="p-4 rounded-2xl bg-emerald-500/15 border border-emerald-500/30 flex items-center justify-between">
                  <div className="flex items-center gap-3">
                    <CheckCircle2 className="h-6 w-6 text-emerald-600" />
                    <div>
                      <p className="text-xs font-black text-emerald-800 dark:text-emerald-300">
                        {isPunjabi ? 'ਸਰਵੇਖਣ ਪਹਿਲਾਂ ਹੀ ਜਮ੍ਹਾਂ ਕਰ ਦਿੱਤਾ ਗਿਆ ਹੈ' : 'Survey Response Already Submitted'}
                      </p>
                      <p className="text-[11px] text-emerald-700/80 dark:text-emerald-400">
                        You can review your submitted figures below.
                      </p>
                    </div>
                  </div>
                  <Badge className="bg-emerald-600 text-white font-bold text-xs">
                    Submitted
                  </Badge>
                </div>
              )}

              {/* Questions List */}
              <div className="space-y-5">
                {activeFillSurvey.questions.map((q, idx) => {
                  const val = activeFillAnswers[q.id];
                  const attachments = activeFillAttachments[q.id] || [];

                  return (
                    <div
                      key={q.id}
                      className="p-4 rounded-2xl border border-slate-200 dark:border-slate-800 bg-slate-50/40 dark:bg-slate-900/40 space-y-2.5"
                    >
                      <div className="flex items-start justify-between gap-2">
                        <Label className="text-xs font-extrabold text-slate-800 dark:text-slate-200">
                          {idx + 1}. {q.label} {q.required && <span className="text-rose-500">*</span>}
                        </Label>
                        {q.unit && (
                          <Badge variant="outline" className="text-[10px] font-bold text-slate-500">
                            {q.unit}
                          </Badge>
                        )}
                      </div>

                      {q.punjabiLabel && (
                        <p className="text-[11px] text-amber-600 dark:text-amber-400 font-medium">
                          {q.punjabiLabel}
                        </p>
                      )}

                      {q.description && (
                        <p className="text-[11px] text-slate-500">
                          {q.description}
                        </p>
                      )}

                      {/* Question Inputs */}
                      {q.type === 'text' && (
                        <Input
                          placeholder={q.placeholder || 'Enter answer...'}
                          value={val || ''}
                          disabled={activeResponseStatus === 'submitted'}
                          onChange={(e) =>
                            setActiveFillAnswers({ ...activeFillAnswers, [q.id]: e.target.value })
                          }
                          className="text-xs rounded-xl"
                        />
                      )}

                      {q.type === 'textarea' && (
                        <Textarea
                          placeholder={q.placeholder || 'Enter complete remarks...'}
                          value={val || ''}
                          disabled={activeResponseStatus === 'submitted'}
                          onChange={(e) =>
                            setActiveFillAnswers({ ...activeFillAnswers, [q.id]: e.target.value })
                          }
                          className="text-xs rounded-xl h-20 resize-none"
                        />
                      )}

                      {q.type === 'number' && (
                        <Input
                          type="number"
                          placeholder={q.placeholder || '0'}
                          value={val !== undefined ? val : ''}
                          disabled={activeResponseStatus === 'submitted'}
                          onChange={(e) =>
                            setActiveFillAnswers({ ...activeFillAnswers, [q.id]: e.target.value ? Number(e.target.value) : '' })
                          }
                          className="text-xs font-bold rounded-xl max-w-xs"
                        />
                      )}

                      {q.type === 'date' && (
                        <Input
                          type="date"
                          value={val || ''}
                          disabled={activeResponseStatus === 'submitted'}
                          onChange={(e) =>
                            setActiveFillAnswers({ ...activeFillAnswers, [q.id]: e.target.value })
                          }
                          className="text-xs font-bold rounded-xl max-w-xs"
                        />
                      )}

                      {q.type === 'boolean' && (
                        <div className="flex items-center gap-3">
                          <Button
                            type="button"
                            variant={val === true ? 'default' : 'outline'}
                            size="sm"
                            disabled={activeResponseStatus === 'submitted'}
                            onClick={() =>
                              setActiveFillAnswers({ ...activeFillAnswers, [q.id]: true })
                            }
                            className={`rounded-xl text-xs font-bold px-4 ${
                              val === true ? 'bg-emerald-600 hover:bg-emerald-700 text-white' : ''
                            }`}
                          >
                            <Check className="h-3.5 w-3.5 mr-1" />
                            {isPunjabi ? 'ਹਾਂ (Yes)' : 'Yes'}
                          </Button>
                          <Button
                            type="button"
                            variant={val === false ? 'default' : 'outline'}
                            size="sm"
                            disabled={activeResponseStatus === 'submitted'}
                            onClick={() =>
                              setActiveFillAnswers({ ...activeFillAnswers, [q.id]: false })
                            }
                            className={`rounded-xl text-xs font-bold px-4 ${
                              val === false ? 'bg-rose-600 hover:bg-rose-700 text-white' : ''
                            }`}
                          >
                            {isPunjabi ? 'ਨਹੀਂ (No)' : 'No'}
                          </Button>
                        </div>
                      )}

                      {q.type === 'dropdown' && (
                        <Select
                          value={val || ''}
                          disabled={activeResponseStatus === 'submitted'}
                          onValueChange={(choice) =>
                            setActiveFillAnswers({ ...activeFillAnswers, [q.id]: choice })
                          }
                        >
                          <SelectTrigger className="text-xs font-bold rounded-xl max-w-sm">
                            <SelectValue placeholder="Select Option" />
                          </SelectTrigger>
                          <SelectContent>
                            {(q.options || []).map((opt) => (
                              <SelectItem key={opt} value={opt} className="text-xs">
                                {opt}
                              </SelectItem>
                            ))}
                          </SelectContent>
                        </Select>
                      )}

                      {q.type === 'radio' && (
                        <div className="space-y-1.5 pt-1">
                          {(q.options || []).map((opt) => (
                            <label
                              key={opt}
                              className="flex items-center gap-2 p-1.5 rounded-lg hover:bg-white dark:hover:bg-slate-800 cursor-pointer text-xs"
                            >
                              <input
                                type="radio"
                                name={q.id}
                                value={opt}
                                checked={val === opt}
                                disabled={activeResponseStatus === 'submitted'}
                                onChange={() =>
                                  setActiveFillAnswers({ ...activeFillAnswers, [q.id]: opt })
                                }
                              />
                              <span className="font-semibold">{opt}</span>
                            </label>
                          ))}
                        </div>
                      )}

                      {q.type === 'checkbox' && (
                        <div className="space-y-1.5 pt-1">
                          {(q.options || []).map((opt) => {
                            const currentArr: string[] = Array.isArray(val) ? val : [];
                            const isChecked = currentArr.includes(opt);
                            return (
                              <label
                                key={opt}
                                className="flex items-center gap-2 p-1.5 rounded-lg hover:bg-white dark:hover:bg-slate-800 cursor-pointer text-xs"
                              >
                                <input
                                  type="checkbox"
                                  checked={isChecked}
                                  disabled={activeResponseStatus === 'submitted'}
                                  onChange={(e) => {
                                    if (e.target.checked) {
                                      setActiveFillAnswers({
                                        ...activeFillAnswers,
                                        [q.id]: [...currentArr, opt],
                                      });
                                    } else {
                                      setActiveFillAnswers({
                                        ...activeFillAnswers,
                                        [q.id]: currentArr.filter((item) => item !== opt),
                                      });
                                    }
                                  }}
                                />
                                <span className="font-semibold">{opt}</span>
                              </label>
                            );
                          })}
                        </div>
                      )}

                      {q.type === 'file' && (
                        <div className="space-y-2">
                          {activeResponseStatus !== 'submitted' && (
                            <div className="flex items-center gap-3">
                              <label className="cursor-pointer inline-flex items-center gap-2 px-3 py-2 rounded-xl bg-indigo-50 dark:bg-indigo-950/40 border border-indigo-200 dark:border-indigo-800 text-indigo-600 dark:text-indigo-400 font-bold text-xs hover:bg-indigo-100 transition-colors">
                                <UploadCloud className="h-4 w-4" />
                                <span>Choose Document / Photo</span>
                                <input
                                  type="file"
                                  className="hidden"
                                  onChange={(e) => handleFileUpload(q.id, e)}
                                />
                              </label>
                              <span className="text-[10px] text-slate-400">PDF, JPG, PNG up to 10MB</span>
                            </div>
                          )}

                          {attachments.length > 0 && (
                            <div className="space-y-1 pt-1">
                              {attachments.map((att, attIdx) => (
                                <div
                                  key={attIdx}
                                  className="p-2 rounded-xl bg-white dark:bg-slate-800 border flex items-center justify-between text-xs"
                                >
                                  <div className="flex items-center gap-2">
                                    <Paperclip className="h-3.5 w-3.5 text-indigo-500" />
                                    <span className="font-bold text-slate-700 dark:text-slate-200">{att.name}</span>
                                    {att.size && (
                                      <span className="text-[10px] text-slate-400">({(att.size / 1024).toFixed(1)} KB)</span>
                                    )}
                                  </div>
                                  {att.dataUrl && (
                                    <a
                                      href={att.dataUrl}
                                      download={att.name}
                                      className="text-indigo-600 hover:underline font-bold text-xs"
                                    >
                                      Download
                                    </a>
                                  )}
                                </div>
                              ))}
                            </div>
                          )}
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>

              {/* Form Action Buttons */}
              <DialogFooter className="border-t border-slate-100 dark:border-slate-800 pt-4 flex flex-row items-center justify-between gap-3">
                <Button
                  variant="outline"
                  onClick={() => setFillSurveyModalOpen(false)}
                  className="rounded-xl font-bold text-xs"
                >
                  Close
                </Button>

                {activeResponseStatus !== 'submitted' && (
                  <div className="flex items-center gap-2">
                    <Button
                      variant="secondary"
                      disabled={isSubmittingResponse}
                      onClick={() => handleSaveResponse('draft')}
                      className="rounded-xl font-bold text-xs gap-1.5"
                    >
                      <Save className="h-3.5 w-3.5" />
                      {isPunjabi ? 'ਡਰਾਫਟ ਸੁਰੱਖਿਅਤ ਕਰੋ' : 'Save Draft'}
                    </Button>

                    <Button
                      disabled={isSubmittingResponse}
                      onClick={() => handleSaveResponse('submitted')}
                      className="bg-indigo-600 hover:bg-indigo-700 text-white font-bold rounded-xl text-xs gap-1.5 shadow-md shadow-indigo-500/20"
                    >
                      <Send className="h-3.5 w-3.5" />
                      {isPunjabi ? 'ਅੰਤਿਮ ਜਮ੍ਹਾਂ ਕਰੋ' : 'Submit Final Response'}
                    </Button>
                  </div>
                )}
              </DialogFooter>
            </div>
          )}
        </DialogContent>
      </Dialog>

      {/* ========================================================================= */}
      {/* MODAL 2: VIEW COMPLETE BRANCH RESPONSE (ADMIN & REVIEW) */}
      {/* ========================================================================= */}
      <Dialog open={viewResponseModalOpen} onOpenChange={setViewResponseModalOpen}>
        <DialogContent className="max-w-2xl max-h-[85vh] overflow-y-auto rounded-3xl p-6 sm:p-8">
          {viewingResponse && (
            <div className="space-y-6">
              <div className="border-b border-slate-100 dark:border-slate-800 pb-4">
                <div className="flex items-center justify-between">
                  <Badge
                    className={
                      viewingResponse.response?.status === 'submitted'
                        ? 'bg-emerald-600 text-white font-bold text-xs'
                        : 'bg-amber-500 text-white font-bold text-xs'
                    }
                  >
                    {viewingResponse.response?.status === 'submitted' ? '✅ Completed' : '⏳ Pending / Draft'}
                  </Badge>

                  {viewingResponse.response?.submittedAt && (
                    <span className="text-xs text-slate-400 font-mono">
                      Submitted: {new Date(viewingResponse.response.submittedAt).toLocaleString()}
                    </span>
                  )}
                </div>

                <h3 className="text-xl font-black text-slate-900 dark:text-white mt-2">
                  {viewingResponse.branchName}
                </h3>
                <p className="text-xs text-slate-500 font-medium">
                  {viewingResponse.survey?.title}
                </p>

                {viewingResponse.response?.submittedByName && (
                  <p className="text-xs text-indigo-600 font-semibold mt-1">
                    Submitted by: {viewingResponse.response.submittedByName} ({viewingResponse.response.submittedByRole || 'Staff'})
                  </p>
                )}
              </div>

              {/* Full Questionnaire Review */}
              {viewingResponse.response ? (
                <div className="space-y-4">
                  {viewingResponse.survey?.questions.map((q, idx) => {
                    const ans = viewingResponse.response?.answers[q.id];
                    const attachments = viewingResponse.response?.attachments?.[q.id] || [];

                    let formattedAns = '—';
                    if (ans !== undefined && ans !== null && ans !== '') {
                      if (typeof ans === 'boolean') {
                        formattedAns = ans ? 'Yes (ਹਾਂ)' : 'No (ਨਹੀਂ)';
                      } else if (Array.isArray(ans)) {
                        formattedAns = ans.join(', ');
                      } else {
                        formattedAns = `${ans} ${q.unit || ''}`;
                      }
                    }

                    return (
                      <div
                        key={q.id}
                        className="p-3.5 rounded-2xl bg-slate-50 dark:bg-slate-900 border border-slate-100 dark:border-slate-800 space-y-1.5"
                      >
                        <p className="text-xs font-bold text-slate-500">
                          {idx + 1}. {q.label}
                        </p>
                        <p className="text-sm font-extrabold text-slate-900 dark:text-white">
                          {formattedAns}
                        </p>

                        {/* File downloads */}
                        {attachments.length > 0 && (
                          <div className="pt-2 border-t border-slate-200 dark:border-slate-800 space-y-1">
                            <span className="text-[10px] font-bold uppercase text-slate-400">Attached Documents:</span>
                            {attachments.map((att, i) => (
                              <div key={i} className="flex items-center justify-between text-xs font-semibold">
                                <span className="flex items-center gap-1.5">
                                  <Paperclip className="h-3 w-3 text-indigo-500" />
                                  {att.name}
                                </span>
                                {att.dataUrl && (
                                  <a href={att.dataUrl} download={att.name} className="text-indigo-600 hover:underline">
                                    Download
                                  </a>
                                )}
                              </div>
                            ))}
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              ) : (
                <div className="text-center py-10 text-slate-400">
                  <Clock className="h-10 w-10 mx-auto mb-2 text-slate-300" />
                  <p className="font-bold text-sm">No response submitted yet by this branch.</p>
                  <p className="text-xs text-slate-500 mt-1">This branch has this survey pending.</p>
                </div>
              )}

              <DialogFooter className="pt-4 border-t border-slate-100 dark:border-slate-800 flex justify-end">
                <Button
                  variant="outline"
                  onClick={() => setViewResponseModalOpen(false)}
                  className="rounded-xl font-bold text-xs"
                >
                  Close
                </Button>
              </DialogFooter>
            </div>
          )}
        </DialogContent>
      </Dialog>
    </div>
  );
}
