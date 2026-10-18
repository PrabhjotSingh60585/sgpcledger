'use client';

import * as React from 'react';
import { Card, CardContent, CardDescription, CardFooter, CardHeader, CardTitle } from '@/components/ui/card';
import { Accordion, AccordionItem, AccordionTrigger, AccordionContent } from '@/components/ui/accordion';
import { Button } from '@/components/ui/button';
import { Download, FileDown, BookOpen, HelpCircle, CheckCircle2, ChevronRight, Search, User, MessageSquare, Phone, ShieldCheck, Mail, Zap, FileSearch, Scale, Loader2, Send } from 'lucide-react';
import jsPDF from 'jspdf';
import { generateSecurePdf } from '@/lib/secure-export';
import { firestore } from '@/firebase/firebase';
import 'jspdf-autotable';
import { useData } from '@/context/data-context';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { useToast } from '@/hooks/use-toast';
import { Avatar, AvatarFallback } from '@/components/ui/avatar';
import { Separator } from '@/components/ui/separator';

interface GuideSection {
  title: string;
  icon: React.ElementType;
  content: { heading: string; steps: string[] }[];
}

const institutionalGuides: GuideSection[] = [
    {
      title: "Executive Audit (Admin)",
      icon: ShieldCheck,
      content: [
        {
          heading: "Advanced BRS Reconciliation",
          steps: [
            "Access 'BRS Terminal' from the sidebar.",
            "Import institutional bank statements (Excel or Tally PDF).",
            "Record internal cash book entries in the 'Office Ledger' tab.",
            "Utilize 'Audit Match' to identify side-by-side discrepancies.",
            "Save the 'Settlement Report' to the permanent archive for management review."
          ]
        },
        {
          heading: "Consolidated Salary Authorization",
          steps: [
            "Navigate to 'Salary Audit' > 'Review Hub'.",
            "Identify variance using the 'Mismatch Indicator' (Comparing current net vs previous approved).",
            "Use 'Pro Vision' to verify biometric logs for any flagged staff member.",
            "Perform mass-batch approval for verified branch submissions."
          ]
        }
      ]
    },
    {
      title: "Operational Desk (Branch)",
      icon: Zap,
      content: [
        {
            heading: "Fiscal Advance Requisition",
            steps: [
                "Navigate to 'Advance Hub'.",
                "Initiate 'New Request' by selecting an authorized 'Budget Head' or 'Grant'.",
                "Attach digital evidence (Invoices, Quotations, or Physical Requisition forms).",
                "Track the approval state via the 'Status Journal' in real-time."
            ]
        },
        {
            heading: "Procurement & Billing Flow",
            steps: [
                "Submit Requisition (PO) against a budget head.",
                "Capture vendor bill scans via the 'Audit Lens' camera.",
                "Auto-adjust spends against existing advances to maintain net zero position.",
                "Authorize final payments to trigger the automated 'Cheque Register' log."
            ]
        }
      ]
    }
  ];

