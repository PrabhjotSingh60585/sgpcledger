'use client';

import * as React from 'react';
import { Settings2 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle, DialogTrigger } from '@/components/ui/dialog';
import { Label } from '@/components/ui/label';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { useToast } from '@/hooks/use-toast';
import { DEFAULT_SALARY_PDF_LAYOUT, getSalaryPdfDensityScale, getSalaryPdfLayoutSettings, saveSalaryPdfLayoutSettings, type SalaryPdfLayoutSettings } from '@/lib/salary-pdf-settings';

export function SalaryPdfLayoutControl() {
  const { toast } = useToast();
  const [open, setOpen] = React.useState(false);
  const [settings, setSettings] = React.useState<SalaryPdfLayoutSettings>(getSalaryPdfLayoutSettings);
  const openDialog = (next: boolean) => {
    if (next) setSettings(getSalaryPdfLayoutSettings());
    setOpen(next);
  };
  const save = () => {
    try {
      saveSalaryPdfLayoutSettings(settings);
      setSettings(getSalaryPdfLayoutSettings());
      setOpen(false);
      toast({ title: 'PDF layout saved', description: 'These settings apply to Draft, Review, and salary register PDF exports on this device.' });
    } catch (error) {
      toast({ variant: 'destructive', title: 'Could not save PDF layout', description: error instanceof Error ? error.message : 'Browser storage is unavailable.' });
    }
  };
  const scale = getSalaryPdfDensityScale(settings.density);

  return <Dialog open={open} onOpenChange={openDialog}>
    <DialogTrigger asChild><Button type="button" size="sm" variant="outline" className="h-10 rounded-2xl border-slate-300 bg-white text-xs font-bold text-slate-800"><Settings2 className="mr-1.5 h-4 w-4" /> PDF Formatting</Button></DialogTrigger>
    <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-2xl">
      <DialogHeader>
        <DialogTitle>Salary PDF formatting</DialogTitle>
        <DialogDescription>Use the same saved page and text settings for Draft, Review, and salary register PDFs. The sample updates as you change settings.</DialogDescription>
      </DialogHeader>
      <div className="grid gap-5 py-2 md:grid-cols-[minmax(0,0.8fr)_minmax(0,1.2fr)]">
        <div className="space-y-4">
          <div className="space-y-2">
            <Label>Paper size</Label>
            <Select value={settings.pageSize} onValueChange={(pageSize: SalaryPdfLayoutSettings['pageSize']) => setSettings((current) => ({ ...current, pageSize }))}>
              <SelectTrigger><SelectValue /></SelectTrigger>
              <SelectContent><SelectItem value="legal">Legal · wider register</SelectItem><SelectItem value="a4">A4 · standard paper</SelectItem><SelectItem value="a3">A3 · larger print</SelectItem></SelectContent>
            </Select>
          </div>
          <div className="space-y-2">
            <Label>Table text size</Label>
            <Select value={settings.density} onValueChange={(density: SalaryPdfLayoutSettings['density']) => setSettings((current) => ({ ...current, density }))}>
              <SelectTrigger><SelectValue /></SelectTrigger>
              <SelectContent><SelectItem value="compact">Compact · fit more rows</SelectItem><SelectItem value="standard">Standard</SelectItem><SelectItem value="large">Large · easier to read</SelectItem></SelectContent>
            </Select>
          </div>
          <p className="text-xs text-muted-foreground">Landscape layout · {settings.pageSize.toUpperCase()} · {settings.density} text</p>
        </div>
        <div className="rounded-xl border bg-slate-100 p-4">
          <p className="mb-2 text-[10px] font-black uppercase tracking-wide text-slate-500">Live preview · {settings.pageSize.toUpperCase()} landscape</p>
          <div className="mx-auto rounded bg-white p-3 shadow-sm" style={{ maxWidth: settings.pageSize === 'a3' ? 440 : settings.pageSize === 'legal' ? 390 : 330 }}>
            <div className="mb-2 rounded bg-teal-700 px-2 py-1.5 text-center text-[9px] font-bold text-white">INSTITUTIONAL SALARY REGISTER · REVIEW</div>
            <div className="grid grid-cols-5 border bg-teal-50 font-bold" style={{ fontSize: `${Math.max(6, 7 * scale)}px` }}><span className="p-1">Staff</span><span className="p-1">Basic</span><span className="p-1">Days</span><span className="p-1">Deductions</span><span className="p-1">Net Pay</span></div>
            {[1, 2, 3].map((row) => <div key={row} className="grid grid-cols-5 border-x border-b text-slate-700" style={{ fontSize: `${Math.max(6, 7 * scale)}px` }}><span className="p-1">Employee {row}</span><span className="p-1">32,000</span><span className="p-1">26</span><span className="p-1">3,200</span><span className="p-1">28,800</span></div>)}
          </div>
        </div>
      </div>
      <DialogFooter className="gap-2 sm:justify-between">
        <Button type="button" variant="outline" onClick={() => setSettings(DEFAULT_SALARY_PDF_LAYOUT)}>Reset defaults</Button>
        <Button type="button" onClick={save}>Save formatting</Button>
      </DialogFooter>
    </DialogContent>
  </Dialog>;
}
