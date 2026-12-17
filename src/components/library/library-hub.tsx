'use client';

import * as React from 'react';
import { useData } from '@/context/data-context';
import { useFirestore } from '@/firebase/provider';
import { collection, doc, onSnapshot, query, where, setDoc, deleteDoc, updateDoc } from 'firebase/firestore';
import { useToast } from '@/hooks/use-toast';
import { getOrderedClassList } from '@/lib/class-order-helper';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Badge } from '@/components/ui/badge';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import {
  BookOpen,
  Plus,
  Search,
  Download,
  Filter,
  CheckCircle2,
  Clock,
  RotateCcw,
  ShieldCheck,
  AlertTriangle,
  LibraryBig,
  FileSpreadsheet,
  Coins,
  ArrowRight,
  Archive,
  BookMarked,
  Users,
  QrCode,
  Printer,
  Sparkles,
} from 'lucide-react';
import * as XLSX from 'xlsx';
import type { LibraryBook, BookCategory, BookIssueRecord } from '@/lib/types';

export function LibraryHub() {
  const db = useFirestore();
  const { currentBranchId, currentUserProfile, currentUserRole, selectedUserIdForAdmin, students = [], employees = [], classFees = [] } = useData();
  const { toast } = useToast();

  const branchId = selectedUserIdForAdmin || currentBranchId || currentUserProfile?.branchId || 'main_branch';
  const isAdmin = currentUserRole === 'admin' || (currentUserRole as string) === 'superadmin';

  const [activeTab, setActiveTab] = React.useState<'books' | 'categories' | 'circulation' | 'my_issued' | 'scanner'>('books');
  const [quickScanAccession, setQuickScanAccession] = React.useState('');

  // Firestore collections
  const [books, setBooks] = React.useState<LibraryBook[]>([]);
  const [categories, setCategories] = React.useState<BookCategory[]>([]);
  const [issueRecords, setIssueRecords] = React.useState<BookIssueRecord[]>([]);

  // Search & Filters
  const [searchQuery, setSearchQuery] = React.useState('');
  const [selectedCatFilter, setSelectedCatFilter] = React.useState('all');

  // Borrower Selection States & Class Integration
  const [borrowerClassFilter, setBorrowerClassFilter] = React.useState('ALL');
  const [borrowerSearchQuery, setBorrowerSearchQuery] = React.useState('');

  const libraryAvailableClasses = React.useMemo(() => {
    const fromStudents = (students || []).map(s => s.className || s.currentClass || '').filter(Boolean);
    return getOrderedClassList(classFees, fromStudents);
  }, [classFees, students]);

  // Dialog States
  const [isAddBookOpen, setIsAddBookOpen] = React.useState(false);
  const [isAddCatOpen, setIsAddCatOpen] = React.useState(false);
  const [isIssueBookOpen, setIsIssueBookOpen] = React.useState(false);

  // Form States - Book
  const [accessionNo, setAccessionNo] = React.useState('');
  const [bookTitle, setBookTitle] = React.useState('');
  const [bookAuthor, setBookAuthor] = React.useState('');
  const [bookPublisher, setBookPublisher] = React.useState('');
  const [bookCategoryId, setBookCategoryId] = React.useState('');
  const [shelfLocation, setShelfLocation] = React.useState('Shelf A-1');
  const [totalCopies, setTotalCopies] = React.useState(5);
  const [bookPrice, setBookPrice] = React.useState(250);

  // Form States - Category
  const [newCatName, setNewCatName] = React.useState('');
  const [newCatCode, setNewCatCode] = React.useState('');

  // Form States - Issue
  const [issueBookId, setIssueBookId] = React.useState('');
  const [borrowerType, setBorrowerType] = React.useState<'Student' | 'Staff'>('Student');
  const [borrowerId, setBorrowerId] = React.useState('');
  const [dueDateDays, setDueDateDays] = React.useState(14);

  // Subscribe to collections
  React.useEffect(() => {
    if (!db || !branchId) return;

    const bookQ = isAdmin && !selectedUserIdForAdmin
      ? collection(db, 'library_books')
      : query(collection(db, 'library_books'), where('branchId', '==', branchId));

    const catQ = isAdmin && !selectedUserIdForAdmin
      ? collection(db, 'library_categories')
      : query(collection(db, 'library_categories'), where('branchId', '==', branchId));

    const recQ = isAdmin && !selectedUserIdForAdmin
      ? collection(db, 'library_issues')
      : query(collection(db, 'library_issues'), where('branchId', '==', branchId));

    const unsubBooks = onSnapshot(bookQ, snap => {
      setBooks(snap.docs.map(d => ({ id: d.id, ...d.data() } as LibraryBook)));
    });
    const unsubCats = onSnapshot(catQ, snap => {
      setCategories(snap.docs.map(d => ({ id: d.id, ...d.data() } as BookCategory)));
    });
    const unsubRecs = onSnapshot(recQ, snap => {
      setIssueRecords(snap.docs.map(d => ({ id: d.id, ...d.data() } as BookIssueRecord)));
    });

    return () => {
      unsubBooks();
      unsubCats();
      unsubRecs();
    };
  }, [db, branchId, isAdmin, selectedUserIdForAdmin]);

  // Save Book
  const handleSaveBook = async () => {
    if (!accessionNo.trim() || !bookTitle.trim() || !bookAuthor.trim()) {
      toast({ variant: 'destructive', title: 'Missing Information', description: 'Accession number, title, and author are required.' });
      return;
    }
    if (!db) return;
    try {
      const id = `book-${Date.now()}`;
      const matchedCat = categories.find(c => c.id === bookCategoryId);
      const record: LibraryBook = {
        id,
        branchId,
        accessionNumber: accessionNo.trim().toUpperCase(),
        title: bookTitle.trim(),
        author: bookAuthor.trim(),
        publisher: bookPublisher.trim() || undefined,
        categoryId: bookCategoryId || 'general',
        categoryName: matchedCat?.name || 'General Literature',
        shelfLocation: shelfLocation.trim(),
        totalCopies: Number(totalCopies) || 1,
        availableCopies: Number(totalCopies) || 1,
        price: Number(bookPrice) || 0,
        status: 'Available',
        createdAt: new Date().toISOString(),
      };
      await setDoc(doc(db, 'library_books', id), record);
      toast({ title: 'Book Added to Library Catalog', description: `${bookTitle} (${record.accessionNumber}) cataloged.` });
      setIsAddBookOpen(false);
      setAccessionNo('');
      setBookTitle('');
      setBookAuthor('');
      setBookPublisher('');
    } catch (e: unknown) {
      toast({ variant: 'destructive', title: 'Error', description: (e instanceof Error ? e.message : String(e)) });
    }
  };

  // Save Category
  const handleSaveCategory = async () => {
    if (!newCatName.trim()) {
      toast({ variant: 'destructive', title: 'Category Name Required' });
      return;
    }
    if (!db) return;
    try {
      const id = `cat-${Date.now()}`;
      const record: BookCategory = {
        id,
        branchId,
        name: newCatName.trim(),
        code: newCatCode.trim().toUpperCase() || undefined,
        createdAt: new Date().toISOString(),
      };
      await setDoc(doc(db, 'library_categories', id), record);
      toast({ title: 'Book Category Created', description: newCatName });
      setIsAddCatOpen(false);
      setNewCatName('');
      setNewCatCode('');
    } catch (e: unknown) {
      toast({ variant: 'destructive', title: 'Error', description: (e instanceof Error ? e.message : String(e)) });
    }
  };

  // Issue Book
  const handleIssueBook = async () => {
    const selectedBook = books.find(b => b.id === issueBookId);
    if (!selectedBook || selectedBook.availableCopies <= 0) {
      toast({ variant: 'destructive', title: 'Unavailable', description: 'Selected title has 0 available physical copies.' });
      return;
    }
    if (!borrowerId.trim()) {
      toast({ variant: 'destructive', title: 'Borrower Required', description: 'Select a valid student or staff member.' });
      return;
    }
    if (!db) return;

    let bName = 'Member';
    let bAdm = '';
    let bPhone = '';

    if (borrowerType === 'Student') {
      const std = students?.find(s => s.id === borrowerId);
      bName = std?.name || 'Student';
      bAdm = std?.admissionNo || '';
      bPhone = std?.phoneNumber || '';
    } else {
      const emp = employees?.find(e => e.id === borrowerId || (e as any).userId === borrowerId);
      bName = emp?.name || 'Staff';
      bPhone = (emp as any)?.phone || '';
    }

    try {
      const id = `issue-${Date.now()}`;
      const issueDate = new Date();
      const dueDate = new Date();
      dueDate.setDate(dueDate.getDate() + dueDateDays);

      const record: BookIssueRecord = {
        id,
        branchId,
        bookId: selectedBook.id,
        accessionNumber: selectedBook.accessionNumber,
        bookTitle: selectedBook.title,
        borrowerType,
        borrowerId,
        borrowerName: bName,
        borrowerAdmissionNo: bAdm,
        borrowerPhone: bPhone,
        issueDate: issueDate.toISOString().slice(0, 10),
        dueDate: dueDate.toISOString().slice(0, 10),
        finePerDay: 5,
        calculatedFine: 0,
        paidFine: 0,
        status: 'Issued',
        issuedBy: currentUserProfile?.displayName || 'Librarian',
        createdAt: new Date().toISOString(),
      };

      await setDoc(doc(db, 'library_issues', id), record);
      await updateDoc(doc(db, 'library_books', selectedBook.id), {
        availableCopies: Math.max(0, selectedBook.availableCopies - 1),
      });

      toast({
        title: 'Book Issued Successfully! 📚',
        description: `Issued "${selectedBook.title}" to ${bName}. Return due by ${record.dueDate}.`,
      });
      setIsIssueBookOpen(false);
      setIssueBookId('');
      setBorrowerId('');
    } catch (e: unknown) {
      toast({ variant: 'destructive', title: 'Issue Error', description: (e instanceof Error ? e.message : String(e)) });
    }
  };

  // Process Return & Fine calculation
  const handleReturnBook = async (issue: BookIssueRecord) => {
    if (!db) return;
    try {
      const today = new Date().toISOString().slice(0, 10);
      const due = new Date(issue.dueDate);
      const ret = new Date(today);
      const diffDays = Math.max(0, Math.ceil((ret.getTime() - due.getTime()) / (1000 * 60 * 60 * 24)));
      const fine = diffDays * (issue.finePerDay || 5);

      await updateDoc(doc(db, 'library_issues', issue.id), {
        status: 'Returned',
        returnDate: today,
        calculatedFine: fine,
      });

      const matchedBook = books.find(b => b.id === issue.bookId);
      if (matchedBook) {
        await updateDoc(doc(db, 'library_books', matchedBook.id), {
          availableCopies: Math.min(matchedBook.totalCopies, matchedBook.availableCopies + 1),
        });
      }

      toast({
        title: 'Book Returned ✓',
        description: fine > 0 ? `Returned with ${diffDays} days overdue. Calculated late fine: ₹${fine}` : 'Returned on time without fines.',
      });
    } catch (e: unknown) {
      toast({ variant: 'destructive', title: 'Return Error', description: (e instanceof Error ? e.message : String(e)) });
    }
  };

  // Export Catalogue
  const handleExportBooks = () => {
    if (!books.length) return;
    const data = books.map(b => ({
      'Accession No': b.accessionNumber,
      'Title': b.title,
      'Author': b.author,
      'Category': b.categoryName,
      'Shelf Location': b.shelfLocation || '',
      'Total Copies': b.totalCopies,
      'Available': b.availableCopies,
      'Price': b.price || 0,
    }));
    const ws = XLSX.utils.json_to_sheet(data);
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, 'Books Catalogue');
    XLSX.writeFile(wb, `Library_Catalogue_${new Date().toISOString().slice(0, 10)}.xlsx`);
  };

  const filteredBooks = React.useMemo(() => {
    return books.filter(b => {
      if (selectedCatFilter !== 'all' && b.categoryId !== selectedCatFilter) return false;
      if (searchQuery.trim()) {
        const q = searchQuery.toLowerCase();
        return b.title.toLowerCase().includes(q) || b.author.toLowerCase().includes(q) || b.accessionNumber.toLowerCase().includes(q);
      }
      return true;
    });
  }, [books, selectedCatFilter, searchQuery]);

  return (
    <div className="space-y-6">
      {/* Banner */}
      <div className="rounded-3xl border border-amber-500/20 bg-gradient-to-r from-slate-950 via-amber-950 to-slate-900 p-6 md:p-8 text-white shadow-xl flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div className="space-y-2">
          <div className="flex items-center gap-2">
            <Badge className="bg-amber-500/20 text-amber-300 border border-amber-500/30 text-xs font-bold">
              Central Sikh Reference & Institutional Library
            </Badge>
            <Badge className="bg-emerald-500/20 text-emerald-300 border border-emerald-500/30 text-[10px] font-bold flex items-center gap-1">
              <ShieldCheck className="h-3 w-3" /> Accession Registered
            </Badge>
          </div>
          <h1 className="text-2xl md:text-3xl font-black tracking-tight text-white">
            Library &amp; Book Circulation Bureau
          </h1>
          <p className="text-xs md:text-sm text-white/80 max-w-2xl font-medium">
            Manage academic textbooks, Sikh history literature, accession serials, book issues, return inspections, and overdue fines.
          </p>
        </div>

        <div className="flex items-center gap-2.5 flex-wrap">
          <Button
            onClick={() => setIsIssueBookOpen(true)}
            className="h-10 rounded-2xl bg-gradient-to-r from-amber-500 to-orange-600 hover:from-amber-600 hover:to-orange-700 text-white font-bold text-xs gap-2 shadow-lg"
          >
            <BookMarked className="h-4 w-4" />
            <span>Issue Book</span>
          </Button>
          <Button
            onClick={() => setIsAddBookOpen(true)}
            variant="outline"
            className="h-10 rounded-2xl border-white/20 bg-white/10 hover:bg-white/20 text-white font-bold text-xs gap-2"
          >
            <Plus className="h-4 w-4" />
            <span>Catalog New Title</span>
          </Button>
        </div>
      </div>

      {/* Tabs */}
      <Tabs value={activeTab} onValueChange={(v: any) => setActiveTab(v)} className="space-y-6">
        <div className="bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 p-1.5 rounded-2xl shadow-sm overflow-x-auto">
          <TabsList className="bg-transparent h-auto w-full flex justify-start gap-1 p-0">
            <TabsTrigger value="books" className="flex items-center gap-2 px-4 py-2.5 rounded-xl font-black text-xs uppercase tracking-wider data-[state=active]:bg-amber-600 data-[state=active]:text-white">
              <BookOpen className="w-4 h-4" /> Books Catalogue ({books.length})
            </TabsTrigger>
            <TabsTrigger value="circulation" className="flex items-center gap-2 px-4 py-2.5 rounded-xl font-black text-xs uppercase tracking-wider data-[state=active]:bg-amber-600 data-[state=active]:text-white">
              <RotateCcw className="w-4 h-4" /> Active Circulation ({issueRecords.filter(r => r.status === 'Issued').length})
            </TabsTrigger>
            <TabsTrigger value="categories" className="flex items-center gap-2 px-4 py-2.5 rounded-xl font-black text-xs uppercase tracking-wider data-[state=active]:bg-amber-600 data-[state=active]:text-white">
              <LibraryBig className="w-4 h-4" /> Categories ({categories.length})
            </TabsTrigger>
            <TabsTrigger value="my_issued" className="flex items-center gap-2 px-4 py-2.5 rounded-xl font-black text-xs uppercase tracking-wider data-[state=active]:bg-amber-600 data-[state=active]:text-white">
              <Coins className="w-4 h-4" /> Overdue &amp; Fines Log
            </TabsTrigger>
            <TabsTrigger value="scanner" className="flex items-center gap-2 px-4 py-2.5 rounded-xl font-black text-xs uppercase tracking-wider data-[state=active]:bg-amber-600 data-[state=active]:text-white">
              <QrCode className="w-4 h-4" /> Barcode &amp; Quick Desk
            </TabsTrigger>
          </TabsList>
        </div>

        {/* TAB 1: BOOKS CATALOGUE */}
        <TabsContent value="books" className="space-y-4 m-0">
          <Card className="rounded-3xl border-slate-200/80 bg-white shadow-sm overflow-hidden">
            <CardHeader className="bg-slate-50/80 border-b border-slate-100 py-4 px-6 flex flex-col md:flex-row md:items-center justify-between gap-4">
              <div>
                <CardTitle className="text-base font-black text-slate-900">Catalogue Registry &amp; Stock</CardTitle>
                <CardDescription className="text-xs text-slate-500">Accession numbers, shelf locations, and availability tracking.</CardDescription>
              </div>
              <div className="flex items-center gap-2 flex-wrap">
                <Input
                  value={searchQuery}
                  onChange={e => setSearchQuery(e.target.value)}
                  placeholder="Search by title, author, accession..."
                  className="w-64 h-9 rounded-xl text-xs bg-white"
                />
                <Button variant="outline" size="sm" onClick={handleExportBooks} className="h-9 rounded-xl font-bold text-xs gap-2 border-slate-200">
                  <Download className="h-3.5 w-3.5 text-amber-600" /> Export Excel
                </Button>
                <Button size="sm" onClick={() => setIsAddBookOpen(true)} className="h-9 rounded-xl font-bold text-xs gap-2 bg-amber-600 hover:bg-amber-700 text-white">
                  <Plus className="h-3.5 w-3.5" /> Add Title
                </Button>
              </div>
            </CardHeader>
            <CardContent className="p-0">
              <Table>
                <TableHeader className="bg-slate-50 border-b border-slate-100">
                  <TableRow>
                    <TableHead className="pl-6 text-[10px] font-black uppercase">Accession #</TableHead>
                    <TableHead className="text-[10px] font-black uppercase">Book Title</TableHead>
                    <TableHead className="text-[10px] font-black uppercase">Author</TableHead>
                    <TableHead className="text-[10px] font-black uppercase">Category</TableHead>
                    <TableHead className="text-[10px] font-black uppercase">Shelf</TableHead>
                    <TableHead className="text-[10px] font-black uppercase text-center">Copies (Avail/Total)</TableHead>
                    <TableHead className="text-[10px] font-black uppercase text-right pr-6">Price</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {filteredBooks.length === 0 ? (
                    <TableRow><TableCell colSpan={7} className="h-32 text-center text-slate-400 text-xs">No catalogued books found.</TableCell></TableRow>
                  ) : (
                    filteredBooks.map(b => (
                      <TableRow key={b.id} className="hover:bg-amber-50/20">
                        <TableCell className="pl-6 font-mono font-bold text-xs text-amber-700">{b.accessionNumber}</TableCell>
                        <TableCell className="font-bold text-xs text-slate-900">{b.title}</TableCell>
                        <TableCell className="text-xs">{b.author}</TableCell>
                        <TableCell className="text-xs"><Badge variant="outline">{b.categoryName}</Badge></TableCell>
                        <TableCell className="text-xs font-mono">{b.shelfLocation || '—'}</TableCell>
                        <TableCell className="text-center font-bold text-xs">
                          <span className={b.availableCopies > 0 ? 'text-emerald-600' : 'text-rose-600'}>{b.availableCopies}</span> / {b.totalCopies}
                        </TableCell>
                        <TableCell className="text-right pr-6 text-xs font-bold">₹{b.price || 0}</TableCell>
                      </TableRow>
                    ))
                  )}
                </TableBody>
              </Table>
            </CardContent>
          </Card>
        </TabsContent>

        {/* TAB 2: CIRCULATION */}
        <TabsContent value="circulation" className="space-y-4 m-0">
          <Card className="rounded-3xl border-slate-200/80 bg-white shadow-sm overflow-hidden">
            <CardHeader className="bg-slate-50/80 border-b border-slate-100 py-4 px-6 flex flex-row items-center justify-between">
              <div>
                <CardTitle className="text-base font-black text-slate-900">Active Book Issues &amp; Return Desk</CardTitle>
                <CardDescription className="text-xs text-slate-500">Record returns and compute overdue fines automatically.</CardDescription>
              </div>
              <Button size="sm" onClick={() => setIsIssueBookOpen(true)} className="h-9 rounded-xl font-bold text-xs gap-2 bg-amber-600 text-white">
                <Plus className="h-3.5 w-3.5" /> Issue Book
              </Button>
            </CardHeader>
            <CardContent className="p-0">
              <Table>
                <TableHeader className="bg-slate-50">
                  <TableRow>
                    <TableHead className="pl-6 text-[10px] font-black uppercase">Book / Accession</TableHead>
                    <TableHead className="text-[10px] font-black uppercase">Borrower</TableHead>
                    <TableHead className="text-[10px] font-black uppercase">Issue Date</TableHead>
                    <TableHead className="text-[10px] font-black uppercase">Due Date</TableHead>
                    <TableHead className="text-[10px] font-black uppercase text-center">Status</TableHead>
                    <TableHead className="text-right pr-6 text-[10px] font-black uppercase">Action</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {issueRecords.length === 0 ? (
                    <TableRow><TableCell colSpan={6} className="h-32 text-center text-slate-400 text-xs">No active loan records.</TableCell></TableRow>
                  ) : (
                    issueRecords.map(r => (
                      <TableRow key={r.id}>
                        <TableCell className="pl-6 font-bold text-xs">
                          {r.bookTitle}
                          <div className="text-[10px] font-mono text-muted-foreground">{r.accessionNumber}</div>
                        </TableCell>
                        <TableCell className="text-xs">
                          <div className="font-bold">{r.borrowerName} ({r.borrowerType})</div>
                          {r.borrowerAdmissionNo && <div className="text-[10px] font-mono text-muted-foreground">Adm: {r.borrowerAdmissionNo}</div>}
                        </TableCell>
                        <TableCell className="text-xs font-mono">{r.issueDate}</TableCell>
                        <TableCell className="text-xs font-mono font-bold text-amber-700">{r.dueDate}</TableCell>
                        <TableCell className="text-center">
                          <Badge className={r.status === 'Returned' ? 'bg-slate-200 text-slate-800 text-[9px]' : 'bg-emerald-600 text-white text-[9px]'}>
                            {r.status}
                          </Badge>
                        </TableCell>
                        <TableCell className="text-right pr-6">
                          {r.status === 'Issued' ? (
                            <Button size="sm" onClick={() => handleReturnBook(r)} className="h-8 rounded-xl font-bold text-xs bg-emerald-600 text-white">
                              Return Book
                            </Button>
                          ) : (
                            <span className="text-[10px] text-muted-foreground font-semibold">Returned on {r.returnDate}</span>
                          )}
                        </TableCell>
                      </TableRow>
                    ))
                  )}
                </TableBody>
              </Table>
            </CardContent>
          </Card>
        </TabsContent>

        {/* TAB 3: CATEGORIES */}
        <TabsContent value="categories" className="space-y-4 m-0">
          <Card className="rounded-3xl border-slate-200/80 bg-white shadow-sm overflow-hidden">
            <CardHeader className="bg-slate-50/80 border-b border-slate-100 py-4 px-6 flex flex-row items-center justify-between">
              <div>
                <CardTitle className="text-base font-black text-slate-900">Book Categories &amp; Genres</CardTitle>
                <CardDescription className="text-xs text-slate-500">Classification tags for institutional collections.</CardDescription>
              </div>
              <Button size="sm" onClick={() => setIsAddCatOpen(true)} className="h-9 rounded-xl font-bold text-xs gap-2 bg-amber-600 text-white">
                <Plus className="h-3.5 w-3.5" /> New Category
              </Button>
            </CardHeader>
            <CardContent className="p-0">
              <Table>
                <TableHeader className="bg-slate-50">
                  <TableRow>
                    <TableHead className="pl-6 text-[10px] font-black uppercase">Category Name</TableHead>
                    <TableHead className="text-[10px] font-black uppercase">Classification Code</TableHead>
                    <TableHead className="text-[10px] font-black uppercase text-right pr-6">Books Count</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {categories.length === 0 ? (
                    <TableRow><TableCell colSpan={3} className="h-32 text-center text-slate-400 text-xs">No categories created.</TableCell></TableRow>
                  ) : (
                    categories.map(c => (
                      <TableRow key={c.id}>
                        <TableCell className="pl-6 font-bold text-xs">{c.name}</TableCell>
                        <TableCell className="text-xs font-mono">{c.code || '—'}</TableCell>
                        <TableCell className="text-right pr-6 text-xs font-bold">
                          {books.filter(b => b.categoryId === c.id).length} Titles
                        </TableCell>
                      </TableRow>
                    ))
                  )}
                </TableBody>
              </Table>
            </CardContent>
          </Card>
        </TabsContent>

        {/* TAB 4: FINES LOG */}
        <TabsContent value="my_issued" className="space-y-4 m-0">
          <Card className="rounded-3xl border-slate-200/80 bg-white shadow-sm overflow-hidden">
            <CardHeader className="bg-slate-50/80 border-b border-slate-100 py-4 px-6">
              <CardTitle className="text-base font-black text-slate-900">Late Return Penalties &amp; Overdue Fines</CardTitle>
              <CardDescription className="text-xs text-slate-500">Fine policy: ₹5/day beyond the designated due date.</CardDescription>
            </CardHeader>
            <CardContent className="p-0">
              <Table>
                <TableHeader className="bg-slate-50">
                  <TableRow>
                    <TableHead className="pl-6 text-[10px] font-black uppercase">Borrower</TableHead>
                    <TableHead className="text-[10px] font-black uppercase">Book</TableHead>
                    <TableHead className="text-[10px] font-black uppercase">Due Date</TableHead>
                    <TableHead className="text-[10px] font-black uppercase">Return Date</TableHead>
                    <TableHead className="text-[10px] font-black uppercase text-right pr-6">Late Fine</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {issueRecords.filter(r => (r.calculatedFine || 0) > 0).length === 0 ? (
                    <TableRow><TableCell colSpan={5} className="h-32 text-center text-slate-400 text-xs">No overdue penalties recorded.</TableCell></TableRow>
                  ) : (
                    issueRecords.filter(r => (r.calculatedFine || 0) > 0).map(r => (
                      <TableRow key={r.id}>
                        <TableCell className="pl-6 font-bold text-xs">{r.borrowerName}</TableCell>
                        <TableCell className="text-xs">{r.bookTitle}</TableCell>
                        <TableCell className="text-xs font-mono">{r.dueDate}</TableCell>
                        <TableCell className="text-xs font-mono">{r.returnDate || 'Pending Return'}</TableCell>
                        <TableCell className="text-right pr-6 text-xs font-bold text-rose-600">₹{r.calculatedFine}</TableCell>
                      </TableRow>
                    ))
                  )}
                </TableBody>
              </Table>
            </CardContent>
          </Card>
        </TabsContent>

        {/* TAB 5: BARCODE SCANNER & QUICK DESK */}
        <TabsContent value="scanner" className="space-y-4 m-0">
          <Card className="rounded-3xl border-slate-200/80 bg-white shadow-sm overflow-hidden">
            <CardHeader className="bg-gradient-to-r from-amber-50 to-orange-50 border-b border-amber-100 py-5 px-6">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div className="space-y-1">
                  <div className="flex items-center gap-2">
                    <span className="p-2 rounded-xl bg-amber-500 text-white shadow-sm"><QrCode className="h-4 w-4" /></span>
                    <CardTitle className="text-base font-black text-slate-900">Barcode Scanner &amp; Quick Circulation Desk</CardTitle>
                  </div>
                  <CardDescription className="text-xs text-slate-600">Scan book accession barcode or USB barcode gun to view stock and instant return/issue.</CardDescription>
                </div>
              </div>
            </CardHeader>
            <CardContent className="p-6 space-y-6">
              <div className="max-w-xl mx-auto p-5 rounded-2xl border-2 border-dashed border-amber-300 bg-amber-50/40 space-y-4 text-center">
                <QrCode className="mx-auto h-10 w-10 text-amber-600" />
                <div>
                  <h4 className="text-sm font-bold text-slate-900">Scan or Type Accession Barcode Number</h4>
                  <p className="text-xs text-slate-500">Supports standard USB barcode readers, optical scanners, or manual entry.</p>
                </div>
                <div className="flex items-center gap-2 max-w-md mx-auto">
                  <Input
                    placeholder="Scan accession (e.g. SGPC-LIB-1001)..."
                    value={quickScanAccession}
                    onChange={(e) => setQuickScanAccession(e.target.value.toUpperCase())}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter' && quickScanAccession.trim()) {
                        const found = books.find(b => b.accessionNumber.toUpperCase() === quickScanAccession.trim().toUpperCase());
                        if (found) {
                          toast({ title: 'Book Identified', description: `${found.title} by ${found.author} (Shelf: ${found.shelfLocation || 'A-1'})` });
                        } else {
                          toast({ variant: 'destructive', title: 'Not Found', description: `No catalogued book with Accession #${quickScanAccession}` });
                        }
                      }
                    }}
                    className="h-11 rounded-xl font-mono font-bold text-sm bg-white"
                  />
                  <Button
                    onClick={() => {
                      if (!quickScanAccession.trim()) return;
                      const found = books.find(b => b.accessionNumber.toUpperCase() === quickScanAccession.trim().toUpperCase());
                      if (found) {
                        toast({ title: 'Book Identified', description: `${found.title} by ${found.author} (Available: ${found.availableCopies}/${found.totalCopies})` });
                      } else {
                        toast({ variant: 'destructive', title: 'Not Found', description: `No catalogued book with Accession #${quickScanAccession}` });
                      }
                    }}
                    className="h-11 px-5 rounded-xl bg-amber-600 hover:bg-amber-700 text-white font-bold text-xs"
                  >
                    Lookup
                  </Button>
                </div>
              </div>

              {quickScanAccession && (() => {
                const bookMatch = books.find(b => b.accessionNumber.toUpperCase() === quickScanAccession.trim().toUpperCase());
                const activeLoan = issueRecords.find(r => r.accessionNumber.toUpperCase() === quickScanAccession.trim().toUpperCase() && r.status === 'Issued');
                if (!bookMatch) return null;
                return (
                  <div className="p-5 rounded-2xl border border-amber-200 bg-white shadow-sm space-y-4 max-w-2xl mx-auto animate-in fade-in">
                    <div className="flex items-start justify-between gap-3">
                      <div>
                        <Badge className="bg-amber-100 text-amber-900 font-mono text-xs">{bookMatch.accessionNumber}</Badge>
                        <h3 className="text-base font-black text-slate-900 mt-1">{bookMatch.title}</h3>
                        <p className="text-xs text-slate-600">Author: <b>{bookMatch.author}</b> · Category: <b>{bookMatch.categoryName}</b></p>
                        <p className="text-xs text-slate-500">Shelf: <b>{bookMatch.shelfLocation || 'A-1'}</b> · Available Copies: <b className="text-emerald-700">{bookMatch.availableCopies}</b> of {bookMatch.totalCopies}</p>
                      </div>
                      <div className="text-right">
                        <span className="text-xs font-bold text-slate-500 block">Status</span>
                        {activeLoan ? (
                          <Badge className="bg-rose-100 text-rose-800 border-rose-300">Currently Issued</Badge>
                        ) : (
                          <Badge className="bg-emerald-100 text-emerald-800 border-emerald-300">In Library (Available)</Badge>
                        )}
                      </div>
                    </div>

                    {activeLoan ? (
                      <div className="p-4 rounded-xl bg-rose-50/60 border border-rose-200 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                        <div className="text-xs text-rose-950 space-y-0.5">
                          <p><b>Borrowed by:</b> {activeLoan.borrowerName} ({activeLoan.borrowerType})</p>
                          <p><b>Issue Date:</b> {activeLoan.issueDate} · <b>Due Date:</b> <span className="font-bold text-rose-700">{activeLoan.dueDate}</span></p>
                        </div>
                        <Button
                          size="sm"
                          onClick={async () => {
                            await handleReturnBook(activeLoan);
                            setQuickScanAccession('');
                          }}
                          className="rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-xs shrink-0"
                        >
                          Confirm Quick Return
                        </Button>
                      </div>
                    ) : (
                      <div className="p-4 rounded-xl bg-emerald-50/60 border border-emerald-200 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                        <span className="text-xs text-emerald-950 font-medium">Ready for immediate checkout to scholar or faculty.</span>
                        <Button
                          size="sm"
                          onClick={() => {
                            setIssueBookId(bookMatch.id);
                            setIsIssueBookOpen(true);
                          }}
                          className="rounded-xl bg-amber-600 hover:bg-amber-700 text-white font-bold text-xs shrink-0"
                        >
                          Issue This Book
                        </Button>
                      </div>
                    )}
                  </div>
                );
              })()}
            </CardContent>
          </Card>
        </TabsContent>
      </Tabs>

      {/* DIALOG: ADD BOOK */}
      <Dialog open={isAddBookOpen} onOpenChange={setIsAddBookOpen}>
        <DialogContent className="max-w-lg rounded-3xl">
          <DialogHeader>
            <DialogTitle className="font-black text-xl">Catalog New Book Title</DialogTitle>
            <DialogDescription className="text-xs">Add book details to the institutional accession register.</DialogDescription>
          </DialogHeader>
          <div className="space-y-3 py-2 text-xs">
            <div className="grid grid-cols-2 gap-3">
              <div>
                <Label className="text-[10px] font-black uppercase">Accession Number *</Label>
                <Input value={accessionNo} onChange={e => setAccessionNo(e.target.value)} placeholder="e.g. SGPC-LIB-1001" className="rounded-xl h-10 mt-1 font-mono" />
              </div>
              <div>
                <Label className="text-[10px] font-black uppercase">Shelf Location</Label>
                <Input value={shelfLocation} onChange={e => setShelfLocation(e.target.value)} placeholder="e.g. Shelf B-4" className="rounded-xl h-10 mt-1" />
              </div>
            </div>
            <div>
              <Label className="text-[10px] font-black uppercase">Title *</Label>
              <Input value={bookTitle} onChange={e => setBookTitle(e.target.value)} placeholder="Book Title" className="rounded-xl h-10 mt-1" />
            </div>
            <div>
              <Label className="text-[10px] font-black uppercase">Author *</Label>
              <Input value={bookAuthor} onChange={e => setBookAuthor(e.target.value)} placeholder="Author name" className="rounded-xl h-10 mt-1" />
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <Label className="text-[10px] font-black uppercase">Category</Label>
                <Select value={bookCategoryId} onValueChange={setBookCategoryId}>
                  <SelectTrigger className="rounded-xl h-10 mt-1"><SelectValue placeholder="Select Category" /></SelectTrigger>
                  <SelectContent className="rounded-xl">
                    {categories.map(c => (
                      <SelectItem key={c.id} value={c.id}>{c.name}</SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <div>
                <Label className="text-[10px] font-black uppercase">Number of Copies</Label>
                <Input type="number" min={1} value={totalCopies} onChange={e => setTotalCopies(Number(e.target.value))} className="rounded-xl h-10 mt-1" />
              </div>
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setIsAddBookOpen(false)} className="rounded-xl">Cancel</Button>
            <Button onClick={handleSaveBook} className="rounded-xl bg-amber-600 hover:bg-amber-700 text-white font-bold">Catalog Book</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* DIALOG: ADD CATEGORY */}
      <Dialog open={isAddCatOpen} onOpenChange={setIsAddCatOpen}>
        <DialogContent className="max-w-md rounded-3xl">
          <DialogHeader>
            <DialogTitle className="font-black text-xl">New Book Category</DialogTitle>
            <DialogDescription className="text-xs">Classify volumes into distinct literary and curriculum genres.</DialogDescription>
          </DialogHeader>
          <div className="space-y-3 py-2 text-xs">
            <div>
              <Label className="text-[10px] font-black uppercase">Category Name *</Label>
              <Input value={newCatName} onChange={e => setNewCatName(e.target.value)} placeholder="e.g. Sikh Gurmat &amp; History" className="rounded-xl h-10 mt-1" />
            </div>
            <div>
              <Label className="text-[10px] font-black uppercase">Classification Code</Label>
              <Input value={newCatCode} onChange={e => setNewCatCode(e.target.value)} placeholder="e.g. SIKH-HIST" className="rounded-xl h-10 mt-1 font-mono" />
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setIsAddCatOpen(false)} className="rounded-xl">Cancel</Button>
            <Button onClick={handleSaveCategory} className="rounded-xl bg-amber-600 hover:bg-amber-700 text-white font-bold">Create Category</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* DIALOG: ISSUE BOOK */}
      <Dialog open={isIssueBookOpen} onOpenChange={setIsIssueBookOpen}>
        <DialogContent className="max-w-md rounded-3xl">
          <DialogHeader>
            <DialogTitle className="font-black text-xl">Issue Book to Member</DialogTitle>
            <DialogDescription className="text-xs">Circulate title to student or faculty with return due date.</DialogDescription>
          </DialogHeader>
          <div className="space-y-3 py-2 text-xs">
            <div>
              <Label className="text-[10px] font-black uppercase">Select Book Title *</Label>
              <Select value={issueBookId} onValueChange={setIssueBookId}>
                <SelectTrigger className="rounded-xl h-10 mt-1"><SelectValue placeholder="Choose Book" /></SelectTrigger>
                <SelectContent className="rounded-xl max-h-56">
                  {books.map(b => (
                    <SelectItem key={b.id} value={b.id} disabled={b.availableCopies <= 0}>
                      {b.title} ({b.accessionNumber}) · Avail: {b.availableCopies}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <Label className="text-[10px] font-black uppercase">Borrower Type</Label>
                <Select value={borrowerType} onValueChange={(v: any) => setBorrowerType(v)}>
                  <SelectTrigger className="rounded-xl h-10 mt-1"><SelectValue /></SelectTrigger>
                  <SelectContent className="rounded-xl">
                    <SelectItem value="Student">Student</SelectItem>
                    <SelectItem value="Staff">Faculty / Staff</SelectItem>
                  </SelectContent>
                </Select>
              </div>
              <div>
                <Label className="text-[10px] font-black uppercase">Loan Duration (Days)</Label>
                <Input type="number" min={1} value={dueDateDays} onChange={e => setDueDateDays(Number(e.target.value))} className="rounded-xl h-10 mt-1" />
              </div>
            </div>
            <div className="space-y-2 p-3 bg-amber-50/50 border border-amber-200/60 rounded-2xl">
              <div className="flex items-center justify-between">
                <Label className="text-[10px] font-black uppercase text-amber-900">
                  {borrowerType === 'Student' ? 'Student & Class Registry Auto-Fill' : 'Staff Database Selection'}
                </Label>
                <Badge variant="outline" className="text-[9px] bg-white text-amber-800 border-amber-300">
                  {borrowerType === 'Student' ? `${students.length} Enrolled` : `${employees.length} Staff`}
                </Badge>
              </div>

              {borrowerType === 'Student' && (
                <div className="grid grid-cols-2 gap-2">
                  <Select value={borrowerClassFilter} onValueChange={setBorrowerClassFilter}>
                    <SelectTrigger className="h-9 rounded-xl text-xs bg-white"><SelectValue placeholder="All Classes" /></SelectTrigger>
                    <SelectContent className="rounded-xl max-h-48">
                      <SelectItem value="ALL">All Classes & Sections</SelectItem>
                      {libraryAvailableClasses.map(c => <SelectItem key={c} value={c}>{c}</SelectItem>)}
                    </SelectContent>
                  </Select>
                  <Input
                    placeholder="Filter by name / adm..."
                    value={borrowerSearchQuery}
                    onChange={e => setBorrowerSearchQuery(e.target.value)}
                    className="h-9 rounded-xl text-xs bg-white"
                  />
                </div>
              )}

              <Select value={borrowerId} onValueChange={setBorrowerId}>
                <SelectTrigger className="rounded-xl h-10 bg-white"><SelectValue placeholder={`Choose ${borrowerType}...`} /></SelectTrigger>
                <SelectContent className="rounded-xl max-h-56">
                  {borrowerType === 'Student' ? (
                    (students || [])
                      .filter(s => borrowerClassFilter === 'ALL' || (s.className || s.currentClass || '') === borrowerClassFilter)
                      .filter(s => {
                        if (!borrowerSearchQuery.trim()) return true;
                        const q = borrowerSearchQuery.toLowerCase();
                        return (s.name || '').toLowerCase().includes(q) || (s.admissionNo || '').toLowerCase().includes(q);
                      })
                      .slice(0, 150)
                      .map(s => (
                        <SelectItem key={s.id} value={s.id}>
                          {s.name} (Adm: {s.admissionNo}) · Class: {s.className || s.currentClass || 'N/A'} - {s.section || 'A'}
                        </SelectItem>
                      ))
                  ) : (
                    (employees || [])
                      .slice(0, 150)
                      .map(e => (
                        <SelectItem key={e.id} value={e.id}>{e.name || e.firstName} · {e.designation || 'Staff'}</SelectItem>
                      ))
                  )}
                </SelectContent>
              </Select>

              {borrowerId && borrowerType === 'Student' && (() => {
                const sel = (students || []).find(s => s.id === borrowerId);
                if (!sel) return null;
                return (
                  <div className="mt-2 p-2.5 rounded-xl bg-white border border-amber-200/80 text-[11px] space-y-1">
                    <div className="flex justify-between font-bold text-slate-800">
                      <span>{sel.name}</span>
                      <span className="font-mono text-amber-700">Adm #{sel.admissionNo}</span>
                    </div>
                    <div className="text-slate-500 flex justify-between text-[10px]">
                      <span>Class: <strong>{sel.className || sel.currentClass} - {sel.section}</strong></span>
                      <span>Phone: <strong>{sel.phoneNumber || 'Not Listed'}</strong></span>
                    </div>
                  </div>
                );
              })()}
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setIsIssueBookOpen(false)} className="rounded-xl">Cancel</Button>
            <Button onClick={handleIssueBook} className="rounded-xl bg-amber-600 hover:bg-amber-700 text-white font-bold">Confirm Issue</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
