'use client';

import * as React from 'react';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Sparkles, Loader2, ChevronLeft, TrendingUp, Coins, Landmark } from 'lucide-react';
import { useData } from '@/context/data-context';
import { useRouter } from 'next/navigation';

export default function VarianceForecastReportPage() {
    const router = useRouter();
    const { salaries, parties, expenses } = useData();
    const [loading, setLoading] = React.useState(false);
    const [analysis, setAnalysis] = React.useState('');

    const budgets = React.useMemo(() => {
        return (parties || []).filter(p => p.type === 'Budget Head');
    }, [parties]);

    const totalBudget = React.useMemo(() => {
        return (budgets || []).reduce((sum: number, b: any) => sum + Number(b.preapprovedAmount || 0), 0);
    }, [budgets]);

    const totalExpenses = React.useMemo(() => {
        return (expenses || []).reduce((sum: number, e: any) => sum + Number(e.amount || 0), 0);
    }, [expenses]);

    const totalSalaries = React.useMemo(() => {
        return (salaries || []).reduce((sum: number, s: any) => sum + Number(s.netSalary || 0), 0);
    }, [salaries]);

    const handleRunAIAnalysis = async () => {
        setLoading(true);
        setAnalysis('');
        try {
            const dataSummary = {
                budgetsCount: budgets?.length || 0,
                totalBudgetAllotment: totalBudget,
                expensesCount: expenses?.length || 0,
                totalExpensesIncurred: totalExpenses,
                salariesCount: salaries?.length || 0,
                totalPayrollDisbursed: totalSalaries
            };

            const res = await fetch('/api/ai', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                    prompt: `I need an AI Financial Health and Variance Forecast report based on this summary data:\n${JSON.stringify(dataSummary, null, 2)}\n\nPlease perform variance analysis comparing total budgets vs total expenses, payroll cost forecast for next 3 months, and identify potential budget shortfalls or optimization opportunities.`
                })
            });

            if (!res.ok) throw new Error("Failed to query AI");

            const reader = res.body?.getReader();
            const decoder = new TextDecoder();

            if (reader) {
                while (true) {
                    const { done, value } = await reader.read();
                    if (done) break;
                    const chunk = decoder.decode(value, { stream: true });
                    setAnalysis(prev => prev + chunk);
                }
            }
        } catch (err) {
            setAnalysis('Failed to complete AI Auditing scan. Please check your network connection.');
        } finally {
            setLoading(false);
        }
    };

    return (
        <div className="space-y-10 animate-in fade-in duration-500 text-slate-900">
            <div className="flex items-center gap-4">
                <Button variant="ghost" size="icon" onClick={() => router.back()} className="rounded-full h-10 w-10 border shadow-sm text-slate-900"><ChevronLeft className="h-6 w-6" /></Button>
                <div>
                    <h1 className="text-3xl font-black tracking-tighter uppercase text-slate-900">AI Variance & Forecast Audit</h1>
                    <p className="text-xs text-muted-foreground mt-0.5">Automated visual cost analytics and predictive variance model.</p>
                </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
                <Card className="rounded-3xl border-none shadow-md bg-white p-6">
                    <CardHeader className="p-0 pb-4 flex flex-row items-center justify-between">
                        <span className="text-[10px] font-black uppercase text-muted-foreground">Total Budget pool</span>
                        <Coins className="h-5 w-5 text-primary" />
                    </CardHeader>
                    <CardContent className="p-0">
                        <h2 className="text-3xl font-black tracking-tight text-slate-900">₹{(totalBudget || 0).toLocaleString('en-IN')}</h2>
                        <p className="text-xs text-muted-foreground mt-1">Across all registered grant headers</p>
                    </CardContent>
                </Card>

                <Card className="rounded-3xl border-none shadow-md bg-white p-6">
                    <CardHeader className="p-0 pb-4 flex flex-row items-center justify-between">
                        <span className="text-[10px] font-black uppercase text-muted-foreground">Total Expenditure</span>
                        <TrendingUp className="h-5 w-5 text-red-500" />
                    </CardHeader>
                    <CardContent className="p-0">
                        <h2 className="text-3xl font-black tracking-tight text-slate-900">₹{(totalExpenses || 0).toLocaleString('en-IN')}</h2>
                        <p className="text-xs text-muted-foreground mt-1">Total items, bills and PO claims</p>
                    </CardContent>
                </Card>

                <Card className="rounded-3xl border-none shadow-md bg-white p-6">
                    <CardHeader className="p-0 pb-4 flex flex-row items-center justify-between">
                        <span className="text-[10px] font-black uppercase text-muted-foreground">Monthly Payroll base</span>
                        <Landmark className="h-5 w-5 text-green-500" />
                    </CardHeader>
                    <CardContent className="p-0">
                        <h2 className="text-3xl font-black tracking-tight text-slate-900">₹{(totalSalaries || 0).toLocaleString('en-IN')}</h2>
                        <p className="text-xs text-muted-foreground mt-1">Net approved employee payouts</p>
                    </CardContent>
                </Card>
            </div>

            <Card className="rounded-[3rem] border-none shadow-xl bg-white overflow-hidden">
                <CardHeader className="bg-primary/5 p-8 flex flex-col sm:flex-row justify-between items-start sm:items-center border-b gap-4">
                    <div>
                        <CardTitle className="text-xl font-black uppercase tracking-tight flex items-center gap-2 text-slate-900">
                            <Sparkles className="h-5 w-5 text-primary animate-pulse" />
                            AI Audit Core
                        </CardTitle>
                        <CardDescription className="text-xs font-medium">Generate a comprehensive variance analysis and future cost prediction scan.</CardDescription>
                    </div>
                    <Button 
                        onClick={handleRunAIAnalysis} 
                        disabled={loading} 
                        className="rounded-2xl h-12 font-black uppercase text-xs tracking-wider px-6 shadow-md bg-primary text-white hover:bg-primary/95 flex items-center gap-2"
                    >
                        {loading ? <Loader2 className="h-4 w-4 animate-spin" /> : <Sparkles className="h-4 w-4" />}
                        Run Auditing Scan
                    </Button>
                </CardHeader>
                <CardContent className="p-8 min-h-[300px]">
                    {analysis ? (
                        <div className="text-sm font-medium leading-relaxed whitespace-pre-wrap text-slate-800 space-y-4">
                            {analysis.split('\n').map((line, i) => {
                                if (line.startsWith('### ')) {
                                    return <h4 key={i} className="text-base font-black uppercase text-slate-900 mt-6 mb-2">{line.replace('### ', '')}</h4>;
                                }
                                if (line.startsWith('## ')) {
                                    return <h3 key={i} className="text-lg font-black uppercase text-slate-900 mt-8 mb-3">{line.replace('## ', '')}</h3>;
                                }
                                if (line.startsWith('# ')) {
                                    return <h2 key={i} className="text-xl font-black uppercase text-slate-900 mt-10 mb-4">{line.replace('# ', '')}</h2>;
                                }
                                if (line.startsWith('- ') || line.startsWith('* ')) {
                                    return <li key={i} className="ml-4 list-disc text-slate-700">{line.substring(2)}</li>;
                                }
                                return <p key={i} className="text-slate-700">{line}</p>;
                            })}
                        </div>
                    ) : (
                        <div className="flex flex-col items-center justify-center h-64 text-muted-foreground italic">
                            <Sparkles className="h-12 w-12 text-muted-foreground/30 mb-4 animate-bounce" />
                            Click 'Run Auditing Scan' to stream your real-time forecast.
                        </div>
                    )}
                </CardContent>
            </Card>
        </div>
    );
}
