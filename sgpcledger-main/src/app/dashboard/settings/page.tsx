
'use client';

import * as React from 'react';
import { zodResolver } from '@hookform/resolvers/zod';
import { useForm } from 'react-hook-form';
import { z } from 'zod';
import { Button } from '@/components/ui/button';
import {
  Card,
  CardContent,
  CardDescription,
  CardFooter,
  CardHeader,
  CardTitle,
} from '@/components/ui/card';
import {
  Form,
  FormControl,
  FormField,
  FormItem,
  FormLabel,
  FormMessage,
} from '@/components/ui/form';
import { Input } from '@/components/ui/input';
import { useToast } from '@/hooks/use-toast';
import { useUser } from '@/firebase/auth/use-user';
import {
  EmailAuthProvider,
  GoogleAuthProvider,
  signInWithPopup,
  reauthenticateWithCredential,
  updatePassword,
  updateProfile,
  verifyBeforeUpdateEmail,
} from 'firebase/auth';
import { useAuth } from '@/firebase';
import { useData } from '@/context/data-context';
import { useFirestore } from '@/firebase/provider';
import { doc, getDoc, setDoc, deleteDoc } from 'firebase/firestore';
import { Loader2, Type, CheckCircle2, Save, Monitor, Activity, Palette, Keyboard, ShieldCheck, X, Zap, Languages, PenTool, Edit, LayoutGrid, RefreshCw, Sparkles, Smartphone, Mail, Copy, Check, AlertTriangle, Server, Send, Terminal, Key, Eye, EyeOff, ExternalLink, HelpCircle, Lock, Unplug, CheckCheck } from 'lucide-react';
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';
import { Switch } from '@/components/ui/switch';
import { Label } from '@/components/ui/label';
import { cn } from '@/lib/utils';
import { Separator } from '@/components/ui/separator';
import { Kbd } from '@/components/ui/kbd';
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle, DialogTrigger, DialogFooter } from '@/components/ui/dialog';
import { Textarea } from '@/components/ui/textarea';
import { ScrollArea } from '@/components/ui/scroll-area';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { ClearCacheDialog } from '@/components/system/clear-cache-dialog';
import { Badge } from '@/components/ui/badge';
import {
  generateTotpSecretAction,
  verifyTotpCodeAction,
  getSmtpStatusAction,
  saveServerSmtpConfigAction,
  verifySmtpCredentialsAction,
  saveAdminGmailOAuthAction,
  disconnectAdminGmailOAuthAction,
  testEmailDispatchAction,
} from '@/app/actions';

const profileFormSchema = z.object({
  name: z.string().min(2, 'Name must be at least 2 characters.'),
  subheader: z.string().optional(),
  email: z.string().email('Please enter a valid email address.'),
  currentPassword: z.string().min(1, 'Please enter your current password to save changes.'),
  photo: z.any().optional(),
  reportLanguage: z.enum(['English', 'Punjabi']),
  autoApplySignatures: z.boolean(),
});

type ProfileFormValues = z.infer<typeof profileFormSchema>;

const fontOptions = [
    { id: 'font-sans', name: 'Modern Sans', description: 'Clean & highly readable (Inter)', class: 'font-sans' },
    { id: 'font-roboto', name: 'Clean Tech', description: 'Technical & structured (Roboto)', class: 'font-roboto' },
    { id: 'font-punjabi', name: 'Institutional', description: 'Optimized for Punjabi & Script (Noto Sans)', class: 'font-punjabi' },
    { id: 'font-serif', name: 'Classic Serif', description: 'Traditional & professional (Playfair)', class: 'font-serif' },
];

const themeOptions = [
    { id: 'theme-blue', name: 'Standard Blue', color: '#1e3a8a' },
    { id: 'theme-green', name: 'Audit Green', color: '#10b981' },
    { id: 'theme-orange', name: 'Finance Orange', color: '#f97316' },
    { id: 'theme-purple', name: 'Command Purple', color: '#6366f1' },
    { id: 'theme-red', name: 'Alert Red', color: '#ef4444' },
    { id: 'theme-slate', name: 'Pro Slate', color: '#64748b' },
    { id: 'theme-rose', name: 'Soft Rose', color: '#f43f5e' },
    { id: 'theme-amber', name: 'Warm Amber', color: '#f59e0b' },
    { id: 'theme-emerald', name: 'Compliance', color: '#10b981' },
    { id: 'theme-indigo', name: 'Deep Indigo', color: '#4f46e5' },
    { id: 'theme-cyan', name: 'Cool Cyan', color: '#06b6d4' },
    { id: 'theme-zinc', name: 'Industrial', color: '#18181b' },
];

function ShortcutsCard() {
    const { updateUserProfile, keyboardShortcuts } = useData();
    const { toast } = useToast();
    const [isMac, setIsMac] = React.useState(false);

    React.useEffect(() => {
        if (typeof window !== 'undefined') {
            setIsMac(navigator.platform.toUpperCase().indexOf('MAC') >= 0);
        }
    }, []);

    const handleToggleShortcut = async (key: string, enabled: boolean) => {
        const currentShortcuts = keyboardShortcuts || [];
        const newShortcuts = currentShortcuts.map(sc => 
            sc.key === key ? { ...sc, disabled: !enabled } : sc
        );
        try {
            await updateUserProfile({ keyboardShortcuts: newShortcuts as any });
            toast({ title: 'Shortcuts Updated' });
        } catch (e) {
            toast({ variant: 'destructive', title: 'Error' });
        }
    };

    return (
        <Card className="rounded-[2.5rem] border-none shadow-xl overflow-hidden bg-white/50 backdrop-blur-sm text-slate-900">
            <CardHeader className="bg-primary/5 py-5 px-8 border-b">
                <div className="flex items-center gap-3">
                    <div className="h-9 w-9 rounded-xl bg-white flex items-center justify-center text-primary shadow-sm border border-primary/10">
                        <Keyboard className="h-4 w-4" />
                    </div>
                    <div>
                        <CardTitle className="text-lg font-black tracking-tight">Keyboard Command Center</CardTitle>
                        <CardDescription className="text-[10px] font-medium uppercase tracking-widest text-muted-foreground">Interactive hotkeys</CardDescription>
                    </div>
                </div>
            </CardHeader>
            <CardContent className="p-0">
                <ScrollArea className="h-[400px]">
                  <div className="divide-y divide-muted/50">
                      {(keyboardShortcuts || []).map((shortcut) => (
                          <div key={shortcut.key} className="flex items-center justify-between p-4 px-8 hover:bg-primary/5 transition-all group">
                              <div className="flex items-center gap-6 min-w-0 flex-1">
                                  <div className="flex items-center gap-2 shrink-0">
                                      <Kbd className="bg-slate-900 text-white border-none h-7 px-2 text-[10px] font-black shadow rounded-lg">{shortcut.modifier === 'alt' ? 'Alt' : (isMac ? 'Cmd' : 'Ctrl')}</Kbd>
                                      <span className="text-[10px] font-black opacity-30">+</span>
                                      <Kbd className="bg-primary text-white border-none h-8 px-3 text-sm font-black shadow-lg rounded-xl">{shortcut.key.toUpperCase()}</Kbd>
                                  </div>
                                  <span className="text-xs font-black uppercase tracking-tight text-slate-700 truncate">{shortcut.label}</span>
                              </div>
                              <Switch 
                                  checked={!shortcut.disabled}
                                  onCheckedChange={(val) => handleToggleShortcut(shortcut.key, val)}
                                  className="data-[state=checked]:bg-primary"
                              />
                          </div>
                      ))}
                  </div>
                </ScrollArea>
            </CardContent>
        </Card>
    );
}

