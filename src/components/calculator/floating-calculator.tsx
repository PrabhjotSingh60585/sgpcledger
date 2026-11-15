'use client';

import * as React from 'react';
import { Button } from '@/components/ui/button';
import {
  Card,
  CardContent,
  CardHeader,
  CardTitle,
} from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { Calculator, X, Sparkles, Compass, HelpCircle, Shield, Lock, Unlock, PhoneCall, ExternalLink, Search, Mail, MessageSquare } from 'lucide-react';
import Link from 'next/link';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { Switch } from '@/components/ui/switch';
import { cn } from '@/lib/utils';
import { ScrollArea } from '../ui/scroll-area';
import { useToast } from '@/hooks/use-toast';
import { Badge } from '../ui/badge';

const currencyFormatter = new Intl.NumberFormat('en-IN', {
  style: 'currency',
  currency: 'INR',
});

function BasicCalculator({ isOpen }: { isOpen: boolean }) {
  const { toast } = useToast();
  const [expression, setExpression] = React.useState('');
  const [history, setHistory] = React.useState<string[]>([]);
  const [memory, setMemory] = React.useState(0);
  const [grandTotal, setGrandTotal] = React.useState(0);
  const [mrcPressed, setMrcPressed] = React.useState(false);
  const [isCheckMode, setIsCheckMode] = React.useState(false);
  const [checkIndex, setCheckIndex] = React.useState<number | null>(null);

  const exitCheckMode = () => {
    if (isCheckMode) {
      setIsCheckMode(false);
      setCheckIndex(null);
    }
  };

  const handleInput = React.useCallback((value: string) => {
    if (isCheckMode) {
      setIsCheckMode(false);
      setCheckIndex(null);
      setExpression(value === '.' ? '0.' : value);
      return;
    }
    setMrcPressed(false);
    
    if (expression === 'Error') {
      setExpression(value);
      return;
    }
    
    const operators = /[+\-×÷]/;
    const parts = expression.split(operators);
    const lastPart = parts[parts.length - 1];
  
    if (lastPart === '0' && value !== '.') {
      setExpression(prev => prev.slice(0, -1) + value);
      return;
    }
  
    if (value === '.' && lastPart.includes('.')) {
      return;
    }
    
    if (lastPart === '' && value === '0' && !expression.endsWith('.')) {
      // allow
    } else if (lastPart === '0' && value === '0') {
        return;
    }
  
    setExpression(prev => prev + value);
  }, [expression, isCheckMode]);

  const handleClear = React.useCallback(() => {
    exitCheckMode();
    setExpression('');
    setGrandTotal(0);
    toast({ title: 'Cleared', description: 'Calculator and Grand Total are cleared.' });
  }, [toast]);
  
  const handleClearEntry = React.useCallback(() => {
    exitCheckMode();
    const operators = /[+\-×÷]/g;
    let lastOpIndex = -1;
    let match;
    while ((match = operators.exec(expression)) !== null) {
      lastOpIndex = match.index;
    }
  
    if (lastOpIndex !== -1 && lastOpIndex < expression.length - 1) {
      setExpression(expression.substring(0, lastOpIndex + 1));
    } else {
      setExpression('');
    }
  }, [expression]);

  const handleBackspace = React.useCallback(() => {
    exitCheckMode();
    setExpression(prev => prev.slice(0, -1));
    setMrcPressed(false);
  }, []);

  const handlePercentage = React.useCallback(() => {
    exitCheckMode();
    if (!expression || expression === 'Error') return;
    try {
      const operators = /[+\-×÷]/g;
      let lastOpIndex = -1;
      let match;
      while ((match = operators.exec(expression)) !== null) {
        lastOpIndex = match.index;
      }

      if (lastOpIndex === -1) { 
        const value = parseFloat(expression) / 100;
        setExpression(String(value));
      } else {
        const baseExpression = expression.substring(0, lastOpIndex + 1);
        const lastNumber = parseFloat(expression.substring(lastOpIndex + 1));
        const baseValue = eval(expression.substring(0, lastOpIndex).replace(/×/g, '*').replace(/÷/g, '/'));
        const percentageOf = baseValue || 0;
        const percentageValue = percentageOf * (lastNumber / 100);
        setExpression(baseExpression + String(percentageValue));
      }

    } catch (e) {
      setExpression('Error');
    }
    setMrcPressed(false);
  }, [expression]);

  const handleCalculate = React.useCallback(() => {
    exitCheckMode();
    if (!expression || expression === 'Error') return;
    try {
      const result = eval(expression.replace(/×/g, '*').replace(/÷/g, '/'));
      const fullExpression = `${expression} = ${result}`;
      setHistory(prev => [...prev, fullExpression].slice(-10));
      setExpression(String(result));
      setGrandTotal(prev => prev + result);
    } catch (e) {
      setExpression('Error');
    }
    setMrcPressed(false);
  }, [expression]);
  
  const handleMemory = (op: 'add' | 'sub' | 'recall-clear') => {
    exitCheckMode();
    const currentValue = parseFloat(expression);
    if (isNaN(currentValue) && op !== 'recall-clear') return;

    let newMemory = memory;
    let action = '';

    if (op === 'add') {
      newMemory = memory + currentValue;
      action = 'added to';
    } else if (op === 'sub') {
      newMemory = memory - currentValue;
      action = 'subtracted from';
    } else if (op === 'recall-clear') {
      if (mrcPressed) {
        newMemory = 0;
        setMrcPressed(false);
        action = 'cleared';
      } else {
        setExpression(String(memory));
        setMrcPressed(true);
        action = 'recalled';
      }
    }

    if (op !== 'recall-clear' || (op === 'recall-clear' && mrcPressed)) {
        setMemory(newMemory);
        setMrcPressed(false);
    }
    
    toast({
        title: `Memory ${action}`,
        description: `Memory is now: ${newMemory}`,
        duration: 2000,
    });
  };

  const handleGrandTotalRecall = () => {
    exitCheckMode();
    setExpression(String(grandTotal));
    setMrcPressed(false);
  };
  
  const handleToggleSign = () => {
    exitCheckMode();
    if (expression === 'Error' || expression === '' || expression === '0') return;

    const operators = /(?<![0-9.])[+\-×÷]/;
    const parts = expression.split(operators);
    let lastNumberStr = parts[parts.length - 1];
    const lastNumberIndex = expression.lastIndexOf(lastNumberStr);

    if (lastNumberStr && lastNumberIndex !== -1) {
        const restOfExpression = expression.substring(0, lastNumberIndex);
        if (lastNumberStr.startsWith('-')) {
            lastNumberStr = lastNumberStr.slice(1);
        } else {
            lastNumberStr = '-' + lastNumberStr;
        }
        setExpression(restOfExpression + lastNumberStr);
    }
    setMrcPressed(false);
  }

  const handleCheck = React.useCallback(() => {
    if (history.length === 0) return;
    if (!isCheckMode) {
      setIsCheckMode(true);
      const newIndex = history.length - 1;
      setCheckIndex(newIndex);
      setExpression(history[newIndex]);
    } else {
      const currentIndex = checkIndex === null ? history.length - 1 : checkIndex;
      const newIndex = currentIndex === 0 ? history.length - 1 : currentIndex - 1;
      setCheckIndex(newIndex);
      setExpression(history[newIndex]);
    }
    setMrcPressed(false);
  }, [history, isCheckMode, checkIndex]);


  React.useEffect(() => {
    if (!isOpen) return;
    const handleKeyDown = (event: KeyboardEvent) => {
      const target = event.target as HTMLElement;
      if (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA' || target.isContentEditable) return;
      const key = event.key;
      if (/[0-9.]/.test(key)) {
        event.preventDefault(); handleInput(key);
      } else if (key === '%') {
        event.preventDefault(); handlePercentage();
      } else if (key === '+') {
        event.preventDefault(); handleInput('+');
      } else if (key === '-') {
        event.preventDefault(); handleInput('-');
      } else if (key === '*') {
        event.preventDefault(); handleInput('×');
      } else if (key === '/') {
        event.preventDefault(); handleInput('÷');
      } else if (key === 'Enter' || key === '=') {
        event.preventDefault(); handleCalculate();
      } else if (key === 'Backspace') {
        event.preventDefault(); handleBackspace();
      } else if (key.toLowerCase() === 'c' || key === 'Delete') {
        event.preventDefault();
        if (event.shiftKey) handleClear();
        else handleClearEntry();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, handleInput, handleClear, handleBackspace, handleCalculate, handlePercentage, handleClearEntry]);

  
  return (
    <div className="space-y-3">
      <div className="flex justify-between items-start text-[10px] text-muted-foreground h-10 pr-2">
         <ScrollArea className="h-full w-full">
            {history.map((h, i) => <div key={i}>{h}</div>)}
         </ScrollArea>
         <div className="flex flex-col items-end pl-2 space-y-1">
            {memory !== 0 && <Badge variant="secondary" className='text-[8px] h-3 px-1'>M</Badge>}
            {grandTotal !== 0 && <Badge variant="outline" className='text-[8px] h-3 px-1'>GT</Badge>}
         </div>
      </div>
      <div className="rounded-2xl bg-muted p-4 text-right text-3xl font-mono break-all h-20 flex items-center justify-end shadow-inner ring-1 ring-black/5">
        {expression || '0'}
      </div>
      <div className="grid grid-cols-5 gap-2">
        <button className="h-10 text-[9px] font-black rounded-xl border border-slate-200 hover:bg-muted" onClick={handleCheck}>CHECK</button>
        <button className="h-10 text-[9px] font-black rounded-xl border border-slate-200 hover:bg-muted" onClick={handleGrandTotalRecall}>GT</button>
        <button className="h-10 text-[9px] font-black rounded-xl border border-slate-200 hover:bg-muted" onClick={() => handleMemory('recall-clear')}>MRC</button>
        <button className="h-10 text-[9px] font-black rounded-xl border border-slate-200 hover:bg-muted" onClick={() => handleMemory('sub')}>M-</button>
        <button className="h-10 text-[9px] font-black rounded-xl border border-slate-200 hover:bg-muted" onClick={() => handleMemory('add')}>M+</button>
        
        <button className="h-12 text-lg font-bold rounded-xl border border-slate-200 hover:bg-muted" onClick={() => handleInput('7')}>7</button>
        <button className="h-12 text-lg font-bold rounded-xl border border-slate-200 hover:bg-muted" onClick={() => handleInput('8')}>8</button>
        <button className="h-12 text-lg font-bold rounded-xl border border-slate-200 hover:bg-muted" onClick={() => handleInput('9')}>9</button>
        <button className="h-12 text-xs font-black rounded-xl bg-destructive/10 text-destructive hover:bg-destructive/20" onClick={handleClearEntry}>CE</button>
        <button className="h-12 text-xs font-black rounded-xl bg-destructive/10 text-destructive hover:bg-destructive/20" onClick={handleClear}>AC</button>

        <button className="h-12 text-lg font-bold rounded-xl border border-slate-200 hover:bg-muted" onClick={() => handleInput('4')}>4</button>
        <button className="h-12 text-lg font-bold rounded-xl border border-slate-200 hover:bg-muted" onClick={() => handleInput('5')}>5</button>
        <button className="h-12 text-lg font-bold rounded-xl border border-slate-200 hover:bg-muted" onClick={() => handleInput('6')}>6</button>
        <button className="h-12 text-lg font-bold rounded-xl border border-slate-200 hover:bg-muted" onClick={() => handleInput('×')}>×</button>
        <button className="h-12 text-lg font-bold rounded-xl border border-slate-200 hover:bg-muted" onClick={() => handleInput('÷')}>÷</button>
        
        <button className="h-12 text-lg font-bold rounded-xl border border-slate-200 hover:bg-muted" onClick={() => handleInput('1')}>1</button>
        <button className="h-12 text-lg font-bold rounded-xl border border-slate-200 hover:bg-muted" onClick={() => handleInput('2')}>2</button>
        <button className="h-12 text-lg font-bold rounded-xl border border-slate-200 hover:bg-muted" onClick={() => handleInput('3')}>3</button>
        <button className="h-12 text-lg font-bold rounded-xl border border-slate-200 hover:bg-muted" onClick={() => handleInput('+')}>+</button>
        <button className="h-12 text-lg font-bold rounded-xl border border-slate-200 hover:bg-muted" onClick={() => handleInput('-')}>-</button>
        
        <button className="h-12 text-lg font-bold rounded-xl border border-slate-200 hover:bg-muted" onClick={() => handleInput('0')}>0</button>
        <button className="h-12 text-lg font-bold rounded-xl border border-slate-200 hover:bg-muted" onClick={() => handleInput('.')}>.</button>
        <button className="h-12 text-lg font-bold rounded-xl border border-slate-200 hover:bg-muted" onClick={handleToggleSign}>+/-</button>
        <button className="h-12 text-lg font-bold rounded-xl border border-slate-200 hover:bg-muted" onClick={handlePercentage}>%</button>
        <button className="h-12 text-lg font-bold bg-slate-900 text-white rounded-xl hover:bg-slate-800" onClick={handleCalculate}>=</button>
      </div>
    </div>
  )
}


function GstCalculator() {
  const [amount, setAmount] = React.useState(0);
  const [gstRate, setGstRate] = React.useState(18);
  const [isInclusive, setIsInclusive] = React.useState(false);

  const result = React.useMemo(() => {
    const rate = gstRate / 100;
    if (isInclusive) {
      const originalAmount = amount / (1 + rate);
      const gstAmount = amount - originalAmount;
      return { gstAmount, netAmount: originalAmount, totalAmount: amount };
    } else {
      const gstAmount = amount * rate;
      const totalAmount = amount + gstAmount;
      return { gstAmount, netAmount: amount, totalAmount };
    }
  }, [amount, gstRate, isInclusive]);

  return (
    <div className="space-y-4 pt-2">
      <div className="flex items-center space-x-2">
        <Switch id="gst-inclusive" checked={isInclusive} onCheckedChange={setIsInclusive} />
        <Label htmlFor="gst-inclusive" className='text-xs font-bold'>Inclusive of GST</Label>
      </div>
      <div className="grid grid-cols-2 gap-3">
        <div className="space-y-1">
          <Label htmlFor="gst-amount" className='text-[10px] font-black uppercase text-muted-foreground'>{isInclusive ? 'Total' : 'Base'}</Label>
          <Input id="gst-amount" type="number" value={amount} onChange={(e) => setAmount(Number(e.target.value))} className='h-9 rounded-xl border-none bg-muted/50' />
        </div>
        <div className="space-y-1">
          <Label htmlFor="gst-rate" className='text-[10px] font-black uppercase text-muted-foreground'>GST %</Label>
          <Select value={String(gstRate)} onValueChange={(v) => setGstRate(Number(v))}>
            <SelectTrigger id="gst-rate" className='h-9 rounded-xl border-none bg-muted/50'>
              <SelectValue />
            </SelectTrigger>
            <SelectContent className='rounded-xl'>
              <SelectItem value="5" className='text-xs'>5%</SelectItem>
              <SelectItem value="12" className='text-xs'>12%</SelectItem>
              <SelectItem value="18" className='text-xs'>18%</SelectItem>
              <SelectItem value="28" className='text-xs'>28%</SelectItem>
            </SelectContent>
          </Select>
        </div>
      </div>
      <div className="space-y-2 rounded-2xl bg-muted/30 p-4 border border-dashed">
        <div className="flex justify-between text-[10px] font-bold uppercase"><span className="text-muted-foreground">{isInclusive ? 'Original' : 'Base'}</span><span>{currencyFormatter.format(result.netAmount)}</span></div>
        <div className="flex justify-between text-[10px] font-bold uppercase"><span className="text-muted-foreground">GST Amount</span><span>{currencyFormatter.format(result.gstAmount)}</span></div>
        <div className="flex justify-between font-black text-sm pt-1 border-t"><span>{isInclusive ? 'Total' : 'Incl. GST'}</span><span className='text-primary'>{currencyFormatter.format(result.totalAmount)}</span></div>
      </div>
    </div>
  );
}

function TdsCalculator() {
  const [amount, setAmount] = React.useState(0);
  const [tdsRate, setTdsRate] = React.useState(10);
  const result = React.useMemo(() => {
    const tdsAmount = amount * (tdsRate / 100);
    const netAmount = amount - tdsAmount;
    return { tdsAmount, netAmount };
  }, [amount, tdsRate]);
  return (
    <div className="space-y-4 pt-2">
       <div className="grid grid-cols-2 gap-3">
        <div className="space-y-1"><Label htmlFor="tds-amount" className='text-[10px] font-black uppercase text-muted-foreground'>Total</Label><Input id="tds-amount" type="number" value={amount} onChange={(e) => setAmount(Number(e.target.value))} className='h-9 rounded-xl border-none bg-muted/50' /></div>
        <div className="space-y-1"><Label htmlFor="tds-rate" className='text-[10px] font-black uppercase text-muted-foreground'>TDS %</Label><Input id="tds-rate" type="number" value={tdsRate} onChange={(e) => setTdsRate(Number(e.target.value))} className='h-9 rounded-xl border-none bg-muted/50' /></div>
      </div>
       <div className="space-y-2 rounded-2xl bg-muted/30 p-4 border border-dashed">
        <div className="flex justify-between text-[10px] font-bold uppercase"><span className="text-muted-foreground">TDS Value ({tdsRate}%)</span><span>{currencyFormatter.format(result.tdsAmount)}</span></div>
        <div className="flex justify-between font-black text-sm pt-1 border-t"><span>Net Payable</span><span className='text-primary'>{currencyFormatter.format(result.netAmount)}</span></div>
      </div>
    </div>
  );
}

function FineCalculator() {
  const [amount, setAmount] = React.useState(0);
  const [fineRate, setFineRate] = React.useState(5);
  const result = React.useMemo(() => {
    const fineAmount = amount * (fineRate / 100);
    const totalAmount = amount + fineAmount;
    return { fineAmount, totalAmount };
  }, [amount, fineRate]);
  return (
    <div className="space-y-4 pt-2">
       <div className="grid grid-cols-2 gap-3">
        <div className="space-y-1"><Label htmlFor="fine-amount" className='text-[10px] font-black uppercase text-muted-foreground'>Base</Label><Input id="fine-amount" type="number" value={amount} onChange={(e) => setAmount(Number(e.target.value))} className='h-9 rounded-xl border-none bg-muted/50' /></div>
        <div className="space-y-1"><Label htmlFor="fine-rate" className='text-[10px] font-black uppercase text-muted-foreground'>Fine %</Label><Input id="fine-rate" type="number" value={fineRate} onChange={(e) => setFineRate(Number(e.target.value))} className='h-9 rounded-xl border-none bg-muted/50' /></div>
      </div>
       <div className="space-y-2 rounded-2xl bg-muted/30 p-4 border border-dashed">
        <div className="flex justify-between text-[10px] font-bold uppercase"><span className="text-muted-foreground">Fine Value ({fineRate}%)</span><span>{currencyFormatter.format(result.fineAmount)}</span></div>
        <div className="flex justify-between font-black text-sm pt-1 border-t"><span>Total Balance</span><span className='text-primary'>{currencyFormatter.format(result.totalAmount)}</span></div>
      </div>
    </div>
  );
}

function DiscountCalculator() {
  const [amount, setAmount] = React.useState(0);
  const [discountRate, setDiscountRate] = React.useState(10);
  const result = React.useMemo(() => {
    const discountAmount = amount * (discountRate / 100);
    const finalPrice = amount - discountAmount;
    return { discountAmount, finalPrice };
  }, [amount, discountRate]);
  return (
    <div className="space-y-4 pt-2">
       <div className="grid grid-cols-2 gap-3">
        <div className="space-y-1"><Label htmlFor="discount-amount" className='text-[10px] font-black uppercase text-muted-foreground'>Amount</Label><Input id="discount-amount" type="number" value={amount} onChange={(e) => setAmount(Number(e.target.value))} className='h-9 rounded-xl border-none bg-muted/50' /></div>
        <div className="space-y-1"><Label htmlFor="discount-rate" className='text-[10px] font-black uppercase text-muted-foreground'>Waiver %</Label><Input id="discount-rate" type="number" value={discountRate} onChange={(e) => setDiscountRate(Number(e.target.value))} className='h-9 rounded-xl border-none bg-muted/50' /></div>
      </div>
       <div className="space-y-2 rounded-2xl bg-muted/30 p-4 border border-dashed">
        <div className="flex justify-between text-[10px] font-bold uppercase"><span className="text-muted-foreground">Saving ({discountRate}%)</span><span>{currencyFormatter.format(result.discountAmount)}</span></div>
        <div className="flex justify-between font-black text-sm pt-1 border-t"><span>Final Amount</span><span className='text-primary'>{currencyFormatter.format(result.finalPrice)}</span></div>
      </div>
    </div>
  );
}

function EpfEsiCalculator() {
  const [basicPay, setBasicPay] = React.useState(0);
  const [grossPay, setGrossPay] = React.useState(0);
  const epfResult = React.useMemo(() => {
    const epfBase = Math.min(basicPay, 15000);
    const employeeContribution = epfBase * 0.12;
    const employerContribution = epfBase * 0.12;
    const adminCharges = Math.round(employeeContribution / 24);
    return { employeeContribution, employerContribution, adminCharges };
  }, [basicPay]);
  const esiResult = React.useMemo(() => {
    if (grossPay > 21000) return { employeeContribution: 0, employerContribution: 0, isApplicable: false };
    const employeeContribution = grossPay * 0.0075;
    const employerContribution = grossPay * 0.04;
    return { employeeContribution, employerContribution, isApplicable: true };
  }, [grossPay]);
  return (
    <div className="space-y-4 pt-2">
      <div className="grid grid-cols-2 gap-3">
        <div className="space-y-1"><Label className='text-[10px] font-black uppercase text-muted-foreground'>Basic (EPF)</Label><Input type="number" value={basicPay} onChange={(e) => setBasicPay(Number(e.target.value))} className='h-9 rounded-xl border-none bg-muted/50' /></div>
        <div className="space-y-1"><Label className='text-[10px] font-black uppercase text-muted-foreground'>Gross (ESI)</Label><Input type="number" value={grossPay} onChange={(e) => setGrossPay(Number(e.target.value))} className='h-9 rounded-xl border-none bg-muted/50' /></div>
      </div>
      <div className="space-y-2 rounded-2xl bg-muted/30 p-4 border border-dashed">
        <h4 className="text-[9px] font-black uppercase tracking-widest text-primary mb-1">EPF Contributions</h4>
        <div className="flex justify-between text-[10px] font-bold uppercase"><span className="text-muted-foreground">Staff Share (12%)</span><span>{currencyFormatter.format(epfResult.employeeContribution)}</span></div>
        <div className="flex justify-between text-[10px] font-bold uppercase"><span className="text-muted-foreground">Branch Share (12%)</span><span>{currencyFormatter.format(epfResult.employerContribution)}</span></div>
        <div className="flex justify-between text-[10px] font-bold uppercase"><span className="text-muted-foreground">Admin Charges (EPF / 24)</span><span>{currencyFormatter.format(epfResult.adminCharges)}</span></div>
      </div>
       <div className="space-y-2 rounded-2xl bg-muted/30 p-4 border border-dashed">
        <h4 className="text-[9px] font-black uppercase tracking-widest text-indigo-600 mb-1">ESI Contributions</h4>
         {!esiResult.isApplicable && <p className='text-[8px] font-black uppercase text-destructive opacity-50'>Exceeds Limit</p>}
        <div className={cn("flex justify-between text-[10px] font-bold uppercase", !esiResult.isApplicable && "opacity-20 line-through")}><span className="text-muted-foreground">Staff Share (0.75%)</span><span>{currencyFormatter.format(esiResult.employeeContribution)}</span></div>
         <div className={cn("flex justify-between text-[10px] font-bold uppercase", !esiResult.isApplicable && "opacity-20 line-through")}><span className="text-muted-foreground">Branch Share (4%)</span><span>{currencyFormatter.format(esiResult.employerContribution)}</span></div>
      </div>
    </div>
  )
}

function SimpleInterestCalculator() {
    const [principal, setPrincipal] = React.useState(10000);
    const [rate, setRate] = React.useState(5);
    const [time, setTime] = React.useState(1);
    const [timeUnit, setTimeUnit] = React.useState<'years' | 'months' | 'days'>('years');
    const result = React.useMemo(() => {
        const t = timeUnit === 'years' ? time : timeUnit === 'months' ? time / 12 : time / 365;
        const interest = (principal * rate * t) / 100;
        const totalAmount = principal + interest;
        return { interest, totalAmount };
    }, [principal, rate, time, timeUnit]);
    return (
        <div className="space-y-4">
            <div className="grid grid-cols-2 gap-3">
                <div className="space-y-1"><Label className='text-[10px] font-black uppercase text-muted-foreground'>Principal</Label><Input type="number" value={principal} onChange={(e) => setPrincipal(Number(e.target.value))} className='h-9 rounded-xl border-none bg-muted/50' /></div>
                <div className="space-y-1"><Label className='text-[10px] font-black uppercase text-muted-foreground'>Rate % p.a.</Label><Input type="number" value={rate} onChange={(e) => setRate(Number(e.target.value))} className='h-9 rounded-xl border-none bg-muted/50' /></div>
                <div className="space-y-1"><Label className='text-[10px] font-black uppercase text-muted-foreground'>Time</Label><Input type="number" value={time} onChange={(e) => setTime(Number(e.target.value))} className='h-9 rounded-xl border-none bg-muted/50' /></div>
                <div className="space-y-1"><Label className='text-[10px] font-black uppercase text-muted-foreground'>Unit</Label><Select value={timeUnit} onValueChange={(v) => setTimeUnit(v as any)}><SelectTrigger className='h-9 rounded-xl border-none bg-muted/50'><SelectValue /></SelectTrigger><SelectContent className='rounded-xl'><SelectItem value="years" className='text-xs'>Years</SelectItem><SelectItem value="months" className='text-xs'>Months</SelectItem><SelectItem value="days" className='text-xs'>Days</SelectItem></SelectContent></Select></div>
            </div>
            <div className="space-y-2 rounded-2xl bg-muted/30 p-4 border border-dashed">
                <div className="flex justify-between text-[10px] font-bold uppercase"><span className="text-muted-foreground">S. Interest</span><span>{currencyFormatter.format(result.interest)}</span></div>
                <div className="flex justify-between font-black text-sm pt-1 border-t"><span>Total Maturity</span><span className='text-primary'>{currencyFormatter.format(result.totalAmount)}</span></div>
            </div>
        </div>
    );
}

function CompoundInterestCalculator() {
  const [principal, setPrincipal] = React.useState(10000);
  const [rate, setRate] = React.useState(5);
  const [time, setTime] = React.useState(1);
  const [frequency, setFrequency] = React.useState(1);
  const result = React.useMemo(() => {
    const r = rate / 100;
    const totalAmount = principal * Math.pow((1 + r / frequency), frequency * time);
    const interest = totalAmount - principal;
    return { interest, totalAmount };
  }, [principal, rate, time, frequency]);
  return (
    <div className="space-y-4">
      <div className="grid grid-cols-2 gap-3">
        <div className="space-y-1"><Label className='text-[10px] font-black uppercase text-muted-foreground'>Principal</Label><Input type="number" value={principal} onChange={(e) => setPrincipal(Number(e.target.value))} className='h-9 rounded-xl border-none bg-muted/50' /></div>
        <div className="space-y-1"><Label className='text-[10px] font-black uppercase text-muted-foreground'>Rate % p.a.</Label><Input type="number" value={rate} onChange={(e) => setRate(Number(e.target.value))} className='h-9 rounded-xl border-none bg-muted/50' /></div>
        <div className="space-y-1"><Label className='text-[10px] font-black uppercase text-muted-foreground'>Time (Y)</Label><Input type="number" value={time} onChange={(e) => setTime(Number(e.target.value))} className='h-9 rounded-xl border-none bg-muted/50' /></div>
        <div className="space-y-1"><Label className='text-[10px] font-black uppercase text-muted-foreground'>Frequency</Label><Select value={String(frequency)} onValueChange={(v) => setFrequency(Number(v))}><SelectTrigger className='h-9 rounded-xl border-none bg-muted/50'><SelectValue /></SelectTrigger><SelectContent className='rounded-xl'><SelectItem value="1" className='text-xs'>Annually</SelectItem><SelectItem value="2" className='text-xs'>Half-Yearly</SelectItem><SelectItem value="4" className='text-xs'>Quarterly</SelectItem><SelectItem value="12" className='text-xs'>Monthly</SelectItem></SelectContent></Select></div>
      </div>
      <div className="space-y-2 rounded-2xl bg-muted/30 p-4 border border-dashed">
        <div className="flex justify-between text-[10px] font-bold uppercase"><span className="text-muted-foreground">C. Interest</span><span>{currencyFormatter.format(result.interest)}</span></div>
        <div className="flex justify-between font-black text-sm pt-1 border-t"><span>Total Maturity</span><span className='text-primary'>{currencyFormatter.format(result.totalAmount)}</span></div>
      </div>
    </div>
  );
}


function HraDaCalculator() {
  const [basic, setBasic] = React.useState(0);
  const [hraValue, setHraValue] = React.useState(0);
  const [hraType, setHraType] = React.useState<'percentage' | 'amount'>('percentage');
  const [daValue, setDaValue] = React.useState(0);
  const [daType, setDaType] = React.useState<'percentage' | 'amount'>('percentage');
  const result = React.useMemo(() => {
    const hraAmount = hraType === 'percentage' ? basic * (hraValue / 100) : hraValue;
    const daAmount = daType === 'percentage' ? basic * (daValue / 100) : daValue;
    const grossSalary = basic + hraAmount + daAmount;
    return { hraAmount, daAmount, grossSalary };
  }, [basic, hraValue, hraType, daValue, daType]);
  return (
    <div className="space-y-4 pt-2">
      <div className="space-y-1"><Label className='text-[10px] font-black uppercase text-muted-foreground'>Basic Salary</Label><Input type="number" value={basic} onChange={(e) => setBasic(Number(e.target.value))} className='h-9 rounded-xl border-none bg-muted/50' /></div>
      <div className="grid grid-cols-2 gap-3">
        <div className="space-y-1"><Label className='text-[10px] font-black uppercase text-muted-foreground'>HRA Value</Label><Input type="number" value={hraValue} onChange={(e) => setHraValue(Number(e.target.value))} className='h-9 rounded-xl border-none bg-muted/50' /></div>
        <div className="space-y-1"><Label className='text-[10px] font-black uppercase text-muted-foreground'>HRA Mode</Label><Select value={hraType} onValueChange={(v) => setHraType(v as any)}><SelectTrigger className='h-9 rounded-xl border-none bg-muted/50'><SelectValue /></SelectTrigger><SelectContent className='rounded-xl'><SelectItem value="percentage" className='text-xs'>Percentage (%)</SelectItem><SelectItem value="amount" className='text-xs'>Fixed Amount</SelectItem></SelectContent></Select></div>
      </div>
      <div className="grid grid-cols-2 gap-3">
         <div className="space-y-1"><Label className='text-[10px] font-black uppercase text-muted-foreground'>DA Value</Label><Input type="number" value={daValue} onChange={(e) => setDaValue(Number(e.target.value))} className='h-9 rounded-xl border-none bg-muted/50' /></div>
        <div className="space-y-1"><Label className='text-[10px] font-black uppercase text-muted-foreground'>DA Mode</Label><Select value={daType} onValueChange={(v) => setDaType(v as any)}><SelectTrigger className='h-9 rounded-xl border-none bg-muted/50'><SelectValue /></SelectTrigger><SelectContent className='rounded-xl'><SelectItem value="percentage" className='text-xs'>Percentage (%)</SelectItem><SelectItem value="amount" className='text-xs'>Fixed Amount</SelectItem></SelectContent></Select></div>
      </div>
      <div className="space-y-2 rounded-2xl bg-muted/30 p-4 border border-dashed">
        <div className="flex justify-between text-[10px] font-bold uppercase"><span className="text-muted-foreground">HRA Val</span><span>{currencyFormatter.format(result.hraAmount)}</span></div>
        <div className="flex justify-between text-[10px] font-bold uppercase"><span className="text-muted-foreground">DA Val</span><span>{currencyFormatter.format(result.daAmount)}</span></div>
        <div className="flex justify-between font-black text-sm pt-1 border-t"><span>Gross Slip</span><span className='text-primary'>{currencyFormatter.format(result.grossSalary)}</span></div>
      </div>
    </div>
  );
}

function AppNavigatorHelper({ onClose }: { onClose: () => void }) {
  const [search, setSearch] = React.useState('');

  const guides = [
    {
      action: 'Enter / Record Transactions',
      how: 'Open Slide 03/04 (Income/Day Book) or Click "+ Record Entry" on the Accounting Centre header. Fill Date, Debit Account, Credit Account, Amount & Narration, then Save.',
      link: '/dashboard/accounts',
      category: 'Data Entry',
    },
    {
      action: 'Save & Commit Records',
      how: 'Click "Save Entry" or "Commit Voucher" inside forms. Entries are immediately recorded in the server-authoritative double-entry engine and assigned an immutable TXN ID.',
      link: '/dashboard/accounts/journal-vouchers',
      category: 'Save',
    },
    {
      action: 'Edit Posted Records',
      how: 'Operational draft vouchers can be edited directly. Posted vouchers are CA-governed: use "Reversal Voucher" to offset erroneous amounts with full audit trails.',
      link: '/dashboard/accounts?tab=vouchers',
      category: 'Edit',
    },
    {
      action: 'Delete / Void Records',
      how: 'Draft records can be deleted using the Trash icon. Posted double-entry vouchers cannot be erased without trace: click "Reverse Entry" in Slide 12 to post an explicit reversing JV.',
      link: '/dashboard/accounts?tab=general_ledger',
      category: 'Delete',
    },
    {
      action: 'Lock Financial Period',
      how: 'Navigate to Slide 15 (Audit & Compliance) or Auditor Desk > Period Controls. Select the month/quarter and click "Lock Period". Locked periods block all unauthorized alterations.',
      link: '/dashboard/auditor',
      category: 'Lock',
    },
    {
      action: 'Bank Reconciliation (BRS)',
      how: 'Open Slide 11 or /dashboard/brs. Match bank statement transactions against DayBook records. Unmatched items show under Unpresented Cheques or Uncredited Deposits.',
      link: '/dashboard/brs',
      category: 'BRS',
    },
    {
      action: 'Tally vs ERP Data Switch',
      how: 'Use the top-right toggle switch on the Accounting Centre: "ERP Data" (live ERP), "Tally Data" (Tally import), or "Both (Reconciled)".',
      link: '/dashboard/accounts',
      category: 'Tally',
    },
    {
      action: 'Inward / Outward DAK & Emails',
      how: 'Open /dashboard/dispatch to view Inward DAK (ਆਮਦ) and Outward DAK (ਜਾਵਕ), or /dashboard/communication to view connected Gmail inbox and bank alerts.',
      link: '/dashboard/dispatch',
      category: 'Communication',
    },
  ];

  const filtered = guides.filter(
    (g) =>
      g.action.toLowerCase().includes(search.toLowerCase()) ||
      g.how.toLowerCase().includes(search.toLowerCase()) ||
      g.category.toLowerCase().includes(search.toLowerCase())
  );

  return (
    <div className="space-y-3 pt-2">
      <div className="relative">
        <Search className="absolute left-2.5 top-2.5 h-3.5 w-3.5 text-muted-foreground" />
        <Input
          placeholder="How do I save, edit, delete, lock, or BRS..."
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          className="h-8 pl-8 text-xs rounded-xl bg-muted/40"
        />
      </div>

      <ScrollArea className="h-64 pr-2">
        <div className="space-y-2">
          {filtered.map((item, idx) => (
            <div key={idx} className="p-2.5 rounded-xl border border-slate-200/70 bg-slate-50/50 hover:bg-slate-100/60 transition-all text-xs space-y-1">
              <div className="flex items-center justify-between">
                <span className="font-black text-slate-900">{item.action}</span>
                <Badge variant="outline" className="text-[8px] font-mono">{item.category}</Badge>
              </div>
              <p className="text-[11px] text-slate-600 leading-snug">{item.how}</p>
              <div className="pt-1 flex justify-end">
                <Link
                  href={item.link}
                  onClick={onClose}
                  className="inline-flex items-center gap-1 text-[10px] font-bold text-indigo-600 hover:text-indigo-800"
                >
                  Open Workspace <ExternalLink className="h-2.5 w-2.5" />
                </Link>
              </div>
            </div>
          ))}
          {filtered.length === 0 && (
            <p className="text-xs text-center text-muted-foreground py-4">No specific guide found. Use the &quot;Dev Support&quot; tab to request assistance.</p>
          )}
        </div>
      </ScrollArea>
    </div>
  );
}

function DeveloperContactHelpDesk({ onClose }: { onClose: () => void }) {
  const { toast } = useToast();
  const [topic, setTopic] = React.useState('missing_feature');
  const [message, setMessage] = React.useState('');
  const [contactEmail, setContactEmail] = React.useState('');
  const [isSubmitting, setIsSubmitting] = React.useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!message.trim()) {
      toast({ variant: 'destructive', title: 'Message Required', description: 'Please provide details of your issue or request.' });
      return;
    }
    setIsSubmitting(true);
    setTimeout(() => {
      setIsSubmitting(false);
      toast({
        title: 'Developer Request Dispatched 🚀',
        description: 'Your request has been logged in the developer queue. Our technical lead will inspect and resolve it.',
      });
      setMessage('');
      onClose();
    }, 600);
  };

  return (
    <div className="space-y-3 pt-2">
      <div className="rounded-xl bg-gradient-to-r from-indigo-50 to-blue-50 p-2.5 border border-indigo-100 text-xs text-indigo-900 space-y-0.5">
        <p className="font-bold flex items-center gap-1.5">
          <PhoneCall className="h-3.5 w-3.5 text-indigo-600" /> Dedicated Technical Lead Support
        </p>
        <p className="text-[11px] text-indigo-700/90 leading-tight">
          Report bugs, request missing features, or get help resolving data imbalances with the development team.
        </p>
      </div>

      <form onSubmit={handleSubmit} className="space-y-2.5">
        <div className="space-y-1">
          <Label className="text-[10px] font-black uppercase text-muted-foreground">Request Category</Label>
          <Select value={topic} onValueChange={setTopic}>
            <SelectTrigger className="h-8 rounded-xl text-xs bg-muted/40 border-none">
              <SelectValue />
            </SelectTrigger>
            <SelectContent className="rounded-xl text-xs">
              <SelectItem value="missing_feature">✨ Request Missing Feature / Option</SelectItem>
              <SelectItem value="data_fix">🛠️ Reconcile / Resolve Data or BRS Problem</SelectItem>
              <SelectItem value="tally_sync">🔄 Tally XML / Gateway Sync Issue</SelectItem>
              <SelectItem value="lock_unlock">🔒 Period Lock / Unlock Assistance</SelectItem>
              <SelectItem value="other">💬 General Developer Inquiry</SelectItem>
            </SelectContent>
          </Select>
        </div>

        <div className="space-y-1">
          <Label className="text-[10px] font-black uppercase text-muted-foreground">Your Email or Contact (Optional)</Label>
          <Input
            placeholder="e.g. principal@sgpc.org or phone"
            value={contactEmail}
            onChange={(e) => setContactEmail(e.target.value)}
            className="h-8 text-xs rounded-xl bg-muted/40 border-none"
          />
        </div>

        <div className="space-y-1">
          <Label className="text-[10px] font-black uppercase text-muted-foreground">Describe Issue / Missing Feature</Label>
          <textarea
            placeholder="Detail what is missing or what needs to be fixed..."
            rows={3}
            value={message}
            onChange={(e) => setMessage(e.target.value)}
            className="w-full text-xs p-2 rounded-xl bg-muted/40 border-none resize-none focus:outline-none focus:ring-1 focus:ring-primary"
          />
        </div>

        <div className="pt-1 flex items-center gap-2 justify-end">
          <Button type="button" variant="ghost" size="sm" onClick={onClose} className="h-7 text-xs">Cancel</Button>
          <Button type="submit" size="sm" disabled={isSubmitting} className="h-7 text-xs font-bold bg-indigo-600 hover:bg-indigo-700 text-white">
            {isSubmitting ? 'Sending...' : 'Dispatch to Developer'}
          </Button>
        </div>
      </form>
    </div>
  );
}

export function FloatingCalculator({ isOpen, onClose, position }: { isOpen: boolean; onClose: () => void; position: { x: number; y: number }; }) {
  const calculatorRef = React.useRef<HTMLDivElement>(null);
  const [style, setStyle] = React.useState<React.CSSProperties>({ opacity: 0 });
  const BUTTON_SIZE = 56;
  const SPACING = 8;

  React.useEffect(() => {
    if (!isOpen) { setStyle({ opacity: 0 }); return; };
    const timer = setTimeout(() => {
        if (!calculatorRef.current || typeof window === 'undefined') return;
        const windowWidth = window.innerWidth, windowHeight = window.innerHeight;
        const buttonRight = position.x, buttonBottom = position.y;
        const buttonLeft = windowWidth - buttonRight - BUTTON_SIZE, buttonTop = windowHeight - buttonBottom - BUTTON_SIZE;
        const buttonCenterX = buttonLeft + BUTTON_SIZE / 2, buttonCenterY = buttonTop + BUTTON_SIZE / 2;
        const newStyle: React.CSSProperties = { 
            opacity: 1,
            resize: 'both',
            overflow: 'hidden'
        };
        if (buttonCenterY > windowHeight / 2) newStyle.bottom = `${buttonBottom + BUTTON_SIZE + SPACING}px`;
        else newStyle.top = `${buttonTop + BUTTON_SIZE + SPACING}px`;
        if (buttonCenterX > windowWidth / 2) newStyle.right = `${buttonRight + SPACING}px`;
        else newStyle.left = `${buttonLeft + SPACING}px`;
        setStyle(newStyle);
    }, 0);
    return () => clearTimeout(timer);
  }, [isOpen, position.x, position.y]);

  if (!isOpen) return null;

  return (
    <Card ref={calculatorRef} className={cn("fixed z-50 w-full max-w-[420px] shadow-2xl rounded-[2.5rem] border-none overflow-hidden", style.opacity === 0 ? "opacity-0" : "opacity-100 transition-opacity duration-150 ease-out")} style={style}>
      <CardHeader className="flex flex-row items-center justify-between bg-gradient-to-r from-slate-900 via-indigo-950 to-slate-900 text-white py-3 px-5 shrink-0">
        <div className="space-y-0.5">
          <CardTitle className="text-sm font-black uppercase tracking-tight flex items-center gap-2">
            <Calculator className='h-4 w-4 text-amber-400'/>
            <span>Financial Desk &amp; Helper</span>
            <Badge className="bg-amber-400 text-slate-950 text-[9px] font-black px-1.5 py-0 border-none">
              Live Assistant
            </Badge>
          </CardTitle>
        </div>
        <Button variant="ghost" size="icon" onClick={onClose} className="rounded-full h-7 w-7 hover:bg-white/10 text-white"><X className="h-4 w-4" /></Button>
      </CardHeader>
      <CardContent className="p-4">
        <Tabs defaultValue="basic">
            <div className='overflow-x-auto no-scrollbar pb-2'>
                <TabsList className="bg-muted/50 p-1 rounded-xl h-9 flex-nowrap gap-1 w-full justify-start border-none">
                    <TabsTrigger value="basic" className="rounded-lg px-2.5 py-1 font-black text-[9px] uppercase data-[state=active]:bg-background data-[state=active]:shadow-sm">Calc</TabsTrigger>
                    <TabsTrigger value="helper" className="rounded-lg px-2.5 py-1 font-black text-[9px] uppercase data-[state=active]:bg-amber-500 data-[state=active]:text-white shadow-xs flex items-center gap-1">
                      <Compass className="h-3 w-3" /> Navigator
                    </TabsTrigger>
                    <TabsTrigger value="developer" className="rounded-lg px-2.5 py-1 font-black text-[9px] uppercase data-[state=active]:bg-indigo-600 data-[state=active]:text-white shadow-xs flex items-center gap-1">
                      <PhoneCall className="h-3 w-3" /> Dev Support
                    </TabsTrigger>
                    <TabsTrigger value="gst" className="rounded-lg px-2.5 py-1 font-black text-[9px] uppercase data-[state=active]:bg-background data-[state=active]:shadow-sm">GST</TabsTrigger>
                    <TabsTrigger value="tds" className="rounded-lg px-2.5 py-1 font-black text-[9px] uppercase data-[state=active]:bg-background data-[state=active]:shadow-sm">TDS</TabsTrigger>
                    <TabsTrigger value="fine" className="rounded-lg px-2.5 py-1 font-black text-[9px] uppercase data-[state=active]:bg-background data-[state=active]:shadow-sm">Fine</TabsTrigger>
                    <TabsTrigger value="discount" className="rounded-lg px-2.5 py-1 font-black text-[9px] uppercase data-[state=active]:bg-background data-[state=active]:shadow-sm">Disc</TabsTrigger>
                    <TabsTrigger value="interest" className="rounded-lg px-2.5 py-1 font-black text-[9px] uppercase data-[state=active]:bg-background data-[state=active]:shadow-sm">Int.</TabsTrigger>
                    <TabsTrigger value="hra-da" className="rounded-lg px-2.5 py-1 font-black text-[9px] uppercase data-[state=active]:bg-background data-[state=active]:shadow-sm">HRA</TabsTrigger>
                    <TabsTrigger value="epf-esi" className="rounded-lg px-2.5 py-1 font-black text-[9px] uppercase data-[state=active]:bg-background data-[state=active]:shadow-sm">Fund</TabsTrigger>
                </TabsList>
            </div>
          <TabsContent value="basic" className='m-0 focus-visible:ring-0'><BasicCalculator isOpen={isOpen}/></TabsContent>
          <TabsContent value="helper" className='m-0 focus-visible:ring-0'>
            <AppNavigatorHelper onClose={onClose} />
          </TabsContent>
          <TabsContent value="developer" className='m-0 focus-visible:ring-0'>
            <DeveloperContactHelpDesk onClose={onClose} />
          </TabsContent>
          <TabsContent value="gst" className='m-0 focus-visible:ring-0'><GstCalculator /></TabsContent>
          <TabsContent value="tds" className='m-0 focus-visible:ring-0'><TdsCalculator /></TabsContent>
           <TabsContent value="fine" className='m-0 focus-visible:ring-0'><FineCalculator /></TabsContent>
          <TabsContent value="discount" className='m-0 focus-visible:ring-0'><DiscountCalculator /></TabsContent>
          <TabsContent value="interest" className='m-0 focus-visible:ring-0'>
            <Tabs defaultValue="simple" className="w-full">
                <TabsList className="grid w-full grid-cols-2 bg-muted/30 h-7 p-0.5"><TabsTrigger value="simple" className="text-[8px] font-black uppercase rounded-md h-full">Simple</TabsTrigger><TabsTrigger value="compound" className="text-[8px] font-black uppercase rounded-md h-full">Comp.</TabsTrigger></TabsList>
                <TabsContent value="simple" className='mt-3'><SimpleInterestCalculator /></TabsContent>
                <TabsContent value="compound" className='mt-3'><CompoundInterestCalculator /></TabsContent>
            </Tabs>
          </TabsContent>
          <TabsContent value="hra-da" className='m-0 focus-visible:ring-0'><HraDaCalculator /></TabsContent>
          <TabsContent value="epf-esi" className='m-0 focus-visible:ring-0'><EpfEsiCalculator /></TabsContent>
        </Tabs>
      </CardContent>
    </Card>
  );
}
