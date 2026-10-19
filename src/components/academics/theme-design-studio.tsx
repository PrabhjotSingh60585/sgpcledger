'use client';

import * as React from 'react';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { Label } from '@/components/ui/label';
import { Input } from '@/components/ui/input';
import { Badge } from '@/components/ui/badge';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Palette, Check, Sparkles, RefreshCw, Sun, Moon, Layout, Type } from 'lucide-react';
import { useToast } from '@/hooks/use-toast';
import { useAuth } from '@/firebase/provider';

export interface AcademicThemeConfig {
  id?: string;
  name: string;
  primaryColor: string;
  secondaryColor: string;
  accentColor: string;
  headerGradient: string;
  cardRadius: string;
  fontFamily: string;
  mode?: 'light' | 'dark' | 'system';
  borderRadius?: string;
  headerStyle?: string;
  typography?: {
    fontFamily?: string;
    fontSize?: string;
  };
}

export const ACADEMIC_THEME_PRESETS: AcademicThemeConfig[] = [
  {
    id: 'sgpc-institutional-gold',
    name: 'Institutional Gold & Blue (Official SGPC)',
    primaryColor: '#1e3a8a',
    secondaryColor: '#f59e0b',
    accentColor: '#d97706',
    headerGradient: 'from-blue-950 via-indigo-950 to-slate-900',
    cardRadius: '1.5rem',
    fontFamily: 'Inter',
  },
  {
    id: 'modern-academic-emerald',
    name: 'Modern Academic Emerald & Teal',
    primaryColor: '#065f46',
    secondaryColor: '#10b981',
    accentColor: '#059669',
    headerGradient: 'from-emerald-950 via-teal-950 to-slate-900',
    cardRadius: '1.5rem',
    fontFamily: 'Inter',
  },
  {
    id: 'minimal-slate',
    name: 'Minimalist Monochrome Slate',
    primaryColor: '#0f172a',
    secondaryColor: '#64748b',
    accentColor: '#334155',
    headerGradient: 'from-slate-950 via-slate-900 to-zinc-900',
    cardRadius: '1rem',
    fontFamily: 'Inter',
  },
  {
    id: 'classic-royal-purple',
    name: 'Classic Royal Academy (Purple & Amber)',
    primaryColor: '#4c1d95',
    secondaryColor: '#f59e0b',
    accentColor: '#7c3aed',
    headerGradient: 'from-purple-950 via-indigo-950 to-slate-900',
    cardRadius: '1.5rem',
    fontFamily: 'Inter',
  },
  {
    id: 'high-contrast-amber',
    name: 'High Contrast Executive',
    primaryColor: '#000000',
    secondaryColor: '#f59e0b',
    accentColor: '#fbbf24',
    headerGradient: 'from-black via-zinc-950 to-neutral-900',
    cardRadius: '0.75rem',
    fontFamily: 'Inter',
  },
];

export interface ThemeDesignStudioProps {
  open?: boolean;
  isOpen?: boolean;
  onOpenChange?: (open: boolean) => void;
  onClose?: () => void;
  moduleId?: string;
  moduleName?: string;
  branchId?: string;
  currentTheme?: AcademicThemeConfig;
  onThemeApplied?: (theme: AcademicThemeConfig) => void;
  onApplyTheme?: (theme: AcademicThemeConfig | ((prev: AcademicThemeConfig) => AcademicThemeConfig)) => void;
}

