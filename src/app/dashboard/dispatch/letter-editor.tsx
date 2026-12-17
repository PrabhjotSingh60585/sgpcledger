
'use client';

import * as React from 'react';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Badge } from '@/components/ui/badge';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Bold, Italic, Underline, AlignLeft, AlignCenter, AlignJustify, Printer, Save, RotateCcw, List, ListOrdered, AlignRight, Settings2, Type, MoveVertical, CalendarIcon, User, FileText, Hash, CalendarDays, X } from 'lucide-react';
import type { DispatchLetter } from '@/lib/types';
import { format, isValid } from 'date-fns';
import { Slider } from '@/components/ui/slider';
import { Switch } from '@/components/ui/switch';
import { Separator } from '@/components/ui/separator';
import { cn } from '@/lib/utils';
import { Textarea } from '@/components/ui/textarea';
import { useToast } from '@/hooks/use-toast';
import { useData } from '@/context/data-context';
import jsPDF from 'jspdf';
import { generateSecurePdf } from '@/lib/secure-export';
import { firestore } from '@/firebase/firebase';
import {
  uploadApprovedSalaryToDriveAction,
  createGoogleCalendarEventAction,
  exportLetterToGoogleDocsAction,
  createGoogleTaskAction,
  saveGoogleNoteAction,
} from '@/app/actions';
import { Cloud, Calendar, Check, AlertCircle, CheckSquare, StickyNote, ExternalLink } from 'lucide-react';

interface LetterEditorProps {
  initialLetter: DispatchLetter | null;
  onSave: (data: any) => void;
  onCancel: () => void;
}

const FONT_FAMILIES = [
  { label: 'Anmol Lipi (Punjabi)', value: "'Anmol Lipi', 'Raavi', 'Gurmukhi MN', sans-serif" },
  { label: 'Raavi (Punjabi)', value: "'Raavi', 'Gurmukhi MN', sans-serif" },
  { label: 'Times New Roman', value: "'Times New Roman', serif" },
  { label: 'Arial', value: 'Arial, sans-serif' },
  { label: 'Verdana', value: 'Verdana, sans-serif' },
];

const FONT_SIZES = ['10pt', '11pt', '12pt', '14pt', '16pt', '18pt', '20pt'];
const LINE_HEIGHTS = ['1.0', '1.15', '1.2', '1.5', '2.0'];

const PUNJABI_MAP: Record<string, string> = {
  'a': 'ਅ', 'A': 'ਆ', 'b': 'ਬ', 'B': 'ਭ', 'c': 'ਚ', 'C': 'ਛ', 'd': 'ਦ', 'D': 'ਧ',
  'e': 'ੲ', 'E': 'ਏ', 'f': 'ਫ', 'F': 'ਫ਼', 'g': 'ਗ', 'G': 'ਘ', 'h': 'ਹ', 'H': '੍ਹ',
  'i': 'ਿ', 'I': 'ੀ', 'j': 'ਜ', 'J': 'ਝ', 'k': 'ਕ', 'K': 'ਖ', 'l': 'ਲ', 'L': 'ਲ਼',
  'm': 'ਮ', 'M': 'ੰ', 'n': 'ਨ', 'N': 'ਣ', 'o': 'ਓ', 'O': 'ੌ', 'p': 'ਪ', 'P': 'ਫ',
  'q': 'ਤ', 'Q': 'ਥ', 'r': 'ਰ', 'R': 'ੜ', 's': 'ਸ', 'S': 'ਸ਼', 't': 'ਟ', 'T': 'ਠ',
  'u': 'ੁ', 'U': 'ੂ', 'v': 'ਵ', 'V': 'ਭ', 'w': 'ਵ', 'W': 'ਾਂ', 'x': 'ਣ', 'X': 'ਯ',
  'y': 'ਯ', 'Y': '੍ਯ', 'z': 'ਜ਼', 'Z': 'ਜ਼', '[': 'ੌ', ']': 'ੋ', '\\': 'ਞ', ';': 'ੋ',
  "'": 'ੌ', '`': 'ੱ', '1': '੧', '2': '੨', '3': '੩', '4': '੪', '5': '੫', '6': '੬',
  '7': '੭', '8': '੮', '9': '੯', '0': '੦', '-': '-', '=': '=', ',': ',', '.': '.', '/': '/'
};