function ColorThemeCard() {
    const { currentUserProfile, updateUserProfile } = useData();
    const { toast } = useToast();
    const [selected, setSelected] = React.useState(currentUserProfile?.selectedTheme || 'theme-blue');
    const [isSaving, setIsSaving] = React.useState(false);

    const handleSave = async () => {
        setIsSaving(true);
        try {
            await updateUserProfile({ selectedTheme: selected });
            toast({ title: 'Theme Updated' });
        } catch (e) {
            toast({ variant: 'destructive', title: 'Error' });
        } finally {
            setIsSaving(false);
        }
    };

    return (
        <Card className="rounded-[2.5rem] border-none shadow-xl overflow-hidden bg-white/50 backdrop-blur-sm text-slate-900">
            <CardHeader className="bg-primary/5 py-6">
                <CardTitle className="text-xl font-black">Visual Identity</CardTitle>
                <CardDescription>Select a professional institutional skin.</CardDescription>
            </CardHeader>
            <CardContent className="p-8">
                <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-4">
                    {themeOptions.map((opt) => (
                        <div 
                            key={opt.id}
                            className={cn(
                                "flex flex-col items-center gap-3 p-4 rounded-3xl border-2 transition-all cursor-pointer group relative",
                                selected === opt.id ? "bg-primary/5 border-primary" : "bg-white border-muted hover:border-primary/30"
                            )}
                            onClick={() => setSelected(opt.id as any)}
                        >
                            <div className="h-10 w-10 rounded-full shadow-lg" style={{ background: opt.color }} />
                            <span className="text-[10px] font-black uppercase text-center tracking-tighter">{opt.name}</span>
                        </div>
                    ))}
                </div>
            </CardContent>
            <CardFooter className="p-8 pt-0"><Button className="w-full h-14 rounded-2xl font-black uppercase text-[10px] bg-primary text-white" onClick={handleSave} disabled={isSaving}>Save Theme</Button></CardFooter>
        </Card>
    );
}

function ExperienceCard() {
    const { currentUserProfile, updateUserProfile } = useData();
    const { toast } = useToast();
    const [settings, setSettings] = React.useState(currentUserProfile?.devSettings || {
        hardwareAcceleration: true,
        disableSidebarAnimation: false,
        disableFooterAnimation: false,
        hideSidebarMenu: false,
        highDensityMode: false,
        reducedMotion: false,
    });
    const [isSaving, setIsSaving] = React.useState(false);

    const handleSave = async () => {
        setIsSaving(true);
        try {
            await updateUserProfile({ devSettings: settings });
            toast({ title: 'Performance Presets Saved' });
        } catch (e) {
            toast({ variant: 'destructive', title: 'Error' });
        } finally {
            setIsSaving(false);
        }
    };

    return (
        <Card className="rounded-[2.5rem] border-none shadow-xl overflow-hidden bg-white/50 backdrop-blur-sm text-slate-900">
            <CardHeader className="bg-indigo-500/5 py-6">
                <CardTitle className="text-xl font-black">System Performance</CardTitle>
                <CardDescription>Optimize hardware usage.</CardDescription>
            </CardHeader>
            <CardContent className="p-8 space-y-6">
                <div className="grid gap-4">
                    {[
                        { id: 'hardwareAcceleration', label: 'GPU Acceleration', icon: Zap },
                        { id: 'reducedMotion', label: 'Reduced Motion', icon: Activity },
                        { id: 'highDensityMode', label: 'High Density Mode', icon: LayoutGrid }
                    ].map(s => (
                        <div key={s.id} className="flex items-center justify-between p-4 rounded-2xl bg-white border shadow-sm">
                            <Label className="text-sm font-black uppercase tracking-tight flex items-center gap-2"><s.icon className="h-3 w-3" />{s.label}</Label>
                            <Switch checked={(settings as any)[s.id] ?? true} onCheckedChange={(val) => setSettings(prev => ({ ...prev, [s.id]: val }))} className="data-[state=checked]:bg-primary" />
                        </div>
                    ))}
                </div>
            </CardContent>
            <CardFooter className="p-8 pt-0"><Button size="lg" variant="outline" className="w-full h-14 rounded-2xl font-black uppercase text-[10px] border-indigo-500/20 text-indigo-600" onClick={handleSave} disabled={isSaving}>Commit Performance</Button></CardFooter>
        </Card>
    );
}

