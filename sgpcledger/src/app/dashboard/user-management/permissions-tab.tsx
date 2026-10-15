'use client';

import * as React from 'react';
import { useData } from '@/context/data-context';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Switch } from '@/components/ui/switch';
import { Label } from '@/components/ui/label';
import { useToast } from '@/hooks/use-toast';
import { Input } from '@/components/ui/input';
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
  SheetTrigger,
  SheetFooter,
} from '@/components/ui/sheet';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { 
    ShieldCheck, 
    Search, 
    Users, 
    ChevronRight, 
    Save, 
    LayoutGrid, 
    Wallet, 
    Receipt, 
    Package, 
    Loader2, 
    Mail, 
    Briefcase, 
    FileText,
    Sparkles,
    Sliders,
    Scale,
    CalendarDays,
    GraduationCap,
    Truck,
    ClipboardList,
    GitPullRequest
} from 'lucide-react';
import { ScrollArea } from '@/components/ui/scroll-area';
import { Separator } from '@/components/ui/separator';
import { Badge } from '@/components/ui/badge';
import type { UserProfile } from '@/lib/types';
import {
  PREDEFINED_PERMISSION_PRESETS,
  DUTY_CATEGORIES,
  STAFF_SLIDE_FEATURES,
  getPresetById,
  detectMatchingPreset,
  getDutySummary,
  deriveSlideBatchFromDuties,
  DUTY_TO_FEATURE_MAP,
} from '@/lib/permission-presets';

const ICON_MAP: Record<string, React.ElementType> = {
  LayoutGrid,
  Wallet,
  Receipt,
  ShieldCheck,
  Package,
  Mail,
  Users,
  Scale,
  CalendarDays,
  GraduationCap,
  Truck,
  ClipboardList,
  GitPullRequest,
};

