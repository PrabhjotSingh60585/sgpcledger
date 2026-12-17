'use client';

import * as React from 'react';
import { Settings2, Sliders, Type, Maximize2, ShieldCheck, Printer, Check } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from '@/components/ui/dialog';
import { Label } from '@/components/ui/label';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Slider } from '@/components/ui/slider';
import { Switch } from '@/components/ui/switch';
import { useToast } from '@/hooks/use-toast';
import { useData } from '@/context/data-context';
import type { PdfSettings } from '@/lib/types';
import {
  DEFAULT_SALARY_PDF_LAYOUT,
  getSalaryPdfDensityScale,
  getSalaryPdfLayoutSettings,
  saveSalaryPdfLayoutSettings,
  type SalaryPdfLayoutSettings,
} from '@/lib/salary-pdf-settings';

export interface SalaryPdfFormattingDialogProps {
  open?: boolean;
  onOpenChange?: (open: boolean) => void;
  trigger?: React.ReactNode;
  onSettingsSaved?: () => void;
}

const defaultSalaryPdfSettings: PdfSettings = {
  fontSize: 7.5,
  cellPadding: 3,
  minCellHeight: 0,
  lineWidth: 0.2,
  isHeaderBold: true,
  isAllTextBold: false,
  isAllTextCentered: false,
  salaryBoxSize: 'standard',
  showRemarks: false,
  nameColumnWidth: 95,
  designationColumnWidth: 70,
  contractColumnWidth: 88,
  balanceColumnWidth: 50,
};