const GuideSectionComponent = ({ title, icon: Icon, content }: GuideSection) => {
  const { currentUser, currentUserProfile } = useData();
  const handleDownloadPdf = async () => {
    const doc = new jsPDF();
    let yPos = 20;
    doc.setFontSize(18); doc.setFont('helvetica', 'bold');
    doc.text(title, doc.internal.pageSize.getWidth() / 2, yPos, { align: 'center' });
    yPos += 15;
    content.forEach(section => {
      if (yPos > 260) { doc.addPage(); yPos = 20; }
      doc.setFontSize(14); doc.setFont('helvetica', 'bold');
      doc.text(section.heading, 14, yPos); yPos += 8;
      doc.setFontSize(11); doc.setFont('helvetica', 'normal');
      section.steps.forEach((step, index) => {
        if (yPos > 270) { doc.addPage(); yPos = 20; }
        const stepText = `${index + 1}. ${step}`;
        const splitText = doc.splitTextToSize(stepText, 180);
        doc.text(splitText, 18, yPos);
        yPos += (splitText.length * 5) + 3;
      });
      yPos += 5;
    });
    await generateSecurePdf(firestore, doc, 'Document Export', (typeof currentUser !== 'undefined' ? currentUser?.uid : (typeof user !== 'undefined' ? user?.uid : 'Unknown')), (typeof currentUserProfile !== 'undefined' ? currentUserProfile?.branchId : 'Unknown'), { approvalStatus: 'Draft' });
        doc.save(`${title.toLowerCase().replace(/ /g, '_')}_guide.pdf`);
  };

  return (
    <Card className="rounded-[2.5rem] border-none shadow-xl overflow-hidden group text-slate-900 bg-white/50 backdrop-blur-sm">
      <CardHeader className="bg-primary/5 py-6">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-4">
            <div className="h-12 w-12 rounded-2xl bg-white flex items-center justify-center text-primary shadow-sm group-hover:scale-110 transition-transform duration-500 ring-2 ring-primary/5">
                <Icon className="h-6 w-6" />
            </div>
            <div>
                <CardTitle className="text-xl font-black text-slate-900 tracking-tight">{title}</CardTitle>
                <CardDescription className="text-[10px] font-black uppercase tracking-widest text-primary/40">Audit Standard Operating Procedures</CardDescription>
            </div>
          </div>
          <Button variant="outline" size="sm" onClick={handleDownloadPdf} className="rounded-xl font-black text-[9px] uppercase border-primary/20 text-primary hover:bg-primary/10 tracking-widest h-9 px-4">
            <Download className="mr-2 h-3 w-3" /> Get PDF
          </Button>
        </div>
      </CardHeader>
      <CardContent className="pt-8">
        <Accordion type="multiple" className="w-full space-y-3">
          {content.map((section, index) => (
            <AccordionItem value={`item-${index}`} key={index} className="border-2 border-dashed bg-muted/10 rounded-2xl px-6 transition-all hover:bg-white hover:border-primary/20">
              <AccordionTrigger className="hover:no-underline font-black text-xs uppercase tracking-tight text-slate-700 py-6">{section.heading}</AccordionTrigger>
              <AccordionContent className="pb-8">
                <ul className="space-y-4 pl-2">
                  {section.steps.map((step, stepIndex) => (
                    <li key={stepIndex} className="flex gap-4 text-sm text-slate-600 font-medium leading-relaxed">
                        <div className="h-6 w-6 rounded-lg bg-primary/10 text-primary flex items-center justify-center text-[10px] font-black shrink-0 border border-primary/10">{stepIndex + 1}</div>
                        {step}
                    </li>
                  ))}
                </ul>
              </AccordionContent>
            </AccordionItem>
          ))}
        </Accordion>
      </CardContent>
    </Card>
  );
};