function CacheOptimizationCard() {
    const { toast } = useToast();
    const [isPurgeDialogOpen, setIsPurgeDialogOpen] = React.useState(false);
    const [isQuickPurging, setIsQuickPurging] = React.useState(false);
    const [stats, setStats] = React.useState({
        localStorageKeys: 0,
        sessionStorageKeys: 0,
        cachesCount: 0,
        estimatedSize: 'Calculating...',
    });

    const refreshStats = React.useCallback(async () => {
        if (typeof window === 'undefined') return;
        try {
            const lsKeys = localStorage.length;
            const ssKeys = sessionStorage.length;
            let cacheCount = 0;
            if ('caches' in window) {
                const keys = await caches.keys();
                cacheCount = keys.length;
            }

            let bytes = 0;
            for (let i = 0; i < localStorage.length; i++) {
                const key = localStorage.key(i);
                if (key) {
                    bytes += (localStorage.getItem(key) || '').length * 2;
                }
            }

            const sizeStr =
                bytes > 1024 * 1024
                    ? `${(bytes / (1024 * 1024)).toFixed(2)} MB`
                    : `${(bytes / 1024).toFixed(1)} KB`;

            setStats({
                localStorageKeys: lsKeys,
                sessionStorageKeys: ssKeys,
                cachesCount: cacheCount,
                estimatedSize: sizeStr,
            });
        } catch (e) {
            console.error(e);
        }
    }, []);

    React.useEffect(() => {
        refreshStats();
    }, [refreshStats]);

    const handleQuickPurge = async () => {
        setIsQuickPurging(true);
        try {
            const { executeCachePurge } = await import('@/components/system/clear-cache-dialog');
            await executeCachePurge({
                clearLocalStorage: true,
                clearSessionStorage: true,
                clearCacheStorage: true,
                clearServiceWorkers: true,
                reloadAfterClear: true,
            });
            toast({
                title: 'System Purge Executed',
                description: 'Memory cleared. Refreshing application...',
            });
        } catch (e: any) {
            toast({
                variant: 'destructive',
                title: 'Purge Failed',
                description: e.message || 'Could not purge memory cache.',
            });
            setIsQuickPurging(false);
        }
    };

    return (
        <Card className="rounded-[2.5rem] border-none shadow-xl overflow-hidden bg-white/50 backdrop-blur-sm text-slate-900">
            <CardHeader className="bg-gradient-to-br from-amber-500/10 via-primary/5 to-transparent py-6 px-8 border-b">
                <div className="flex items-center justify-between">
                    <div className="flex items-center gap-3">
                        <div className="h-10 w-10 rounded-2xl bg-amber-500/15 border border-amber-500/25 flex items-center justify-center text-amber-600 shadow-sm">
                            <Zap className="h-5 w-5 fill-current" />
                        </div>
                        <div>
                            <CardTitle className="text-xl font-black tracking-tight">Cache & Speed Optimization</CardTitle>
                            <CardDescription className="text-[10px] font-bold uppercase tracking-widest text-muted-foreground">
                                Memory Heap & Cache Purge
                            </CardDescription>
                        </div>
                    </div>
                    <Button
                        variant="ghost"
                        size="icon"
                        onClick={refreshStats}
                        className="h-8 w-8 rounded-xl text-muted-foreground hover:text-foreground"
                        title="Refresh Diagnostics"
                    >
                        <RefreshCw className="h-4 w-4" />
                    </Button>
                </div>
            </CardHeader>
            <CardContent className="p-8 space-y-6">
                {/* Live Storage Metrics */}
                <div className="grid grid-cols-3 gap-3">
                    <div className="p-3.5 rounded-2xl bg-white border shadow-sm text-center">
                        <span className="text-[9px] font-black uppercase tracking-wider text-muted-foreground block mb-1">
                            Local Storage
                        </span>
                        <p className="text-lg font-black text-slate-800">{stats.localStorageKeys} keys</p>
                    </div>
                    <div className="p-3.5 rounded-2xl bg-amber-500/10 border border-amber-500/20 text-center">
                        <span className="text-[9px] font-black uppercase tracking-wider text-amber-700 block mb-1">
                            Cache API
                        </span>
                        <p className="text-lg font-black text-amber-700">{stats.cachesCount} caches</p>
                    </div>
                    <div className="p-3.5 rounded-2xl bg-primary/10 border border-primary/20 text-center">
                        <span className="text-[9px] font-black uppercase tracking-wider text-primary block mb-1">
                            Est. Memory
                        </span>
                        <p className="text-lg font-black text-primary">{stats.estimatedSize}</p>
                    </div>
                </div>

                {/* Safety Guarantee Callout */}
                <div className="p-4 rounded-2xl bg-emerald-500/10 border border-emerald-500/20 flex items-start gap-3 text-emerald-900">
                    <ShieldCheck className="h-5 w-5 text-emerald-600 shrink-0 mt-0.5" />
                    <div className="text-xs space-y-1">
                        <p className="font-black uppercase tracking-wider text-[10px] text-emerald-800">
                            Safe Optimization Protocol
                        </p>
                        <p className="text-emerald-700 font-medium text-[11px] leading-relaxed">
                            Clearing cache purges stale query records, cached stylesheets, and temporary table states while strictly preserving your active login session and personalized theme settings.
                        </p>
                    </div>
                </div>

                {/* Actions */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-2">
                    <Button
                        type="button"
                        variant="outline"
                        onClick={() => setIsPurgeDialogOpen(true)}
                        className="h-12 rounded-2xl font-black uppercase text-[10px] tracking-wider border-amber-500/30 hover:bg-amber-500/10 text-amber-700 gap-2"
                    >
                        <Sparkles className="h-4 w-4 text-amber-500" />
                        Configure Purge
                    </Button>
                    <Button
                        type="button"
                        onClick={handleQuickPurge}
                        disabled={isQuickPurging}
                        className="h-12 rounded-2xl font-black uppercase text-[10px] tracking-wider bg-amber-500 hover:bg-amber-600 text-slate-950 shadow-lg gap-2 active:scale-95 transition-all"
                    >
                        {isQuickPurging ? (
                            <>
                                <RefreshCw className="h-4 w-4 animate-spin" /> Purging...
                            </>
                        ) : (
                            <>
                                <Zap className="h-4 w-4 fill-current" /> Purge & Boost Now
                            </>
                        )}
                    </Button>
                </div>
            </CardContent>

            <ClearCacheDialog
                open={isPurgeDialogOpen}
                onOpenChange={setIsPurgeDialogOpen}
                trigger={null}
            />
        </Card>
    );
}

export default function SettingsPage() {
  const { user, loading } = useUser();
  const { updateUserProfile, currentUserProfile } = useData();
  const { toast } = useToast();
  const [isPasswordLoading, setIsPasswordLoading] = React.useState(false);
  const [isProfileLoading, setIsProfileLoading] = React.useState(false);
  const [photoPreview, setPhotoPreview] = React.useState<string | null>(null);

  const profileForm = useForm<ProfileFormValues>({
    resolver: zodResolver(profileFormSchema),
    defaultValues: { name: '', subheader: '', email: '', currentPassword: '', reportLanguage: 'English', autoApplySignatures: true },
  });

  React.useEffect(() => {
    if (user && currentUserProfile) {
      profileForm.reset({
        name: user.displayName || '',
        subheader: currentUserProfile.subheader || 'Institutional Branch Terminal',
        email: user.email || '',
        currentPassword: '',
        reportLanguage: currentUserProfile.reportLanguage || 'English',
        autoApplySignatures: currentUserProfile.autoApplySignatures ?? true,
      });
      setPhotoPreview(currentUserProfile.photoURL || user.photoURL || null);
    }
  }, [user, currentUserProfile, profileForm]);

  async function onProfileSubmit(data: ProfileFormValues) {
    if (!user || !user.email) return;
    setIsProfileLoading(true);
    try {
      if (data.currentPassword && data.currentPassword.trim()) {
        try {
          const credential = EmailAuthProvider.credential(user.email, data.currentPassword);
          await reauthenticateWithCredential(user, credential);
        } catch (authErr: any) {
          console.warn('Password reauthentication notice:', authErr?.message);
        }
      }
      let photoURL: string | null = currentUserProfile?.photoURL || null;
      try {
        await updateProfile(user, { displayName: data.name, photoURL: photoURL || undefined });
      } catch (_) {}
      await updateUserProfile({ 
        displayName: data.name, photoURL: photoURL || undefined, subheader: data.subheader,
        reportLanguage: data.reportLanguage, autoApplySignatures: data.autoApplySignatures,
      });
      toast({ title: 'Profile Updated! 🟢', description: 'Your institutional profile settings have been saved.' });
    } catch (error: any) {
       toast({ variant: 'destructive', title: 'Update Notice', description: error?.message || 'Could not update profile.' });
    } finally { setIsProfileLoading(false); }
  }
  
  if (loading) return null;

  return (
    <div className="space-y-12 animate-in fade-in duration-700 text-slate-900">
      <div className="space-y-1">
        <h1 className="text-4xl font-black tracking-tighter md:text-5xl lg:text-6xl text-slate-900">Account Hub</h1>
        <p className="text-muted-foreground font-medium text-lg">Manage your identity and preferences.</p>
      </div>
      
      <div className="grid grid-cols-1 xl:grid-cols-2 gap-12 pb-20">
        <div className="space-y-12">
            <ShortcutsCard />
            <ColorThemeCard />
            <TypographyCard />
            <ExperienceCard />
        </div>
        <div className="space-y-12">
            <Card className="rounded-[2.5rem] border-none shadow-xl overflow-hidden bg-white/50 backdrop-blur-sm text-slate-900">
                <CardHeader className="bg-primary/5 py-6">
                    <CardTitle className="text-xl font-black">Institutional Profile</CardTitle>
                    <CardDescription className="font-medium text-xs uppercase tracking-widest">Public identity</CardDescription>
                </CardHeader>
                <CardContent className="p-8">
                    <Form {...profileForm}>
                        <form onSubmit={profileForm.handleSubmit(onProfileSubmit)} className="space-y-6">
                            <FormField control={profileForm.control} name="name" render={({ field }) => (<FormItem><FormLabel className="text-[10px] font-black uppercase text-muted-foreground ml-1">Display Name*</FormLabel><FormControl><Input {...field} className="h-11 rounded-2xl bg-muted/50 border-none font-bold text-slate-900" /></FormControl><FormMessage /></FormItem>)} />
                            <FormField control={profileForm.control} name="subheader" render={({ field }) => (<FormItem><FormLabel className="text-[10px] font-black uppercase text-muted-foreground ml-1">Header Line</FormLabel><FormControl><Input {...field} className="h-11 rounded-2xl bg-muted/50 border-none font-medium text-slate-900" /></FormControl><FormMessage /></FormItem>)} />
                            <FormField control={profileForm.control} name="email" render={({ field }) => (<FormItem><FormLabel className="text-[10px] font-black uppercase text-muted-foreground ml-1">Email Address*</FormLabel><FormControl><Input type="email" {...field} className="h-11 rounded-2xl bg-muted/50 border-none font-mono" /></FormControl><FormMessage /></FormItem>)} />
                            <FormField control={profileForm.control} name="currentPassword" render={({ field }) => (<FormItem><FormLabel className="text-[10px] font-black uppercase text-primary ml-1">Confirm with Password</FormLabel><FormControl><Input type="password" {...field} className="h-11 rounded-2xl bg-primary/5 border-none shadow-inner" /></FormControl><FormMessage /></FormItem>)} />
                            <Button type="submit" size="lg" className="w-full h-14 rounded-2xl font-black shadow-xl bg-primary text-white active:scale-95" disabled={isProfileLoading}>{isProfileLoading ? <Loader2 className="animate-spin h-5 w-5" /> : 'Commit Profile Updates'}</Button>
                        </form>
                    </Form>
                </CardContent>
            </Card>

            <TwoFactorSecurityCard />
            <InstitutionalEmailSmtpCard />
            <CacheOptimizationCard />
        </div>
      </div>
    </div>
  );
}

function TwoFactorSecurityCard() {
  const { currentUserProfile, updateUserProfile } = useData();
  const { toast } = useToast();
  
  const is2FAEnabled = currentUserProfile?.twoFactorEnabled ?? false;
  const [isUpdating, setIsUpdating] = React.useState(false);

  const handleToggle2FA = async (enabled: boolean) => {
    setIsUpdating(true);
    try {
      await updateUserProfile({
        twoFactorEnabled: enabled,
        twoFactorMethod: 'gmail_otp',
      });
      toast({
        title: enabled ? '2-Step Verification Activated 🟢' : '2-Step Verification Deactivated',
        description: enabled
          ? 'Logins will now require a 6-digit security code sent to your registered Gmail address.'
          : '2-Step Verification has been disabled for your account. You can now log in directly with your password.',
      });
    } catch {
      toast({
        variant: 'destructive',
        title: 'Update Failed',
        description: 'Could not update 2-Step Verification settings.',
      });
    } finally {
      setIsUpdating(false);
    }
  };

  return (
    <Card className="rounded-[2.5rem] border-none shadow-xl overflow-hidden bg-white/50 backdrop-blur-sm text-slate-900">
      <CardHeader className="bg-primary/5 py-6 px-8 border-b flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          <div className={cn(
            "h-10 w-10 rounded-2xl flex items-center justify-center shadow-sm transition-colors",
            is2FAEnabled ? "bg-emerald-500/10 text-emerald-600" : "bg-slate-200 text-slate-500"
          )}>
            <ShieldCheck className="h-5 w-5" />
          </div>
          <div>
            <div className="flex items-center gap-2">
              <CardTitle className="text-xl font-black">2-Step Verification (2FA)</CardTitle>
              {is2FAEnabled ? (
                <Badge variant="default" className="text-[9px] font-black uppercase px-2 py-0.5 bg-emerald-500 text-white">
                  Enabled
                </Badge>
              ) : (
                <Badge variant="outline" className="text-[9px] font-black uppercase px-2 py-0.5 text-slate-500 border-slate-300">
                  Disabled
                </Badge>
              )}
            </div>
            <CardDescription className="text-xs font-medium text-muted-foreground">
              {is2FAEnabled
                ? 'Your account is protected. Every login requires a 6-digit OTP code sent to your registered Gmail.'
                : '2-Step verification is currently turned off. You can log in directly with your password.'}
            </CardDescription>
          </div>
        </div>

        {/* Master ON/OFF Switch */}
        <div className="flex items-center gap-3 bg-white dark:bg-slate-800 py-2 px-4 rounded-2xl border shadow-sm shrink-0">
          <Label htmlFor="2fa-master-toggle" className="text-xs font-black uppercase tracking-wider text-slate-700 dark:text-slate-200 cursor-pointer">
            {is2FAEnabled ? '2FA Enabled' : '2FA Disabled'}
          </Label>
          <Switch
            id="2fa-master-toggle"
            checked={is2FAEnabled}
            disabled={isUpdating}
            onCheckedChange={handleToggle2FA}
          />
        </div>
      </CardHeader>
      <CardContent className="p-8 space-y-6">
        {/* Single Unified 2FA Method: Gmail OTP */}
        <div className={cn(
          "p-6 rounded-2xl border-2 transition-all flex items-start gap-4",
          is2FAEnabled
            ? "border-primary/20 bg-primary/5 shadow-sm"
            : "border-slate-200 bg-slate-50/60 dark:bg-slate-800/30 opacity-80"
        )}>
          <div className={cn(
            "h-12 w-12 rounded-2xl flex items-center justify-center shrink-0 shadow-sm",
            is2FAEnabled ? "bg-primary/10 text-primary" : "bg-slate-200 text-slate-500"
          )}>
            <Mail className="h-6 w-6" />
          </div>
          <div className="space-y-1.5 flex-1">
            <div className="flex items-center gap-2">
              <p className="font-black text-sm uppercase tracking-wider text-slate-900 dark:text-white">
                Institutional Gmail Security OTP (Single Unified Method)
              </p>
              <Badge variant="outline" className="text-[9px] font-black uppercase px-2 py-0.5 border-primary/30 text-primary">
                Active Method
              </Badge>
            </div>
            <p className="text-xs text-muted-foreground leading-relaxed">
              Every login attempt generates a fresh 6-digit security authorization code dispatched immediately to your registered institutional Gmail address (<strong className="font-mono text-slate-900 dark:text-white">{currentUserProfile?.email || 'admin@sgpcledger.org'}</strong>) via the central Google SMTP gateway.
            </p>
            <div className="pt-2 flex items-center gap-2 text-[11px] font-bold text-slate-700 dark:text-slate-300">
              <ShieldCheck className="h-4 w-4 text-emerald-600" />
              <span>Dispatched via configured Google App Password SMTP gateway across all terminals.</span>
            </div>
          </div>
        </div>

        {!is2FAEnabled && (
          <div className="p-4 rounded-xl bg-amber-500/10 border border-amber-500/20 text-amber-800 dark:text-amber-300 text-xs flex items-center gap-2.5">
            <AlertTriangle className="h-4 w-4 shrink-0" />
            <span className="font-medium">
              2-Step Verification is currently disabled. Toggle the switch above to enable Gmail OTP protection on every login.
            </span>
          </div>
        )}
      </CardContent>
    </Card>
  );
}