export function LetterEditor({ initialLetter, onSave, onCancel }: LetterEditorProps) {
  const { toast } = useToast();
  const { dispatchLetters, currentUserProfile, safeNonAdminUsers, currentUser, branches } = useData();
  const [recipient, setRecipient] = React.useState('');
  const [internalRecipientId, setInternalRecipientId] = React.useState('none');
  const [subject, setSubject] = React.useState('');
  const [content, setContent] = React.useState('');
  const [date, setDate] = React.useState(new Date().toISOString().split('T')[0]);
  const [dispatchNo, setDispatchNo] = React.useState('REF/2026/XXX');
  
  const [dispatchLabel, setDispatchLabel] = React.useState('Ref. No.:');
  const [dateLabel, setDateLabel] = React.useState('Date:');
  const [toLabel, setToLabel] = React.useState('To,');
  const [subjectLabel, setSubjectLabel] = React.useState('Subject:');

  const [fontFamily, setFontFamily] = React.useState(FONT_FAMILIES[0].value);
  const [fontSize, setFontSize] = React.useState('12pt');
  const [lineHeight, setLineHeight] = React.useState('1.5');
  const [topMargin, setTopMargin] = React.useState('25');
  const [sideMargin, setSideMargin] = React.useState('25');
  const [headerSpacing, setHeaderSpacing] = React.useState('20');
  const [recipientSpacing, setRecipientSpacing] = React.useState('20');
  const [subjectSpacing, setSubjectSpacing] = React.useState('15');
  const [bodySpacing, setBodySpacing] = React.useState('0');
  const [language, setLanguage] = React.useState<'English' | 'Punjabi'>('Punjabi');
  const [punjabiTyping, setPunjabiTyping] = React.useState(true);
  const [isSubmitting, setIsSubmitting] = React.useState(false);

  const [showLetterHead, setShowLetterHead] = React.useState(true);
  const [customLetterheadImage, setCustomLetterheadImage] = React.useState<string>('');
  const [showSignatureLines, setShowSignatureLines] = React.useState(true);
  
  const [headerOrgName, setHeaderOrgName] = React.useState('SHIROMANI GURDWARA PARBANDHAK COMMITTEE');
  const [headerBranchDetails, setHeaderBranchDetails] = React.useState('OFFICE OF THE SECRETARY / BRANCH MANAGER');
  const [headerAddress, setHeaderAddress] = React.useState('Golden Temple Complex, Amritsar, Punjab');
  const [headerContact, setHeaderContact] = React.useState('Contact: +91-183-2553957 | Email: info@sgpc.net');
  const [branchLogo, setBranchLogo] = React.useState<string>('');
  const [useBranchLogo, setUseBranchLogo] = React.useState<boolean>(true);

  const [signeeLeft, setSigneeLeft] = React.useState('Accountant');
  const [signeeCenter, setSigneeCenter] = React.useState('Principal');
  const [signeeRight, setSigneeRight] = React.useState('Secretary');

  // Purpose & Workflow Integration
  const [communicationPurpose, setCommunicationPurpose] = React.useState<string>('General Correspondence');
  const [requestSubcategory, setRequestSubcategory] = React.useState<string>('');
  const [priority, setPriority] = React.useState<string>('Routine');
  const [requiredAction, setRequiredAction] = React.useState<string>('');
  const [dueDate, setDueDate] = React.useState<string>('');
  
  // Purchase Fields
  const [purchaseItem, setPurchaseItem] = React.useState<string>('');
  const [purchaseQty, setPurchaseQty] = React.useState<number>(1);
  const [purchaseEstAmount, setPurchaseEstAmount] = React.useState<number>(0);
  const [purchaseBudgetHead, setPurchaseBudgetHead] = React.useState<string>('General Operational Fund');
  
  // Duty Fields
  const [dutyType, setDutyType] = React.useState<string>('Institutional Inspection');
  const [dutyStaff, setDutyStaff] = React.useState<string>('');
  const [dutyStartDate, setDutyStartDate] = React.useState<string>(new Date().toISOString().split('T')[0]);
  const [dutyEndDate, setDutyEndDate] = React.useState<string>('');
  const [dutyDestination, setDutyDestination] = React.useState<string>('Sri Amritsar');

  // Available Branch Letterheads
  const [branchLetterheads, setBranchLetterheads] = React.useState<any[]>([]);
  const [selectedLetterheadId, setSelectedLetterheadId] = React.useState<string>('default');

  React.useEffect(() => {
    // Fetch authorized branch letterhead
    const fetchLetterhead = async () => {
      try {
        const bId = currentUserProfile?.branchId || '';
        const res = await fetch(`/api/communication/letterhead?branchId=${bId}`);
        if (res.ok) {
          const d = await res.json();
          if (d.letterheads && d.letterheads.length > 0) {
            setBranchLetterheads(d.letterheads);
            const active = d.letterheads.find((l: any) => l.isActive) || d.letterheads[0];
            setSelectedLetterheadId(active.id);
            if (active.templateType === 'custom_image' && active.letterheadImageUrl) {
              setCustomLetterheadImage(active.letterheadImageUrl);
            }
            if (active.orgName) setHeaderOrgName(active.orgName);
            if (active.branchDetails) setHeaderBranchDetails(active.branchDetails);
            if (active.address) setHeaderAddress(active.address);
            if (active.contact) setHeaderContact(active.contact);
            if (active.topMargin) setTopMargin(String(active.topMargin));
            if (active.leftMargin) setSideMargin(String(active.leftMargin));
          }
        }
      } catch (_) {}
    };
    fetchLetterhead();
  }, [currentUserProfile]);

  const [isDictating, setIsDictating] = React.useState(false);
  const [dictationLanguage, setDictationLanguage] = React.useState<'en-IN' | 'pa-Guru-IN'>('pa-Guru-IN');
  const recognitionRef = React.useRef<any>(null);

  const startDictation = () => {
    const SpeechRecognition = (window as any).SpeechRecognition || (window as any).webkitSpeechRecognition;
    if (!SpeechRecognition) {
      toast({
        variant: 'destructive',
        title: 'Not Supported',
        description: 'Voice dictation is not supported in this browser environment.'
      });
      return;
    }
    const rec = new SpeechRecognition();
    rec.continuous = true;
    rec.interimResults = false;
    rec.lang = dictationLanguage;
    rec.onstart = () => {
      setIsDictating(true);
      toast({ title: 'Listening...', description: `Speak in ${dictationLanguage === 'pa-Guru-IN' ? 'Punjabi' : 'English'}.` });
    };
    rec.onerror = (event: any) => {
      console.error(event.error);
      setIsDictating(false);
    };
    rec.onend = () => {
      setIsDictating(false);
    };
    rec.onresult = (event: any) => {
      const text = event.results[event.results.length - 1][0].transcript;
      if (editorRef.current) {
        editorRef.current.focus();
        document.execCommand('insertText', false, text + ' ');
        setContent(editorRef.current.innerHTML);
      }
    };
    recognitionRef.current = rec;
    rec.start();
  };

  const stopDictation = () => {
    if (recognitionRef.current) {
      recognitionRef.current.stop();
    }
    setIsDictating(false);
  };

  const [isUploadingToDrive, setIsUploadingToDrive] = React.useState(false);
  const [reminderDate, setReminderDate] = React.useState(new Date().toISOString().split('T')[0]);
  const [reminderTime, setReminderTime] = React.useState('10:00');
  const [reminderTitle, setReminderTitle] = React.useState('');
  const [reminderDescription, setReminderDescription] = React.useState('');
  const [isSchedulingCalendar, setIsSchedulingCalendar] = React.useState(false);

  React.useEffect(() => {
    setReminderTitle(`Follow up: Letter ${dispatchNo}`);
    setReminderDescription(`Action follow-up for letter regarding: ${subject || 'No Subject'}`);
  }, [dispatchNo, subject]);

  const generateCurrentPdfBase64 = async (): Promise<string> => {
    const doc = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' });
    const top = parseInt(topMargin || '25');
    const side = parseInt(sideMargin || '25');
    const headerGap = parseInt(headerSpacing || '20');
    const recipientGap = parseInt(recipientSpacing || '20');
    const subjectGap = parseInt(subjectSpacing || '15');
    const bodyGap = parseInt(bodySpacing || '0');

    let currentY = top;

    // Draw Letterhead if enabled
    if (showLetterHead) {
      if (customLetterheadImage) {
        // Draw the custom image
        const imgWidth = 210 - (2 * side);
        const imgHeight = 35; // Default height for letterhead
        try {
          doc.addImage(customLetterheadImage, 'PNG', side, currentY, imgWidth, imgHeight);
        } catch {
          // fallback if format differs
        }
        currentY += imgHeight + 5;
      } else {
        if (useBranchLogo && branchLogo) {
          try {
            // Draw branch logo on the left or top-center
            doc.addImage(branchLogo, 'PNG', side, currentY - 2, 18, 18);
          } catch {
            // ignore if svg or unsupported format
          }
        }
        doc.setFont('times', 'bold');
        doc.setFontSize(14);
        doc.setTextColor(184, 144, 28); // gold
        doc.text(headerOrgName, 105, currentY, { align: 'center' });
        
        doc.setFont('helvetica', 'bold');
        doc.setFontSize(9);
        doc.setTextColor(71, 85, 105);
        currentY += 5;
        doc.text(headerBranchDetails, 105, currentY, { align: 'center' });
        
        doc.setFont('helvetica', 'normal');
        doc.setFontSize(8);
        doc.setTextColor(100, 116, 139);
        currentY += 4;
        doc.text(headerAddress, 105, currentY, { align: 'center' });
        currentY += 4;
        doc.text(headerContact, 105, currentY, { align: 'center' });
        
        currentY += 2;
        doc.setDrawColor(212, 175, 55); // gold
        doc.setLineWidth(0.5);
        doc.line(side, currentY, 210 - side, currentY);
        currentY += 6;
      }
    }

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(10);
    doc.setTextColor(0, 0, 0);
    doc.text(`${dispatchLabel} ${dispatchNo}`, side, currentY, { align: 'left' });
    doc.text(`${dateLabel} ${format(new Date(date), 'dd/MM/yyyy')}`, 210 - side, currentY, { align: 'right' });

    currentY += headerGap;
    doc.text(toLabel, side, currentY);
    const recipientLines = doc.splitTextToSize(recipient, 210 - (2 * side));
    doc.text(recipientLines, side, currentY + 5);

    currentY += 5 + (recipientLines.length * 5) + recipientGap;
    doc.setFont('helvetica', 'bold');
    doc.text(`${subjectLabel} ${subject}`, side, currentY);
    doc.setLineWidth(0.5);
    doc.line(side, currentY + 1, side + doc.getTextWidth(`${subjectLabel} ${subject}`), currentY + 1);

    doc.setFont('helvetica', 'normal');
    doc.setFontSize(parseInt(fontSize || '12') || 12);
    currentY += subjectGap + bodyGap;

    const cleanText = (editorRef.current?.innerHTML || content || '').replace(/<[^>]*>/g, '\n').replace(/\n\s*\n/g, '\n');
    const bodyLines = doc.splitTextToSize(cleanText, 210 - (2 * side));
    doc.text(bodyLines, side, currentY, { lineHeightFactor: parseFloat(lineHeight || '1.5') || 1.5, align: 'justify' });

    // Signatures
    if (showSignatureLines) {
      const sigY = 297 - 35;
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(10);
      doc.text(signeeLeft, side + 15, sigY, { align: 'center' });
      doc.text(signeeCenter, 105, sigY, { align: 'center' });
      doc.text(signeeRight, 210 - side - 15, sigY, { align: 'center' });
    }

    const dataUri = await generateSecurePdf(
      firestore,
      doc,
      'Document Export',
      currentUser?.uid || 'Unknown',
      currentUserProfile?.branchId || 'Unknown',
      { approvalStatus: 'Draft' }
    );
    doc.output('datauristring');
    return dataUri.split(',')[1];
  };

  const handleUploadToDrive = async () => {
    if (!currentUserProfile?.gmailAuthorized) {
      toast({ variant: 'destructive', title: 'Google Auth Required', description: 'Please connect your Google Account first.' });
      return;
    }
    setIsUploadingToDrive(true);
    try {
      const fileBase64 = await generateCurrentPdfBase64();
      const fileName = `Letter_${dispatchNo.replace(/\//g, '_')}.pdf`;
      const { success, fileId, error } = await uploadApprovedSalaryToDriveAction({
        accessToken: currentUserProfile.gmailAccessToken || '',
        fileName,
        fileBase64
      });
      if (success) {
        toast({ title: 'Success', description: 'Letter PDF has been uploaded to Google Drive!' });
      } else {
        throw new Error(error || 'Failed to upload file.');
      }
    } catch (e: unknown) {
      toast({ variant: 'destructive', title: 'Upload Failed', description: (e instanceof Error ? e.message : String(e)) || 'Google Drive API failure.' });
    } finally {
      setIsUploadingToDrive(false);
    }
  };

  const handleScheduleReminder = async () => {
    if (!currentUserProfile?.gmailAuthorized) {
      toast({ variant: 'destructive', title: 'Google Auth Required', description: 'Please connect your Google Account first.' });
      return;
    }
    if (!reminderTitle.trim()) {
      toast({ variant: 'destructive', title: 'Title Required', description: 'Please enter a reminder title.' });
      return;
    }
    setIsSchedulingCalendar(true);
    try {
      const { success, eventId, error } = await createGoogleCalendarEventAction({
        accessToken: currentUserProfile.gmailAccessToken || '',
        title: reminderTitle,
        description: reminderDescription,
        dateStr: reminderDate,
        timeStr: reminderTime
      });
      if (success) {
        toast({ title: 'Reminder Scheduled', description: 'Google Calendar Event created successfully!' });
      } else {
        throw new Error(error || 'Failed to create event.');
      }
    } catch (e: unknown) {
      toast({ variant: 'destructive', title: 'Scheduling Failed', description: (e instanceof Error ? e.message : String(e)) || 'Google Calendar API failure.' });
    } finally {
      setIsSchedulingCalendar(false);
    }
  };

  const [isExportingDocs, setIsExportingDocs] = React.useState(false);
  const [createdDocUrl, setCreatedDocUrl] = React.useState<string | null>(null);

  const [taskTitle, setTaskTitle] = React.useState('');
  const [taskDueDate, setTaskDueDate] = React.useState(new Date(Date.now() + 3 * 86400000).toISOString().split('T')[0]);
  const [isCreatingTask, setIsCreatingTask] = React.useState(false);

  const [noteTitle, setNoteTitle] = React.useState('');
  const [isSavingNote, setIsSavingNote] = React.useState(false);
  const [savedNoteUrl, setSavedNoteUrl] = React.useState<string | null>(null);

  React.useEffect(() => {
    setTaskTitle(`Action: Letter ${dispatchNo} - ${subject || 'Follow-up'}`);
    setNoteTitle(`Letter Note: ${dispatchNo} - ${subject || 'Dispatch'}`);
  }, [dispatchNo, subject]);

  const handleExportToDocs = async () => {
    if (!currentUserProfile?.gmailAuthorized) {
      toast({ variant: 'destructive', title: 'Google Auth Required', description: 'Please connect your Google Account first.' });
      return;
    }
    setIsExportingDocs(true);
    try {
      const plainContent = editorRef.current?.innerText || initialLetter?.content || '';
      const res = await exportLetterToGoogleDocsAction({
        accessToken: currentUserProfile.gmailAccessToken || '',
        branchId: currentUserProfile?.branchId || 'central',
        title: `SGPC Official Letter ${dispatchNo} - ${subject || 'Correspondence'}`,
        contentText: `SHIROMANI GURDWARA PARBANDHAK COMMITTEE\n${headerOrgName}\n\nRef No: ${dispatchNo}\nDate: ${date}\nTo: ${recipient}\nSubject: ${subject}\n\n${plainContent}\n\n${signeeLeft ? `\n\n${signeeLeft}` : ''}${signeeRight ? `\t\t\t${signeeRight}` : ''}`,
      });
      if (res.success && res.documentUrl) {
        setCreatedDocUrl(res.documentUrl);
        toast({ title: 'Google Doc Created', description: 'Letter successfully exported to Google Docs!' });
        window.open(res.documentUrl, '_blank');
      } else {
        throw new Error(res.error || 'Failed to export to Google Docs');
      }
    } catch (e: unknown) {
      toast({ variant: 'destructive', title: 'Google Docs Export Failed', description: (e instanceof Error ? e.message : String(e)) || 'API error.' });
    } finally {
      setIsExportingDocs(false);
    }
  };

  const handleCreateTask = async () => {
    if (!currentUserProfile?.gmailAuthorized) {
      toast({ variant: 'destructive', title: 'Google Auth Required', description: 'Please connect your Google Account first.' });
      return;
    }
    if (!taskTitle.trim()) {
      toast({ variant: 'destructive', title: 'Task Title Required', description: 'Please enter a task title.' });
      return;
    }
    setIsCreatingTask(true);
    try {
      const res = await createGoogleTaskAction({
        accessToken: currentUserProfile.gmailAccessToken || '',
        branchId: currentUserProfile?.branchId || 'central',
        title: taskTitle,
        notes: `Letter Ref: ${dispatchNo}\nRecipient: ${recipient}\nSubject: ${subject}`,
        dueDate: taskDueDate,
      });
      if (res.success) {
        toast({ title: 'Google Task Created', description: 'Follow-up task scheduled successfully!' });
      } else {
        throw new Error(res.error || 'Failed to create Google Task');
      }
    } catch (e: unknown) {
      toast({ variant: 'destructive', title: 'Google Task Failed', description: (e instanceof Error ? e.message : String(e)) || 'API error.' });
    } finally {
      setIsCreatingTask(false);
    }
  };

  const handleSaveNote = async () => {
    if (!currentUserProfile?.gmailAuthorized) {
      toast({ variant: 'destructive', title: 'Google Auth Required', description: 'Please connect your Google Account first.' });
      return;
    }
    setIsSavingNote(true);
    try {
      const plainContent = editorRef.current?.innerText || initialLetter?.content || '';
      const res = await saveGoogleNoteAction({
        accessToken: currentUserProfile.gmailAccessToken || '',
        branchId: currentUserProfile?.branchId || 'central',
        title: noteTitle || `Letter_${dispatchNo}`,
        noteContent: `Dispatch Ref: ${dispatchNo}\nSubject: ${subject}\nTo: ${recipient}\nDate: ${date}\n\nContent:\n${plainContent}`,
      });
      if (res.success && res.noteUrl) {
        setSavedNoteUrl(res.noteUrl);
        toast({ title: 'Google Note Saved', description: 'Letter note saved to Google Keep / Drive!' });
      } else {
        throw new Error(res.error || 'Failed to save note');
      }
    } catch (e: unknown) {
      toast({ variant: 'destructive', title: 'Note Save Failed', description: (e instanceof Error ? e.message : String(e)) || 'API error.' });
    } finally {
      setIsSavingNote(false);
    }
  };

  const editorRef = React.useRef<HTMLDivElement>(null);

  React.useEffect(() => {
    if (initialLetter) {
      setRecipient(initialLetter.recipient || '');
      setInternalRecipientId(initialLetter.internalRecipientId || 'none');
      setSubject(initialLetter.subject || '');
      setDate(initialLetter.date ? initialLetter.date.split('T')[0] : new Date().toISOString().split('T')[0]);
      setDispatchNo(initialLetter.dispatchNo || '');
      setDispatchLabel(initialLetter.dispatchLabel || 'Ref. No.:');
      setDateLabel(initialLetter.dateLabel || 'Date:');
      setToLabel(initialLetter.toLabel || 'To,');
      setSubjectLabel(initialLetter.subjectLabel || 'Subject:');
      setLanguage(initialLetter.language || 'Punjabi');
      setFontFamily(initialLetter.fontFamily || FONT_FAMILIES[0].value);
      setFontSize(initialLetter.fontSize || '12pt');
      setLineHeight(initialLetter.lineHeight || '1.5');
      setTopMargin(initialLetter.topMargin || '25');
      setSideMargin(initialLetter.sideMargin || '25');
      setHeaderSpacing(initialLetter.headerSpacing || '20');
      setRecipientSpacing(initialLetter.recipientSpacing || '20');
      setSubjectSpacing(initialLetter.subjectSpacing || '15');
      setBodySpacing(initialLetter.bodySpacing || '0');
      setShowLetterHead(initialLetter.showLetterHead !== false);
      setCustomLetterheadImage(initialLetter.customLetterheadImage || '');
      setShowSignatureLines(initialLetter.showSignatureLines !== false);
      setHeaderOrgName(initialLetter.headerOrgName || 'SHIROMANI GURDWARA PARBANDHAK COMMITTEE');
      setHeaderBranchDetails(initialLetter.headerBranchDetails || (currentUserProfile?.branchName ? `OFFICE OF ${currentUserProfile.branchName.toUpperCase()}` : 'OFFICE OF THE SECRETARY / BRANCH MANAGER'));
      setHeaderAddress(initialLetter.headerAddress || 'Golden Temple Complex, Amritsar, Punjab');
      setHeaderContact(initialLetter.headerContact || 'Contact: +91-183-2553957 | Email: info@sgpc.net');
      setBranchLogo(initialLetter.branchLogo || currentUserProfile?.photoURL || '');
      setUseBranchLogo(initialLetter.useBranchLogo !== false);
      setSigneeLeft(initialLetter.signeeLeft || 'Accountant');
      setSigneeCenter(initialLetter.signeeCenter || 'Principal');
      setSigneeRight(initialLetter.signeeRight || 'Secretary');
      if (editorRef.current) {
        editorRef.current.innerHTML = initialLetter.content || '';
      }
    } else {
      if (currentUserProfile?.branchName) {
        setHeaderBranchDetails(`OFFICE OF ${currentUserProfile.branchName.toUpperCase()}`);
      }
      if (currentUserProfile?.photoURL) {
        setBranchLogo(currentUserProfile.photoURL);
      }
    }
  }, [initialLetter, currentUserProfile]);

  const execCommand = (command: string, value: string | undefined = undefined) => {
    if (editorRef.current) {
      editorRef.current.focus();
    }
    document.execCommand(command, false, value);
    if (editorRef.current) {
      setContent(editorRef.current.innerHTML);
    }
  };

  const handlePunjabiInput = (e: React.KeyboardEvent<HTMLElement | HTMLTextAreaElement | HTMLInputElement>) => {
    if (!punjabiTyping || e.ctrlKey || e.metaKey || e.altKey) return;
    
    const char = e.key;
    if (char.length === 1 && PUNJABI_MAP[char]) {
      e.preventDefault();
      const punjabiChar = PUNJABI_MAP[char];
      
      const target = e.currentTarget;
      if (target instanceof HTMLTextAreaElement || target instanceof HTMLInputElement) {
          const start = target.selectionStart || 0;
          const end = target.selectionEnd || 0;
          const value = target.value;
          const newValue = value.substring(0, start) + punjabiChar + value.substring(end);
          
          if (target instanceof HTMLTextAreaElement) {
              setRecipient(newValue);
          } else {
              setSubject(newValue);
          }
          
          setTimeout(() => {
              target.selectionStart = target.selectionEnd = start + punjabiChar.length;
          }, 0);
      } else {
          document.execCommand('insertText', false, punjabiChar);
      }
    }
  };

  const suggestRefNo = () => {
    const currentYear = new Date().getFullYear();
    const lettersInYear = (dispatchLetters || []).filter(l => new Date(l.date).getFullYear() === currentYear);
    const nextNo = (lettersInYear.length + 1).toString().padStart(3, '0');
    setDispatchNo(`REF/${currentYear}/${nextNo}`);
    toast({ title: "Ref suggested", description: `Computed based on ${lettersInYear.length} past records.` });
  };

  const handleSave = () => {
    if (!recipient.trim() || !subject.trim()) {
        toast({ variant: 'destructive', title: 'Missing Info', description: 'Please provide recipient and subject.' });
        return;
    }
    setIsSubmitting(true);
    try {
      const finalContent = editorRef.current?.innerHTML || '';
      onSave({
        id: initialLetter?.id,
        date: new Date(date).toISOString(),
        dispatchNo,
        recipient,
        internalRecipientId: internalRecipientId === 'none' ? undefined : internalRecipientId,
        subject,
        content: finalContent,
        language,
        fontFamily,
        fontSize,
        lineHeight,
        topMargin,
        sideMargin,
        headerSpacing,
        recipientSpacing,
        subjectSpacing,
        bodySpacing,
        dispatchLabel,
        dateLabel,
        toLabel,
        subjectLabel,
        showLetterHead,
        customLetterheadImage,
        showSignatureLines,
        headerOrgName,
        headerBranchDetails,
        headerAddress,
        headerContact,
        branchLogo,
        useBranchLogo,
        signeeLeft,
        signeeCenter,
        signeeRight,
        communicationPurpose,
        requestSubcategory,
        priority,
        requiredAction,
        dueDate,
        purchaseDetails: communicationPurpose === 'Purchase Approval' ? {
          itemDescription: purchaseItem,
          quantity: purchaseQty,
          estimatedAmount: purchaseEstAmount,
          budgetHead: purchaseBudgetHead,
        } : undefined,
        dutyDetails: communicationPurpose === 'Duty Assignment / Duty Permission' ? {
          dutyType,
          staffIds: [],
          staffNames: [dutyStaff],
          startDate: dutyStartDate,
          endDate: dutyEndDate,
          destination: dutyDestination,
          purpose: subject,
        } : undefined,
      });
    } finally {
      setIsSubmitting(false);
    }
  };

  const handlePrint = () => {
    const displayDate = isValid(new Date(date)) ? format(new Date(date), 'dd/MM/yyyy') : date;
    const printWindow = window.open('', '_blank');
    if (printWindow) {
      printWindow.document.write(`
        <html>
          <head>
            <title>Print Letter - ${dispatchNo}</title>
            <style>
              @font-face {
                font-family: 'Anmol Lipi';
                src: local('Anmol Lipi'), local('AnmolLipi');
              }
              @font-face {
                font-family: 'Raavi';
                src: local('Raavi'), local('Gurmukhi MN');
              }
              body { font-family: ${fontFamily}; margin: 0; padding: 0; }
              .page { width: 210mm; height: 297mm; padding: ${topMargin}mm ${sideMargin}mm 25mm ${sideMargin}mm; box-sizing: border-box; position: relative; display: flex; flex-direction: column; }
              .custom-letterhead { width: 100%; height: auto; max-height: 35mm; object-fit: contain; margin-bottom: 8mm; }
              .letterhead { text-align: center; margin-bottom: 8mm; border-bottom: 2px solid #D4AF37; padding-bottom: 4mm; display: flex; align-items: center; justify-content: center; gap: 6mm; }
              .letterhead-logo { height: 16mm; width: 16mm; fill: #D4AF37; }
              .letterhead-text { text-align: center; }
              .letterhead-org { font-size: 15pt; font-weight: 900; color: #b8901c; margin: 0 0 1mm 0; letter-spacing: 0.5px; }
              .letterhead-branch { font-size: 9pt; font-weight: bold; color: #475569; margin: 0 0 1mm 0; }
              .letterhead-address { font-size: 7.5pt; color: #64748b; margin: 0; }
              .letterhead-contact { font-size: 7.5pt; color: #64748b; margin: 1px 0 0 0; font-weight: 500; }
              .header { display: flex; justify-content: space-between; margin-bottom: ${headerSpacing}mm; font-size: 10pt; line-height: 1.2; font-weight: bold; }
              .recipient { margin-bottom: ${recipientSpacing}mm; text-align: left; }
              .subject { font-weight: bold; text-decoration: underline; margin-bottom: ${subjectSpacing}mm; text-align: left; }
              .content { text-align: justify; line-height: ${lineHeight}; font-size: ${fontSize}; margin-top: ${bodySpacing}mm; flex-grow: 1; }
              .signatures { display: flex; justify-content: space-between; margin-top: 15mm; font-size: 10pt; font-weight: bold; }
              .signature-col { text-align: center; width: 30%; border-top: 1px dashed #cbd5e1; padding-top: 2mm; }
              @media print { .no-print { display: none; } }
            </style>
          </head>
          <body>
            <div class="page">
              ${showLetterHead ? (
                customLetterheadImage ? `
                <img src="${customLetterheadImage}" class="custom-letterhead" />
                ` : `
              <div class="letterhead">
                ${useBranchLogo && branchLogo ? `<img src="${branchLogo}" style="height: 16mm; width: 16mm; object-fit: contain; border-radius: 4px;" />` : `<svg class="letterhead-logo" viewBox="0 0 24 24"><path d="M12,2A10,10 0 0,0 2,12A10,10 0 0,0 12,22A10,10 0 0,0 22,12A10,10 0 0,0 12,2M12,4A1.5,1.5 0 0,1 13.5,5.5A1.5,1.5 0 0,1 12,7A1.5,1.5 0 0,1 10.5,5.5A1.5,1.5 0 0,1 12,4M12,18A1.5,1.5 0 0,1 10.5,16.5A1.5,1.5 0 0,1 12,15A1.5,1.5 0 0,1 13.5,16.5A1.5,1.5 0 0,1 12,18M17.5,13.5A1.5,1.5 0 0,1 16,12A1.5,1.5 0 0,1 17.5,10.5A1.5,1.5 0 0,1 19,12A1.5,1.5 0 0,1 17.5,13.5M6.5,13.5A1.5,1.5 0 0,1 5,12A1.5,1.5 0 0,1 6.5,10.5A1.5,1.5 0 0,1 8,12A1.5,1.5 0 0,1 6.5,13.5Z" /></svg>`}
                <div class="letterhead-text">
                  <h1 class="letterhead-org">${headerOrgName}</h1>
                  <p class="letterhead-branch">${headerBranchDetails}</p>
                  <p class="letterhead-address">${headerAddress}</p>
                  <p class="letterhead-contact">${headerContact}</p>
                </div>
              </div>
              ` ) : ''}
              <div class="header">
                <p>${dispatchLabel} ${dispatchNo}</p>
                <p>${dateLabel} ${displayDate}</p>
              </div>
              <div class="recipient">
                ${toLabel}<br/>
                ${recipient.split('\n').join('<br/>')}
              </div>
              <div class="subject">
                ${subjectLabel} ${subject}
              </div>
              <div class="content">
                ${editorRef.current?.innerHTML || content}
              </div>
              ${showSignatureLines ? `
              <div class="signatures">
                <div class="signature-col">${signeeLeft}</div>
                <div class="signature-col">${signeeCenter}</div>
                <div class="signature-col">${signeeRight}</div>
              </div>
              ` : ''}
            </div>
            <script>window.onload = () => { window.print(); window.close(); }</script>
          </body>
        </html>
      `);
      printWindow.document.close();
    }
  };

  const displayDateOnSheet = React.useMemo(() => {
    try {
        const d = new Date(date);
        return isValid(d) ? format(d, 'dd/MM/yyyy') : date;
    } catch {
        return date;
    }
  }, [date]);

  return (
    <div className="grid grid-cols-1 lg:grid-cols-5 gap-6 text-slate-900">
      <div className="lg:col-span-2 space-y-6 no-print max-h-[85vh] overflow-y-auto pr-2 pb-10 custom-scrollbar">
        <Card className="rounded-[2rem] border-none shadow-xl overflow-hidden bg-white/50 backdrop-blur-sm">
          <CardHeader className="py-6 bg-primary/5 border-b">
            <CardTitle className="text-sm font-black uppercase tracking-widest flex items-center gap-2 text-primary">
                <Settings2 className="h-4 w-4" />
                Dispatch Core
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-6 pt-6">
            <div className="grid grid-cols-2 gap-4">
                <div className="grid gap-2">
                    <Label className="text-[10px] font-black uppercase tracking-widest text-muted-foreground ml-1">Reference No.</Label>
                    <div className="flex gap-2">
                        <Input 
                            value={dispatchNo} 
                            onChange={(e) => setDispatchNo(e.target.value)} 
                            placeholder="REF/NNN"
                            className="font-mono text-xs font-black h-11 rounded-2xl bg-muted/50 border-none shadow-inner"
                        />
                        <Button variant="ghost" size="icon" onClick={suggestRefNo} className="h-11 w-11 rounded-2xl bg-primary/5 text-primary hover:bg-primary/10" title="Suggest Next Ref">
                            <Hash className="h-4 w-4" />
                        </Button>
                    </div>
                </div>
                <div className="grid gap-2">
                    <Label className="text-[10px] font-black uppercase tracking-widest text-muted-foreground ml-1">Issue Date</Label>
                    <div className="flex gap-2">
                        <Input 
                            type="date" 
                            value={date} 
                            onChange={(e) => setDate(e.target.value)} 
                            className="h-11 rounded-2xl bg-muted/50 border-none shadow-inner font-bold"
                        />
                        <Button variant="ghost" size="icon" onClick={() => setDate(new Date().toISOString().split('T')[0])} className="h-11 w-11 rounded-2xl bg-primary/5 text-primary hover:bg-primary/10" title="Today">
                            <CalendarDays className="h-4 w-4" />
                        </Button>
                    </div>
                </div>
            </div>
            <div className="grid gap-2">
                <Label className="text-[10px] font-black uppercase tracking-widest text-primary flex items-center gap-2 ml-1">
                    <FileText className="h-3 w-3" />
                    Communication Purpose / Request Type *
                </Label>
                <Select value={communicationPurpose} onValueChange={setCommunicationPurpose}>
                    <SelectTrigger className="h-11 rounded-2xl bg-primary/5 border-2 border-primary/20 font-bold text-primary shadow-inner">
                        <SelectValue />
                    </SelectTrigger>
                    <SelectContent className="rounded-2xl">
                        <SelectItem value="Permission Request" className="font-bold">1. Permission Request (Sanction Required)</SelectItem>
                        <SelectItem value="Purchase Approval" className="font-bold">2. Purchase Approval (Procurement Sanction)</SelectItem>
                        <SelectItem value="Duty Assignment / Duty Permission" className="font-bold">3. Duty Assignment / Duty Permission</SelectItem>
                        <SelectItem value="Information / Intimation" className="font-bold">4. Information / Intimation (Non-Approval)</SelectItem>
                        <SelectItem value="Official Reply / Compliance Report" className="font-bold">5. Official Reply / Compliance Report</SelectItem>
                        <SelectItem value="Action Required" className="font-bold">6. Action Required (Direct Task)</SelectItem>
                        <SelectItem value="General Correspondence" className="font-bold">7. General Correspondence</SelectItem>
                        <SelectItem value="Survey / Form Assignment" className="font-bold">8. Survey / Form Assignment</SelectItem>
                    </SelectContent>
                </Select>
            </div>

            {/* Conditional Purchase Approval Fields */}
            {communicationPurpose === 'Purchase Approval' && (
                <div className="p-4 rounded-2xl bg-amber-500/10 border-2 border-amber-500/30 space-y-3 animate-in fade-in">
                    <div className="text-xs font-black uppercase text-amber-700 dark:text-amber-400">
                        Purchase / Procurement Specifications
                    </div>
                    <div className="grid grid-cols-2 gap-3">
                        <div className="grid gap-1">
                            <Label className="text-[9px] font-black uppercase">Item / Service Description</Label>
                            <Input
                                value={purchaseItem}
                                onChange={(e) => setPurchaseItem(e.target.value)}
                                placeholder="e.g. Science Lab Microscope & Glassware"
                                className="h-9 rounded-xl bg-white dark:bg-slate-900 text-xs font-bold"
                            />
                        </div>
                        <div className="grid grid-cols-2 gap-2">
                            <div className="grid gap-1">
                                <Label className="text-[9px] font-black uppercase">Qty</Label>
                                <Input
                                    type="number"
                                    value={purchaseQty}
                                    onChange={(e) => setPurchaseQty(Number(e.target.value))}
                                    className="h-9 rounded-xl bg-white dark:bg-slate-900 text-xs font-bold"
                                />
                            </div>
                            <div className="grid gap-1">
                                <Label className="text-[9px] font-black uppercase">Est. Amount (₹)</Label>
                                <Input
                                    type="number"
                                    value={purchaseEstAmount}
                                    onChange={(e) => setPurchaseEstAmount(Number(e.target.value))}
                                    className="h-9 rounded-xl bg-white dark:bg-slate-900 text-xs font-bold"
                                />
                            </div>
                        </div>
                    </div>
                </div>
            )}

            {/* Conditional Duty Assignment Fields */}
            {communicationPurpose === 'Duty Assignment / Duty Permission' && (
                <div className="p-4 rounded-2xl bg-indigo-500/10 border-2 border-indigo-500/30 space-y-3 animate-in fade-in">
                    <div className="text-xs font-black uppercase text-indigo-700 dark:text-indigo-400">
                        Official Duty Assignment Parameters
                    </div>
                    <div className="grid grid-cols-2 gap-3">
                        <div className="grid gap-1">
                            <Label className="text-[9px] font-black uppercase">Duty Staff Name / IDs</Label>
                            <Input
                                value={dutyStaff}
                                onChange={(e) => setDutyStaff(e.target.value)}
                                placeholder="e.g. Prof. Gurpreet Singh & Staff"
                                className="h-9 rounded-xl bg-white dark:bg-slate-900 text-xs font-bold"
                            />
                        </div>
                        <div className="grid gap-1">
                            <Label className="text-[9px] font-black uppercase">Destination / Venue</Label>
                            <Input
                                value={dutyDestination}
                                onChange={(e) => setDutyDestination(e.target.value)}
                                placeholder="e.g. Sri Amritsar / Central Secretariat"
                                className="h-9 rounded-xl bg-white dark:bg-slate-900 text-xs font-bold"
                            />
                        </div>
                    </div>
                </div>
            )}

            <div className="grid grid-cols-2 gap-3">
                <div className="grid gap-1.5">
                    <Label className="text-[10px] font-black uppercase text-muted-foreground ml-1">Priority</Label>
                    <Select value={priority} onValueChange={setPriority}>
                        <SelectTrigger className="h-10 rounded-xl bg-muted/50 border-none font-bold text-xs"><SelectValue /></SelectTrigger>
                        <SelectContent className="rounded-xl">
                            <SelectItem value="Routine">Routine</SelectItem>
                            <SelectItem value="Urgent">Urgent</SelectItem>
                            <SelectItem value="Immediate">Immediate / High Priority</SelectItem>
                            <SelectItem value="Confidential">Confidential</SelectItem>
                        </SelectContent>
                    </Select>
                </div>
                <div className="grid gap-1.5">
                    <Label className="text-[10px] font-black uppercase text-muted-foreground ml-1">Required Response By</Label>
                    <Input
                        type="date"
                        value={dueDate}
                        onChange={(e) => setDueDate(e.target.value)}
                        className="h-10 rounded-xl bg-muted/50 border-none font-bold text-xs"
                    />
                </div>
            </div>

            <div className="grid gap-2">
                <Label className="text-[10px] font-black uppercase tracking-widest text-muted-foreground flex items-center gap-2 ml-1">
                    <User className="h-3 w-3" />
                    Internal Link (Optional)
                </Label>
                <Select value={internalRecipientId} onValueChange={setInternalRecipientId}>
                    <SelectTrigger className="h-11 rounded-2xl bg-muted/50 border-none shadow-inner font-bold"><SelectValue placeholder="Select internal entity..." /></SelectTrigger>
                    <SelectContent className="rounded-2xl">
                        <SelectItem value="none">External / No Internal Link</SelectItem>
                        <SelectItem value="HEAD_OFFICE">Head Office (Super Admin)</SelectItem>
                        {branches?.map((b: any) => (
                            <SelectItem key={b.uid || b.id} value={b.uid || b.id}>
                                {b.displayName || b.name || b.email}
                            </SelectItem>
                        ))}
                    </SelectContent>
                </Select>
            </div>
            <div className="grid gap-2">
                <Label className="text-[10px] font-black uppercase tracking-widest text-muted-foreground flex items-center gap-2 ml-1">
                    <User className="h-3 w-3" />
                    Target Recipient (Printed on Letter)
                </Label>
                <Textarea 
                    value={recipient}
                    onChange={(e) => setRecipient(e.target.value)}
                    onKeyDown={handlePunjabiInput}
                    placeholder="Enter recipient identity and address..."
                    rows={3}
                    className="resize-none rounded-2xl bg-muted/50 border-none shadow-inner p-4 font-bold text-sm"
                />
            </div>
            <div className="grid gap-2">
                <Label className="text-[10px] font-black uppercase tracking-widest text-muted-foreground flex items-center gap-2 ml-1">
                    <FileText className="h-3 w-3" />
                    Official Subject
                </Label>
                <Input 
                    value={subject}
                    onChange={(e) => setSubject(e.target.value)}
                    onKeyDown={handlePunjabiInput}
                    placeholder="Brief subject of communication..."
                    className="h-11 rounded-2xl bg-muted/50 border-none shadow-inner font-bold"
                />
            </div>
          </CardContent>
        </Card>

        <Card className="rounded-[2rem] border-none shadow-xl bg-white/50 backdrop-blur-sm">
          <CardHeader className="py-4 border-b">
            <CardTitle className="text-xs font-black uppercase tracking-widest flex items-center gap-2 text-muted-foreground">
                <Type className="h-4 w-4" />
                Sheet Styling
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-6 pt-6">
            <div className="space-y-4">
                <div className="grid gap-2">
                    <Label className="text-[10px] font-black uppercase tracking-widest text-muted-foreground ml-1">Script Control</Label>
                    <Select value={language} onValueChange={(v: any) => setLanguage(v)}>
                        <SelectTrigger className="h-11 rounded-2xl bg-muted/50 border-none font-bold"><SelectValue /></SelectTrigger>
                        <SelectContent className="rounded-2xl">
                        <SelectItem value="English" className="font-bold">English (UK/IN)</SelectItem>
                        <SelectItem value="Punjabi" className="font-bold">Punjabi (Gurmukhi)</SelectItem>
                        </SelectContent>
                    </Select>
                </div>
                <div className="flex items-center justify-between p-4 rounded-2xl bg-muted/30 border-2 border-dashed">
                    <Label className="text-[10px] font-black uppercase tracking-widest">Phonetic Typing</Label>
                    <Switch checked={punjabiTyping} onCheckedChange={setPunjabiTyping} className="data-[state=checked]:bg-primary" />
                </div>
            </div>

            <Separator className="opacity-50" />

            <div className="space-y-4">
                <div className="grid gap-2">
                    <Label className="text-[10px] font-black uppercase text-muted-foreground ml-1">Font Family</Label>
                    <Select value={fontFamily} onValueChange={setFontFamily}>
                        <SelectTrigger className="h-11 rounded-2xl bg-muted/50 border-none font-bold shadow-inner"><SelectValue /></SelectTrigger>
                        <SelectContent className="rounded-2xl shadow-2xl">
                        {FONT_FAMILIES.map(f => (
                            <SelectItem key={f.value} value={f.value} className="font-medium">{f.label}</SelectItem>
                        ))}
                        </SelectContent>
                    </Select>
                </div>
                <div className="grid grid-cols-2 gap-4">
                    <div className="grid gap-2">
                        <Label className="text-[10px] font-black uppercase text-muted-foreground ml-1">Size</Label>
                        <Select value={fontSize} onValueChange={setFontSize}>
                            <SelectTrigger className="h-11 rounded-2xl bg-muted/50 border-none font-bold shadow-inner"><SelectValue /></SelectTrigger>
                            <SelectContent className="rounded-2xl">{FONT_SIZES.map(s => <SelectItem key={s} value={s} className="font-bold">{s}</SelectItem>)}</SelectContent>
                        </Select>
                    </div>
                    <div className="grid gap-2">
                        <Label className="text-[10px] font-black uppercase text-muted-foreground ml-1">Height</Label>
                        <Select value={lineHeight} onValueChange={setLineHeight}>
                            <SelectTrigger className="h-11 rounded-2xl bg-muted/50 border-none font-bold shadow-inner"><SelectValue /></SelectTrigger>
                            <SelectContent className="rounded-2xl">{LINE_HEIGHTS.map(h => <SelectItem key={h} value={h} className="font-bold">{h}</SelectItem>)}</SelectContent>
                        </Select>
                    </div>
                </div>
            </div>

            <Separator className="opacity-50" />

            <div className="space-y-6">
                <Label className="text-[10px] font-black uppercase text-primary flex items-center gap-2 tracking-widest">
                    <MoveVertical className="h-3 w-3" /> Page Geometry (mm)
                </Label>
                <div className="grid gap-6 px-1">
                    {[
                        { label: 'Top Margin', val: topMargin, set: setTopMargin, min: 10, max: 150 },
                        { label: 'Side Margins', val: sideMargin, set: setSideMargin, min: 10, max: 50 },
                        { label: 'Header Gap', val: headerSpacing, set: setHeaderSpacing, min: 5, max: 100 },
                        { label: 'Recipient Gap', val: recipientSpacing, set: setRecipientSpacing, min: 5, max: 100 },
                        { label: 'Subject Gap', val: subjectSpacing, set: setSubjectSpacing, min: 5, max: 100 },
                        { label: 'Body Start', val: bodySpacing, set: setBodySpacing, min: 0, max: 100 },
                    ].map((m) => (
                        <div key={m.label} className="space-y-2">
                            <div className="flex justify-between text-[9px] font-black uppercase tracking-tighter text-muted-foreground"><span>{m.label}</span><span className="text-primary">{m.val}mm</span></div>
                            <Slider value={[parseInt(m.val || '0')]} onValueChange={(v) => m.set(String(v[0]))} min={m.min} max={m.max} step={1} className="py-1" />
                        </div>
                    ))}
                </div>
            </div>
          </CardContent>
        </Card>

        <Card className="rounded-[2rem] border-none shadow-xl bg-white/50 backdrop-blur-sm">
          <CardHeader className="py-4 border-b">
            <CardTitle className="text-xs font-black uppercase tracking-widest flex items-center gap-2 text-muted-foreground">
                <Settings2 className="h-4 w-4" />
                Letter Head Config
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-4 pt-6 text-slate-900">
            <div className="flex items-center justify-between p-3 rounded-2xl bg-muted/20 border-2 border-dashed">
                <Label className="text-[10px] font-black uppercase tracking-widest">Show Letter Head</Label>
                <Switch checked={showLetterHead} onCheckedChange={setShowLetterHead} className="data-[state=checked]:bg-primary" />
            </div>
            {showLetterHead && (
                <div className="space-y-3 animate-in fade-in slide-in-from-top-2 duration-300">
                    {/* Authorized Branch Letterhead Selector */}
                    <div className="p-3 rounded-2xl bg-primary/5 border border-primary/20 space-y-2">
                        <div className="flex items-center justify-between">
                            <Label className="text-[10px] font-black uppercase text-primary">
                                Authorized Branch Letterhead
                            </Label>
                            <Badge variant="outline" className="text-[9px] font-bold text-primary bg-primary/10">
                                {currentUserProfile?.branchName || 'Current Branch'}
                            </Badge>
                        </div>
                        {branchLetterheads.length > 0 ? (
                            <Select
                                value={selectedLetterheadId}
                                onValueChange={(val) => {
                                    setSelectedLetterheadId(val);
                                    const selected = branchLetterheads.find((l: any) => l.id === val);
                                    if (selected) {
                                        if (selected.templateType === 'custom_image' && selected.letterheadImageUrl) {
                                            setCustomLetterheadImage(selected.letterheadImageUrl);
                                        }
                                        if (selected.orgName) setHeaderOrgName(selected.orgName);
                                        if (selected.branchDetails) setHeaderBranchDetails(selected.branchDetails);
                                        if (selected.address) setHeaderAddress(selected.address);
                                        if (selected.contact) setHeaderContact(selected.contact);
                                    }
                                }}
                            >
                                <SelectTrigger className="h-9 rounded-xl font-bold text-xs bg-white dark:bg-slate-900">
                                    <SelectValue placeholder="Select Template Version..." />
                                </SelectTrigger>
                                <SelectContent className="rounded-xl">
                                    {branchLetterheads.map((lh: any) => (
                                        <SelectItem key={lh.id} value={lh.id}>
                                            v{lh.version} - {lh.branchName} ({lh.templateType})
                                        </SelectItem>
                                    ))}
                                </SelectContent>
                            </Select>
                        ) : (
                            <div className="text-[10px] text-amber-600 dark:text-amber-400 font-medium bg-amber-500/10 p-2 rounded-xl">
                                Standard SGPC Institutional Letterhead active. You can upload custom branch letterheads under Administration.
                            </div>
                        )}
                    </div>
                    <div className="grid gap-1">
                        <Label className="text-[9px] font-black uppercase text-muted-foreground ml-1">Custom Letterhead Image (Optional)</Label>
                        <Input 
                            type="file" 
                            accept="image/*"
                            onChange={(e) => {
                                const file = e.target.files?.[0];
                                if (file) {
                                    const reader = new FileReader();
                                    reader.onload = (event) => setCustomLetterheadImage(event.target?.result as string);
                                    reader.readAsDataURL(file);
                                }
                            }}
                            className="h-9 rounded-xl bg-muted/50 border-none font-bold text-xs" 
                        />
                        {customLetterheadImage && (
                            <div className="relative mt-2 p-2 rounded-xl border-2 border-dashed bg-muted/20">
                                <img src={customLetterheadImage} alt="Custom Letterhead" className="w-full h-auto max-h-[100px] object-contain rounded" />
                                <Button 
                                    variant="destructive" 
                                    size="icon" 
                                    className="absolute -top-2 -right-2 h-6 w-6 rounded-full shadow-md"
                                    onClick={() => setCustomLetterheadImage('')}
                                >
                                    <X className="h-3 w-3" />
                                </Button>
                            </div>
                        )}
                    </div>
                    <div className="grid gap-1">
                        <Label className="text-[9px] font-black uppercase text-muted-foreground ml-1">Branch Logo (Letter Head)</Label>
                        <div className="flex items-center gap-2">
                            <Input 
                                type="file" 
                                accept="image/*"
                                onChange={(e) => {
                                    const file = e.target.files?.[0];
                                    if (file) {
                                        const reader = new FileReader();
                                        reader.onload = (event) => {
                                            setBranchLogo(event.target?.result as string);
                                            setUseBranchLogo(true);
                                        };
                                        reader.readAsDataURL(file);
                                    }
                                }}
                                className="h-9 rounded-xl bg-muted/50 border-none font-bold text-xs flex-1" 
                            />
                            {branchLogo && (
                                <Button
                                    type="button"
                                    variant="ghost"
                                    size="sm"
                                    onClick={() => setUseBranchLogo(!useBranchLogo)}
                                    className="text-[10px] font-bold h-9 px-2"
                                >
                                    {useBranchLogo ? '✓ In Use' : 'Disabled'}
                                </Button>
                            )}
                        </div>
                        {branchLogo && (
                            <div className="relative mt-2 p-2 rounded-xl border bg-muted/10 flex items-center gap-3">
                                <img src={branchLogo} alt="Branch Logo" className="h-10 w-10 object-contain rounded border" />
                                <div className="text-[10px] font-medium text-slate-600">
                                    <p className="font-bold text-slate-900">{headerBranchDetails}</p>
                                    <p className="text-[9px] text-slate-400">Printed as official letterhead insignia</p>
                                </div>
                                <Button 
                                    variant="destructive" 
                                    size="icon" 
                                    className="ml-auto h-6 w-6 rounded-full shadow-sm"
                                    onClick={() => { setBranchLogo(''); setUseBranchLogo(false); }}
                                >
                                    <X className="h-3 w-3" />
                                </Button>
                            </div>
                        )}
                    </div>
                    {!customLetterheadImage && (
                      <>
                        <div className="grid gap-1">
                            <Label className="text-[9px] font-black uppercase text-muted-foreground ml-1">Organization Name</Label>
                            <Input value={headerOrgName} onChange={e => setHeaderOrgName(e.target.value)} className="h-9 rounded-xl bg-muted/50 border-none font-bold text-xs" />
                        </div>
                        <div className="grid gap-1">
                            <Label className="text-[9px] font-black uppercase text-muted-foreground ml-1">Branch / Office</Label>
                            <Input value={headerBranchDetails} onChange={e => setHeaderBranchDetails(e.target.value)} className="h-9 rounded-xl bg-muted/50 border-none font-bold text-xs" />
                        </div>
                        <div className="grid gap-1">
                            <Label className="text-[9px] font-black uppercase text-muted-foreground ml-1">Physical Address</Label>
                            <Input value={headerAddress} onChange={e => setHeaderAddress(e.target.value)} className="h-9 rounded-xl bg-muted/50 border-none font-bold text-xs" />
                        </div>
                        <div className="grid gap-1">
                            <Label className="text-[9px] font-black uppercase text-muted-foreground ml-1">Contact & Email</Label>
                            <Input value={headerContact} onChange={e => setHeaderContact(e.target.value)} className="h-9 rounded-xl bg-muted/50 border-none font-bold text-xs" />
                        </div>
                      </>
                    )}
                </div>
            )}
            
            <Separator className="opacity-50" />
            
            <div className="flex items-center justify-between p-3 rounded-2xl bg-muted/20 border-2 border-dashed">
                <Label className="text-[10px] font-black uppercase tracking-widest">Show Signatures</Label>
                <Switch checked={showSignatureLines} onCheckedChange={setShowSignatureLines} className="data-[state=checked]:bg-primary" />
            </div>
            {showSignatureLines && (
                <div className="grid grid-cols-3 gap-2 animate-in fade-in slide-in-from-top-2 duration-300">
                    <div className="grid gap-1">
                        <Label className="text-[8px] font-black uppercase text-muted-foreground">Signee Left</Label>
                        <Input value={signeeLeft} onChange={e => setSigneeLeft(e.target.value)} className="h-9 rounded-xl bg-muted/50 border-none font-bold text-[10px]" />
                    </div>
                    <div className="grid gap-1">
                        <Label className="text-[8px] font-black uppercase text-muted-foreground">Center</Label>
                        <Input value={signeeCenter} onChange={e => setSigneeCenter(e.target.value)} className="h-9 rounded-xl bg-muted/50 border-none font-bold text-[10px]" />
                    </div>
                    <div className="grid gap-1">
                        <Label className="text-[8px] font-black uppercase text-muted-foreground">Right</Label>
                        <Input value={signeeRight} onChange={e => setSigneeRight(e.target.value)} className="h-9 rounded-xl bg-muted/50 border-none font-bold text-[10px]" />
                    </div>
                </div>
            )}
          </CardContent>
        </Card>

        <Card className="rounded-[2rem] border-none shadow-xl bg-white/50 backdrop-blur-sm">
          <CardHeader className="py-4 border-b">
            <CardTitle className="text-xs font-black uppercase tracking-widest flex items-center gap-2 text-muted-foreground">
                <Cloud className="h-4 w-4 text-primary" />
                Google Integrations
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-4 pt-6 text-slate-900">
            {!currentUserProfile?.gmailAuthorized ? (
              <div className="p-4 rounded-2xl bg-amber-500/10 border border-amber-500/20 text-center space-y-2">
                <AlertCircle className="h-5 w-5 text-amber-600 mx-auto" />
                <p className="text-[10px] font-black uppercase text-amber-800">Google Account Disconnected</p>
                <p className="text-[9px] text-muted-foreground font-semibold">Please link your Google account on the receipts sync dashboard to use Drive & Calendar features.</p>
              </div>
            ) : (
              <div className="space-y-4">
                {/* Google Drive Upload */}
                <div className="space-y-2 p-3 rounded-2xl bg-primary/5 border border-primary/10 animate-in fade-in slide-in-from-top-2 duration-300">
                  <div className="flex items-center gap-2">
                    <Cloud className="h-4 w-4 text-primary" />
                    <span className="text-[10px] font-black uppercase tracking-wider text-slate-800">Google Drive Uploader</span>
                  </div>
                  <p className="text-[9px] text-muted-foreground font-medium">Export the drafted document layout as a PDF directly to your Google Drive.</p>
                  <Button
                    type="button"
                    onClick={handleUploadToDrive}
                    disabled={isUploadingToDrive}
                    className="w-full h-10 rounded-xl bg-primary text-white font-bold text-xs shadow-md"
                  >
                    {isUploadingToDrive ? (
                      <span className="animate-spin h-4 w-4 border-2 border-white border-t-transparent rounded-full" />
                    ) : (
                      'Save to Google Drive'
                    )}
                  </Button>
                </div>

                <Separator className="opacity-50" />

                {/* Google Calendar Reminder */}
                <div className="space-y-3 p-3 rounded-2xl bg-primary/5 border border-primary/10 animate-in fade-in slide-in-from-top-2 duration-300">
                  <div className="flex items-center gap-2">
                    <Calendar className="h-4 w-4 text-primary" />
                    <span className="text-[10px] font-black uppercase tracking-wider text-slate-800">Schedule Reminder</span>
                  </div>
                  <p className="text-[9px] text-muted-foreground font-medium">Create a follow-up action event on your primary Google Calendar.</p>
                  
                  <div className="grid gap-2">
                    <div className="grid gap-1">
                      <Label className="text-[8px] font-black uppercase text-muted-foreground">Reminder Title</Label>
                      <Input 
                        value={reminderTitle} 
                        onChange={e => setReminderTitle(e.target.value)} 
                        className="h-8 rounded-lg bg-white border-none font-bold text-xs" 
                      />
                    </div>
                    
                    <div className="grid grid-cols-2 gap-2">
                      <div className="grid gap-1">
                        <Label className="text-[8px] font-black uppercase text-muted-foreground">Pick Date</Label>
                        <Input 
                          type="date" 
                          value={reminderDate} 
                          onChange={e => setReminderDate(e.target.value)} 
                          className="h-8 rounded-lg bg-white border-none font-bold text-xs" 
                        />
                      </div>
                      <div className="grid gap-1">
                        <Label className="text-[8px] font-black uppercase text-muted-foreground">Time</Label>
                        <Input 
                          type="time" 
                          value={reminderTime} 
                          onChange={e => setReminderTime(e.target.value)} 
                          className="h-8 rounded-lg bg-white border-none font-bold text-xs" 
                        />
                      </div>
                    </div>

                    <div className="grid gap-1">
                      <Label className="text-[8px] font-black uppercase text-muted-foreground">Description</Label>
                      <Textarea 
                        value={reminderDescription} 
                        onChange={e => setReminderDescription(e.target.value)} 
                        rows={2} 
                        className="resize-none rounded-lg bg-white border-none font-bold text-xs p-2" 
                      />
                    </div>
                  </div>

                  <Button
                    type="button"
                    onClick={handleScheduleReminder}
                    disabled={isSchedulingCalendar}
                    className="w-full h-10 rounded-xl bg-slate-900 text-white hover:bg-slate-800 font-bold text-xs"
                  >
                    {isSchedulingCalendar ? (
                      <span className="animate-spin h-4 w-4 border-2 border-white border-t-transparent rounded-full" />
                    ) : (
                      'Schedule Reminder Event'
                    )}
                  </Button>
                </div>

                <Separator className="opacity-50" />

                {/* Google Docs Export */}
                <div className="space-y-2 p-3 rounded-2xl bg-blue-500/5 border border-blue-500/10 animate-in fade-in slide-in-from-top-2 duration-300">
                  <div className="flex items-center justify-between">
                    <div className="flex items-center gap-2">
                      <FileText className="h-4 w-4 text-blue-600" />
                      <span className="text-[10px] font-black uppercase tracking-wider text-slate-800">Google Docs</span>
                    </div>
                    {createdDocUrl && (
                      <a
                        href={createdDocUrl}
                        target="_blank"
                        rel="noreferrer"
                        className="inline-flex items-center gap-1 text-[9px] font-bold text-blue-600 hover:underline"
                      >
                        Open <ExternalLink className="h-3 w-3" />
                      </a>
                    )}
                  </div>
                  <p className="text-[9px] text-muted-foreground font-medium">Export this letter into an editable Google Doc in your Google Drive.</p>
                  <Button
                    type="button"
                    onClick={handleExportToDocs}
                    disabled={isExportingDocs}
                    className="w-full h-10 rounded-xl bg-blue-600 hover:bg-blue-700 text-white font-bold text-xs shadow-sm gap-1.5"
                  >
                    {isExportingDocs ? (
                      <span className="animate-spin h-4 w-4 border-2 border-white border-t-transparent rounded-full" />
                    ) : (
                      <>
                        <FileText className="h-3.5 w-3.5" />
                        Export to Google Docs
                      </>
                    )}
                  </Button>
                </div>

                <Separator className="opacity-50" />

                {/* Google Tasks Support */}
                <div className="space-y-3 p-3 rounded-2xl bg-amber-500/5 border border-amber-500/10 animate-in fade-in slide-in-from-top-2 duration-300">
                  <div className="flex items-center gap-2">
                    <CheckSquare className="h-4 w-4 text-amber-600" />
                    <span className="text-[10px] font-black uppercase tracking-wider text-slate-800">Google Tasks</span>
                  </div>
                  <p className="text-[9px] text-muted-foreground font-medium">Add official action item or dispatch deadline to Google Tasks.</p>
                  
                  <div className="grid gap-2">
                    <div className="grid gap-1">
                      <Label className="text-[8px] font-black uppercase text-muted-foreground">Task Title</Label>
                      <Input
                        value={taskTitle}
                        onChange={e => setTaskTitle(e.target.value)}
                        className="h-8 rounded-lg bg-white border-none font-bold text-xs"
                      />
                    </div>
                    <div className="grid gap-1">
                      <Label className="text-[8px] font-black uppercase text-muted-foreground">Due Date</Label>
                      <Input
                        type="date"
                        value={taskDueDate}
                        onChange={e => setTaskDueDate(e.target.value)}
                        className="h-8 rounded-lg bg-white border-none font-bold text-xs"
                      />
                    </div>
                  </div>

                  <Button
                    type="button"
                    onClick={handleCreateTask}
                    disabled={isCreatingTask}
                    className="w-full h-10 rounded-xl bg-amber-600 hover:bg-amber-700 text-white font-bold text-xs shadow-sm gap-1.5"
                  >
                    {isCreatingTask ? (
                      <span className="animate-spin h-4 w-4 border-2 border-white border-t-transparent rounded-full" />
                    ) : (
                      <>
                        <CheckSquare className="h-3.5 w-3.5" />
                        Add to Google Tasks
                      </>
                    )}
                  </Button>
                </div>

                <Separator className="opacity-50" />

                {/* Google Notes / Keep */}
                <div className="space-y-3 p-3 rounded-2xl bg-emerald-500/5 border border-emerald-500/10 animate-in fade-in slide-in-from-top-2 duration-300">
                  <div className="flex items-center justify-between">
                    <div className="flex items-center gap-2">
                      <StickyNote className="h-4 w-4 text-emerald-600" />
                      <span className="text-[10px] font-black uppercase tracking-wider text-slate-800">Google Keep / Notes</span>
                    </div>
                    {savedNoteUrl && (
                      <a
                        href={savedNoteUrl}
                        target="_blank"
                        rel="noreferrer"
                        className="inline-flex items-center gap-1 text-[9px] font-bold text-emerald-600 hover:underline"
                      >
                        View Note <ExternalLink className="h-3 w-3" />
                      </a>
                    )}
                  </div>
                  <p className="text-[9px] text-muted-foreground font-medium">Save letter draft and official commentary as a Google Note.</p>
                  
                  <div className="grid gap-1">
                    <Label className="text-[8px] font-black uppercase text-muted-foreground">Note Title</Label>
                    <Input
                      value={noteTitle}
                      onChange={e => setNoteTitle(e.target.value)}
                      className="h-8 rounded-lg bg-white border-none font-bold text-xs"
                    />
                  </div>

                  <Button
                    type="button"
                    onClick={handleSaveNote}
                    disabled={isSavingNote}
                    className="w-full h-10 rounded-xl bg-emerald-700 hover:bg-emerald-800 text-white font-bold text-xs shadow-sm gap-1.5"
                  >
                    {isSavingNote ? (
                      <span className="animate-spin h-4 w-4 border-2 border-white border-t-transparent rounded-full" />
                    ) : (
                      <>
                        <StickyNote className="h-3.5 w-3.5" />
                        Save to Google Notes
                      </>
                    )}
                  </Button>
                </div>
              </div>
            )}
          </CardContent>
        </Card>
      </div>

      <div className="lg:col-span-3 space-y-6 flex flex-col">
        <div className="flex items-center justify-between sticky top-0 z-30 bg-white/80 backdrop-blur-md p-3 border rounded-[1.5rem] shadow-xl no-print overflow-x-auto gap-4 scrollbar-hide">
          <div className="flex items-center gap-1 border-r pr-3 shrink-0">
            <Button type="button" variant="ghost" size="icon" className="h-10 w-10 rounded-xl" onMouseDown={(e) => { e.preventDefault(); execCommand('bold'); }} title="Bold"><Bold className="h-4 w-4" /></Button>
            <Button type="button" variant="ghost" size="icon" className="h-10 w-10 rounded-xl" onMouseDown={(e) => { e.preventDefault(); execCommand('italic'); }} title="Italic"><Italic className="h-4 w-4" /></Button>
            <Button type="button" variant="ghost" size="icon" className="h-10 w-10 rounded-xl" onMouseDown={(e) => { e.preventDefault(); execCommand('underline'); }} title="Underline"><Underline className="h-4 w-4" /></Button>
          </div>
          <div className="flex items-center gap-1 border-r pr-3 shrink-0">
            <Button type="button" variant="ghost" size="icon" className="h-10 w-10 rounded-xl" onMouseDown={(e) => { e.preventDefault(); execCommand('justifyLeft'); }} title="Align Left"><AlignLeft className="h-4 w-4" /></Button>
            <Button type="button" variant="ghost" size="icon" className="h-10 w-10 rounded-xl" onMouseDown={(e) => { e.preventDefault(); execCommand('justifyCenter'); }} title="Align Center"><AlignCenter className="h-4 w-4" /></Button>
            <Button type="button" variant="ghost" size="icon" className="h-10 w-10 rounded-xl" onMouseDown={(e) => { e.preventDefault(); execCommand('justifyRight'); }} title="Align Right"><AlignRight className="h-4 w-4" /></Button>
            <Button type="button" variant="ghost" size="icon" className="h-10 w-10 rounded-xl" onMouseDown={(e) => { e.preventDefault(); execCommand('justifyFull'); }} title="Justify"><AlignJustify className="h-4 w-4" /></Button>
          </div>
          <div className="flex items-center gap-1 border-r pr-3 shrink-0">
            <Button type="button" variant="ghost" size="icon" className="h-10 w-10 rounded-xl" onMouseDown={(e) => { e.preventDefault(); execCommand('insertUnorderedList'); }} title="Bullet List"><List className="h-4 w-4" /></Button>
            <Button type="button" variant="ghost" size="icon" className="h-10 w-10 rounded-xl" onMouseDown={(e) => { e.preventDefault(); execCommand('insertOrderedList'); }} title="Numbered List"><ListOrdered className="h-4 w-4" /></Button>
          </div>
          <div className="flex items-center gap-1 border-r pr-3 shrink-0">
            <Button type="button" variant="ghost" size="icon" className="h-10 w-10 rounded-xl" onMouseDown={(e) => { e.preventDefault(); execCommand('indent'); }} title="Increase Indent"><AlignRight className="h-4 w-4" /></Button>
            <Button type="button" variant="ghost" size="icon" className="h-10 w-10 rounded-xl" onMouseDown={(e) => { e.preventDefault(); execCommand('outdent'); }} title="Decrease Indent"><AlignLeft className="h-4 w-4" /></Button>
          </div>
          <div className="flex items-center gap-2 border-r pr-3 shrink-0">
            <Label className="text-[9px] font-black uppercase opacity-45">Color</Label>
            <input type="color" onChange={(e) => execCommand('foreColor', e.target.value)} className="w-6 h-6 rounded cursor-pointer border-none bg-transparent" title="Text Color" />
            <input type="color" defaultValue="#ffff00" onChange={(e) => execCommand('backColor', e.target.value)} className="w-6 h-6 rounded cursor-pointer border-none bg-transparent" title="Highlight Color" />
            <Button type="button" variant="ghost" size="icon" className="h-9 w-9 rounded-xl text-destructive" onMouseDown={(e) => { e.preventDefault(); execCommand('removeFormat'); }} title="Clear Formatting"><RotateCcw className="h-3.5 w-3.5" /></Button>
          </div>
          <div className="flex items-center gap-2 border-r pr-3 shrink-0">
            <Select value={dictationLanguage} onValueChange={(val: any) => setDictationLanguage(val)}>
              <SelectTrigger className="h-8 border-none bg-muted/40 font-bold text-[10px] w-24 rounded-lg"><SelectValue /></SelectTrigger>
              <SelectContent className="rounded-xl text-slate-900">
                <SelectItem value="pa-Guru-IN" className="font-bold text-[10px]">ਪੰਜਾਬੀ (Guru)</SelectItem>
                <SelectItem value="en-IN" className="font-bold text-[10px]">English (IN)</SelectItem>
              </SelectContent>
            </Select>
            <Button 
              type="button" 
              onClick={isDictating ? stopDictation : startDictation} 
              className={cn("h-9 px-3 rounded-xl font-bold text-xs gap-1.5 transition-all shadow-sm", isDictating ? "bg-red-500 hover:bg-red-600 text-white animate-pulse" : "bg-primary/10 text-primary hover:bg-primary/20")}
            >
              <span className="relative flex h-2 w-2">
                <span className={cn("animate-ping absolute inline-flex h-full w-full rounded-full opacity-75", isDictating ? "bg-white" : "bg-primary")}></span>
                <span className={cn("relative inline-flex rounded-full h-2 w-2", isDictating ? "bg-white" : "bg-primary")}></span>
              </span>
              {isDictating ? 'Dictating...' : 'Dictate'}
            </Button>
          </div>
          <div className="flex items-center gap-3 shrink-0 ml-auto pl-2">
            <Button variant="outline" size="sm" className="h-10 rounded-xl font-bold gap-2" onClick={handlePrint}><Printer className="h-4 w-4" /> Print</Button>
            <Button variant="outline" size="sm" className="h-10 rounded-xl font-bold gap-2" onClick={onCancel}><RotateCcw className="h-4 w-4" /> Cancel</Button>
            <Button size="sm" className="h-10 rounded-xl font-black uppercase text-[10px] px-6 shadow-lg bg-slate-900 text-white" onClick={handleSave} disabled={isSubmitting || !recipient.trim() || !subject.trim()}>
              <Save className="h-4 w-4 mr-2" /> {initialLetter ? 'Update' : 'Commit to Log'}
            </Button>
          </div>
        </div>

        <div className="flex justify-center bg-muted/20 p-10 min-h-[1100px] rounded-[3rem] shadow-inner border-2 border-dashed">
          <div 
            className="bg-white shadow-2xl box-border relative overflow-hidden transition-all duration-500 rounded-sm text-slate-900 flex flex-col"
            style={{ 
                width: '210mm', 
                height: '297mm', 
                fontFamily: fontFamily, 
                fontSize: fontSize, 
                lineHeight: lineHeight, 
                paddingLeft: `${sideMargin}mm`, 
                paddingRight: `${sideMargin}mm`, 
                paddingBottom: '25mm', 
                paddingTop: `${topMargin}mm` 
            }}
          >
            {showLetterHead && (
              <div 
                className="flex items-center justify-center gap-6 pb-4 mb-6 border-b-2 border-[#D4AF37] text-center"
                style={{ fontFamily: "'Times New Roman', serif" }}
              >
                {useBranchLogo && branchLogo ? (
                  <img 
                    src={branchLogo} 
                    alt="Branch Logo" 
                    className="h-16 w-16 object-contain shrink-0 rounded-lg border border-[#D4AF37]/30 bg-white" 
                  />
                ) : (
                  <svg className="h-16 w-16 fill-[#D4AF37] shrink-0" viewBox="0 0 24 24">
                    <path d="M12,2A10,10 0 0,0 2,12A10,10 0 0,0 12,22A10,10 0 0,0 22,12A10,10 0 0,0 12,2M12,4A1.5,1.5 0 0,1 13.5,5.5A1.5,1.5 0 0,1 12,7A1.5,1.5 0 0,1 10.5,5.5A1.5,1.5 0 0,1 12,4M12,18A1.5,1.5 0 0,1 10.5,16.5A1.5,1.5 0 0,1 12,15A1.5,1.5 0 0,1 13.5,16.5A1.5,1.5 0 0,1 12,18M17.5,13.5A1.5,1.5 0 0,1 16,12A1.5,1.5 0 0,1 17.5,10.5A1.5,1.5 0 0,1 19,12A1.5,1.5 0 0,1 17.5,13.5M6.5,13.5A1.5,1.5 0 0,1 5,12A1.5,1.5 0 0,1 6.5,10.5A1.5,1.5 0 0,1 8,12A1.5,1.5 0 0,1 6.5,13.5Z" />
                  </svg>
                )}
                <div>
                  <h1 className="text-xl font-extrabold text-[#b8901c] tracking-wide m-0">{headerOrgName}</h1>
                  <p className="text-xs font-bold text-slate-700 m-0 mt-1">{headerBranchDetails}</p>
                  <p className="text-[10px] text-slate-500 m-0">{headerAddress}</p>
                  <p className="text-[10px] text-slate-500 m-0 font-medium">{headerContact}</p>
                </div>
              </div>
            )}

            <div 
                className="flex justify-between items-start text-[10pt] font-bold" 
                style={{ lineHeight: '1.2', marginBottom: `${headerSpacing}mm` }}
            >
              <p className="flex gap-1">
                <input
                    value={dispatchLabel}
                    onChange={(e) => setDispatchLabel(e.currentTarget.value)}
                    onKeyDown={handlePunjabiInput}
                    aria-label="Dispatch number label"
                    className="w-auto min-w-0 bg-transparent px-1 outline-none hover:bg-muted/20 rounded transition-colors"
                />
                <span 
                    className="font-mono px-1 border-b border-dashed border-muted-foreground/30 min-w-[100px] text-primary"
                >{dispatchNo}</span>
              </p>
              <p className="flex gap-1">
                <input
                    value={dateLabel}
                    onChange={(e) => setDateLabel(e.currentTarget.value)}
                    onKeyDown={handlePunjabiInput}
                    aria-label="Date label"
                    className="w-auto min-w-0 bg-transparent px-1 outline-none hover:bg-muted/20 rounded transition-colors"
                />
                <span className="px-1 border-b border-dashed border-muted-foreground/30 min-w-[100px] text-slate-600">{displayDateOnSheet}</span>
              </p>
            </div>

            <div className="text-left" style={{ marginBottom: `${recipientSpacing}mm` }}>
              <input
                value={toLabel}
                onChange={(e) => setToLabel(e.currentTarget.value)}
                onKeyDown={handlePunjabiInput}
                aria-label="Recipient label"
                className="w-auto min-w-0 bg-transparent font-bold outline-none hover:bg-muted/20 inline-block px-1 rounded transition-colors"
              />
              <div 
                className="whitespace-pre-wrap ml-4 min-h-[1.5em] mt-1 text-slate-800"
              >
                {recipient || '[Select Recipient from Meta]'}
              </div>
            </div>

            <div className="font-bold text-left" style={{ marginBottom: `${subjectSpacing}mm` }}>
              <input
                value={subjectLabel}
                onChange={(e) => setSubjectLabel(e.currentTarget.value)}
                onKeyDown={handlePunjabiInput}
                aria-label="Subject label"
                className="w-auto min-w-0 bg-transparent outline-none hover:bg-muted/20 px-1 rounded transition-colors"
              />
              <span 
                className="underline ml-2 uppercase decoration-slate-300"
              >
                {subject || '[Enter Official Subject]'}
              </span>
            </div>

            <div 
              ref={editorRef}
              contentEditable
              suppressContentEditableWarning
              className="flex-grow min-h-[400px] outline-none focus:ring-4 focus:ring-primary/5 rounded-2xl p-2 text-justify transition-all text-slate-900"
              style={{ marginTop: `${bodySpacing}mm` }}
              onInput={(e) => setContent(e.currentTarget.innerHTML)}
              onBlur={(e) => setContent(e.currentTarget.innerHTML)}
              onKeyDown={handlePunjabiInput}
            />

            {showSignatureLines && (
              <div className="flex justify-between mt-12 pt-4 border-t border-dashed border-slate-200 text-sm font-bold text-slate-700">
                <div className="text-center w-[30%] border-t border-dashed border-slate-300 pt-2">{signeeLeft}</div>
                <div className="text-center w-[30%] border-t border-dashed border-slate-300 pt-2">{signeeCenter}</div>
                <div className="text-center w-[30%] border-t border-dashed border-slate-300 pt-2">{signeeRight}</div>
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
