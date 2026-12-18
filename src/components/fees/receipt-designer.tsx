'use client';

import * as React from 'react';
import { doc, getDoc, setDoc } from 'firebase/firestore';
import { useFirestore } from '@/firebase/provider';
import { useData } from '@/context/data-context';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { Label } from '@/components/ui/label';
import { Switch } from '@/components/ui/switch';
import { Input } from '@/components/ui/input';
import { Button } from '@/components/ui/button';
import { Save, FileText, AlignLeft, CheckCircle2, Loader2 } from 'lucide-react';

export function ReceiptDesigner() {
    const db = useFirestore();
    const { currentUser } = useData();
    const [settings, setSettings] = React.useState({
        showGuardian: true,
        showArrears: true,
        showContactInfo: true,
        showAdmissionNo: true,
        showPaymentMode: true,
        showAmountInWords: true,
        showSignature: true,
        showWatermark: false,
        customHeader: 'Baba Ajapal Singh Khalsa Public School',
        schoolAddress: 'Alhoran Gate, Nabha',
        schoolPhone: '6239760585',
        receiptPrefix: 'REC',
        // Default print settings
        defaultPaperSize: 'A5 Landscape',
        defaultCopies: 2,
        defaultTemplate: 'Standard',
        defaultShowLogo: false,
        // Receipt display settings
        paperSize: 'A5 Landscape',
        copies: '2',
        customFooter: 'Thank you for your timely payment. This is a computer generated receipt.',
        logoUrl: '',
    });

    const [isSaving, setIsSaving] = React.useState(false);
    const [saved, setSaved] = React.useState(false);
    const [loadError, setLoadError] = React.useState('');

    React.useEffect(() => {
        if (!db) return;
        let active = true;
        getDoc(doc(db, 'system_settings', 'fee_receipt_template')).then(snapshot => {
            if (active && snapshot.exists()) setSettings(previous => ({ ...previous, ...snapshot.data() }));
        }).catch(error => {
            if (active) setLoadError(error?.message || 'Could not load saved receipt template.');
        });
        return () => { active = false; };
    }, [db]);

    const handleSave = async () => {
        if (!db) {
            setLoadError('Database is not ready. Please retry.');
            return;
        }
        setIsSaving(true);
        setLoadError('');
        try {
            await setDoc(doc(db, 'system_settings', 'fee_receipt_template'), {
                ...settings,
                copies: Math.max(1, Math.min(4, Number(settings.copies) || 1)),
                defaultCopies: Math.max(1, Math.min(4, Number(settings.defaultCopies) || 2)),
                updatedAt: new Date().toISOString(),
                updatedBy: currentUser?.uid || '',
            }, { merge: true });
            setSaved(true);
            setTimeout(() => setSaved(false), 3000);
        } catch (error: unknown) {
            setLoadError((error instanceof Error ? error.message : String(error)) || 'Could not save receipt template.');
        } finally {
            setIsSaving(false);
        }
    };

    return (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-8 animate-in fade-in duration-500">
            {/* Designer Controls */}
            <div className="space-y-6">
                <Card className="rounded-[2rem] border-none shadow-xl bg-white">
                    <CardHeader className="bg-slate-50/50 border-b border-slate-100 rounded-t-[2rem] pb-6">
                        <div className="flex items-center gap-3">
                            <div className="h-10 w-10 rounded-xl bg-orange-100 flex items-center justify-center text-orange-600">
                                <AlignLeft className="h-5 w-5" />
                            </div>
                            <div>
                                <CardTitle className="text-lg font-black text-slate-900">Receipt Template Settings</CardTitle>
                                <CardDescription className="text-xs font-medium text-slate-500">Configure how student fee receipts look when printed or downloaded.</CardDescription>
                            </div>
                        </div>
                    </CardHeader>
                    <CardContent className="p-8 space-y-8">
                        {/* Toggles */}
                        <div className="space-y-6">
                            <h3 className="text-[10px] font-black uppercase tracking-widest text-slate-400">Visibility Toggles</h3>
                            
                            <div className="flex items-center justify-between">
                                <div className="space-y-1">
                                    <Label className="text-sm font-bold text-slate-700">Show Guardian Name</Label>
                                    <p className="text-xs text-slate-500">Include Father/Guardian name on the receipt.</p>
                                </div>
                                <Switch checked={settings.showGuardian} onCheckedChange={(c) => setSettings({...settings, showGuardian: c})} />
                            </div>

                            <div className="flex items-center justify-between">
                                <div className="space-y-1">
                                    <Label className="text-sm font-bold text-slate-700">Show Arrears Balance</Label>
                                    <p className="text-xs text-slate-500">Display outstanding dues at the bottom.</p>
                                </div>
                                <Switch checked={settings.showArrears} onCheckedChange={(c) => setSettings({...settings, showArrears: c})} />
                            </div>

                            <div className="flex items-center justify-between">
                                <div className="space-y-1">
                                    <Label className="text-sm font-bold text-slate-700">Show Contact Info</Label>
                                    <p className="text-xs text-slate-500">Display student mobile number.</p>
                                </div>
                                <Switch checked={settings.showContactInfo} onCheckedChange={(c) => setSettings({...settings, showContactInfo: c})} />
                            </div>

                            <div className="flex items-center justify-between">
                                <div className="space-y-1">
                                    <Label className="text-sm font-bold text-slate-700">Show Admission Number</Label>
                                    <p className="text-xs text-slate-500">Print the official admission number.</p>
                                </div>
                                <Switch checked={settings.showAdmissionNo} onCheckedChange={(c) => setSettings({...settings, showAdmissionNo: c})} />
                            </div>
                            <div className="flex items-center justify-between">
                                <div className="space-y-1">
                                    <Label className="text-sm font-bold text-slate-700">Show Payment Mode</Label>
                                    <p className="text-xs text-slate-500">Show cash, UPI, cheque or other mode.</p>
                                </div>
                                <Switch checked={settings.showPaymentMode} onCheckedChange={(c) => setSettings({...settings, showPaymentMode: c})} />
                            </div>
                            <div className="flex items-center justify-between">
                                <div className="space-y-1">
                                    <Label className="text-sm font-bold text-slate-700">Amount in Words</Label>
                                    <p className="text-xs text-slate-500">Include the amount paid written in words.</p>
                                </div>
                                <Switch checked={settings.showAmountInWords} onCheckedChange={(c) => setSettings({...settings, showAmountInWords: c})} />
                            </div>
                            <div className="flex items-center justify-between">
                                <div className="space-y-1">
                                    <Label className="text-sm font-bold text-slate-700">Signature Lines</Label>
                                    <p className="text-xs text-slate-500">Reserve space for cashier and parent signatures.</p>
                                </div>
                                <Switch checked={settings.showSignature} onCheckedChange={(c) => setSettings({...settings, showSignature: c})} />
                            </div>
                            <div className="flex items-center justify-between">
                                <div className="space-y-1">
                                    <Label className="text-sm font-bold text-slate-700">Enable Watermark</Label>
                                    <p className="text-xs text-slate-500">Show a light institutional watermark on the receipt.</p>
                                </div>
                                <Switch checked={settings.showWatermark} onCheckedChange={(c) => setSettings({...settings, showWatermark: c})} />
                            </div>
                        </div>

                        <div className="h-px w-full bg-slate-100" />

                        {/* Default Print Settings */}
                        <div className="space-y-6">
                            <h3 className="text-[10px] font-black uppercase tracking-widest text-slate-400">Default Print Settings</h3>
                            <p className="text-xs text-slate-500">These settings will be pre-selected when printing fee receipts.</p>
                            
                            <div className="grid grid-cols-2 gap-3">
                                <div className="space-y-2">
                                    <Label className="text-xs font-bold text-slate-700">Default Paper Size</Label>
                                    <Select value={settings.defaultPaperSize} onValueChange={(value) => setSettings({...settings, defaultPaperSize: value})}>
                                        <SelectTrigger className="rounded-xl bg-slate-50"><SelectValue /></SelectTrigger>
                                        <SelectContent>
                                            <SelectItem value="A4">A4 Portrait</SelectItem>
                                            <SelectItem value="A5 Landscape">A5 Landscape</SelectItem>
                                            <SelectItem value="80mm">80mm Thermal</SelectItem>
                                        </SelectContent>
                                    </Select>
                                </div>
                                <div className="space-y-2">
                                    <Label className="text-xs font-bold text-slate-700">Default Copies</Label>
                                    <Select value={settings.defaultCopies.toString()} onValueChange={(value) => setSettings({...settings, defaultCopies: parseInt(value) || 1})}>
                                        <SelectTrigger className="rounded-xl bg-slate-50"><SelectValue /></SelectTrigger>
                                        <SelectContent>
                                            <SelectItem value="1">1 Copy</SelectItem>
                                            <SelectItem value="2">2 Copies</SelectItem>
                                            <SelectItem value="3">3 Copies</SelectItem>
                                            <SelectItem value="4">4 Copies</SelectItem>
                                        </SelectContent>
                                    </Select>
                                </div>
                            </div>

                            <div className="grid grid-cols-2 gap-3">
                                <div className="space-y-2">
                                    <Label className="text-xs font-bold text-slate-700">Default Template</Label>
                                    <Select value={settings.defaultTemplate} onValueChange={(value) => setSettings({...settings, defaultTemplate: value})}>
                                        <SelectTrigger className="rounded-xl bg-slate-50"><SelectValue /></SelectTrigger>
                                        <SelectContent>
                                            <SelectItem value="Standard">Standard</SelectItem>
                                            <SelectItem value="Detailed">Detailed</SelectItem>
                                            <SelectItem value="Minimal">Minimal</SelectItem>
                                        </SelectContent>
                                    </Select>
                                </div>
                                <div className="space-y-2">
                                    <div className="flex items-center justify-between">
                                        <div className="space-y-1">
                                            <Label className="text-xs font-bold text-slate-700">Default Logo</Label>
                                            <p className="text-xs text-slate-500">Show logo by default when printing.</p>
                                        </div>
                                        <Switch checked={settings.defaultShowLogo} onCheckedChange={(c) => setSettings({...settings, defaultShowLogo: c})} />
                                    </div>
                                </div>
                            </div>
                        </div>

                        <div className="h-px w-full bg-slate-100" />

                        {/* Text Fields */}
                        <div className="space-y-6">
                            <h3 className="text-[10px] font-black uppercase tracking-widest text-slate-400">Custom Text</h3>
                            
                            <div className="space-y-2">
                                <Label className="text-xs font-bold text-slate-700">Custom Header Title</Label>
                                <Input 
                                    value={settings.customHeader} 
                                    onChange={(e) => setSettings({...settings, customHeader: e.target.value})} 
                                    className="rounded-xl bg-slate-50 border-slate-200"
                                />
                            </div>

                            <div className="space-y-2">
                                <Label className="text-xs font-bold text-slate-700">School Address</Label>
                                <Input value={settings.schoolAddress} onChange={(e) => setSettings({...settings, schoolAddress: e.target.value})} className="rounded-xl bg-slate-50 border-slate-200" />
                            </div>
                            <div className="grid grid-cols-2 gap-3">
                                <div className="space-y-2">
                                    <Label className="text-xs font-bold text-slate-700">School Phone</Label>
                                    <Input value={settings.schoolPhone} onChange={(e) => setSettings({...settings, schoolPhone: e.target.value})} className="rounded-xl bg-slate-50 border-slate-200" />
                                </div>
                                <div className="space-y-2">
                                    <Label className="text-xs font-bold text-slate-700">Receipt Prefix</Label>
                                    <Input value={settings.receiptPrefix} onChange={(e) => setSettings({...settings, receiptPrefix: e.target.value})} className="rounded-xl bg-slate-50 border-slate-200" />
                                </div>
                            </div>
                            <div className="space-y-2">
                                <Label className="text-xs font-bold text-slate-700">Logo Image URL (optional)</Label>
                                <Input value={settings.logoUrl} onChange={(e) => setSettings({...settings, logoUrl: e.target.value})} placeholder="https://…" className="rounded-xl bg-slate-50 border-slate-200" />
                            </div>
                            <div className="grid grid-cols-2 gap-3">
                                <div className="space-y-2">
                                    <Label className="text-xs font-bold text-slate-700">Paper Size</Label>
                                    <Select value={settings.paperSize} onValueChange={(value) => setSettings({...settings, paperSize: value})}>
                                        <SelectTrigger className="rounded-xl bg-slate-50"><SelectValue /></SelectTrigger>
                                        <SelectContent><SelectItem value="A4">A4</SelectItem><SelectItem value="A5 Landscape">A5 Landscape</SelectItem><SelectItem value="80mm">80mm Thermal</SelectItem></SelectContent>
                                    </Select>
                                </div>
                                <div className="space-y-2">
                                    <Label className="text-xs font-bold text-slate-700">Print Copies (1–4)</Label>
                                    <Input type="number" min="1" max="4" value={settings.copies} onChange={(e) => setSettings({...settings, copies: e.target.value})} className="rounded-xl bg-slate-50 border-slate-200" />
                                </div>
                            </div>
                            <div className="space-y-2">
                                <Label className="text-xs font-bold text-slate-700">Footer Note / Terms</Label>
                                <Input value={settings.customFooter} onChange={(e) => setSettings({...settings, customFooter: e.target.value})} className="rounded-xl bg-slate-50 border-slate-200" />
                            </div>
                        </div>

                        <Button 
                            className="w-full rounded-xl h-12 bg-slate-900 hover:bg-slate-800 text-white font-black uppercase tracking-wider text-xs shadow-lg"
                            onClick={handleSave}
                            disabled={isSaving}
                        >
                            {isSaving ? <><Loader2 className="mr-2 h-4 w-4 animate-spin" /> Saving...</> : saved ? <><CheckCircle2 className="mr-2 h-4 w-4 text-emerald-400" /> Saved Successfully</> : <><Save className="mr-2 h-4 w-4" /> Save Template Configuration</>}
                        </Button>
                        {loadError && <p role="alert" className="text-xs font-semibold text-red-600">{loadError}</p>}
                    </CardContent>
                </Card>
            </div>

            {/* Live Preview */}
            <div className="space-y-4">
                <h3 className="text-[10px] font-black uppercase tracking-widest text-slate-400 ml-4">Live Preview</h3>
                <Card className="rounded-[2rem] border border-slate-200 shadow-2xl bg-white overflow-hidden aspect-[1/1.4] max-w-md mx-auto relative group">
                    {settings.showWatermark && (
                        <div className="absolute inset-0 flex items-center justify-center opacity-5 pointer-events-none">
                            <FileText className="h-64 w-64" />
                        </div>
                    )}
                    
                    <div className="p-8 space-y-6 relative z-10 h-full flex flex-col">
                        {/* Header */}
                        <div className="text-center space-y-2 border-b-2 border-slate-900 pb-4 shrink-0">
                            {settings.logoUrl && <img src={settings.logoUrl} alt="Institution logo" className="mx-auto mb-2 max-h-14 max-w-24 object-contain" />}
                            <h2 className="font-black text-xl text-slate-900 uppercase tracking-tight">{settings.customHeader || 'Institution Name'}</h2>
                            <p className="text-[10px] font-medium text-slate-500">{settings.schoolAddress} · {settings.schoolPhone}</p>
                            <p className="text-[10px] font-bold uppercase tracking-widest text-slate-500">Official Fee Receipt</p>
                        </div>

                        {/* Student Details */}
                        <div className="grid grid-cols-2 gap-4 text-xs shrink-0">
                            <div>
                                <p className="text-slate-500 font-medium">Receipt No:</p>
                                <p className="font-black text-slate-900">REC-2026-0001</p>
                            </div>
                            <div className="text-right">
                                <p className="text-slate-500 font-medium">Date:</p>
                                <p className="font-black text-slate-900">20-Sep-2026</p>
                            </div>
                            <div className="col-span-2 space-y-1 mt-2 p-3 bg-slate-50 rounded-xl border border-slate-100">
                                <div className="flex justify-between">
                                    <span className="text-slate-500 font-medium">Student Name:</span>
                                    <span className="font-black text-slate-900">Prabhjot Singh</span>
                                </div>
                                <div className="flex justify-between">
                                    <span className="text-slate-500 font-medium">Class/Section:</span>
                                    <span className="font-black text-slate-900">10th - A</span>
                                </div>
                                {settings.showGuardian && (
                                    <div className="flex justify-between">
                                        <span className="text-slate-500 font-medium">Guardian:</span>
                                        <span className="font-black text-slate-900">Mr. Harjit Singh</span>
                                    </div>
                                )}
                                {settings.showContactInfo && (
                                    <div className="flex justify-between">
                                        <span className="text-slate-500 font-medium">Contact:</span>
                                        <span className="font-black text-slate-900">+91 9876543210</span>
                                    </div>
                                )}
                            </div>
                        </div>

                        {/* Fee Particulars */}
                        <div className="mt-6 flex-1">
                            <table className="w-full text-xs">
                                <thead className="border-b-2 border-slate-200">
                                    <tr>
                                        <th className="text-left py-2 font-black text-slate-700">Particulars</th>
                                        <th className="text-right py-2 font-black text-slate-700">Amount</th>
                                    </tr>
                                </thead>
                                <tbody>
                                    <tr className="border-b border-slate-100">
                                        <td className="py-3 text-slate-600 font-medium">Tuition Fee (Sep)</td>
                                        <td className="text-right font-black text-slate-900">₹ 2,500</td>
                                    </tr>
                                    <tr className="border-b border-slate-100">
                                        <td className="py-3 text-slate-600 font-medium">Computer Fee</td>
                                        <td className="text-right font-black text-slate-900">₹ 500</td>
                                    </tr>
                                </tbody>
                                <tfoot>
                                    <tr className="border-t-2 border-slate-900">
                                        <td className="py-3 font-black text-slate-900 text-sm">TOTAL PAID</td>
                                        <td className="text-right font-black text-emerald-600 text-lg">₹ 3,000</td>
                                    </tr>
                                </tfoot>
                            </table>
                        </div>

                        {/* Arrears */}
                        {settings.showArrears && (
                            <div className="mt-4 p-3 bg-red-50 rounded-xl border border-red-100 flex justify-between items-center text-xs shrink-0">
                                <span className="font-bold text-red-600">Previous Arrears Balance:</span>
                                <span className="font-black text-red-700">₹ 1,200</span>
                            </div>
                        )}

                        {/* Footer */}
                        <div className="pt-4 border-t border-slate-200 mt-auto text-center shrink-0">
                            <p className="text-[9px] font-medium text-slate-400 italic">
                                {settings.customFooter}
                            </p>
                        </div>
                    </div>
                </Card>
            </div>
        </div>
    );
}