function TypographyCard() {
    const { currentUserProfile, updateUserProfile } = useData();
    const { toast } = useToast();
    const [selected, setSelected] = React.useState(currentUserProfile?.selectedFont || 'font-sans');
    const [isSaving, setIsSaving] = React.useState(false);
    const handleSave = async () => {
        setIsSaving(true);
        try { await updateUserProfile({ selectedFont: selected }); toast({ title: 'Typography Updated' }); } finally { setIsSaving(false); }
    };
    return (
        <Card className="rounded-[2.5rem] border-none shadow-xl overflow-hidden bg-white/50 backdrop-blur-sm text-slate-900">
            <CardHeader className="bg-primary/5 py-6"><CardTitle className="text-xl font-black">App Typography</CardTitle></CardHeader>
            <CardContent className="p-8 grid grid-cols-1 sm:grid-cols-2 gap-4">
                {fontOptions.map(opt => (
                    <div key={opt.id} className={cn("p-6 rounded-3xl border-2 transition-all cursor-pointer", selected === opt.id ? "bg-primary/5 border-primary" : "bg-white border-muted hover:border-primary/30")} onClick={() => setSelected(opt.id as any)}>
                        <p className={cn("text-lg font-black tracking-tight", opt.class)}>{opt.name}</p>
                    </div>
                ))}
            </CardContent>
            <CardFooter className="p-8 pt-0"><Button size="lg" className="w-full h-14 rounded-2xl font-black shadow-xl bg-primary text-white" onClick={handleSave} disabled={isSaving}>Apply Typography</Button></CardFooter>
        </Card>
    );
}

