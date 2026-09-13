'use client';

import * as React from 'react';
import { useData } from '@/context/data-context';
import { 
  Inbox, Send, PenLine, ShieldCheck, MailOpen, AlertCircle, Clock, 
  CheckCircle2, XCircle, Check, Plus, UserCircle2, Mail, ExternalLink, ChevronRight
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Badge } from '@/components/ui/badge';
import { ScrollArea } from '@/components/ui/scroll-area';
import { Dialog, DialogContent, DialogTitle } from '@/components/ui/dialog';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Textarea } from '@/components/ui/textarea';
import { useToast } from '@/hooks/use-toast';
import { format } from 'date-fns';
import { OfficialCommunication, UserProfile } from '@/lib/types';

export default function CommunicationHubPage() {
  const { 
    communications, currentUserRole, isSuperAdmin, currentBranchId, 
    safeNonAdminUsers: branches, addCommunication, updateCommunication,
    currentUserProfile, rolePermissions, enabledFeatures
  } = useData();
  const { toast } = useToast();

  const isAdmin = currentUserRole === 'admin' || isSuperAdmin;
  const myEntityId = isAdmin ? 'HEAD_OFFICE' : currentBranchId;

  const [activeTab, setActiveTab] = React.useState('inbox');
  const [selectedLetter, setSelectedLetter] = React.useState<OfficialCommunication | null>(null);
  const [isComposeOpen, setIsComposeOpen] = React.useState(false);

  // Compose State
  const [newRecipientId, setNewRecipientId] = React.useState('');
  const [newCategory, setNewCategory] = React.useState<OfficialCommunication['category']>('General Memo');
  const [newSubject, setNewSubject] = React.useState('');
  const [newContent, setNewContent] = React.useState('');
  const [newLetterNo, setNewLetterNo] = React.useState('');
  const [newFileUrl, setNewFileUrl] = React.useState('');
  const [newFileName, setNewFileName] = React.useState('');
  const [newFileType, setNewFileType] = React.useState('');
  const [isSending, setIsSending] = React.useState(false);
  
  // Reply/Action State
  const [replyContent, setReplyContent] = React.useState('');
  const [isActioning, setIsActioning] = React.useState(false);

  const inbox = React.useMemo(() => {
    return (communications || [])
      .filter(c => c.recipientId === myEntityId)
      .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());
  }, [communications, myEntityId]);

  const sent = React.useMemo(() => {
    return (communications || [])
      .filter(c => c.senderId === myEntityId)
      .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());
  }, [communications, myEntityId]);

  const getEntityDetails = (entityId: string) => {
    if (!entityId) return { name: 'Unknown', email: '' };
    if (entityId === 'HEAD_OFFICE') return { name: 'Head Office (Root)', email: 'babaajapalsingh@gmail.com' };
    const branch = branches?.find((b: UserProfile) => b.uid === entityId || (b as any).id === entityId || b.branchId === entityId);
    if (branch) {
      return { 
        name: branch.displayName || branch.name || 'Branch', 
        email: branch.email || '' 
      };
    }
    return { name: 'Unknown', email: '' };
  };

  const notifyApi = async (action: string, letter: any, customSubject?: string, customContent?: string) => {
    try {
      const recipientDetails = getEntityDetails(
        action === 'send_reply' || action === 'send_approval' || action === 'send_rejection' 
          ? letter.senderId 
          : letter.recipientId
      );
      if (!recipientDetails.email) return;

      const senderDetails = getEntityDetails(myEntityId || '');

      await fetch('/api/communication/notify', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action,
          recipientEmail: recipientDetails.email,
          subject: customSubject || letter.subject,
          content: customContent || letter.content,
          senderName: senderDetails.name,
          senderEmail: senderDetails.email,
          senderGmailAccessToken: currentUserProfile?.gmailAccessToken,
        })
      });
    } catch (e) {
      console.error("Failed to notify via SMTP", e);
    }
  };

  const handleFileSelect = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setNewFileName(file.name);
    setNewFileType(file.type);
    const reader = new FileReader();
    reader.onload = (event) => {
      setNewFileUrl(event.target?.result as string);
    };
    reader.readAsDataURL(file);
  };

  const handleSend = async () => {
    if (!newRecipientId || !newSubject.trim() || !newContent.trim()) {
      toast({ variant: 'destructive', title: 'Missing Fields', description: 'Please fill all required fields.' });
      return;
    }
    
    setIsSending(true);
    try {
      const senderDetails = getEntityDetails(myEntityId || '');
      const recipientDetails = getEntityDetails(newRecipientId);

      const letterData = {
        category: newCategory,
        subject: newSubject,
        content: newContent,
        senderId: myEntityId || '',
        senderName: senderDetails.name,
        senderEmail: senderDetails.email,
        recipientId: newRecipientId,
        recipientName: recipientDetails.name,
        recipientEmail: recipientDetails.email,
        status: 'Pending Review' as const,
        letterNo: newLetterNo,
        fileUrl: newFileUrl,
        fileName: newFileName,
        fileType: newFileType,
      };

      await addCommunication(letterData);
      
      notifyApi('send_new', letterData);

      toast({ title: 'Letter Dispatched 🚀', description: 'Communication sent successfully.' });
      setIsComposeOpen(false);
      setNewSubject('');
      setNewContent('');
      setNewLetterNo('');
      setNewFileUrl('');
      setNewFileName('');
      setNewFileType('');
      setSelectedLetter(null);
      setActiveTab('sent');
    } catch (err: any) {
      toast({ variant: 'destructive', title: 'Error', description: err.message });
    } finally {
      setIsSending(false);
    }
  };

  const handleAction = async (status: OfficialCommunication['status']) => {
    if (!selectedLetter) return;
    setIsActioning(true);
    try {
      await updateCommunication(selectedLetter.id, { status });
      
      let actionType = 'send_update';
      if (status === 'Approved') actionType = 'send_approval';
      if (status === 'Rejected') actionType = 'send_rejection';

      notifyApi(actionType, selectedLetter, `Status Updated: ${status}`, `Your request for ${selectedLetter.subject} has been marked as ${status}.`);
      
      toast({ title: `Status Updated to ${status}` });
      setSelectedLetter({ ...selectedLetter, status });
    } catch (err: any) {
      toast({ variant: 'destructive', title: 'Error', description: err.message });
    } finally {
      setIsActioning(false);
    }
  };

  const handleReply = async () => {
    if (!selectedLetter || !replyContent.trim()) return;
    setIsActioning(true);
    try {
      const senderDetails = getEntityDetails(myEntityId || '');
      const newReply = {
        id: crypto.randomUUID(),
        senderId: myEntityId || '',
        senderName: senderDetails.name,
        content: replyContent,
        createdAt: new Date().toISOString()
      };

      const updatedReplies = [...(selectedLetter.replies || []), newReply];
      await updateCommunication(selectedLetter.id, { replies: updatedReplies });

      notifyApi('send_reply', selectedLetter, `RE: ${selectedLetter.subject}`, replyContent);

      toast({ title: 'Reply Sent' });
      setSelectedLetter({ ...selectedLetter, replies: updatedReplies });
      setReplyContent('');
    } catch (err: any) {
      toast({ variant: 'destructive', title: 'Error', description: err.message });
    } finally {
      setIsActioning(false);
    }
  };

  const getStatusBadge = (status: string) => {
    switch (status) {
      case 'Approved': return <Badge className="bg-emerald-500/15 text-emerald-500 border-emerald-500/20"><CheckCircle2 className="w-3 h-3 mr-1"/> Approved</Badge>;
      case 'Rejected': return <Badge className="bg-rose-500/15 text-rose-500 border-rose-500/20"><XCircle className="w-3 h-3 mr-1"/> Rejected</Badge>;
      case 'Pending Review': return <Badge className="bg-amber-500/15 text-amber-500 border-amber-500/20"><Clock className="w-3 h-3 mr-1"/> Pending</Badge>;
      default: return <Badge variant="outline">{status}</Badge>;
    }
  };

  const roleType = (isSuperAdmin ? 'superadmin' : (currentUserRole || 'user')) as 'superadmin' | 'admin' | 'branch' | 'user';
  const canSeeSlide = isSuperAdmin || (roleType === 'admin' && rolePermissions?.admin?.communication !== false) || (roleType === 'branch' && rolePermissions?.branch?.communication !== false);

  if (!canSeeSlide || !enabledFeatures?.communicationHub) {
    return (
      <div className="flex flex-col items-center justify-center py-20 text-center space-y-4">
        <div className="p-4 rounded-full bg-rose-500/10 text-rose-500">
          <AlertCircle className="h-8 w-8" />
        </div>
        <h2 className="text-xl font-black text-slate-800 dark:text-slate-200">Module Disabled</h2>
        <p className="text-sm text-slate-500 max-w-md">This slide has been globally restricted by the Institutional Command Center.</p>
      </div>
    );
  }

  return (
    <div className="h-[calc(100vh-140px)] flex flex-col space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 shrink-0">
        <div className="flex items-center gap-3">
          <div className="p-2.5 rounded-xl bg-indigo-500/10 text-indigo-500">
            <Inbox className="h-6 w-6" />
          </div>
          <div>
            <h1 className="text-2xl font-black tracking-tight text-slate-900 dark:text-slate-100">Global Communication Hub</h1>
            <p className="text-xs font-bold uppercase tracking-wider text-slate-500 mt-0.5">
              Secure Institutional Dispatch & Approval Engine
            </p>
          </div>
        </div>
        <Button onClick={() => setIsComposeOpen(true)} className="rounded-xl shadow-lg hover:scale-105 transition-transform bg-indigo-600 hover:bg-indigo-700 text-white font-black">
          <PenLine className="w-4 h-4 mr-2" /> Compose Letter
        </Button>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-12 gap-6 flex-1 min-h-0">
        
        <div className="md:col-span-4 lg:col-span-3 flex flex-col gap-4">
          <div className="p-4 rounded-3xl border bg-white/50 dark:bg-slate-950/50 backdrop-blur-xl shadow-sm">
            <div className="space-y-1">
              <button 
                onClick={() => { setActiveTab('inbox'); setSelectedLetter(null); }}
                className={`w-full flex items-center justify-between px-4 py-3 rounded-2xl transition-all ${activeTab === 'inbox' ? 'bg-indigo-500/10 text-indigo-600 dark:text-indigo-400 font-bold' : 'hover:bg-slate-100 dark:hover:bg-slate-900 text-slate-600 dark:text-slate-400 font-medium'}`}
              >
                <div className="flex items-center gap-3">
                  <Inbox className="w-4 h-4" /> 
                  <span className="text-sm">Inbox</span>
                </div>
                {inbox.filter(i => i.status === 'Pending Review').length > 0 && (
                  <Badge className="bg-indigo-600">{inbox.filter(i => i.status === 'Pending Review').length}</Badge>
                )}
              </button>
              <button 
                onClick={() => { setActiveTab('sent'); setSelectedLetter(null); }}
                className={`w-full flex items-center justify-between px-4 py-3 rounded-2xl transition-all ${activeTab === 'sent' ? 'bg-indigo-500/10 text-indigo-600 dark:text-indigo-400 font-bold' : 'hover:bg-slate-100 dark:hover:bg-slate-900 text-slate-600 dark:text-slate-400 font-medium'}`}
              >
                <div className="flex items-center gap-3">
                  <Send className="w-4 h-4" /> 
                  <span className="text-sm">Sent Items</span>
                </div>
              </button>
            </div>
          </div>
          
          <div className="flex-1 p-5 rounded-3xl border bg-white/50 dark:bg-slate-950/50 backdrop-blur-xl shadow-sm overflow-hidden flex flex-col">
            <h3 className="text-xs font-black uppercase tracking-wider text-slate-500 mb-4">Institutional Directory</h3>
            <ScrollArea className="flex-1 -mx-2 px-2">
              <div className="space-y-2">
                <div className="flex items-center gap-3 p-3 rounded-xl bg-slate-100 dark:bg-slate-900 border">
                  <ShieldCheck className="w-8 h-8 text-amber-500 p-1.5 bg-white dark:bg-slate-800 rounded-lg shadow-sm" />
                  <div className="min-w-0">
                    <p className="text-xs font-black text-slate-800 dark:text-slate-200 truncate">Head Office (Root)</p>
                    <p className="text-[10px] text-slate-500 truncate">babaajapalsingh@gmail.com</p>
                  </div>
                </div>
                {branches?.map((b: UserProfile) => (
                  <div key={b.id} className="flex items-center gap-3 p-3 rounded-xl border border-transparent hover:border-slate-200 dark:hover:border-slate-800 transition-colors">
                    <UserCircle2 className="w-8 h-8 text-indigo-500 p-1.5 bg-indigo-500/10 rounded-lg" />
                    <div className="min-w-0">
                      <p className="text-xs font-bold text-slate-700 dark:text-slate-300 truncate">{b.name || 'Branch'}</p>
                      <p className="text-[10px] text-slate-500 truncate">{b.email || 'No Email'}</p>
                    </div>
                  </div>
                ))}
              </div>
            </ScrollArea>
          </div>
        </div>

        <div className="md:col-span-8 lg:col-span-9 flex flex-col rounded-3xl border bg-white dark:bg-slate-950 shadow-lg overflow-hidden relative">
          
          {!selectedLetter ? (
            <div className="flex-1 flex flex-col min-h-0">
              <div className="p-4 md:p-6 border-b bg-slate-50/50 dark:bg-slate-900/20 shrink-0">
                <h2 className="text-lg font-black tracking-tight">{activeTab === 'inbox' ? 'Institutional Inbox' : 'Dispatched Letters'}</h2>
                <p className="text-xs text-muted-foreground">{activeTab === 'inbox' ? 'Letters awaiting your review.' : 'Letters you have sent.'}</p>
              </div>
              <ScrollArea className="flex-1">
                <div className="divide-y divide-slate-100 dark:divide-slate-800/50">
                  {(activeTab === 'inbox' ? inbox : sent).map(letter => (
                    <div 
                      key={letter.id} 
                      onClick={() => setSelectedLetter(letter)}
                      className="p-4 md:p-5 hover:bg-slate-50 dark:hover:bg-slate-900/50 cursor-pointer transition-colors group"
                    >
                      <div className="flex items-start justify-between gap-4">
                        <div className="flex-1 min-w-0">
                          <div className="flex items-center gap-2 mb-1">
                            <span className="text-xs font-black uppercase tracking-wider text-indigo-600 dark:text-indigo-400">
                              {activeTab === 'inbox' ? letter.senderName : letter.recipientName}
                            </span>
                            <span className="text-xs text-slate-400">• {format(new Date(letter.createdAt), 'MMM d, yyyy HH:mm')}</span>
                          </div>
                          <h4 className="text-sm font-bold text-slate-800 dark:text-slate-200 truncate group-hover:text-indigo-600 transition-colors">
                            {letter.subject}
                          </h4>
                          <p className="text-xs text-slate-500 mt-1 line-clamp-1">{letter.content}</p>
                        </div>
                        <div className="shrink-0 flex flex-col items-end gap-2">
                          {getStatusBadge(letter.status)}
                          <Badge variant="outline" className="text-[9px] uppercase tracking-wider">{letter.category}</Badge>
                        </div>
                      </div>
                    </div>
                  ))}
                  {(activeTab === 'inbox' ? inbox : sent).length === 0 && (
                    <div className="p-12 text-center text-slate-400">
                      <MailOpen className="w-12 h-12 mx-auto mb-3 opacity-20" />
                      <p className="text-sm font-medium">No letters found in this folder.</p>
                    </div>
                  )}
                </div>
              </ScrollArea>
            </div>
          ) : (
            <div className="flex-1 flex flex-col min-h-0 relative">
              <div className="p-4 md:p-6 border-b bg-white dark:bg-slate-950 shrink-0 sticky top-0 z-10 shadow-sm flex items-start justify-between gap-4">
                <div className="flex-1 min-w-0">
                  <button onClick={() => setSelectedLetter(null)} className="text-xs font-bold text-indigo-600 hover:underline mb-2 flex items-center gap-1">
                    <ChevronRight className="w-3 h-3 rotate-180" /> Back to list
                  </button>
                  <h2 className="text-xl font-black text-slate-800 dark:text-slate-100">{selectedLetter.subject}</h2>
                  <div className="flex items-center gap-3 mt-3">
                    {getStatusBadge(selectedLetter.status)}
                    <Badge variant="outline">{selectedLetter.category}</Badge>
                    <span className="text-xs font-medium text-slate-500">{format(new Date(selectedLetter.createdAt), 'PPpp')}</span>
                  </div>
                </div>
                
                {activeTab === 'inbox' && selectedLetter.status === 'Pending Review' && isAdmin && (
                  <div className="flex gap-2">
                    <Button onClick={() => handleAction('Approved')} disabled={isActioning} size="sm" className="bg-emerald-600 hover:bg-emerald-700 text-white rounded-xl shadow-sm">
                      <Check className="w-4 h-4 mr-1.5" /> Approve
                    </Button>
                    <Button onClick={() => handleAction('Rejected')} disabled={isActioning} size="sm" variant="destructive" className="rounded-xl shadow-sm">
                      <XCircle className="w-4 h-4 mr-1.5" /> Reject
                    </Button>
                  </div>
                )}
              </div>

              <ScrollArea className="flex-1 bg-slate-50/50 dark:bg-slate-900/20 p-4 md:p-6">
                <div className="max-w-3xl mx-auto space-y-6">
                  
                  <div className="bg-white dark:bg-slate-900 rounded-3xl p-6 shadow-sm border">
                    <div className="flex items-center justify-between mb-6 pb-6 border-b">
                      <div>
                        <p className="text-xs font-black uppercase tracking-wider text-slate-400">From</p>
                        <p className="text-sm font-bold mt-1 text-slate-800 dark:text-slate-200">{selectedLetter.senderName}</p>
                        <p className="text-xs text-slate-500">{selectedLetter.senderEmail}</p>
                      </div>
                      <div className="text-right">
                        <p className="text-xs font-black uppercase tracking-wider text-slate-400">To</p>
                        <p className="text-sm font-bold mt-1 text-slate-800 dark:text-slate-200">{selectedLetter.recipientName}</p>
                        <p className="text-xs text-slate-500">{selectedLetter.recipientEmail}</p>
                      </div>
                    </div>
                    <div className="prose prose-sm dark:prose-invert max-w-none whitespace-pre-wrap">
                      {selectedLetter.content}
                    </div>
                  </div>

                  {selectedLetter.replies?.map(reply => (
                    <div key={reply.id} className={`flex ${reply.senderId === myEntityId ? 'justify-end' : 'justify-start'}`}>
                      <div className={`max-w-[85%] rounded-3xl p-5 shadow-sm border ${reply.senderId === myEntityId ? 'bg-indigo-600 text-white border-indigo-700' : 'bg-white dark:bg-slate-900 text-slate-800 dark:text-slate-200'}`}>
                        <div className="flex items-center justify-between gap-4 mb-2">
                          <span className="text-xs font-black">{reply.senderName}</span>
                          <span className={`text-[10px] ${reply.senderId === myEntityId ? 'text-indigo-200' : 'text-slate-400'}`}>{format(new Date(reply.createdAt), 'MMM d, HH:mm')}</span>
                        </div>
                        <p className="text-sm whitespace-pre-wrap">{reply.content}</p>
                      </div>
                    </div>
                  ))}

                  {selectedLetter.status !== 'Closed' && (
                    <div className="bg-white dark:bg-slate-900 rounded-3xl p-4 shadow-sm border flex items-end gap-3 mt-8">
                      <div className="flex-1">
                        <Textarea 
                          placeholder="Type a reply or request more info..." 
                          value={replyContent}
                          onChange={e => setReplyContent(e.target.value)}
                          className="min-h-[80px] resize-none border-0 focus-visible:ring-0 px-2 py-3 bg-transparent text-sm"
                        />
                      </div>
                      <Button onClick={handleReply} disabled={isActioning || !replyContent.trim()} className="rounded-xl h-10 px-5 shrink-0 bg-slate-900 dark:bg-white text-white dark:text-slate-900 font-bold hover:scale-105 transition-transform">
                        <Send className="w-4 h-4 mr-2" /> Send Reply
                      </Button>
                    </div>
                  )}

                </div>
              </ScrollArea>
            </div>
          )}

        </div>
      </div>

      <Dialog open={isComposeOpen} onOpenChange={setIsComposeOpen}>
        <DialogContent className="sm:max-w-[600px] p-0 overflow-hidden bg-slate-50 dark:bg-slate-950 border-0 rounded-3xl">
          <div className="p-6 md:p-8 bg-white dark:bg-slate-900 border-b">
            <DialogTitle className="text-2xl font-black tracking-tight text-slate-900 dark:text-slate-100 mb-1">Compose Official Letter</DialogTitle>
            <p className="text-sm text-slate-500">Dispatch a secure communication to another office.</p>
          </div>
          
          <div className="p-6 md:p-8 space-y-6">
            <div className="grid grid-cols-2 gap-4">
              <div className="space-y-2">
                <label className="text-xs font-black uppercase tracking-wider text-slate-500">To (Recipient)</label>
                <Select value={newRecipientId} onValueChange={setNewRecipientId}>
                  <SelectTrigger className="h-11 rounded-xl bg-white dark:bg-slate-950 font-medium border-slate-200 dark:border-slate-800">
                    <SelectValue placeholder="Select Office..." />
                  </SelectTrigger>
                  <SelectContent>
                    {!isAdmin && <SelectItem value="HEAD_OFFICE" className="font-bold text-amber-600">Head Office (Root)</SelectItem>}
                    {branches?.filter((b: UserProfile) => b.id !== myEntityId).map((b: UserProfile) => (
                      <SelectItem key={b.id || crypto.randomUUID()} value={b.id || ''}>{b.name || 'Branch'}</SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-2">
                <label className="text-xs font-black uppercase tracking-wider text-slate-500">Letter Category</label>
                <Select value={newCategory} onValueChange={(v: any) => setNewCategory(v)}>
                  <SelectTrigger className="h-11 rounded-xl bg-white dark:bg-slate-950 font-medium border-slate-200 dark:border-slate-800">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="Purchasing Approval">Purchasing Approval</SelectItem>
                    <SelectItem value="Appointment Letter">Appointment Letter</SelectItem>
                    <SelectItem value="Leave Forwarding">Leave Forwarding</SelectItem>
                    <SelectItem value="Notice">Official Notice</SelectItem>
                    <SelectItem value="General Memo">General Memo</SelectItem>
                  </SelectContent>
                </Select>
              </div>
            </div>

            <div className="grid grid-cols-2 gap-4">
              <div className="space-y-2">
                <label className="text-xs font-black uppercase tracking-wider text-slate-500">Letter No (Optional)</label>
                <Input placeholder="e.g. SGPC/2026/001" value={newLetterNo} onChange={e => setNewLetterNo(e.target.value)} className="h-11 rounded-xl bg-slate-50 dark:bg-slate-900 border-slate-200" />
              </div>
              <div className="space-y-2">
                <label className="text-xs font-black uppercase tracking-wider text-slate-500">Subject</label>
                <Input placeholder="Brief summary of the letter..." value={newSubject} onChange={e => setNewSubject(e.target.value)} className="h-11 rounded-xl bg-slate-50 dark:bg-slate-900 border-slate-200" />
              </div>
            </div>

            <div className="space-y-2">
              <label className="text-xs font-black uppercase tracking-wider text-slate-500">Letter Content</label>
              <Textarea 
                value={newContent} onChange={e => setNewContent(e.target.value)}
                placeholder="Type your official request or memo here..."
                className="min-h-[160px] rounded-xl bg-white dark:bg-slate-950 font-medium border-slate-200 dark:border-slate-800 resize-none p-4"
              />
            </div>

            <div className="space-y-2">
              <label className="text-xs font-black uppercase tracking-wider text-slate-500">Attach Scanned Letter (PDF/Image)</label>
              <Input 
                type="file" 
                accept="image/*,application/pdf"
                onChange={handleFileSelect} 
                className="h-11 rounded-xl bg-slate-50 dark:bg-slate-900 border-slate-200 cursor-pointer pt-2" 
              />
            </div>
          </div>
          
          <div className="p-6 border-t bg-white dark:bg-slate-900 flex justify-end gap-3">
            <Button variant="outline" onClick={() => setIsComposeOpen(false)} className="rounded-xl h-11 px-6 font-bold">Cancel</Button>
            <Button onClick={handleSend} disabled={isSending} className="rounded-xl h-11 px-8 font-black bg-indigo-600 hover:bg-indigo-700 text-white shadow-lg hover:scale-105 transition-transform">
              <Send className="w-4 h-4 mr-2" /> Dispatch Now
            </Button>
          </div>
        </DialogContent>
      </Dialog>
    </div>
  );
}