export function SalaryPdfFormattingDialog({
  open: controlledOpen,
  onOpenChange: setControlledOpen,
  trigger,
  onSettingsSaved,
}: SalaryPdfFormattingDialogProps) {
  const { toast } = useToast();
  const { currentUserProfile, updateUserProfile } = useData();

  const [internalOpen, setInternalOpen] = React.useState(false);
  const isControlled = controlledOpen !== undefined;
  const open = isControlled ? controlledOpen : internalOpen;
  const setOpen = isControlled ? (setControlledOpen || (() => {})) : setInternalOpen;

  // 1. Layout settings (Paper size & density)
  const [layoutSettings, setLayoutSettings] = React.useState<SalaryPdfLayoutSettings>(getSalaryPdfLayoutSettings);

  // 2. Fine-grained geometry & scaling settings (matching Advance Summary & Report Center Salary Bill)
  const [pdfSettings, setPdfSettings] = React.useState<PdfSettings>(() => ({
    ...defaultSalaryPdfSettings,
    ...(currentUserProfile?.salaryPdfSettings || {}),
  }));

  const [boxSize, setBoxSize] = React.useState<'compact' | 'standard' | 'spacious' | 'large'>(
    () => (currentUserProfile?.salaryPdfSettings?.salaryBoxSize as any) || 'standard'
  );
  const [showRemarks, setShowRemarks] = React.useState<boolean>(
    () => Boolean(currentUserProfile?.salaryPdfSettings?.showRemarks)
  );

  React.useEffect(() => {
    if (open) {
      setLayoutSettings(getSalaryPdfLayoutSettings());
      if (currentUserProfile?.salaryPdfSettings) {
        setPdfSettings((current) => ({
          ...defaultSalaryPdfSettings,
          ...currentUserProfile.salaryPdfSettings,
        }));
        if (currentUserProfile.salaryPdfSettings.salaryBoxSize) {
          setBoxSize(currentUserProfile.salaryPdfSettings.salaryBoxSize as any);
        }
        if (currentUserProfile.salaryPdfSettings.showRemarks !== undefined) {
          setShowRemarks(Boolean(currentUserProfile.salaryPdfSettings.showRemarks));
        }
      }
    }
  }, [open, currentUserProfile]);

  const handleSaveAllSettings = async () => {
    try {
      // 1. Save local layout settings
      saveSalaryPdfLayoutSettings(layoutSettings);

      // 2. Save detailed user profile geometry preferences to Firestore & Context
      const updatedProfileSettings: PdfSettings = {
        ...pdfSettings,
        salaryBoxSize: boxSize,
        showRemarks,
      };

      if (updateUserProfile) {
        await updateUserProfile({
          salaryPdfSettings: updatedProfileSettings,
        });
      }

      setOpen(false);
      if (onSettingsSaved) onSettingsSaved();

      toast({
        title: 'PDF Formatting & Geometry Saved',
        description: 'Applied page geometry, typography scaling, and box metrics across Drafts, Review, and Salary Register.',
      });
    } catch (error: unknown) {
      toast({
        variant: 'destructive',
        title: 'Could Not Save Preferences',
        description: (error instanceof Error ? error.message : String(error)) || 'Failed to update preferences.',
      });
    }
  };

  const handleResetDefaults = () => {
    setLayoutSettings(DEFAULT_SALARY_PDF_LAYOUT);
    setPdfSettings(defaultSalaryPdfSettings);
    setBoxSize('standard');
    setShowRemarks(false);
  };

  const densityScale = getSalaryPdfDensityScale(layoutSettings.density);

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      {trigger && <DialogTrigger asChild>{trigger}</DialogTrigger>}
      <DialogContent className="max-w-4xl max-h-[92vh] overflow-y-auto rounded-3xl border-none shadow-2xl p-0 bg-white dark:bg-slate-900 text-slate-900">
        <DialogHeader className="p-6 md:p-8 bg-gradient-to-r from-slate-950 via-[#0a2338] to-slate-950 text-white shrink-0">
          <div className="flex items-center gap-2 text-teal-400 font-black uppercase tracking-[0.2em] text-[10px] mb-1">
            <Sliders className="h-4 w-4" /> Institutional PDF Geometry & Typography
          </div>
          <DialogTitle className="text-xl md:text-2xl font-black text-white flex items-center gap-2.5">
            Salary & Attendance PDF Formatting Settings
          </DialogTitle>
          <DialogDescription className="text-slate-300 text-xs md:text-sm">
            Unified page geometry, row breathing padding, salary box sizing, and live grid metrics identical to Advance Summary and Report Centre Salary Bill.
          </DialogDescription>
        </DialogHeader>

        <div className="p-6 md:p-8 space-y-8">
          {/* Top Controls Grid: 4 Pillars matching Advance Summary & Salary Bill Report Center */}
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6">
            {/* 1. Paper Geometry & Scaling */}
            <div className="space-y-4 p-4 rounded-2xl bg-slate-50 border border-slate-200">
              <Label className="text-[10px] font-black uppercase tracking-wider text-slate-500">
                1. Page Geometry
              </Label>
              <div className="space-y-3">
                <div className="space-y-1.5">
                  <Label className="text-xs font-bold text-slate-700">Paper Size</Label>
                  <Select
                    value={layoutSettings.pageSize}
                    onValueChange={(val: any) => setLayoutSettings((s) => ({ ...s, pageSize: val }))}
                  >
                    <SelectTrigger className="h-9 rounded-xl font-bold text-xs bg-white border-slate-200">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="legal" className="font-bold">Legal · Wider Register</SelectItem>
                      <SelectItem value="a4" className="font-bold">A4 · Standard Paper</SelectItem>
                      <SelectItem value="a3" className="font-bold">A3 · Large Print</SelectItem>
                    </SelectContent>
                  </Select>
                </div>

                <div className="space-y-1.5">
                  <Label className="text-xs font-bold text-slate-700">Salary Box Size</Label>
                  <Select value={boxSize} onValueChange={(val: any) => setBoxSize(val)}>
                    <SelectTrigger className="h-9 rounded-xl font-bold text-xs bg-white border-slate-200">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="compact" className="font-bold">Compact (75%)</SelectItem>
                      <SelectItem value="standard" className="font-bold">Standard (100%)</SelectItem>
                      <SelectItem value="spacious" className="font-bold">Spacious (125%)</SelectItem>
                      <SelectItem value="large" className="font-bold">Large (150%)</SelectItem>
                    </SelectContent>
                  </Select>
                </div>
              </div>
            </div>

            {/* 2. Typography Scaling */}
            <div className="space-y-4 p-4 rounded-2xl bg-slate-50 border border-slate-200">
              <Label className="text-[10px] font-black uppercase tracking-wider text-slate-500">
                2. Font & Text Density
              </Label>
              <div className="space-y-4">
                <div className="space-y-1.5">
                  <Label className="text-xs font-bold text-slate-700">Preset Density</Label>
                  <Select
                    value={layoutSettings.density}
                    onValueChange={(val: any) => setLayoutSettings((s) => ({ ...s, density: val }))}
                  >
                    <SelectTrigger className="h-9 rounded-xl font-bold text-xs bg-white border-slate-200">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="compact" className="font-bold">Compact · Fit more rows</SelectItem>
                      <SelectItem value="standard" className="font-bold">Standard</SelectItem>
                      <SelectItem value="large" className="font-bold">Large · Easier to read</SelectItem>
                    </SelectContent>
                  </Select>
                </div>

                <div className="space-y-2">
                  <div className="flex justify-between font-bold text-xs">
                    <span>PDF Font Size</span>
                    <span className="text-teal-700 font-black">{pdfSettings.fontSize}pt</span>
                  </div>
                  <Slider
                    value={[pdfSettings.fontSize]}
                    onValueChange={(v) => setPdfSettings((s) => ({ ...s, fontSize: v[0] }))}
                    max={12}
                    min={4}
                    step={0.5}
                  />
                </div>
              </div>
            </div>

            {/* 3. Row Breathing & Line Weight */}
            <div className="space-y-4 p-4 rounded-2xl bg-slate-50 border border-slate-200">
              <Label className="text-[10px] font-black uppercase tracking-wider text-slate-500">
                3. Row & Cell Metrics
              </Label>
              <div className="space-y-4">
                <div className="space-y-2">
                  <div className="flex justify-between font-bold text-xs">
                    <span>Cell Padding (Breathing)</span>
                    <span className="text-teal-700 font-black">{pdfSettings.cellPadding}mm</span>
                  </div>
                  <Slider
                    value={[pdfSettings.cellPadding]}
                    onValueChange={(v) => setPdfSettings((s) => ({ ...s, cellPadding: v[0] }))}
                    max={8}
                    min={0.5}
                    step={0.5}
                  />
                </div>

                <div className="space-y-2">
                  <div className="flex justify-between font-bold text-xs">
                    <span>Grid Border Line</span>
                    <span className="text-teal-700 font-black">{pdfSettings.lineWidth || 0.2}mm</span>
                  </div>
                  <Slider
                    value={[pdfSettings.lineWidth || 0.2]}
                    onValueChange={(v) => setPdfSettings((s) => ({ ...s, lineWidth: v[0] }))}
                    max={1}
                    min={0.05}
                    step={0.05}
                  />
                </div>
              </div>
            </div>

            {/* 4. Emphases & Remarks */}
            <div className="space-y-4 p-4 rounded-2xl bg-slate-50 border border-slate-200">
              <Label className="text-[10px] font-black uppercase tracking-wider text-slate-500">
                4. Logic & Visibility
              </Label>
              <div className="space-y-3 pt-1">
                <div className="flex items-center justify-between p-2 rounded-xl bg-white border border-slate-200">
                  <Label className="text-xs font-bold cursor-pointer">Show Remarks</Label>
                  <Switch checked={showRemarks} onCheckedChange={setShowRemarks} className="data-[state=checked]:bg-teal-600" />
                </div>
                <div className="flex items-center justify-between p-2 rounded-xl bg-white border border-slate-200">
                  <Label className="text-xs font-bold cursor-pointer">Emphasize Headers</Label>
                  <Switch
                    checked={pdfSettings.isHeaderBold}
                    onCheckedChange={(v) => setPdfSettings((s) => ({ ...s, isHeaderBold: v }))}
                    className="data-[state=checked]:bg-teal-600"
                  />
                </div>
                <div className="flex items-center justify-between p-2 rounded-xl bg-white border border-slate-200">
                  <Label className="text-xs font-bold cursor-pointer">Bold Matrix Body</Label>
                  <Switch
                    checked={pdfSettings.isAllTextBold}
                    onCheckedChange={(v) => setPdfSettings((s) => ({ ...s, isAllTextBold: v }))}
                    className="data-[state=checked]:bg-teal-600"
                  />
                </div>
                <div className="flex items-center justify-between p-2 rounded-xl bg-white border border-slate-200">
                  <Label className="text-xs font-bold cursor-pointer">Center All Text</Label>
                  <Switch
                    checked={pdfSettings.isAllTextCentered}
                    onCheckedChange={(v) => setPdfSettings((s) => ({ ...s, isAllTextCentered: v }))}
                    className="data-[state=checked]:bg-teal-600"
                  />
                </div>
              </div>
            </div>
          </div>

          {/* Interactive Live Sample Matrix Preview */}
          <div className="rounded-2xl border border-slate-200 bg-slate-100 p-5">
            <div className="flex items-center justify-between mb-3">
              <p className="text-[10px] font-black uppercase tracking-wide text-slate-500">
                Live Geometry Sample · {layoutSettings.pageSize.toUpperCase()} Landscape · {boxSize.toUpperCase()} Box · {layoutSettings.density.toUpperCase()} Density
              </p>
              <Badge variant="outline" className="border-teal-300 text-teal-800 bg-teal-50 font-black text-[9px] uppercase">
                Synchronized
              </Badge>
            </div>
            <div
              className="mx-auto rounded-xl bg-white p-4 shadow-sm border"
              style={{
                maxWidth:
                  layoutSettings.pageSize === 'a3' ? 520 : layoutSettings.pageSize === 'legal' ? 440 : 380,
              }}
            >
              <div className="mb-2 rounded-lg bg-teal-700 px-3 py-1.5 text-center text-[10px] font-bold text-white uppercase tracking-wider">
                SHIROMANI GURDWARA PARBANDHAK COMMITTEE · SALARY REGISTER
              </div>
              <div
                className="grid grid-cols-5 border bg-teal-50 font-bold"
                style={{
                  fontSize: `${Math.max(6.5, (pdfSettings.fontSize || 7) * densityScale)}px`,
                  padding: `${Math.max(2, (pdfSettings.cellPadding || 3))}px`,
                }}
              >
                <span className={pdfSettings.isAllTextCentered ? 'text-center' : ''}>Staff Name</span>
                <span className={pdfSettings.isAllTextCentered ? 'text-center' : 'text-right'}>Basic</span>
                <span className="text-center">Days</span>
                <span className={pdfSettings.isAllTextCentered ? 'text-center' : 'text-right'}>Deductions</span>
                <span className={pdfSettings.isAllTextCentered ? 'text-center' : 'text-right'}>Net Pay</span>
              </div>
              {[1, 2, 3].map((row) => (
                <div
                  key={row}
                  className="grid grid-cols-5 border-x border-b text-slate-700"
                  style={{
                    fontSize: `${Math.max(6.5, (pdfSettings.fontSize || 7) * densityScale)}px`,
                    padding: `${Math.max(2, (pdfSettings.cellPadding || 3))}px`,
                    fontWeight: pdfSettings.isAllTextBold ? 'bold' : 'normal',
                  }}
                >
                  <span className={pdfSettings.isAllTextCentered ? 'text-center truncate' : 'truncate'}>Employee {row} (Faculty)</span>
                  <span className={pdfSettings.isAllTextCentered ? 'text-center' : 'text-right'}>₹32,000</span>
                  <span className="text-center">26/31</span>
                  <span className={pdfSettings.isAllTextCentered ? 'text-center' : 'text-right'}>₹3,200</span>
                  <span className={pdfSettings.isAllTextCentered ? 'text-center font-bold text-emerald-700' : 'text-right font-bold text-emerald-700'}>₹28,800</span>
                </div>
              ))}
            </div>
          </div>
        </div>

        <DialogFooter className="p-6 bg-slate-50 border-t border-slate-100 flex flex-row items-center justify-between shrink-0">
          <Button
            type="button"
            variant="outline"
            className="rounded-xl font-bold text-xs"
            onClick={handleResetDefaults}
          >
            Reset to Standard Defaults
          </Button>
          <div className="flex items-center gap-2">
            <Button
              type="button"
              variant="ghost"
              className="rounded-xl font-bold text-xs text-slate-600"
              onClick={() => setOpen(false)}
            >
              Cancel
            </Button>
            <Button
              type="button"
              onClick={handleSaveAllSettings}
              className="rounded-xl font-black text-xs bg-teal-600 hover:bg-teal-700 text-white shadow-md px-5"
            >
              <Check className="mr-1.5 h-4 w-4" /> Save Formatting Preferences
            </Button>
          </div>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