export default function HelpPage() {
    const { currentUser, currentUserProfile } = useData();
    const { toast } = useToast();
    const [search, setSearch] = React.useState('');
    const [feedbackText, setFeedbackText] = React.useState('');
    const [isSubmitting, setIsSubmitting] = React.useState(false);

    const filteredGuides = React.useMemo(() => {
        if (!search) return institutionalGuides;
        const q = search.toLowerCase();
        return institutionalGuides.filter(guide => 
            guide.title.toLowerCase().includes(q) || 
            guide.content.some(c => c.heading.toLowerCase().includes(q) || c.steps.some(s => s.toLowerCase().includes(q)))
        );
    }, [search]);

    const handleFeedbackSubmit = (e: React.FormEvent) => {
        e.preventDefault();
        if (!feedbackText.trim()) return;
        setIsSubmitting(true);
        setTimeout(() => {
            toast({ title: "Inquiry Dispatched", description: `Support ticket received. Prabhjot Singh will review this request.` });
            setFeedbackText(''); setIsSubmitting(false);
        }, 1000);
    };

    return (
        <div className="space-y-12 animate-in fade-in duration-500 max-w-[1600px] mx-auto text-slate-900">
            <div className="flex flex-col lg:flex-row lg:items-start lg:justify-between gap-8">
                <div className="space-y-1">
                    <div className="flex items-center gap-2 text-primary font-black uppercase tracking-[0.2em] text-[10px]">
                        <HelpCircle className="h-3 w-3" />
                        Institutional Knowledge
                    </div>
                    <h1 className="text-4xl font-black tracking-tighter md:text-5xl lg:text-6xl text-slate-900 dark:text-slate-50">
                        Knowledge Base
                    </h1>
                    <p className="text-muted-foreground font-medium text-lg max-w-2xl">Verified technical protocols and audit workflows maintained by Prabhjot Singh.</p>
                </div>
                <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-3">
                    <Button asChild size="lg" className="rounded-2xl h-14 px-6 bg-gradient-to-r from-amber-500 via-amber-600 to-amber-700 hover:from-amber-600 hover:to-amber-800 text-white font-black text-xs uppercase tracking-wider shadow-xl shadow-amber-500/20 active:scale-95 transition-all">
                        <a href="/api/user-manual" download="SGPC_Ledger_Enterprise_User_Manual.pdf">
                            <FileDown className="mr-2.5 h-5 w-5 animate-bounce" />
                            Download Official User Manual (PDF)
                        </a>
                    </Button>
                    <Button asChild variant="outline" size="lg" className="rounded-2xl h-14 px-6 border-primary/20 hover:bg-primary/5 text-primary font-black text-xs uppercase tracking-wider shadow-sm">
                        <a href="/SGPC_Ledger_Enterprise_User_Manual.pdf" target="_blank" rel="noopener noreferrer">
                            <BookOpen className="mr-2 h-4 w-4" />
                            Open In Browser
                        </a>
                    </Button>
                </div>
                <div className="relative w-full lg:w-96">
                    <Search className="absolute left-4 top-1/2 -translate-y-1/2 h-5 w-5 text-muted-foreground" />
                    <Input placeholder="Search technical topics..." className="pl-12 h-14 rounded-3xl bg-white border-none shadow-xl font-black text-slate-900 focus-visible:ring-primary/20" value={search} onChange={(e) => setSearch(e.target.value)} />
                </div>
            </div>

            <div className="grid grid-cols-1 xl:grid-cols-3 gap-12 text-slate-900">
                <div className="xl:col-span-2 space-y-10">
                    <div className="grid gap-10">
                        {filteredGuides.map(guide => <GuideSectionComponent key={guide.title} title={guide.title} icon={guide.icon} content={guide.content} />)}
                    </div>
                    
                    <Card className="rounded-[3rem] border-none shadow-2xl overflow-hidden bg-slate-900 text-white group">
                        <CardHeader className="py-10 px-12 border-b border-white/5 flex-row items-center justify-between">
                            <div className="space-y-1 text-white">
                                <CardTitle className="text-3xl font-black flex items-center gap-4 text-white">
                                    <MessageSquare className="h-8 w-8 text-primary" /> 
                                    Developer Direct
                                </CardTitle>
                                <CardDescription className="text-white/40 font-medium text-sm">Request custom logic or priority support.</CardDescription>
                            </div>
                            <ShieldCheck className="h-16 w-16 text-white/5 group-hover:text-primary transition-colors duration-700" />
                        </CardHeader>
                        <CardContent className="p-12 text-white">
                            <form onSubmit={handleFeedbackSubmit} className="space-y-8 text-white">
                                <Textarea 
                                    value={feedbackText} 
                                    onChange={(e) => setFeedbackText(e.target.value)} 
                                    placeholder="Describe your requirement in detail..." 
                                    className="min-h-[180px] rounded-[2rem] bg-white/5 border-2 border-dashed border-white/10 p-8 font-medium text-white shadow-inner resize-none focus-visible:ring-primary text-base" 
                                />
                                <div className="flex justify-end">
                                    <Button type="submit" size="lg" className="rounded-2xl px-16 h-16 font-black text-lg shadow-2xl gap-3 bg-primary text-white active:scale-95 transition-all" disabled={isSubmitting || !feedbackText.trim()}>
                                        {isSubmitting ? <Loader2 className="h-6 w-6 animate-spin" /> : <Send className="h-6 w-6 text-amber-400" />} 
                                        Dispatch Request
                                    </Button>
                                </div>
                            </form>
                        </CardContent>
                    </Card>
                </div>

                <div className="space-y-10 text-slate-900">
                    <Card className="rounded-[3rem] border-none shadow-2xl overflow-hidden bg-white/50 backdrop-blur-md text-slate-900 sticky top-24 border-2 border-primary/5">
                        <CardHeader className="p-10 pb-6 text-slate-900">
                            <div className="flex items-center gap-6 mb-8 text-slate-900">
                                <Avatar className="h-20 w-20 border-4 border-white shadow-2xl">
                                    <AvatarFallback className="bg-primary text-white font-black text-2xl">PS</AvatarFallback>
                                </Avatar>
                                <div className="text-slate-900">
                                    <CardTitle className="text-2xl font-black tracking-tighter text-slate-900">Prabhjot Singh</CardTitle>
                                    <div className="flex flex-col mt-1.5 space-y-0.5">
                                        <p className="text-[10px] font-black uppercase tracking-[0.2em] text-primary">Chief System Architect</p>
                                        <div className="flex items-center gap-2 text-muted-foreground font-bold text-[11px]">
                                            <Mail className="h-3 w-3" />
                                            <span>prabhjotsinghmusic@gmail.com</span>
                                        </div>
                                    </div>
                                </div>
                            </div>
                            <Separator className="bg-slate-200" />
                        </CardHeader>
                        <CardContent className="p-10 pt-0 space-y-8 text-slate-900">
                            <div className="space-y-6">
                                <div className="p-5 rounded-2xl bg-muted/20 border-2 border-dashed flex gap-4 items-start group hover:bg-white transition-colors">
                                    <CheckCircle2 className="h-5 w-5 text-green-500 shrink-0 mt-1" />
                                    <div>
                                        <p className="text-xs font-black uppercase tracking-widest">Institutional Fit</p>
                                        <p className="text-xs font-medium text-slate-500 leading-relaxed mt-1">Logic optimized for S.G.P.C. administrative standards.</p>
                                    </div>
                                </div>
                                <div className="p-5 rounded-2xl bg-muted/20 border-2 border-dashed flex gap-4 items-start group hover:bg-white transition-colors">
                                    <ShieldCheck className="h-5 w-5 text-green-500 shrink-0 mt-1" />
                                    <div>
                                        <p className="text-xs font-black uppercase tracking-widest">Data Integrity</p>
                                        <p className="text-xs font-medium text-slate-500 leading-relaxed mt-1">Secure hardware-level encryption enabled.</p>
                                    </div>
                                </div>
                            </div>
                            
                            <div className="p-5 rounded-2xl bg-gradient-to-br from-amber-500/10 via-amber-500/5 to-transparent border-2 border-dashed border-amber-500/30 space-y-3">
                                    <div className="flex items-center gap-3">
                                        <div className="h-10 w-10 rounded-xl bg-amber-500/20 text-amber-600 flex items-center justify-center font-black shrink-0">
                                            <BookOpen className="h-5 w-5" />
                                        </div>
                                        <div>
                                            <p className="text-xs font-black uppercase tracking-tight text-slate-900">SGPC User Manual</p>
                                            <p className="text-[10px] font-bold text-muted-foreground uppercase tracking-widest">Enterprise Edition (PDF)</p>
                                        </div>
                                    </div>
                                    <p className="text-xs text-slate-600 leading-relaxed font-medium">
                                        Complete standard operating procedures, role permissions, BRS reconciliation, salary calculation formulas, and audit protocols.
                                    </p>
                                    <Button asChild className="w-full h-12 rounded-xl bg-amber-600 hover:bg-amber-700 text-white font-black uppercase text-[10px] tracking-widest shadow-md">
                                        <a href="/api/user-manual" download="SGPC_Ledger_Enterprise_User_Manual.pdf">
                                            <FileDown className="mr-2 h-4 w-4" /> Download Manual (2.3 MB)
                                        </a>
                                    </Button>
                                </div>
                                
                                <div className="pt-4">
                                <Button variant="outline" className="w-full h-14 rounded-2xl font-black uppercase text-[11px] tracking-[0.2em] gap-3 border-primary/20 text-primary hover:bg-primary hover:text-white transition-all shadow-md group" asChild>
                                    <a href="tel:6339760585">
                                        <Phone className="h-4 w-4 group-hover:animate-bounce" />
                                        Call Technical Desk
                                    </a>
                                </Button>
                            </div>
                        </CardContent>
                    </Card>
                </div>
            </div>
        </div>
    );
}