export function ThemeDesignStudio({
  open,
  isOpen,
  onOpenChange,
  onClose,
  moduleId,
  moduleName,
  branchId,
  currentTheme: propTheme,
  onThemeApplied,
  onApplyTheme,
}: ThemeDesignStudioProps) {
  const isModalOpen = open ?? isOpen ?? false;
  const handleOpenChange = (val: boolean) => {
    if (onOpenChange) onOpenChange(val);
    if (!val && onClose) onClose();
  };
  const resolvedModuleId = moduleId || moduleName || 'global';
  const { toast } = useToast();
  const auth = useAuth();

  const [currentTheme, setCurrentTheme] = React.useState<AcademicThemeConfig>(propTheme || ACADEMIC_THEME_PRESETS[0]);
  const [selectedPreset, setSelectedPreset] = React.useState<string>(ACADEMIC_THEME_PRESETS[0].id || '');
  const [isSaving, setIsSaving] = React.useState(false);

  // Load existing saved theme on mount
  React.useEffect(() => {
    if (!isModalOpen) return;
    const fetchTheme = async () => {
      try {
        const token = auth?.currentUser ? await auth.currentUser.getIdToken() : '';
        const res = await fetch(`/api/academics/theme?branchId=${branchId || ''}&moduleId=${resolvedModuleId}`, {
          headers: { Authorization: `Bearer ${token}` },
        });
        if (res.ok) {
          const data = await res.json();
          if (data.theme) {
            setCurrentTheme(data.theme);
            setSelectedPreset(data.theme.id || 'custom');
          }
        }
      } catch (e) {
        console.warn('Could not load theme:', e);
      }
    };
    fetchTheme();
  }, [isModalOpen, branchId, resolvedModuleId, auth]);

  const handleSelectPreset = (preset: AcademicThemeConfig) => {
    setSelectedPreset(preset.id || '');
    setCurrentTheme(preset);
  };

  const handleSaveTheme = async () => {
    setIsSaving(true);
    try {
      const token = auth?.currentUser ? await auth.currentUser.getIdToken() : '';
      const res = await fetch('/api/academics/theme', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          branchId,
          moduleId: resolvedModuleId,
          theme: currentTheme,
        }),
      });

      const data = await res.json();
      if (res.ok && data.success) {
        toast({ title: 'Theme Saved', description: 'Academic theme applied and saved across modules.' });
        if (onThemeApplied) onThemeApplied(currentTheme);
        if (onApplyTheme) onApplyTheme(currentTheme);
        handleOpenChange(false);
      } else {
        toast({ variant: 'destructive', title: 'Error', description: data.error || 'Failed to save theme' });
      }
    } catch (err: any) {
      toast({ variant: 'destructive', title: 'Network Error', description: err.message });
    } finally {
      setIsSaving(false);
    }
  };

  const handleResetToDefault = () => {
    setCurrentTheme(ACADEMIC_THEME_PRESETS[0]);
    setSelectedPreset(ACADEMIC_THEME_PRESETS[0].id || '');
    toast({ title: 'Theme Reset', description: 'Restored default SGPC Institutional theme.' });
  };

  return (
    <Dialog open={isModalOpen} onOpenChange={handleOpenChange}>
      <DialogContent className="sm:max-w-[620px] rounded-3xl max-h-[90vh] overflow-y-auto">
        <DialogHeader>
          <div className="flex items-center gap-2.5">
            <div className="p-2.5 rounded-xl bg-indigo-500/10 text-indigo-600">
              <Palette className="h-5 w-5" />
            </div>
            <div>
              <DialogTitle className="text-base font-black">Theme & Design Studio</DialogTitle>
              <DialogDescription className="text-xs">
                Customize appearance, color tokens, and header branding for Academic modules.
              </DialogDescription>
            </div>
          </div>
        </DialogHeader>

        <div className="space-y-5 py-3">
          {/* Presets Grid */}
          <div className="space-y-2">
            <Label className="text-[10px] font-black uppercase tracking-wider text-slate-500">
              Institutional Presets
            </Label>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              {ACADEMIC_THEME_PRESETS.map(preset => {
                const isSelected = selectedPreset === preset.id;
                return (
                  <button
                    key={preset.id}
                    type="button"
                    onClick={() => handleSelectPreset(preset)}
                    className={`p-3 rounded-2xl border text-left transition-all flex items-center justify-between ${
                      isSelected
                        ? 'border-indigo-600 bg-indigo-50/50 dark:bg-indigo-950/20 shadow-sm ring-1 ring-indigo-600'
                        : 'border-slate-200 dark:border-slate-800 hover:border-slate-300'
                    }`}
                  >
                    <div className="space-y-1">
                      <p className="text-xs font-black text-slate-900 dark:text-slate-100">{preset.name}</p>
                      <div className="flex items-center gap-1.5">
                        <span className="h-3.5 w-3.5 rounded-full border border-black/10" style={{ backgroundColor: preset.primaryColor }} />
                        <span className="h-3.5 w-3.5 rounded-full border border-black/10" style={{ backgroundColor: preset.secondaryColor }} />
                        <span className="h-3.5 w-3.5 rounded-full border border-black/10" style={{ backgroundColor: preset.accentColor }} />
                      </div>
                    </div>
                    {isSelected && <Check className="h-4 w-4 text-indigo-600 shrink-0" />}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Live Preview Strip */}
          <div className="space-y-1.5">
            <Label className="text-[10px] font-black uppercase tracking-wider text-slate-500">
              Live Preview
            </Label>
            <div className={`p-4 rounded-2xl bg-gradient-to-r ${currentTheme.headerGradient} text-white border border-white/10 shadow-sm`}>
              <div className="flex items-center justify-between">
                <div>
                  <span className="px-2 py-0.5 rounded-full text-[9px] font-black uppercase tracking-wider" style={{ backgroundColor: currentTheme.secondaryColor, color: '#000' }}>
                    Active Header
                  </span>
                  <h4 className="text-sm font-black mt-1">Institutional Module Preview</h4>
                  <p className="text-[11px] text-white/80">SGPC Educational Directorate · Session 2026-27</p>
                </div>
                <Button size="sm" className="h-8 rounded-xl font-bold text-xs" style={{ backgroundColor: currentTheme.accentColor, color: '#fff' }}>
                  Action Button
                </Button>
              </div>
            </div>
          </div>

          {/* Color Adjustments */}
          <div className="grid grid-cols-3 gap-3">
            <div className="space-y-1">
              <Label className="text-[10px] font-black uppercase text-slate-500">Primary Color</Label>
              <div className="flex items-center gap-2">
                <input
                  type="color"
                  value={currentTheme.primaryColor}
                  onChange={e => setCurrentTheme({ ...currentTheme, primaryColor: e.target.value })}
                  className="h-9 w-9 rounded-lg border-none cursor-pointer"
                />
                <Input
                  value={currentTheme.primaryColor}
                  onChange={e => setCurrentTheme({ ...currentTheme, primaryColor: e.target.value })}
                  className="h-9 text-xs font-mono"
                />
              </div>
            </div>

            <div className="space-y-1">
              <Label className="text-[10px] font-black uppercase text-slate-500">Secondary Color</Label>
              <div className="flex items-center gap-2">
                <input
                  type="color"
                  value={currentTheme.secondaryColor}
                  onChange={e => setCurrentTheme({ ...currentTheme, secondaryColor: e.target.value })}
                  className="h-9 w-9 rounded-lg border-none cursor-pointer"
                />
                <Input
                  value={currentTheme.secondaryColor}
                  onChange={e => setCurrentTheme({ ...currentTheme, secondaryColor: e.target.value })}
                  className="h-9 text-xs font-mono"
                />
              </div>
            </div>

            <div className="space-y-1">
              <Label className="text-[10px] font-black uppercase text-slate-500">Accent Color</Label>
              <div className="flex items-center gap-2">
                <input
                  type="color"
                  value={currentTheme.accentColor}
                  onChange={e => setCurrentTheme({ ...currentTheme, accentColor: e.target.value })}
                  className="h-9 w-9 rounded-lg border-none cursor-pointer"
                />
                <Input
                  value={currentTheme.accentColor}
                  onChange={e => setCurrentTheme({ ...currentTheme, accentColor: e.target.value })}
                  className="h-9 text-xs font-mono"
                />
              </div>
            </div>
          </div>
        </div>

        <DialogFooter className="flex flex-col sm:flex-row items-center justify-between gap-2 pt-2 border-t">
          <Button
            type="button"
            variant="ghost"
            size="sm"
            onClick={handleResetToDefault}
            className="text-xs text-slate-500 hover:text-slate-800"
          >
            <RefreshCw className="h-3.5 w-3.5 mr-1" />
            Reset to Default
          </Button>

          <div className="flex items-center gap-2">
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => handleOpenChange(false)}
              className="rounded-xl text-xs font-bold"
            >
              Cancel
            </Button>
            <Button
              type="button"
              size="sm"
              onClick={handleSaveTheme}
              disabled={isSaving}
              className="rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-black"
            >
              {isSaving ? 'Applying...' : 'Apply Theme'}
            </Button>
          </div>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