export function UserPermissionsSheet({
  user,
  isTeamMemberRecord,
  trigger,
}: {
  user: UserProfile;
  isTeamMemberRecord: boolean;
  trigger?: React.ReactNode;
}) {
  const {
    saveUserDutyPermissions,
    currentUserRole,
    userPermissionOverrides,
  } = useData();
  const { toast } = useToast();
  const [localDuties, setLocalDuties] = React.useState<Record<string, boolean>>(user.assignedDuties || {});
  const [localPresetId, setLocalPresetId] = React.useState<string>(user.assignedPresetId || '');
  const [localSlideOverrides, setLocalSlideOverrides] = React.useState<Record<string, boolean>>({});
  const [isSaving, setIsSaving] = React.useState(false);
  const [open, setOpen] = React.useState(false);

  // Sync state when user prop changes or sheet opens
  React.useEffect(() => {
    setLocalDuties(user.assignedDuties || {});
    setLocalPresetId(user.assignedPresetId || '');
    const userOverrides = userPermissionOverrides[user.uid] || {};
    setLocalSlideOverrides(userOverrides);
  }, [user, userPermissionOverrides, open]);

  const summary = React.useMemo(() => getDutySummary(localDuties), [localDuties]);
  const matchedPreset = React.useMemo(() => {
    if (localPresetId) {
      const p = getPresetById(localPresetId);
      if (p) return p;
    }
    return detectMatchingPreset(localDuties);
  }, [localPresetId, localDuties]);

  const handlePresetSelect = (presetId: string) => {
    setLocalPresetId(presetId);
    const preset = getPresetById(presetId);
    if (preset) {
      const nextDuties = { ...preset.duties };
      setLocalDuties(nextDuties);
      const derivedSlides = deriveSlideBatchFromDuties(nextDuties);
      setLocalSlideOverrides((prev) => ({ ...prev, ...derivedSlides }));

      toast({
        title: 'Template Applied',
        description: `Applied ${preset.name} template. Click "Save Permissions" to persist changes to the database.`,
      });
    }
  };

  const handleToggleDuty = (dutyId: string, checked: boolean, catFeatureId?: string) => {
    setLocalDuties((prev) => {
      const updated = { ...prev, [dutyId]: checked };
      return updated;
    });

    const targetFeatureId = catFeatureId || DUTY_TO_FEATURE_MAP[dutyId];
    if (targetFeatureId) {
      if (checked) {
        setLocalSlideOverrides((prev) => ({ ...prev, [targetFeatureId]: true }));
      }
    }
  };

  const handleSelectAllCategory = (category: typeof DUTY_CATEGORIES[number], selectAll: boolean) => {
    setLocalDuties((prev) => {
      const next = { ...prev };
      category.items.forEach((item) => {
        next[item.id] = selectAll;
      });
      return next;
    });

    if (category.featureId) {
      setLocalSlideOverrides((prev) => ({
        ...prev,
        [category.featureId!]: selectAll,
      }));
    }
  };

  const handleGlobalSelectAll = (enableAll: boolean) => {
    setLocalDuties((prev) => {
      const next = { ...prev };
      DUTY_CATEGORIES.forEach((cat) => {
        cat.items.forEach((item) => {
          next[item.id] = enableAll;
        });
      });
      return next;
    });

    const allSlides: Record<string, boolean> = {};
    STAFF_SLIDE_FEATURES.forEach(({ id }) => {
      allSlides[id] = enableAll;
    });
    setLocalSlideOverrides(allSlides);
    if (!enableAll) {
      setLocalPresetId('');
    }
  };

  const handleSave = async () => {
    setIsSaving(true);
    try {
      // Ensure slide overrides mirror active duties
      const derivedSlides = deriveSlideBatchFromDuties(localDuties);
      const combinedSlideUpdates = {
        ...derivedSlides,
        ...localSlideOverrides,
      };

      await saveUserDutyPermissions({
        userId: user.uid,
        assignedDuties: localDuties,
        assignedPresetId: localPresetId || null,
        slideUpdates: combinedSlideUpdates,
      });

      toast({
        title: 'Permissions Saved Successfully 🟢',
        description: `Duty assignments and module access updated permanently for ${user.displayName || user.email}.`,
      });
      setOpen(false);
    } catch (e) {
      toast({
        variant: 'destructive',
        title: 'Error Saving Permissions',
        description: e instanceof Error ? e.message : 'Failed to save permissions.',
      });
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <Sheet open={open} onOpenChange={setOpen}>
      <SheetTrigger asChild>
        {trigger ? (
          trigger
        ) : (
          <Button variant="ghost" className="w-full justify-between hover:bg-primary/5 group h-16 rounded-2xl px-4">
            <div className="flex items-center gap-3">
              <div className="h-11 w-11 rounded-xl bg-primary/10 flex items-center justify-center text-primary font-black text-sm shadow-inner">
                {(user.displayName || user.email || '?').charAt(0).toUpperCase()}
              </div>
              <div className="text-left">
                <div className="flex items-center gap-2">
                  <p className="text-sm font-black uppercase tracking-tight text-slate-900">{user.displayName || user.email}</p>
                  {matchedPreset && (
                    <Badge variant="outline" className="text-[9px] font-bold border-primary/30 text-primary py-0 px-2 h-5">
                      {matchedPreset.name}
                    </Badge>
                  )}
                </div>
                <p className="text-[10px] text-muted-foreground uppercase font-black tracking-widest">
                  {user.designation || 'Staff Member'} • {summary.activeCount} / {summary.totalCount} Duties Active
                </p>
              </div>
            </div>
            <ChevronRight className="h-4 w-4 text-muted-foreground group-hover:translate-x-1 transition-transform opacity-30" />
          </Button>
        )}
      </SheetTrigger>
      <SheetContent className="sm:max-w-xl flex flex-col p-0 text-slate-900 border-none shadow-2xl rounded-l-[3rem]">
        <SheetHeader className="p-8 pb-6 border-b bg-gradient-to-br from-primary/10 via-amber-500/5 to-transparent text-slate-900">
          <div className="flex items-center gap-6">
            <div className="h-16 w-16 rounded-[1.5rem] bg-primary flex items-center justify-center text-white text-2xl font-black shadow-xl shrink-0">
              {(user.displayName || '?').charAt(0).toUpperCase()}
            </div>
            <div className="space-y-1 text-left">
              <SheetTitle className="text-2xl font-black tracking-tight text-slate-900 uppercase">Manage Staff Permissions</SheetTitle>
              <SheetDescription className="font-medium text-slate-600">{user.displayName || user.name} • {user.email}</SheetDescription>
              <div className="flex items-center gap-2 pt-1">
                <Badge className="text-[10px] font-black uppercase bg-primary/10 text-primary border-none">
                  {summary.activeCount} / {summary.totalCount} Clearances Granted
                </Badge>
              </div>
            </div>
          </div>

          {/* Quick Predefined Preset Selector & Global Select All / Clear All */}
          <div className="mt-4 p-4 rounded-2xl bg-background/80 border text-left space-y-3">
            <div className="flex items-center justify-between">
              <Label className="text-[10px] font-black uppercase tracking-widest text-primary flex items-center gap-1.5">
                <Sparkles className="h-3.5 w-3.5 text-amber-500" />
                Apply Predefined Role Template
              </Label>
              {matchedPreset && (
                <span className="text-[10px] font-bold text-muted-foreground">
                  Current: <strong className="text-foreground">{matchedPreset.name}</strong>
                </span>
              )}
            </div>
            <Select value={localPresetId} onValueChange={handlePresetSelect}>
              <SelectTrigger className="h-10 rounded-xl bg-muted/40 border font-bold text-xs text-foreground">
                <SelectValue placeholder="Select predefined permission preset..." />
              </SelectTrigger>
              <SelectContent className="rounded-2xl shadow-2xl text-foreground">
                {PREDEFINED_PERMISSION_PRESETS.map((p) => (
                  <SelectItem key={p.id} value={p.id} className="py-2">
                    <div className="flex flex-col text-left">
                      <span className="font-bold text-xs">{p.name}</span>
                      <span className="text-[10px] text-muted-foreground">{p.tagline}</span>
                    </div>
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>

            {/* Global Actions */}
            <div className="flex items-center justify-between pt-1 border-t text-[11px]">
              <span className="font-bold text-muted-foreground">Global Selection:</span>
              <div className="flex items-center gap-2">
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() => handleGlobalSelectAll(true)}
                  className="h-7 text-[10px] font-black rounded-lg px-2.5 bg-primary/5 hover:bg-primary/10 text-primary border-primary/20"
                >
                  Select All Duties
                </Button>
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  onClick={() => handleGlobalSelectAll(false)}
                  className="h-7 text-[10px] font-bold rounded-lg px-2 text-muted-foreground hover:text-destructive"
                >
                  Clear All
                </Button>
              </div>
            </div>
          </div>
        </SheetHeader>
        
        <ScrollArea className="flex-1 px-8">
          <div className="space-y-8 py-8">
            {/* UNIFIED DUTY GROUPS & SLIDE ACCESS CONTROL */}
            {DUTY_CATEGORIES.map((category) => {
              const IconComp = ICON_MAP[category.iconName] || LayoutGrid;
              const catActiveCount = category.items.filter((item) => localDuties[item.id] === true).length;
              const catTotalCount = category.items.length;
              const isAllCatSelected = catActiveCount === catTotalCount;
              const catFeatureId = category.featureId;
              const isSlideExplicitlyHidden = catFeatureId ? localSlideOverrides[catFeatureId] === false : false;

              return (
                <div key={category.id} className="space-y-4 rounded-2xl border p-4 bg-card/40">
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-primary">
                    <div className="flex items-center gap-3">
                      <div className="p-2 rounded-xl bg-primary/10">
                        <IconComp className="h-4 w-4" />
                      </div>
                      <div>
                        <h3 className="text-xs font-black uppercase tracking-[0.15em]">{category.label}</h3>
                        {catFeatureId && (
                          <p className="text-[10px] text-muted-foreground">
                            Sidebar Module: {catActiveCount > 0 && !isSlideExplicitlyHidden ? (
                              <span className="text-emerald-600 font-bold">Authorized & Visible</span>
                            ) : (
                              <span className="text-slate-400 font-semibold">Hidden (No duties assigned)</span>
                            )}
                          </p>
                        )}
                      </div>
                    </div>
                    <div className="flex items-center gap-2 self-start sm:self-auto flex-wrap">
                      {/* Category Select All / Deselect All Toggle */}
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        onClick={() => handleSelectAllCategory(category, !isAllCatSelected)}
                        className="h-6 text-[9px] font-bold rounded-md px-2 border-dashed border-primary/40 text-primary hover:bg-primary/10"
                      >
                        {isAllCatSelected ? 'Deselect Category' : 'Select Category'}
                      </Button>

                      {catFeatureId && ['branch', 'admin', 'superadmin'].includes(currentUserRole) && (user.role === 'user' || user.role === 'staff') && (
                        <div className="flex items-center gap-1.5 px-2 py-1 rounded-lg bg-muted/60 text-[10px] font-bold">
                          <span>Module Tab:</span>
                          <Switch
                            id={`slide-${user.uid}-${catFeatureId}`}
                            checked={!isSlideExplicitlyHidden && catActiveCount > 0}
                            disabled={catActiveCount === 0 || isSaving}
                            onCheckedChange={(checked) => {
                              setLocalSlideOverrides((prev) => ({
                                ...prev,
                                [catFeatureId]: checked,
                              }));
                            }}
                            className="scale-75"
                          />
                        </div>
                      )}
                      <Badge variant="secondary" className="text-[9px] font-bold">
                        {catActiveCount} / {category.items.length} Active
                      </Badge>
                    </div>
                  </div>

                  <div className="grid gap-2.5 pl-2 sm:pl-9 pt-1">
                    {category.items.map((item) => (
                      <div key={item.id} className="flex items-center justify-between p-2.5 rounded-xl hover:bg-muted/30 transition-colors group">
                        <div className="pr-4">
                          <Label
                            htmlFor={`duty-${user.uid}-${item.id}`}
                            className="text-xs font-bold cursor-pointer group-hover:text-primary transition-colors text-slate-800 block"
                          >
                            {item.label}
                          </Label>
                          {item.description && (
                            <p className="text-[10px] text-muted-foreground">{item.description}</p>
                          )}
                        </div>
                        <Switch
                          id={`duty-${user.uid}-${item.id}`}
                          checked={localDuties[item.id] === true}
                          onCheckedChange={(checked) => {
                            handleToggleDuty(item.id, checked, catFeatureId);
                          }}
                          disabled={isSaving}
                          className="data-[state=checked]:bg-primary shrink-0"
                        />
                      </div>
                    ))}
                  </div>
                </div>
              );
            })}
          </div>
        </ScrollArea>

        <SheetFooter className="p-6 border-t bg-muted/5">
          <Button className="w-full h-13 text-sm font-black uppercase tracking-widest shadow-xl bg-primary text-white active:scale-95 transition-all" onClick={handleSave} disabled={isSaving}>
            {isSaving ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <Save className="mr-2 h-4 w-4" />}
            Save Permissions Permanently
          </Button>
        </SheetFooter>
      </SheetContent>
    </Sheet>
  );
}

export default function PermissionsTab() {
  const { allUsers, teamMembers, currentUser, isLoading, currentUserRole, currentUserProfile } = useData();
  const [search, setSearch] = React.useState('');

  const filteredUsers = React.useMemo(() => {
    if (!allUsers || !currentUser) return [];
    const usersById = new Map(allUsers.map((user) => [user.uid, user]));
    const teamMemberOnlyIds = new Set<string>();
    if (currentUserRole === 'branch') {
      (teamMembers || []).forEach((member) => {
        const existing = usersById.get(member.id);
        if (existing) {
          usersById.set(member.id, {
            ...existing,
            branchId: member.branchId || existing.branchId,
            branchCode: member.branchCode || existing.branchCode,
            createdBy: member.createdBy || existing.createdBy,
          });
          return;
        }
        teamMemberOnlyIds.add(member.id);
        usersById.set(member.id, {
          uid: member.id,
          displayName: member.name,
          email: member.email,
          role: 'user',
          designation: member.role,
          branchId: member.branchId,
          branchCode: member.branchCode,
          createdBy: member.createdBy,
          assignedDuties: member.assignedDuties,
          assignedPresetId: member.assignedPresetId,
          status: member.status,
        });
      });
    }
    let list = Array.from(usersById.values()).filter(u =>
      u.uid !== currentUser.uid &&
      (u.role as string) !== 'superadmin' &&
      (u.role as string) !== 'super-admin' &&
      u.email?.toLowerCase() !== 'prabhjotsinghmusic@gmail.com' &&
      u.email?.toLowerCase() !== 'babaajapalsingh@gmail.com' &&
      u.uid !== 'prabhjotsinghmusic-superadmin'
    );
    
    if (currentUserRole === 'branch') {
        const branchValues = new Set<string>();
        [currentUserProfile?.branchId, currentUserProfile?.branchCode, currentUserProfile?.email, currentUser?.email, currentUser.uid]
          .filter(Boolean)
          .forEach((value) => {
            const normalized = String(value).trim();
            if (!normalized) return;
            const variants = [normalized, normalized.toLowerCase(), normalized.toUpperCase()];
            variants.forEach((variant) => branchValues.add(variant));
          });

        const matchesBranchContext = (candidate?: string) => {
          const value = String(candidate || '').trim();
          if (!value) return false;
          return branchValues.has(value) || branchValues.has(value.toLowerCase()) || branchValues.has(value.toUpperCase());
        };

        const branchCode = currentUserProfile?.branchCode?.trim().toUpperCase();
        list = list.filter(u => 
            u.role !== 'admin' && 
            (
              teamMemberOnlyIds.has(u.uid) ||
              matchesBranchContext(u.branchId) ||
              matchesBranchContext(u.branchCode) ||
              matchesBranchContext(u.createdBy) ||
              (Boolean(branchCode) && String(u.branchCode || '').trim().toUpperCase() === branchCode) ||
              String(u.branchId || '').trim().toLowerCase() === String(currentUserProfile?.email || '').trim().toLowerCase() ||
              String(u.branchId || '').trim().toLowerCase() === String(currentUser?.email || '').trim().toLowerCase()
            )
        );
    }

    if (search) {
      const q = search.toLowerCase();
      list = list.filter(u => 
        (u.displayName || '').toLowerCase().includes(q) || 
        (u.email || '').toLowerCase().includes(q) ||
        (u.designation || '').toLowerCase().includes(q) ||
        u.uid.toLowerCase().includes(q)
      );
    }
    return list.sort((a,b) => (a.displayName || '').localeCompare(b.displayName || ''));
  }, [allUsers, teamMembers, currentUser, search, currentUserRole, currentUserProfile]);

  if (isLoading) return <div className="flex h-64 items-center justify-center"><Loader2 className="h-10 w-10 animate-spin text-primary opacity-20" /></div>;

  return (
    <div className="space-y-8 animate-in fade-in duration-500 text-slate-900">
      <Card className="rounded-[3rem] border-none shadow-xl overflow-hidden bg-white/50 backdrop-blur-sm text-slate-900">
        <CardHeader className="bg-primary/5 pb-8 border-b px-10 pt-10 text-slate-900">
          <div className="flex items-center gap-4">
            <div className="p-3 bg-primary rounded-[1.25rem] text-white shadow-lg"><ShieldCheck className="h-7 w-7" /></div>
            <div>
              <CardTitle className="text-2xl font-black uppercase tracking-tight">Security Authorization Bench</CardTitle>
              <CardDescription className="font-medium text-slate-600">
                Apply predefined permission presets or customize granular operational duties for branch personnel.
              </CardDescription>
            </div>
          </div>
        </CardHeader>
        <CardContent className="p-10 text-slate-900">
          <div className="relative mb-10 max-w-xl">
            <Search className="absolute left-4 top-1/2 -translate-y-1/2 h-5 w-5 text-muted-foreground" />
            <Input placeholder="Search personnel by name, email, or designation..." value={search} onChange={(e) => setSearch(e.target.value)} className="pl-12 h-14 rounded-3xl bg-muted/30 border-none font-bold text-base shadow-inner focus-visible:ring-primary/20 text-slate-900" />
          </div>
          <div className="grid gap-3">
            {filteredUsers.map((user) => (
              <div key={user.uid} className="border-b last:border-0">
                <UserPermissionsSheet
                  user={user}
                  isTeamMemberRecord={!allUsers?.some((profile) => profile.uid === user.uid)}
                />
              </div>
            ))}
          </div>
        </CardContent>
      </Card>
    </div>
  );
}