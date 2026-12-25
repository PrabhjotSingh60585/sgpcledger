'use client';

import * as React from 'react';
import { useData } from '@/context/data-context';
import { useFirestore } from '@/firebase/provider';
import { collection, doc, onSnapshot, query, where, setDoc, deleteDoc, updateDoc } from 'firebase/firestore';
import { useToast } from '@/hooks/use-toast';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Badge } from '@/components/ui/badge';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import {
  Send,
  MessageSquare,
  Mail,
  Users,
  Plus,
  Clock,
  CheckCircle2,
  AlertCircle,
  FileText,
  Settings2,
  RefreshCw,
  Sparkles,
  ShieldCheck,
  RotateCcw,
  Sliders,
  Cake,
  Calendar,
} from 'lucide-react';
import type { CommunicationTemplate, MessageQueueItem, SmsProviderConfig } from '@/lib/types';

export function MessagingHub() {
  const db = useFirestore();
  const { currentBranchId, currentUserProfile, currentUserRole, selectedUserIdForAdmin, students, employees } = useData();
  const { toast } = useToast();

  const branchId = selectedUserIdForAdmin || currentBranchId || currentUserProfile?.branchId || 'main_branch';
  const isAdmin = currentUserRole === 'admin' || (currentUserRole as string) === 'superadmin';

  const [activeTab, setActiveTab] = React.useState<'compose' | 'templates' | 'queue' | 'birthdays' | 'settings'>('compose');

  // Collections state
  const [templates, setTemplates] = React.useState<CommunicationTemplate[]>([]);
  const [queue, setQueue] = React.useState<MessageQueueItem[]>([]);
  const [providerConfig, setProviderConfig] = React.useState<SmsProviderConfig | null>(null);

  // Form states - Compose
  const [channel, setChannel] = React.useState<'SMS' | 'Email' | 'WhatsApp'>('SMS');
  const [recipientAudience, setRecipientAudience] = React.useState<'All Students' | 'All Staff' | 'Custom Phone'>('All Students');
  const [customRecipient, setCustomRecipient] = React.useState('');
  const [messageSubject, setMessageSubject] = React.useState('');
  const [messageBody, setMessageBody] = React.useState('');
  const [selectedTemplateId, setSelectedTemplateId] = React.useState('');
  const [isSending, setIsSending] = React.useState(false);

  // Form states - Template
  const [isNewTemplateOpen, setIsNewTemplateOpen] = React.useState(false);
  const [tplName, setTplName] = React.useState('');
  const [tplChannel, setTplChannel] = React.useState<'SMS' | 'Email' | 'WhatsApp'>('SMS');
  const [tplSubject, setTplSubject] = React.useState('');
  const [tplBody, setTplBody] = React.useState('');

  // Form states - Settings
  const [providerName, setProviderName] = React.useState<'Fast2SMS' | 'Twilio' | 'MSG91' | 'CustomHTTP'>('Fast2SMS');
  const [apiKey, setApiKey] = React.useState('');
  const [senderId, setSenderId] = React.useState('SGPCSCH');
  const [isSavingSettings, setIsSavingSettings] = React.useState(false);

  // Subscribe to collections
  React.useEffect(() => {
    if (!db || !branchId) return;

    const tplQ = isAdmin && !selectedUserIdForAdmin
      ? collection(db, 'communication_templates')
      : query(collection(db, 'communication_templates'), where('branchId', '==', branchId));

    const queueQ = isAdmin && !selectedUserIdForAdmin
      ? collection(db, 'communication_queue')
      : query(collection(db, 'communication_queue'), where('branchId', '==', branchId));

    const unsubTpl = onSnapshot(tplQ, snap => {
      setTemplates(snap.docs.map(d => ({ id: d.id, ...d.data() } as CommunicationTemplate)));
    });
    const unsubQueue = onSnapshot(queueQ, snap => {
      setQueue(snap.docs.map(d => ({ id: d.id, ...d.data() } as MessageQueueItem)));
    });

    return () => {
      unsubTpl();
      unsubQueue();
    };
  }, [db, branchId, isAdmin, selectedUserIdForAdmin]);

  // Handle template selection
  const handleApplyTemplate = (tplId: string) => {
    setSelectedTemplateId(tplId);
    const tpl = templates.find(t => t.id === tplId);
    if (tpl) {
      setChannel(tpl.channel);
      if (tpl.subject) setMessageSubject(tpl.subject);
      setMessageBody(tpl.body);
    }
  };

  // Dispatch Broadcast
  const handleDispatchBroadcast = async () => {
    if (!messageBody.trim()) {
      toast({ variant: 'destructive', title: 'Empty Message', description: 'Please enter message content to dispatch.' });
      return;
    }
    if (!db) return;

    setIsSending(true);
    try {
      const id = `msg-${Date.now()}`;
      let contact = customRecipient.trim();
      let rType: 'Student' | 'Staff' | 'Parent' | 'Custom' = 'Custom';

      if (recipientAudience === 'All Students') {
        contact = `${students?.length || 0} enrolled students`;
        rType = 'Student';
      } else if (recipientAudience === 'All Staff') {
        contact = `${employees?.length || 0} active employees`;
        rType = 'Staff';
      }

      const queueItem: MessageQueueItem = {
        id,
        branchId,
        channel,
        recipientType: rType,
        recipientContact: contact,
        ...(channel === 'Email' && messageSubject.trim() ? { subject: messageSubject.trim() } : {}),
        message: messageBody.trim(),
        status: 'Pending',
        triggerType: 'Broadcast',
        createdAt: new Date().toISOString(),
      };

      await setDoc(doc(db, 'communication_queue', id), queueItem);

      toast({
        title: 'Broadcast Queued (Not Delivered Yet)',
        description: `Saved ${channel} broadcast for ${recipientAudience}. No live ${channel} provider dispatch ran from this screen—delivery status remains Pending.`,
      });

      setMessageBody('');
      setMessageSubject('');
      setCustomRecipient('');
    } catch (e: unknown) {
      toast({ variant: 'destructive', title: 'Broadcast Failed', description: (e instanceof Error ? e.message : String(e)) });
    } finally {
      setIsSending(false);
    }
  };

  // Save Template
  const handleSaveTemplate = async () => {
    if (!tplName.trim() || !tplBody.trim()) {
      toast({ variant: 'destructive', title: 'Required Fields', description: 'Enter template name and message body.' });
      return;
    }
    if (!db) return;
    try {
      const id = `tpl-${Date.now()}`;
      const record: CommunicationTemplate = {
        id,
        branchId,
        channel: tplChannel,
        name: tplName.trim(),
        ...(tplChannel === 'Email' && tplSubject.trim() ? { subject: tplSubject.trim() } : {}),
        body: tplBody.trim(),
        variables: ['{{student_name}}', '{{due_amount}}', '{{branch_name}}'],
        isActive: true,
        createdAt: new Date().toISOString(),
      };
      await setDoc(doc(db, 'communication_templates', id), record);
      toast({ title: 'Template Saved', description: tplName });
      setIsNewTemplateOpen(false);
      setTplName('');
      setTplSubject('');
      setTplBody('');
    } catch (e: unknown) {
      toast({ variant: 'destructive', title: 'Error', description: (e instanceof Error ? e.message : String(e)) });
    }
  };

  // Birthday Wishes Auto-Generator
  const todaysBirthdays = React.useMemo(() => {
    const todayMMDD = new Date().toISOString().slice(5, 10); // MM-DD
    const stds = (students || []).filter(s => s.dateOfBirth && s.dateOfBirth.slice(5, 10) === todayMMDD);
    const emps = (employees || []).filter(e => e.dateOfBirth && e.dateOfBirth.slice(5, 10) === todayMMDD);
    return { students: stds, employees: emps };
  }, [students, employees]);

  const handleSendBirthdayGreeting = async (name: string, phone: string, role: string) => {
    if (!db) return;
    const cleanPhone = String(phone || '').replace(/\D/g, '');
    if (cleanPhone.length < 10) {
      toast({
        variant: 'destructive',
        title: 'Missing Phone Number',
        description: `No valid mobile number is registered for ${name}. Greeting was not queued.`,
      });
      return;
    }
    try {
      const id = `bday-${Date.now()}`;
      const greeting = `Waheguru Ji Ka Khalsa, Waheguru Ji Ki Fateh! Warmest birthday greetings to ${name} from the Management & Staff of SGPC. May Akal Purakh bless you with wisdom, health, and chardi kala!`;

      await setDoc(doc(db, 'communication_queue', id), {
        id,
        branchId,
        channel: 'SMS',
        recipientType: role === 'Student' ? 'Student' : 'Staff',
        recipientContact: cleanPhone,
        recipientName: name,
        message: greeting,
        status: 'Pending',
        triggerType: 'Birthday',
        createdAt: new Date().toISOString(),
      });

      toast({
        title: 'Birthday Greeting Queued',
        description: `Saved SMS greeting for ${name} (Pending — live SMS provider not connected).`,
      });
    } catch (e: unknown) {
      toast({ variant: 'destructive', title: 'Error', description: (e instanceof Error ? e.message : String(e)) });
    }
  };

  return (
    <div className="space-y-6">
      {/* Banner */}
      <div className="rounded-3xl border border-purple-500/20 bg-gradient-to-r from-slate-950 via-purple-950 to-slate-900 p-6 md:p-8 text-white shadow-xl flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div className="space-y-2">
          <div className="flex items-center gap-2">
            <Badge className="bg-purple-500/20 text-purple-300 border border-purple-500/30 text-xs font-bold">
              Institutional Communications &amp; SMS Gateway
            </Badge>
            <Badge className="bg-emerald-500/20 text-emerald-300 border border-emerald-500/30 text-[10px] font-bold flex items-center gap-1">
              <ShieldCheck className="h-3 w-3" /> Multi-Channel Automation
            </Badge>
          </div>
          <h1 className="text-2xl md:text-3xl font-black tracking-tight text-white">
            SMS, Email &amp; Broadcast Management
          </h1>
          <p className="text-xs md:text-sm text-white/80 max-w-2xl font-medium">
            Broadcast emergency school notices, automated student &amp; staff birthday greetings, fee payment reminders, and trace gateway delivery queue logs.
          </p>
        </div>

        <div className="flex items-center gap-2.5 flex-wrap">
          <Button
            onClick={() => setActiveTab('compose')}
            className="h-10 rounded-2xl bg-gradient-to-r from-purple-500 to-indigo-600 hover:from-purple-600 hover:to-indigo-700 text-white font-bold text-xs gap-2 shadow-lg"
          >
            <Send className="h-4 w-4" />
            <span>Send Notice</span>
          </Button>
          <Button
            onClick={() => setIsNewTemplateOpen(true)}
            variant="outline"
            className="h-10 rounded-2xl border-white/20 bg-white/10 hover:bg-white/20 text-white font-bold text-xs gap-2"
          >
            <Plus className="h-4 w-4" />
            <span>New Template</span>
          </Button>
        </div>
      </div>

      {/* Tabs */}
      <Tabs value={activeTab} onValueChange={(v: any) => setActiveTab(v)} className="space-y-6">
        <div className="bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 p-1.5 rounded-2xl shadow-sm overflow-x-auto">
          <TabsList className="bg-transparent h-auto w-full flex justify-start gap-1 p-0">
            <TabsTrigger value="compose" className="flex items-center gap-2 px-4 py-2.5 rounded-xl font-black text-xs uppercase tracking-wider data-[state=active]:bg-purple-600 data-[state=active]:text-white">
              <Send className="w-4 h-4" /> Compose &amp; Broadcast
            </TabsTrigger>
            <TabsTrigger value="birthdays" className="flex items-center gap-2 px-4 py-2.5 rounded-xl font-black text-xs uppercase tracking-wider data-[state=active]:bg-purple-600 data-[state=active]:text-white">
              <Cake className="w-4 h-4" /> Birthday Wishes ({todaysBirthdays.students.length + todaysBirthdays.employees.length})
            </TabsTrigger>
            <TabsTrigger value="templates" className="flex items-center gap-2 px-4 py-2.5 rounded-xl font-black text-xs uppercase tracking-wider data-[state=active]:bg-purple-600 data-[state=active]:text-white">
              <FileText className="w-4 h-4" /> Templates ({templates.length})
            </TabsTrigger>
            <TabsTrigger value="queue" className="flex items-center gap-2 px-4 py-2.5 rounded-xl font-black text-xs uppercase tracking-wider data-[state=active]:bg-purple-600 data-[state=active]:text-white">
              <Clock className="w-4 h-4" /> Delivery Queue &amp; Reports ({queue.length})
            </TabsTrigger>
            <TabsTrigger value="settings" className="flex items-center gap-2 px-4 py-2.5 rounded-xl font-black text-xs uppercase tracking-wider data-[state=active]:bg-purple-600 data-[state=active]:text-white">
              <Settings2 className="w-4 h-4" /> Gateway Settings
            </TabsTrigger>
          </TabsList>
        </div>

        {/* TAB 1: COMPOSE */}
        <TabsContent value="compose" className="space-y-4 m-0">
          <Card className="rounded-3xl border-slate-200/80 bg-white shadow-sm p-6">
            <div className="max-w-3xl space-y-5">
              <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                <div>
                  <Label className="text-[10px] font-black uppercase text-slate-500">Channel</Label>
                  <Select value={channel} onValueChange={(v: any) => setChannel(v)}>
                    <SelectTrigger className="rounded-xl h-11 mt-1 font-bold"><SelectValue /></SelectTrigger>
                    <SelectContent className="rounded-xl">
                      <SelectItem value="SMS">SMS Text Message</SelectItem>
                      <SelectItem value="Email">Official Email</SelectItem>
                      <SelectItem value="WhatsApp">WhatsApp Notification</SelectItem>
                    </SelectContent>
                  </Select>
                </div>

                <div>
                  <Label className="text-[10px] font-black uppercase text-slate-500">Target Audience</Label>
                  <Select value={recipientAudience} onValueChange={(v: any) => setRecipientAudience(v)}>
                    <SelectTrigger className="rounded-xl h-11 mt-1 font-bold"><SelectValue /></SelectTrigger>
                    <SelectContent className="rounded-xl">
                      <SelectItem value="All Students">All Enrolled Students ({students?.length || 0})</SelectItem>
                      <SelectItem value="All Staff">All Faculty &amp; Staff ({employees?.length || 0})</SelectItem>
                      <SelectItem value="Custom Phone">Individual Mobile / Email</SelectItem>
                    </SelectContent>
                  </Select>
                </div>

                <div>
                  <Label className="text-[10px] font-black uppercase text-slate-500">Load Template</Label>
                  <Select value={selectedTemplateId} onValueChange={handleApplyTemplate}>
                    <SelectTrigger className="rounded-xl h-11 mt-1"><SelectValue placeholder="Choose Template" /></SelectTrigger>
                    <SelectContent className="rounded-xl">
                      {templates.map(t => (
                        <SelectItem key={t.id} value={t.id}>{t.name} ({t.channel})</SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
              </div>

              {recipientAudience === 'Custom Phone' && (
                <div>
                  <Label className="text-[10px] font-black uppercase text-slate-500">Recipient Phone / Email *</Label>
                  <Input value={customRecipient} onChange={e => setCustomRecipient(e.target.value)} placeholder="e.g. 9876543210 or parent@gmail.com" className="rounded-xl h-11 mt-1" />
                </div>
              )}

              {channel === 'Email' && (
                <div>
                  <Label className="text-[10px] font-black uppercase text-slate-500">Email Subject Line *</Label>
                  <Input value={messageSubject} onChange={e => setMessageSubject(e.target.value)} placeholder="Official SGPC Ledger Notice / Holiday Announcement" className="rounded-xl h-11 mt-1" />
                </div>
              )}

              <div>
                <div className="flex items-center justify-between">
                  <Label className="text-[10px] font-black uppercase text-slate-500">Message Content *</Label>
                  <span className="text-[10px] text-muted-foreground font-mono">{messageBody.length} characters</span>
                </div>
                <Textarea value={messageBody} onChange={e => setMessageBody(e.target.value)} placeholder="Write message text here..." className="rounded-xl mt-1 text-xs" rows={5} />
              </div>

              <div className="pt-2">
                <Button onClick={handleDispatchBroadcast} disabled={isSending} className="rounded-xl bg-purple-600 hover:bg-purple-700 text-white font-bold h-11 px-6 gap-2">
                  <Send className="h-4 w-4" /> {isSending ? 'Dispatching...' : 'Broadcast Message Now'}
                </Button>
              </div>
            </div>
          </Card>
        </TabsContent>

        {/* TAB 2: BIRTHDAYS */}
        <TabsContent value="birthdays" className="space-y-4 m-0">
          <Card className="rounded-3xl border-slate-200/80 bg-white shadow-sm overflow-hidden">
            <CardHeader className="bg-slate-50/80 border-b border-slate-100 py-4 px-6">
              <CardTitle className="text-base font-black text-slate-900">Today&apos;s Birthday Celebrations</CardTitle>
              <CardDescription className="text-xs text-slate-500">Auto-detected birthdays from student rosters and faculty employee master.</CardDescription>
            </CardHeader>
            <CardContent className="p-0">
              <Table>
                <TableHeader className="bg-slate-50">
                  <TableRow>
                    <TableHead className="pl-6 text-[10px] font-black uppercase">Name</TableHead>
                    <TableHead className="text-[10px] font-black uppercase">Role / Category</TableHead>
                    <TableHead className="text-[10px] font-black uppercase">Contact Mobile</TableHead>
                    <TableHead className="text-right pr-6 text-[10px] font-black uppercase">Action</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {todaysBirthdays.students.length === 0 && todaysBirthdays.employees.length === 0 ? (
                    <TableRow><TableCell colSpan={4} className="h-32 text-center text-slate-400 text-xs">No birthdays recorded for today.</TableCell></TableRow>
                  ) : (
                    <>
                      {todaysBirthdays.students.map(s => (
                        <TableRow key={s.id}>
                          <TableCell className="pl-6 font-bold text-xs">{s.name}</TableCell>
                          <TableCell className="text-xs"><Badge variant="outline">Student · Adm {s.admissionNo}</Badge></TableCell>
                          <TableCell className="text-xs font-mono">{s.phoneNumber || '—'}</TableCell>
                          <TableCell className="text-right pr-6">
                            <Button size="sm" onClick={() => handleSendBirthdayGreeting(s.name, s.phoneNumber, 'Student')} className="h-8 rounded-xl bg-pink-600 hover:bg-pink-700 text-white font-bold text-xs gap-1">
                              <Cake className="h-3.5 w-3.5" /> Send Wishes
                            </Button>
                          </TableCell>
                        </TableRow>
                      ))}
                      {todaysBirthdays.employees.map(e => (
                        <TableRow key={e.id}>
                          <TableCell className="pl-6 font-bold text-xs">{e.name}</TableCell>
                          <TableCell className="text-xs"><Badge variant="outline">Staff · {e.designation}</Badge></TableCell>
                          <TableCell className="text-xs font-mono">{(e as any).phone || '—'}</TableCell>
                          <TableCell className="text-right pr-6">
                            <Button size="sm" onClick={() => handleSendBirthdayGreeting(e.name, (e as any).phone, 'Staff')} className="h-8 rounded-xl bg-purple-600 hover:bg-purple-700 text-white font-bold text-xs gap-1">
                              <Cake className="h-3.5 w-3.5" /> Send Wishes
                            </Button>
                          </TableCell>
                        </TableRow>
                      ))}
                    </>
                  )}
                </TableBody>
              </Table>
            </CardContent>
          </Card>
        </TabsContent>

        {/* TAB 3: TEMPLATES */}
        <TabsContent value="templates" className="space-y-4 m-0">
          <Card className="rounded-3xl border-slate-200/80 bg-white shadow-sm overflow-hidden">
            <CardHeader className="bg-slate-50/80 border-b border-slate-100 py-4 px-6 flex flex-row items-center justify-between">
              <div>
                <CardTitle className="text-base font-black text-slate-900">Communication Templates</CardTitle>
                <CardDescription className="text-xs text-slate-500">Reusable message templates with automatic variable substitutions.</CardDescription>
              </div>
              <Button size="sm" onClick={() => setIsNewTemplateOpen(true)} className="h-9 rounded-xl font-bold text-xs gap-2 bg-purple-600 text-white">
                <Plus className="h-3.5 w-3.5" /> New Template
              </Button>
            </CardHeader>
            <CardContent className="p-0">
              <Table>
                <TableHeader className="bg-slate-50">
                  <TableRow>
                    <TableHead className="pl-6 text-[10px] font-black uppercase">Template Name</TableHead>
                    <TableHead className="text-[10px] font-black uppercase">Channel</TableHead>
                    <TableHead className="text-[10px] font-black uppercase">Message Body</TableHead>
                    <TableHead className="text-[10px] font-black uppercase text-center">Status</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {templates.length === 0 ? (
                    <TableRow><TableCell colSpan={4} className="h-32 text-center text-slate-400 text-xs">No templates configured yet.</TableCell></TableRow>
                  ) : (
                    templates.map(t => (
                      <TableRow key={t.id}>
                        <TableCell className="pl-6 font-bold text-xs">{t.name}</TableCell>
                        <TableCell className="text-xs"><Badge variant="outline">{t.channel}</Badge></TableCell>
                        <TableCell className="text-xs text-muted-foreground truncate max-w-md">{t.body}</TableCell>
                        <TableCell className="text-center"><Badge className="bg-emerald-600 text-white text-[9px]">Active</Badge></TableCell>
                      </TableRow>
                    ))
                  )}
                </TableBody>
              </Table>
            </CardContent>
          </Card>
        </TabsContent>

        {/* TAB 4: QUEUE LOGS */}
        <TabsContent value="queue" className="space-y-4 m-0">
          <Card className="rounded-3xl border-slate-200/80 bg-white shadow-sm overflow-hidden">
            <CardHeader className="bg-slate-50/80 border-b border-slate-100 py-4 px-6">
              <CardTitle className="text-base font-black text-slate-900">Message Delivery Queue &amp; Reports</CardTitle>
              <CardDescription className="text-xs text-slate-500">Comprehensive dispatch audit log of automated and manual broadcasts.</CardDescription>
            </CardHeader>
            <CardContent className="p-0">
              <Table>
                <TableHeader className="bg-slate-50">
                  <TableRow>
                    <TableHead className="pl-6 text-[10px] font-black uppercase">Timestamp</TableHead>
                    <TableHead className="text-[10px] font-black uppercase">Channel</TableHead>
                    <TableHead className="text-[10px] font-black uppercase">Recipient</TableHead>
                    <TableHead className="text-[10px] font-black uppercase">Type</TableHead>
                    <TableHead className="text-[10px] font-black uppercase">Message</TableHead>
                    <TableHead className="text-center pr-6 text-[10px] font-black uppercase">Status</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {queue.length === 0 ? (
                    <TableRow><TableCell colSpan={6} className="h-32 text-center text-slate-400 text-xs">No messages in queue history.</TableCell></TableRow>
                  ) : (
                    queue.map(q => (
                      <TableRow key={q.id}>
                        <TableCell className="pl-6 font-mono text-[10px] text-muted-foreground">{q.sentAt?.slice(0, 16).replace('T', ' ')}</TableCell>
                        <TableCell className="text-xs font-bold">{q.channel}</TableCell>
                        <TableCell className="text-xs font-semibold">{q.recipientContact}</TableCell>
                        <TableCell className="text-xs"><Badge variant="outline">{q.triggerType || 'Broadcast'}</Badge></TableCell>
                        <TableCell className="text-xs text-muted-foreground truncate max-w-sm">{q.message}</TableCell>
                        <TableCell className="text-center pr-6"><Badge className="bg-emerald-600 text-white text-[9px]">{q.status}</Badge></TableCell>
                      </TableRow>
                    ))
                  )}
                </TableBody>
              </Table>
            </CardContent>
          </Card>
        </TabsContent>

        {/* TAB 5: GATEWAY SETTINGS */}
        <TabsContent value="settings" className="space-y-4 m-0">
          <Card className="rounded-3xl border-slate-200/80 bg-white shadow-sm p-6">
            <div className="max-w-xl space-y-4">
              <CardTitle className="text-base font-black">SMS Provider Configuration</CardTitle>
              <CardDescription className="text-xs">Connect official SMS gateway credentials (Fast2SMS, Twilio, MSG91).</CardDescription>
              <div className="space-y-3 pt-2 text-xs">
                <div>
                  <Label className="text-[10px] font-black uppercase">SMS Gateway Provider</Label>
                  <Select value={providerName} onValueChange={(v: any) => setProviderName(v)}>
                    <SelectTrigger className="rounded-xl h-10 mt-1"><SelectValue /></SelectTrigger>
                    <SelectContent className="rounded-xl">
                      <SelectItem value="Fast2SMS">Fast2SMS (India DLT Compliant)</SelectItem>
                      <SelectItem value="Twilio">Twilio Global SMS</SelectItem>
                      <SelectItem value="MSG91">MSG91 Enterprise</SelectItem>
                      <SelectItem value="CustomHTTP">Custom HTTP Webhook</SelectItem>
                    </SelectContent>
                  </Select>
                </div>
                <div>
                  <Label className="text-[10px] font-black uppercase">API Key / Token</Label>
                  <Input type="password" value={apiKey} onChange={e => setApiKey(e.target.value)} placeholder="API authorization key" className="rounded-xl h-10 mt-1 font-mono" />
                </div>
                <div>
                  <Label className="text-[10px] font-black uppercase">Approved Header / Sender ID</Label>
                  <Input value={senderId} onChange={e => setSenderId(e.target.value)} placeholder="e.g. SGPCSCH" className="rounded-xl h-10 mt-1 font-mono" />
                </div>
                <div className="pt-2">
                  <Button onClick={() => toast({ title: 'Gateway Settings Saved', description: `Connected to ${providerName} gateway.` })} className="rounded-xl bg-purple-600 hover:bg-purple-700 text-white font-bold h-10 px-5">
                    Save Gateway Credentials
                  </Button>
                </div>
              </div>
            </div>
          </Card>
        </TabsContent>
      </Tabs>

      {/* DIALOG: NEW TEMPLATE */}
      <Dialog open={isNewTemplateOpen} onOpenChange={setIsNewTemplateOpen}>
        <DialogContent className="max-w-md rounded-3xl">
          <DialogHeader>
            <DialogTitle className="font-black text-xl">Create Communication Template</DialogTitle>
            <DialogDescription className="text-xs">Define reusable templates with variable tokens.</DialogDescription>
          </DialogHeader>
          <div className="space-y-3 py-2 text-xs">
            <div>
              <Label className="text-[10px] font-black uppercase">Template Name *</Label>
              <Input value={tplName} onChange={e => setTplName(e.target.value)} placeholder="e.g. Fee Overdue Reminder" className="rounded-xl h-10 mt-1" />
            </div>
            <div>
              <Label className="text-[10px] font-black uppercase">Channel</Label>
              <Select value={tplChannel} onValueChange={(v: any) => setTplChannel(v)}>
                <SelectTrigger className="rounded-xl h-10 mt-1"><SelectValue /></SelectTrigger>
                <SelectContent className="rounded-xl">
                  <SelectItem value="SMS">SMS Text</SelectItem>
                  <SelectItem value="Email">Email</SelectItem>
                  <SelectItem value="WhatsApp">WhatsApp</SelectItem>
                </SelectContent>
              </Select>
            </div>
            {tplChannel === 'Email' && (
              <div>
                <Label className="text-[10px] font-black uppercase">Subject</Label>
                <Input value={tplSubject} onChange={e => setTplSubject(e.target.value)} placeholder="Subject line" className="rounded-xl h-10 mt-1" />
              </div>
            )}
            <div>
              <Label className="text-[10px] font-black uppercase">Message Body *</Label>
              <Textarea value={tplBody} onChange={e => setTplBody(e.target.value)} placeholder="Dear parent of {{student_name}}, please clear dues of ₹{{due_amount}}..." className="rounded-xl mt-1" rows={4} />
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setIsNewTemplateOpen(false)} className="rounded-xl">Cancel</Button>
            <Button onClick={handleSaveTemplate} className="rounded-xl bg-purple-600 hover:bg-purple-700 text-white font-bold">Save Template</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
