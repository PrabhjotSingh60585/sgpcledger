'use client';

import * as React from 'react';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Sparkles, Send, Bot, FileText, Download, RotateCcw, Search } from 'lucide-react';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { useData } from '@/context/data-context';
import * as XLSX from 'xlsx';

export function AIReportGenerator() {
    const { students, studentReceipts, feeStructures, classFees } = useData();
    const [prompt, setPrompt] = React.useState('');
    const [isGenerating, setIsGenerating] = React.useState(false);
    const [generatedReport, setGeneratedReport] = React.useState<any>(null);

    const getStudentDues = React.useCallback((studentId: string) => {
        const s = (students || []).find(x => x.id === studentId);
        if (!s) return { demand: 0, paid: 0, dues: 0 };
        const structure = (feeStructures || []).find(
            (fs: any) => fs.classId === s.classId && (!s.section || fs.section === s.section)
        );
        const demand = structure?.heads?.reduce(
            (sum: number, h: any) => sum + Object.values(h.monthlyAmounts || {}).reduce((a: number, v: any) => a + (Number(v) || 0), 0),
            0
        ) || 0;
        const paid = (studentReceipts || []).filter(r => r.studentId === studentId).reduce((sum, r) => sum + (Number(r.amount) || 0), 0);
        return { demand, paid, dues: Math.max(0, demand - paid) };
    }, [students, studentReceipts, feeStructures]);

    const getClassName = React.useCallback((classId?: string) =>
        (classFees || []).find((c: any) => c.id === classId)?.name || 'N/A',
    [classFees]);

    const handleExportExcel = React.useCallback(() => {
        if (!generatedReport?.data?.length) return;
        const ws = XLSX.utils.json_to_sheet(generatedReport.data);
        const wb = XLSX.utils.book_new();
        XLSX.utils.book_append_sheet(wb, ws, 'AI Report');
        XLSX.writeFile(wb, `${(generatedReport.title || 'AI_Report').replace(/[^a-zA-Z0-9]+/g, '_')}.xlsx`);
    }, [generatedReport]);

    const handleGenerate = (e: React.FormEvent) => {
        e.preventDefault();
        if (!prompt.trim()) return;

        setIsGenerating(true);
        setGeneratedReport(null);

        // Simulate AI processing delay
        setTimeout(() => {
            setIsGenerating(false);

            const lowerPrompt = prompt.toLowerCase();
            let data: any[] = [];
            let columns: string[] = [];
            let title = 'AI Custom Report';
            let description = 'Generated based on your query.';

            // Basic NLP simulation based on keywords
            if (lowerPrompt.includes('defaulter') || lowerPrompt.includes('due') || lowerPrompt.includes('arrear')) {
                title = 'Outstanding Dues Report (AI Generated)';
                description = 'Students with pending balances identified from natural language query.';
                columns = ['Student Name', 'Admission No', 'Class', 'Total Demand', 'Paid', 'Total Dues'];

                data = (students || []).map(s => {
                    const { demand, paid, dues } = getStudentDues(s.id);
                    return {
                        'Student Name': s.name,
                        'Admission No': s.admissionNo,
                        'Class': getClassName(s.classId),
                        'Total Demand': '₹ ' + demand.toLocaleString('en-IN'),
                        'Paid': '₹ ' + paid.toLocaleString('en-IN'),
                        'Total Dues': '₹ ' + dues.toLocaleString('en-IN'),
                        __dues: dues,
                    };
                })
                .filter(r => r.__dues > 0)
                .sort((a, b) => b.__dues - a.__dues)
                .slice(0, 50)
                .map(({ __dues, ...rest }) => rest);
                if (data.length === 0) {
                    description = 'No outstanding dues found — all assigned fee demands are fully realized.';
                }
            } else if (lowerPrompt.includes('collection') || lowerPrompt.includes('receipt') || lowerPrompt.includes('cash')) {
                title = 'Recent Collections Summary (AI Generated)';
                description = 'Recent transactions matching your query criteria.';
                columns = ['Receipt No', 'Date', 'Student', 'Amount', 'Mode'];
                
                data = (studentReceipts || []).slice(0, 15).map(r => ({
                    'Receipt No': r.receiptNo,
                    'Date': new Date(r.transactionDate).toLocaleDateString(),
                    'Student': students?.find(s => s.id === r.studentId)?.name || 'Unknown',
                    'Amount': '₹ ' + r.amount,
                    'Mode': r.mode
                }));
            } else {
                title = 'General Roster (AI Generated)';
                description = 'Standard dataset retrieved as the query did not match specific financial intents.';
                columns = ['Name', 'Admission No', 'Phone', 'Status'];
                
                data = (students || []).slice(0, 15).map(s => ({
                    'Name': s.name,
                    'Admission No': s.admissionNo,
                    'Phone': s.phoneNumber || 'N/A',
                    'Status': s.studentType || 'Regular'
                }));
            }

            setGeneratedReport({ title, description, columns, data });
        }, 2000);
    };

    return (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-8 animate-in fade-in duration-500">
            {/* AI Chat Interface */}
            <div className="lg:col-span-1 space-y-6">
                <Card className="rounded-[2rem] border-none shadow-2xl bg-gradient-to-br from-slate-900 via-slate-800 to-slate-900 text-white overflow-hidden relative">
                    <div className="absolute top-0 right-0 w-64 h-64 bg-orange-500/10 rounded-full blur-3xl pointer-events-none" />
                    
                    <CardHeader className="relative z-10 pb-6 border-b border-white/10">
                        <div className="flex items-center gap-3">
                            <div className="h-10 w-10 rounded-xl bg-orange-500 flex items-center justify-center text-white shadow-lg shadow-orange-500/20">
                                <Sparkles className="h-5 w-5" />
                            </div>
                            <div>
                                <CardTitle className="text-lg font-black text-white">Gemini Report Engine</CardTitle>
                                <CardDescription className="text-xs font-medium text-slate-300">Ask for any financial data in plain English.</CardDescription>
                            </div>
                        </div>
                    </CardHeader>
                    <CardContent className="p-6 relative z-10 space-y-6">
                        <div className="bg-white/5 border border-white/10 p-4 rounded-2xl space-y-3">
                            <div className="flex gap-3">
                                <Bot className="h-5 w-5 text-orange-400 shrink-0 mt-0.5" />
                                <p className="text-xs text-slate-200 leading-relaxed font-medium">
                                    Hello! I am your AI financial analyst. You can ask me to generate custom reports, such as:
                                    <br/><br/>
                                    <span className="italic text-orange-300">"Show me the top 10 defaulters in Class 10."</span>
                                    <br/>
                                    <span className="italic text-orange-300">"Give me a summary of all UPI collections this week."</span>
                                </p>
                            </div>
                        </div>

                        <form onSubmit={handleGenerate} className="space-y-4">
                            <div className="relative">
                                <Search className="absolute left-3 top-3.5 h-4 w-4 text-slate-400" />
                                <Input 
                                    value={prompt}
                                    onChange={(e) => setPrompt(e.target.value)}
                                    placeholder="Type your request here..." 
                                    className="pl-9 h-12 rounded-xl bg-white/10 border-white/20 text-white placeholder:text-slate-400 focus:border-orange-500 focus:ring-orange-500/50"
                                    disabled={isGenerating}
                                />
                            </div>
                            <Button 
                                type="submit" 
                                className="w-full h-12 rounded-xl bg-orange-500 hover:bg-orange-600 text-white font-black uppercase tracking-wider text-xs shadow-lg shadow-orange-500/25"
                                disabled={isGenerating || !prompt.trim()}
                            >
                                {isGenerating ? (
                                    <span className="flex items-center gap-2">
                                        <Sparkles className="h-4 w-4 animate-pulse" /> Generating...
                                    </span>
                                ) : (
                                    <span className="flex items-center gap-2">
                                        <Send className="h-4 w-4" /> Generate Report
                                    </span>
                                )}
                            </Button>
                        </form>
                    </CardContent>
                </Card>
            </div>

            {/* Generated Report Output */}
            <div className="lg:col-span-2">
                {isGenerating ? (
                    <Card className="rounded-[2rem] border-none shadow-xl bg-white h-full min-h-[400px] flex items-center justify-center">
                        <div className="text-center space-y-4">
                            <div className="h-16 w-16 bg-orange-50 rounded-2xl flex items-center justify-center mx-auto mb-2 animate-bounce">
                                <Sparkles className="h-8 w-8 text-orange-500" />
                            </div>
                            <h3 className="text-xl font-black text-slate-900 tracking-tight">Analyzing Database...</h3>
                            <p className="text-sm font-medium text-slate-500 max-w-xs mx-auto">The AI is parsing your query and aggregating the necessary financial records.</p>
                        </div>
                    </Card>
                ) : generatedReport ? (
                    <Card className="rounded-[2rem] border-none shadow-xl bg-white h-full overflow-hidden flex flex-col">
                        <CardHeader className="bg-slate-50 border-b border-slate-100 py-6 px-8 flex flex-row items-center justify-between">
                            <div>
                                <CardTitle className="text-xl font-black text-slate-900 tracking-tight">{generatedReport.title}</CardTitle>
                                <CardDescription className="text-xs font-bold uppercase tracking-widest text-orange-600 mt-1">
                                    {generatedReport.description}
                                </CardDescription>
                            </div>
                            <div className="flex gap-2">
                                <Button variant="outline" size="sm" className="h-9 rounded-xl font-bold text-xs uppercase gap-2 border-slate-200" onClick={handleExportExcel} disabled={!generatedReport?.data?.length}>
                                    <Download className="h-3.5 w-3.5" /> Export Excel
                                </Button>
                                <Button variant="ghost" size="icon" className="h-9 w-9 rounded-xl" onClick={() => setGeneratedReport(null)}>
                                    <RotateCcw className="h-4 w-4 text-slate-500" />
                                </Button>
                            </div>
                        </CardHeader>
                        <CardContent className="p-0 flex-1 overflow-auto">
                            <Table>
                                <TableHeader className="bg-slate-50 border-none sticky top-0">
                                    <TableRow className="border-none">
                                        {generatedReport.columns.map((col: string) => (
                                            <TableHead key={col} className="text-[10px] font-black uppercase tracking-widest py-4 text-slate-500">{col}</TableHead>
                                        ))}
                                    </TableRow>
                                </TableHeader>
                                <TableBody>
                                    {generatedReport.data.length > 0 ? generatedReport.data.map((row: any, i: number) => (
                                        <TableRow key={i} className="border-b border-slate-50 hover:bg-orange-50/30 transition-colors">
                                            {generatedReport.columns.map((col: string, j: number) => (
                                                <TableCell key={j} className="font-bold text-xs py-4 text-slate-700">
                                                    {row[col]}
                                                </TableCell>
                                            ))}
                                        </TableRow>
                                    )) : (
                                        <TableRow>
                                            <TableCell colSpan={generatedReport.columns.length} className="h-48 text-center text-slate-400 italic">No records found for this query.</TableCell>
                                        </TableRow>
                                    )}
                                </TableBody>
                            </Table>
                        </CardContent>
                    </Card>
                ) : (
                    <Card className="rounded-[2rem] border-2 border-dashed border-slate-200 bg-slate-50 h-full min-h-[400px] flex items-center justify-center">
                        <div className="text-center space-y-4 opacity-50">
                            <FileText className="h-16 w-16 text-slate-400 mx-auto" />
                            <h3 className="text-lg font-black text-slate-600">No Report Generated</h3>
                            <p className="text-xs font-medium text-slate-500">Use the chat interface to ask for a custom report.</p>
                        </div>
                    </Card>
                )}
            </div>
        </div>
    );
}
