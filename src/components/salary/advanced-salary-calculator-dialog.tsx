import * as React from 'react';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
  DialogFooter,
} from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Calculator, PlusCircle } from 'lucide-react';
import { v4 as uuidv4 } from 'uuid';

interface AdvancedCalculatorProps {
  onApply: (arrearsAmount: number, monthlySalaryOverride: number, epfSplitPercentage: number) => void;
  defaultMonthlySalary: number;
}

export function AdvancedSalaryCalculatorDialog({ onApply, defaultMonthlySalary }: AdvancedCalculatorProps) {
  const [open, setOpen] = React.useState(false);
  const [arrears, setArrears] = React.useState<number>(0);
  const [monthlySalary, setMonthlySalary] = React.useState<number>(defaultMonthlySalary);
  const [epfPercentage, setEpfPercentage] = React.useState<number>(12);

  React.useEffect(() => {
    if (open) {
      setMonthlySalary(defaultMonthlySalary);
    }
  }, [open, defaultMonthlySalary]);

  const handleApply = () => {
    onApply(arrears, monthlySalary, epfPercentage);
    setOpen(false);
  };

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <Button variant="outline" size="sm" className="h-9 gap-2 font-bold text-xs border-indigo-200 text-indigo-700 bg-indigo-50/50 hover:bg-indigo-100 shadow-sm ml-auto">
          <Calculator className="h-4 w-4" />
          Advanced EPF / Arrears Mode
        </Button>
      </DialogTrigger>
      <DialogContent className="sm:max-w-[425px] rounded-[2rem] p-6 text-slate-900 border-none shadow-2xl bg-white/95 backdrop-blur-xl">
        <DialogHeader>
          <DialogTitle className="text-xl font-black text-slate-900">Advanced Salary Setup</DialogTitle>
          <DialogDescription className="text-xs font-semibold text-slate-500">
            Configure EPF Split, Arrears, and Base Salary overrides. These values will be directly injected into the Calculator.
          </DialogDescription>
        </DialogHeader>

        <div className="grid gap-6 py-4">
          <div className="space-y-2">
            <Label className="text-[10px] font-black uppercase text-slate-500">Monthly Base Salary Override</Label>
            <Input 
              type="number" 
              value={monthlySalary || ''} 
              onChange={(e) => setMonthlySalary(Number(e.target.value))}
              className="font-bold text-sm bg-slate-50 border-slate-200 focus:bg-white transition-colors h-11 rounded-xl"
            />
          </div>
          <div className="space-y-2">
            <Label className="text-[10px] font-black uppercase text-slate-500">Arrear Salary Amount</Label>
            <Input 
              type="number" 
              value={arrears || ''} 
              onChange={(e) => setArrears(Number(e.target.value))}
              className="font-bold text-sm bg-slate-50 border-slate-200 focus:bg-white transition-colors h-11 rounded-xl text-emerald-700"
              placeholder="e.g. 5000"
            />
          </div>
          <div className="space-y-2">
            <Label className="text-[10px] font-black uppercase text-slate-500">EPF Split Percentage (%)</Label>
            <Input 
              type="number" 
              value={epfPercentage || ''} 
              onChange={(e) => setEpfPercentage(Number(e.target.value))}
              className="font-bold text-sm bg-slate-50 border-slate-200 focus:bg-white transition-colors h-11 rounded-xl"
              placeholder="12"
            />
          </div>
        </div>

        <DialogFooter>
          <Button variant="outline" onClick={() => setOpen(false)} className="rounded-xl font-bold">Cancel</Button>
          <Button onClick={handleApply} className="rounded-xl font-bold bg-indigo-600 hover:bg-indigo-700 text-white shadow-md gap-2">
            <PlusCircle className="h-4 w-4" />
            Apply to Form
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