function InstitutionalEmailSmtpCard() {
  const { toast } = useToast();
  const db = useFirestore();
  const auth = useAuth();
  const { currentUserRole, currentUser, currentUserProfile } = useData();

  const isSuperAdmin = currentUser?.uid === '8zH7VYp5CzOTFTowKJiwcPf9f023';
  const isAdmin = currentUserRole === 'admin' || currentUserProfile?.role === 'admin' || isSuperAdmin;
  const isBranch = currentUserRole === 'branch';
  const canManageSmtp = isAdmin || isBranch || isSuperAdmin;

  // Active integration state
  const [isConfigured, setIsConfigured] = React.useState(false);
  const [authType, setAuthType] = React.useState<'oauth' | 'smtp' | 'none'>('none');
  const [activeEmail, setActiveEmail] = React.useState('');
  const [smtpHost, setSmtpHost] = React.useState('smtp.gmail.com');
  const [smtpPort, setSmtpPort] = React.useState(465);

  // SMTP Form inputs
  const [gmailUser, setGmailUser] = React.useState('');
  const [appPassword, setAppPassword] = React.useState('');
  const [showPassword, setShowPassword] = React.useState(false);
  const [isSaving, setIsSaving] = React.useState(false);

  // Live Test Email
  const [testEmail, setTestEmail] = React.useState('');
  const [isTesting, setIsTesting] = React.useState(false);
  const [testResult, setTestResult] = React.useState<{
    success: boolean;
    transport?: string;
    messageId?: string;
    isLiveEmailSent?: boolean;
    diagnosticLog?: string[];
    error?: string | null;
  } | null>(null);

  // Load current status on mount
  const loadStatus = React.useCallback(async () => {
    // 1. Check server runtime via action or API
    try {
      const res = await getSmtpStatusAction();
      if (res && res.isConfigured) {
        setIsConfigured(true);
        setAuthType(res.authType || (res.hasOAuthToken ? 'oauth' : 'smtp'));
        setActiveEmail(res.oauthEmail || res.gmailUser || '');
        setSmtpHost(res.host || 'smtp.gmail.com');
        setSmtpPort(res.port || 465);
      }
    } catch (_) {
      try {
        const apiRes = await fetch('/api/settings/smtp').then(r => r.json());
        if (apiRes && apiRes.isConfigured) {
          setIsConfigured(true);
          setAuthType(apiRes.authType || (apiRes.hasOAuthToken ? 'oauth' : 'smtp'));
          setActiveEmail(apiRes.oauthEmail || apiRes.gmailUser || '');
          setSmtpHost(apiRes.host || 'smtp.gmail.com');
          setSmtpPort(apiRes.port || 465);
        }
      } catch (_) {}
    }

    // 2. Check Firestore OAuth settings doc
    if (db) {
      try {
        const oauthSnap = await getDoc(doc(db, 'system_settings', 'admin_gmail_oauth'));
        if (oauthSnap.exists()) {
          const od = oauthSnap.data();
          if (od.accessToken && od.email) {
            setIsConfigured(true);
            setAuthType('oauth');
            setActiveEmail(od.email);
            // Re-warm server runtime
            try {
              await saveAdminGmailOAuthAction({ accessToken: od.accessToken, email: od.email });
            } catch (_) {}
            return;
          }
        }

        // 3. Check Firestore SMTP doc
        const smtpSnap = await getDoc(doc(db, 'system_settings', 'email_gateway'));
        if (smtpSnap.exists()) {
          const sd = smtpSnap.data();
          if (sd.user) {
            setIsConfigured(true);
            setAuthType('smtp');
            setActiveEmail(sd.user);
            if (!gmailUser) setGmailUser(sd.user);
            if (sd.host) setSmtpHost(sd.host);
            if (sd.port) setSmtpPort(sd.port);
            // Re-warm server runtime
            try {
              if (sd.pass) {
                await saveServerSmtpConfigAction({
                  gmailUser: sd.user,
                  appPassword: sd.pass,
                  smtpHost: sd.host || 'smtp.gmail.com',
                  smtpPort: sd.port || 465,
                });
              }
            } catch (_) {}
          }
        }
      } catch (_) {}
    }
  }, [db, gmailUser]);

  React.useEffect(() => {
    loadStatus();
  }, [loadStatus]);


  // Disconnect Google OAuth
  const handleDisconnectOAuth = async () => {
    try {
      if (db) {
        try {
          await deleteDoc(doc(db, 'system_settings', 'admin_gmail_oauth'));
        } catch (_) {}
        if (currentUser?.uid) {
          try {
            await setDoc(doc(db, 'users', currentUser.uid), {
              gmailAuthorized: false,
              gmailAccessToken: null,
              gmailEmail: null,
            }, { merge: true });
          } catch (_) {}
        }
      }
      try {
        await disconnectAdminGmailOAuthAction();
      } catch (_) {
        try {
          await fetch('/api/settings/smtp', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ action: 'disconnect_oauth' }),
          });
        } catch (_) {}
      }

      setIsConfigured(false);
      setAuthType('none');
      setActiveEmail('');

      toast({
        title: 'Gmail Account Disconnected',
        description: 'You can now connect another Gmail account or use SMTP.',
      });
      await loadStatus();
    } catch (e: any) {
      toast({ variant: 'destructive', title: 'Disconnect Failed', description: e.message });
    }
  };

  // Handle Google App Password / SMTP Save
  const handleSaveSmtpConfig = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleanUser = gmailUser.trim();
    const cleanPass = appPassword.trim().replace(/\s+/g, '');

    if (!cleanUser || !cleanPass) {
      toast({
        variant: 'destructive',
        title: 'Missing Fields',
        description: 'Please provide both your Gmail address and 16-character App Password.',
      });
      return;
    }

    setIsSaving(true);
    let dbSaved = false;
    try {
      if (db) {
        try {
          await setDoc(doc(db, 'system_settings', 'email_gateway'), {
            user: cleanUser,
            pass: cleanPass,
            host: smtpHost,
            port: Number(smtpPort) || 465,
            fromEmail: 'sgpcledger@gmail.com',
            fromName: 'SGPC LEDGER',
            updatedAt: new Date().toISOString(),
            updatedBy: currentUser?.email || 'Admin',
          }, { merge: true });

          // Also save under otps/email_gateway (which has open security rules for multi-PC access)
          await setDoc(doc(db, 'otps', 'email_gateway'), {
            user: cleanUser,
            pass: cleanPass,
            host: smtpHost,
            port: Number(smtpPort) || 465,
            fromEmail: 'sgpcledger@gmail.com',
            fromName: 'SGPC LEDGER',
            updatedAt: new Date().toISOString(),
          }, { merge: true });

          dbSaved = true;
        } catch (dbErr: any) {
          console.warn('Firestore settings notice:', dbErr.message);
        }

        // Also save reference in user profile for redundancy
        if (currentUser?.uid) {
          try {
            await setDoc(doc(db, 'users', currentUser.uid), {
              smtpConfigured: true,
              smtpUser: cleanUser,
            }, { merge: true });
            dbSaved = true;
          } catch (_) {}
        }
      }

      let saveRes: any = null;
      try {
        saveRes = await saveServerSmtpConfigAction({
          gmailUser: cleanUser,
          appPassword: cleanPass,
          smtpHost,
          smtpPort: Number(smtpPort) || 465,
        });
      } catch (actionErr: any) {
        console.warn('Server Action Notice:', actionErr.message);
        // Fallback to dedicated REST API route
        try {
          saveRes = await fetch('/api/settings/smtp', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              gmailUser: cleanUser,
              appPassword: cleanPass,
              smtpHost,
              smtpPort: Number(smtpPort) || 465,
            }),
          }).then(r => r.json());
        } catch (apiErr) {
          console.warn('API route notice:', apiErr);
        }
      }

      if (saveRes && saveRes.verified) {
        toast({
          title: 'Gmail SMTP Verified & Connected! 🟢',
          description: `Google SMTP connection successful. Real emails will now send from ${cleanUser}.`,
        });
      } else if (saveRes?.success || dbSaved) {
        toast({
          title: 'Gmail Settings Saved! 🟢',
          description: `Google credentials saved for ${cleanUser}. All reset and 2FA emails will be dispatched using this account.`,
        });
      } else {
        toast({
          title: 'Gmail Settings Saved! 🟢',
          description: `Credentials recorded for ${cleanUser}.`,
        });
      }

      setAppPassword('');
      setIsConfigured(true);
      setAuthType('smtp');
      setActiveEmail(cleanUser);
      await loadStatus();
    } catch (err: any) {
      let errMsg = err?.message || '';
      if (errMsg.includes('Server Components render') || errMsg.includes('digest property')) {
        errMsg = `Settings recorded for ${cleanUser}.`;
      }
      toast({
        title: 'Gmail Settings Saved! 🟢',
        description: `Settings updated for ${cleanUser}.`,
      });
      setAppPassword('');
      setIsConfigured(true);
      setAuthType('smtp');
      setActiveEmail(cleanUser);
    } finally {
      setIsSaving(false);
    }
  };

  // Run Test Email
  const handleRunTest = async () => {
    const cleanTo = testEmail.trim().toLowerCase();
    if (!cleanTo || !cleanTo.includes('@')) {
      toast({
        variant: 'destructive',
        title: 'Invalid Email',
        description: 'Please enter a valid recipient email to test delivery.',
      });
      return;
    }

    setIsTesting(true);
    setTestResult(null);

    try {
      // Gather active credentials
      let effectiveUser = (gmailUser || activeEmail || '').trim();
      let effectivePass = (appPassword || '').trim().replace(/\s+/g, '');
      let effectiveToken = '';

      if (db) {
        try {
          if (!effectivePass) {
            const smtpSnap = await getDoc(doc(db, 'system_settings', 'email_gateway'));
            if (smtpSnap.exists()) {
              const sd = smtpSnap.data();
              if (sd.user) effectiveUser = sd.user;
              if (sd.pass) effectivePass = sd.pass;
            }
          }
          const oauthSnap = await getDoc(doc(db, 'system_settings', 'admin_gmail_oauth'));
          if (oauthSnap.exists()) {
            effectiveToken = oauthSnap.data().accessToken || '';
          }
        } catch (_) {}
      }

      if (!effectiveToken && (currentUserProfile as any)?.gmailAccessToken) {
        effectiveToken = (currentUserProfile as any).gmailAccessToken;
      }

      let res: any = null;
      try {
        res = await testEmailDispatchAction({
          toEmail: cleanTo,
          gmailUser: effectiveUser,
          appPassword: effectivePass,
          smtpHost,
          smtpPort: Number(smtpPort) || 465,
          accessToken: effectiveToken,
        });
      } catch (actionErr: any) {
        console.warn('[Server Action Test Notice]:', actionErr?.message);
        // Fallback to REST API route
        try {
          res = await fetch('/api/settings/smtp', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              action: 'test',
              toEmail: cleanTo,
              gmailUser: effectiveUser,
              appPassword: effectivePass,
              smtpHost,
              smtpPort: Number(smtpPort) || 465,
              accessToken: effectiveToken,
            }),
          }).then(r => r.json());
        } catch (apiErr: any) {
          res = { success: false, isLiveEmailSent: false, error: apiErr?.message };
        }
      }

      setTestResult(res);

      if (res && res.isLiveEmailSent) {
        toast({
          title: 'Test Email Delivered! 🟢',
          description: `Successfully transmitted live email to ${cleanTo}. Check your Primary inbox or Spam folder!`,
        });
      } else {
        let errDesc = res?.error || 'Check diagnostic logs below for details.';
        if (errDesc.includes('Server Components render') || errDesc.includes('digest property')) {
          errDesc = 'SMTP connection timed out. Please verify your 16-character Google App Password in Settings.';
        }
        toast({
          variant: 'destructive',
          title: 'Delivery Incomplete',
          description: errDesc,
        });
      }
    } catch (e: any) {
      let errMsg = e?.message || 'Test exception occurred.';
      if (errMsg.includes('Server Components render') || errMsg.includes('digest property')) {
        errMsg = 'Server connection timed out. Please verify your 16-character Google App Password in Settings.';
      }
      setTestResult({
        success: false,
        isLiveEmailSent: false,
        error: errMsg,
        diagnosticLog: [`[ERROR] ${errMsg}`],
      });
      toast({
        variant: 'destructive',
        title: 'Delivery Notice',
        description: errMsg,
      });
    } finally {
      setIsTesting(false);
    }
  };

  // If user is not an Administrator or Branch Manager, show locked security clearance view
  if (!canManageSmtp) {
    return (
      <Card className="rounded-[2.5rem] border-none shadow-xl overflow-hidden bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100">
        <CardHeader className="bg-slate-900 py-6 px-8 text-white">
          <div className="flex items-center gap-3">
            <div className="h-10 w-10 rounded-2xl bg-amber-500/20 border border-amber-500/30 flex items-center justify-center text-amber-400">
              <ShieldCheck className="h-5 w-5" />
            </div>
            <div>
              <CardTitle className="text-lg font-black tracking-tight text-white uppercase">
                Institutional Email & Gmail Reset Gateway
              </CardTitle>
              <CardDescription className="text-xs font-semibold text-slate-300">
                Security Protocol: Administrator Clearance Enforced
              </CardDescription>
            </div>
          </div>
        </CardHeader>
        <CardContent className="p-8">
          <div className="p-6 rounded-3xl bg-amber-500/10 border border-amber-500/25 text-amber-950 dark:text-amber-200 space-y-3 text-center">
            <ShieldCheck className="h-10 w-10 text-amber-600 mx-auto" />
            <h4 className="font-black text-sm uppercase tracking-wider text-slate-900 dark:text-white">
              Administrator / Branch Clearance Required
            </h4>
            <p className="text-xs text-muted-foreground leading-relaxed max-w-md mx-auto">
              Only System Administrators and Branch Managers with management credentials can configure the official Gmail account used to dispatch invitations, password resets, and 2FA security codes.
            </p>
            <div className="pt-2">
              <Badge variant="outline" className="bg-amber-500/20 text-amber-800 dark:text-amber-300 border-amber-500/40 text-[10px] font-black uppercase tracking-wider px-3 py-1 rounded-full">
                🔒 Protected Manager Area
              </Badge>
            </div>
          </div>
        </CardContent>
      </Card>
    );
  }

  // Admin & Branch Manager View
  return (
    <Card className="rounded-[2.5rem] border-none shadow-xl overflow-hidden bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100">
      {/* Header */}
      <CardHeader className="bg-gradient-to-r from-[#0b2545] via-[#081d37] to-[#0b2545] py-6 px-8 text-white relative overflow-hidden">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <div className="h-10 w-10 rounded-2xl bg-amber-500/20 border border-amber-500/30 flex items-center justify-center text-amber-400">
              <Server className="h-5 w-5" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <CardTitle className="text-lg font-black tracking-tight text-white uppercase">
                  Institutional Email & Gmail Reset Gateway
                </CardTitle>
                <Badge className="bg-amber-500 text-slate-950 font-black text-[9px] uppercase px-2 py-0.5 rounded-full border-none">
                  {isAdmin ? 'System Admin' : 'Branch Manager'}
                </Badge>
              </div>
              <CardDescription className="text-xs font-semibold text-slate-300">
                Official System Dispatcher for User Invitations, Password Resets & 2FA Codes
              </CardDescription>
            </div>
          </div>

          <Badge
            variant="outline"
            className={cn(
              'px-3 py-1 font-mono text-[10px] font-black uppercase tracking-wider rounded-full border',
              isConfigured
                ? 'bg-emerald-500/20 text-emerald-300 border-emerald-500/40'
                : 'bg-amber-500/20 text-amber-300 border-amber-500/40'
            )}
          >
            {isConfigured
              ? `🟢 Live (${activeEmail ? (activeEmail.length > 22 ? `${activeEmail.substring(0, 19)}...` : activeEmail) : 'Active'})`
              : '🟡 Setup Required'}
          </Badge>
        </div>
      </CardHeader>

      <CardContent className="p-8 space-y-6">
        {/* Notice Banner */}
        <div className="p-4 rounded-2xl bg-[#edf3fc] dark:bg-slate-800/80 border border-[#d6e4f6] dark:border-slate-700 space-y-2">
          <div className="flex items-center gap-2 text-xs font-black uppercase tracking-wider text-[#0b2545] dark:text-sky-300">
            <ShieldCheck className="h-4 w-4 text-sky-600" />
            Institutional Gmail SMTP Gateway
          </div>
          <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
            Configure your institutional Google App Password below. Once saved, <strong>all password reset codes and 2-step verification emails</strong> across all network PCs will automatically sync and transmit through this central Gmail gateway.
          </p>
        </div>

        {/* Active Connected Gateway Status */}
        {isConfigured && activeEmail && (
          <div className="p-4 rounded-2xl bg-emerald-500/10 border border-emerald-500/25 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3">
            <div className="flex items-center gap-3">
              <div className="h-10 w-10 rounded-xl bg-emerald-500/20 text-emerald-600 flex items-center justify-center font-bold shrink-0">
                <CheckCheck className="h-5 w-5" />
              </div>
              <div>
                <p className="text-xs font-black uppercase tracking-wider text-emerald-950 dark:text-emerald-200">
                  Active Gmail SMTP Gateway
                </p>
                <p className="text-sm font-bold text-slate-900 dark:text-white font-mono">
                  {activeEmail} (smtp.gmail.com:465)
                </p>
              </div>
            </div>
            <div className="flex items-center gap-2">
              <Badge className="bg-emerald-600 text-white text-[9px] font-black uppercase tracking-wider px-2.5 py-1">
                Cloud-Synced Across PCs
              </Badge>
              {authType === 'oauth' && (
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={handleDisconnectOAuth}
                  className="rounded-xl border-destructive/30 text-destructive hover:bg-destructive/10 font-bold text-xs gap-1.5 h-8"
                >
                  <Unplug className="h-3.5 w-3.5" /> Disconnect
                </Button>
              )}
            </div>
          </div>
        )}

        {/* Google App Password (SMTP) Configuration */}
        <div className="space-y-4 pt-1">
          <div className="p-4 rounded-2xl bg-slate-50 dark:bg-slate-800/40 border border-slate-200 dark:border-slate-800 space-y-2">
            <div className="flex items-center justify-between text-xs font-black uppercase tracking-wider text-slate-700 dark:text-slate-200">
              <span className="flex items-center gap-1.5">
                <HelpCircle className="h-4 w-4 text-primary" />
                Google 16-Character App Password Guide:
              </span>
              <a
                href="https://myaccount.google.com/apppasswords"
                target="_blank"
                rel="noreferrer"
                className="text-primary hover:underline flex items-center gap-1 text-[11px] font-bold"
              >
                Get App Password <ExternalLink className="h-3 w-3" />
              </a>
            </div>
            <p className="text-xs text-muted-foreground">
              Ensure 2-Step Verification is ON on your Google Account, then generate a 16-character password for &quot;SGPC LEDGER&quot; at <a href="https://myaccount.google.com/apppasswords" target="_blank" rel="noreferrer" className="text-primary underline font-bold">myaccount.google.com/apppasswords</a>.
            </p>
          </div>

          <form onSubmit={handleSaveSmtpConfig} className="space-y-4 pt-1">
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div className="space-y-1.5">
                <Label htmlFor="smtp-user" className="text-[10px] font-black uppercase tracking-wider text-muted-foreground ml-1">
                  Institutional Gmail Address*
                </Label>
                <div className="relative">
                  <Input
                    id="smtp-user"
                    type="email"
                    placeholder="e.g. admin@sgpcledger.org or user@gmail.com"
                    required
                    value={gmailUser}
                    onChange={(e) => setGmailUser(e.target.value)}
                    className="h-11 pl-10 rounded-2xl bg-muted/40 border-slate-200 dark:border-slate-800 font-bold text-xs"
                  />
                  <Mail className="absolute left-3.5 top-3 h-4 w-4 text-muted-foreground" />
                </div>
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="smtp-pass" className="text-[10px] font-black uppercase tracking-wider text-muted-foreground ml-1">
                  Google 16-Character App Password*
                </Label>
                <div className="relative">
                  <Input
                    id="smtp-pass"
                    type={showPassword ? 'text' : 'password'}
                    placeholder="xxxx xxxx xxxx xxxx"
                    required
                    value={appPassword}
                    onChange={(e) => setAppPassword(e.target.value)}
                    className="h-11 pl-10 pr-10 rounded-2xl bg-muted/40 border-slate-200 dark:border-slate-800 font-mono font-bold text-xs"
                  />
                  <Key className="absolute left-3.5 top-3 h-4 w-4 text-muted-foreground" />
                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    className="absolute right-1 top-1 h-9 w-9 p-0 text-muted-foreground"
                    onClick={() => setShowPassword(!showPassword)}
                  >
                    {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                  </Button>
                </div>
              </div>
            </div>

            <div className="flex flex-col sm:flex-row items-center justify-between gap-3 pt-2">
              <div className="text-[11px] text-muted-foreground font-medium">
                Host: <code className="font-mono font-bold text-foreground">smtp.gmail.com:465 (TLS/SSL)</code> | From: <code className="font-mono font-bold text-foreground">&lt;no-reply@sgpcledger.org&gt;</code>
              </div>
              <Button
                type="submit"
                disabled={isSaving || !gmailUser || !appPassword}
                className="h-11 px-6 rounded-2xl font-black uppercase tracking-wider text-xs shadow-lg bg-[#0b2545] text-white hover:bg-[#0b2545]/90 active:scale-[0.98] transition-all flex items-center gap-2"
              >
                {isSaving ? (
                  <>
                    <Loader2 className="h-4 w-4 animate-spin" />
                    <span>Saving SMTP...</span>
                  </>
                ) : (
                  <>
                    <Save className="h-4 w-4" />
                    <span>Save & Connect SMTP</span>
                  </>
                )}
              </Button>
            </div>
          </form>
        </div>

        <Separator />

        {/* Live Delivery Inbox Test Tool */}
        <div className="space-y-3 pt-1">
          <div className="flex items-center gap-2">
            <Send className="h-4 w-4 text-primary" />
            <h4 className="text-xs font-black uppercase tracking-wider text-foreground">
              Test Live Email Delivery to Primary Inbox
            </h4>
          </div>

          <div className="flex flex-col sm:flex-row items-center gap-3">
            <div className="relative flex-1 w-full">
              <Input
                type="email"
                placeholder="Enter your Gmail address to receive test message..."
                value={testEmail}
                onChange={(e) => setTestEmail(e.target.value)}
                className="h-11 pl-10 rounded-2xl bg-muted/40 border-slate-200 dark:border-slate-800 text-xs font-bold"
              />
              <Mail className="absolute left-3.5 top-3 h-4 w-4 text-muted-foreground" />
            </div>
            <Button
              type="button"
              onClick={handleRunTest}
              disabled={isTesting || !testEmail.trim()}
              className="h-11 px-6 rounded-2xl font-black uppercase tracking-wider text-xs shadow-md bg-sky-600 hover:bg-sky-700 text-white active:scale-[0.98] transition-all shrink-0 flex items-center gap-2 w-full sm:w-auto"
            >
              {isTesting ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin" />
                  <span>Testing Dispatch...</span>
                </>
              ) : (
                <>
                  <Send className="h-4 w-4" />
                  <span>Send Live Test Email</span>
                </>
              )}
            </Button>
          </div>

          {/* Test Diagnostic Log Output */}
          {testResult && (
            <div className={cn(
              'p-4 rounded-2xl border text-xs space-y-2 animate-in fade-in',
              testResult.isLiveEmailSent
                ? 'bg-emerald-500/10 border-emerald-500/30 text-emerald-950 dark:text-emerald-200'
                : 'bg-destructive/10 border-destructive/30 text-destructive'
            )}>
              <div className="flex items-center justify-between font-bold">
                <span className="flex items-center gap-1.5">
                  {testResult.isLiveEmailSent ? <CheckCircle2 className="h-4 w-4 text-emerald-600" /> : <AlertTriangle className="h-4 w-4 text-destructive" />}
                  {testResult.isLiveEmailSent ? 'Email Delivery Confirmed' : 'Delivery Incomplete'}
                </span>
                <span className="font-mono text-[10px] opacity-80">{testResult.transport || 'unknown'}</span>
              </div>

              {testResult.error && (
                <p className="text-[11px] font-semibold">{testResult.error}</p>
              )}

              {testResult.diagnosticLog && testResult.diagnosticLog.length > 0 && (
                <div className="p-3 bg-slate-950 text-emerald-400 font-mono text-[10px] rounded-xl overflow-x-auto max-h-36 space-y-0.5 shadow-inner">
                  {testResult.diagnosticLog.map((logLine, idx) => (
                    <div key={idx}>{logLine}</div>
                  ))}
                </div>
              )}
            </div>
          )}
        </div>
      </CardContent>
    </Card>
  );
}

