'use client';

import * as React from 'react';
import { useData } from '@/context/data-context';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Badge } from '@/components/ui/badge';
import { useToast } from '@/hooks/use-toast';
import { format, parseISO, isValid } from 'date-fns';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  DialogFooter,
} from '@/components/ui/dialog';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import {
  Calendar as CalendarIcon,
  Plus,
  Trash2,
  Edit2,
  Download,
  CalendarDays,
  Loader2,
  Search,
  CheckCircle2,
  Sparkles,
  Building2,
  Landmark,
  Globe2,
  Bell
} from 'lucide-react';
import type { HolidayItem, HolidayCategory } from '@/lib/types';
import { useAuth } from '@/firebase/provider';
import {
  getPunjabGovtHolidays,
  getSgpcHolidays,
  getAllPunjabAndSgpcHolidays
} from '@/lib/punjab-sgpc-holidays';
import { syncGoogleCalendarHolidaysAction } from '@/app/actions';

interface HolidayManagerDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  defaultYear?: number;
}

export default function HolidayManagerDialog({
  open,
  onOpenChange,
  defaultYear = new Date().getFullYear(),
}: HolidayManagerDialogProps) {
  const { holidays, updateHolidays, currentUserProfile, currentBranchId } = useData();
  const { toast } = useToast();
  const auth = useAuth();
  const [notifyingId, setNotifyingId] = React.useState<string | null>(null);

  // Push a holiday notice to the student & parent portal accounts of this branch.
  const handleNotifyStudents = async (item: HolidayItem) => {
    setNotifyingId(item.id);
    try {
      const token = await auth?.currentUser?.getIdToken();
      if (!token) throw new Error('Sign in again to send holiday notices.');
      const response = await fetch('/api/academics/holiday-notify', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
        body: JSON.stringify({
          date: item.date,
          name: item.name,
          description: item.description,
          category: item.category,
          branchId: currentBranchId || undefined,
        }),
      });
      const data = await response.json().catch(() => ({}));
      if (!response.ok || !data?.success) {
        throw new Error(data?.error || 'Failed to send holiday notices.');
      }
      toast({
        title: 'Holiday Notice Sent',
        description: `${data.delivered ?? 0} student/parent account(s) notified about "${item.name}".`,
      });
    } catch (e: unknown) {
      toast({ variant: 'destructive', title: 'Notice Failed', description: (e instanceof Error ? e.message : String(e)) || 'Could not send holiday notices.' });
    } finally {
      setNotifyingId(null);
    }
  };

  const [selectedYear, setSelectedYear] = React.useState<number>(defaultYear);
  const [searchQuery, setSearchQuery] = React.useState('');
  const [selectedCategory, setSelectedCategory] = React.useState<string>('all');
  const [isSaving, setIsSaving] = React.useState(false);
  const [isSyncingGoogle, setIsSyncingGoogle] = React.useState(false);

  // Local list of holiday items being edited
  const [items, setItems] = React.useState<HolidayItem[]>([]);

  // Editing state for add/edit modal form
  const [isFormOpen, setIsFormOpen] = React.useState(false);
  const [editingId, setEditingId] = React.useState<string | null>(null);
  const [formDate, setFormDate] = React.useState('');
  const [formName, setFormName] = React.useState('');
  const [formCategory, setFormCategory] = React.useState<HolidayCategory>('institutional');
  const [formDesc, setFormDesc] = React.useState('');

  // Synchronize local items from global context on open or update
  React.useEffect(() => {
    if (holidays) {
      const datesList = holidays.holidays || [];
      const storedItems = holidays.holidayItems || [];

      // Build consolidated items list
      const consolidated: HolidayItem[] = [...storedItems];

      // Add any dates from holidays array that aren't yet in holidayItems
      for (const d of datesList) {
        if (!consolidated.some(item => item.date === d)) {
          consolidated.push({
            id: `hol-${d}`,
            date: d,
            name: 'Institutional Holiday',
            category: 'institutional',
            description: 'Designated holiday'
          });
        }
      }

      setItems(consolidated.sort((a, b) => a.date.localeCompare(b.date)));
    }
  }, [holidays, open]);

  // Handle Opening Form for New Holiday
  const handleAddNew = () => {
    setEditingId(null);
    setFormDate(format(new Date(), 'yyyy-MM-dd'));
    setFormName('');
    setFormCategory('institutional');
    setFormDesc('');
    setIsFormOpen(true);
  };

  // Handle Opening Form for Editing Existing Holiday
  const handleEdit = (item: HolidayItem) => {
    setEditingId(item.id);
    setFormDate(item.date);
    setFormName(item.name);
    setFormCategory(item.category || 'institutional');
    setFormDesc(item.description || '');
    setIsFormOpen(true);
  };

  // Save Add/Edit Form
  const handleSaveForm = () => {
    if (!formDate || !formName.trim()) {
      toast({ variant: 'destructive', title: 'Missing Info', description: 'Please enter a valid date and holiday name.' });
      return;
    }

    if (editingId) {
      // Update
      setItems(prev => prev.map(item => {
        if (item.id === editingId) {
          return {
            ...item,
            date: formDate,
            name: formName.trim(),
            category: formCategory,
            description: formDesc.trim() || undefined
          };
        }
        return item;
      }).sort((a, b) => a.date.localeCompare(b.date)));
      toast({ title: 'Holiday Updated', description: `Updated "${formName}". Click Save All Changes to persist.` });
    } else {
      // Add
      const newId = `custom-${formDate}-${Date.now()}`;
      setItems(prev => {
        // If date already exists, update name or append
        const filtered = prev.filter(p => p.date !== formDate);
        return [...filtered, {
          id: newId,
          date: formDate,
          name: formName.trim(),
          category: formCategory,
          description: formDesc.trim() || undefined
        }].sort((a, b) => a.date.localeCompare(b.date));
      });
      toast({ title: 'Holiday Added', description: `Added "${formName}". Click Save All Changes to persist.` });
    }

    setIsFormOpen(false);
  };

  // Delete Holiday
  const handleDelete = (id: string, name: string) => {
    setItems(prev => prev.filter(item => item.id !== id));
    toast({ title: 'Holiday Removed', description: `Removed "${name}". Click Save All Changes to persist.` });
  };

  // 1-Click Load Punjab Govt Holidays
  const handleLoadPunjabGovt = () => {
    const pb = getPunjabGovtHolidays(selectedYear);
    setItems(prev => {
      const merged = [...prev];
      let added = 0;
      for (const p of pb) {
        const existingIdx = merged.findIndex(m => m.date === p.date);
        if (existingIdx === -1) {
          merged.push(p);
          added++;
        } else if (merged[existingIdx].category === 'institutional') {
          merged[existingIdx] = p;
        }
      }
      toast({
        title: 'Punjab Govt Holidays Loaded',
        description: `Imported ${pb.length} gazetted holidays for ${selectedYear}. (${added} new dates added).`
      });
      return merged.sort((a, b) => a.date.localeCompare(b.date));
    });
  };

  // 1-Click Load SGPC Gurpurabs & Sikh Holidays
  const handleLoadSgpc = () => {
    const sgpc = getSgpcHolidays(selectedYear);
    setItems(prev => {
      const merged = [...prev];
      let added = 0;
      for (const s of sgpc) {
        const existingIdx = merged.findIndex(m => m.date === s.date);
        if (existingIdx === -1) {
          merged.push(s);
          added++;
        } else {
          // Augment existing
          merged[existingIdx].name = `${merged[existingIdx].name} / ${s.name}`;
          merged[existingIdx].category = 'sgpc';
        }
      }
      toast({
        title: 'Institutional / Gurpurabs Loaded',
        description: `Imported ${sgpc.length} sacred Gurpurabs & historic Sikh observances for ${selectedYear}.`
      });
      return merged.sort((a, b) => a.date.localeCompare(b.date));
    });
  };

  // 1-Click Load BOTH Punjab Govt & SGPC
  const handleLoadBoth = () => {
    const all = getAllPunjabAndSgpcHolidays(selectedYear);
    setItems(prev => {
      const merged = [...prev];
      let added = 0;
      for (const item of all) {
        const existing = merged.find(m => m.date === item.date);
        if (!existing) {
          merged.push(item);
          added++;
        }
      }
      toast({
        title: 'Punjab Govt & SGPC Ledger Synced',
        description: `Combined official list loaded for ${selectedYear} (${added} dates added).`
      });
      return merged.sort((a, b) => a.date.localeCompare(b.date));
    });
  };

  // Sync Google Calendar
  const handleSyncGoogleCalendar = async () => {
    const accessToken = currentUserProfile?.gmailAccessToken;
    if (!accessToken || !currentUserProfile?.gmailAuthorized) {
      toast({
        variant: 'destructive',
        title: 'Google Account Required',
        description: 'Please connect your Google Account in the Receipt Matrix or Settings first.'
      });
      return;
    }

    setIsSyncingGoogle(true);
    try {
      const { data, items: gItems, error } = await syncGoogleCalendarHolidaysAction({
        accessToken,
        year: selectedYear
      });

      if (error) throw new Error(error);

      if (gItems && gItems.length > 0) {
        let added = 0;
        setItems(prev => {
          const merged = [...prev];
          for (const gi of gItems) {
            const existing = merged.find(m => m.date === gi.date);
            if (!existing) {
              merged.push({
                id: `gcal-${gi.date}-${Date.now()}`,
                date: gi.date,
                name: gi.name || 'Google Calendar Event',
                category: 'national',
                description: 'Synced from Google Calendar'
              });
              added++;
            }
          }
          return merged.sort((a, b) => a.date.localeCompare(b.date));
        });
        toast({
          title: 'Google Calendar Synced',
          description: `Imported ${gItems.length} events (${added} new holidays added).`
        });
      } else if (data && data.length > 0) {
        setItems(prev => {
          const merged = [...prev];
          for (const d of data) {
            if (!merged.some(m => m.date === d)) {
              merged.push({
                id: `gcal-${d}`,
                date: d,
                name: 'Calendar Holiday',
                category: 'national'
              });
            }
          }
          return merged.sort((a, b) => a.date.localeCompare(b.date));
        });
        toast({ title: 'Google Calendar Synced', description: `Added ${data.length} holiday dates.` });
      } else {
        toast({ title: 'No Events Found', description: `No holiday events found for year ${selectedYear}.` });
      }
    } catch (e: unknown) {
      toast({ variant: 'destructive', title: 'Calendar Sync Failed', description: (e instanceof Error ? e.message : String(e)) || 'Error communicating with Google.' });
    } finally {
      setIsSyncingGoogle(false);
    }
  };

  // Persist all holidays to Firestore
  const handleSaveAll = async () => {
    setIsSaving(true);
    try {
      const holidayDates = Array.from(new Set(items.map(i => i.date))).sort();
      await updateHolidays({
        holidays: holidayDates,
        holidayItems: items
      });
      toast({
        title: 'Holidays Saved Successfully',
        description: `Saved ${items.length} institutional holidays into the biometric attendance ledger.`
      });
      onOpenChange(false);
    } catch (e: unknown) {
      toast({ variant: 'destructive', title: 'Save Failed', description: (e instanceof Error ? e.message : String(e)) || 'Could not save holidays.' });
    } finally {
      setIsSaving(false);
    }
  };

  // Filtered items based on search and category
  const filteredItems = items.filter(item => {
    const matchesYear = item.date.startsWith(String(selectedYear));
    const matchesQuery = !searchQuery.trim() ||
      item.name.toLowerCase().includes(searchQuery.toLowerCase()) ||
      item.date.includes(searchQuery) ||
      (item.description && item.description.toLowerCase().includes(searchQuery.toLowerCase()));
    const matchesCategory = selectedCategory === 'all' || item.category === selectedCategory;
    return matchesYear && matchesQuery && matchesCategory;
  });

  const getCategoryBadge = (cat: HolidayCategory) => {
    switch (cat) {
      case 'sgpc':
        return <Badge className="bg-amber-100 text-amber-900 hover:bg-amber-100 border-amber-300 gap-1 text-[10px] font-bold"><Sparkles className="h-3 w-3 text-amber-600" /> Institutional / Gurpurab</Badge>;
      case 'punjab_govt':
        return <Badge className="bg-blue-100 text-blue-900 hover:bg-blue-100 border-blue-300 gap-1 text-[10px] font-bold"><Landmark className="h-3 w-3 text-blue-600" /> Punjab Govt</Badge>;
      case 'national':
        return <Badge className="bg-emerald-100 text-emerald-900 hover:bg-emerald-100 border-emerald-300 gap-1 text-[10px] font-bold"><Globe2 className="h-3 w-3 text-emerald-600" /> National</Badge>;
      default:
        return <Badge variant="outline" className="text-slate-700 bg-slate-50 border-slate-300 gap-1 text-[10px] font-bold"><Building2 className="h-3 w-3 text-slate-500" /> Institutional</Badge>;
    }
  };

  return (
    <>
      <Dialog open={open} onOpenChange={onOpenChange}>
        <DialogContent className="max-w-4xl max-h-[90vh] flex flex-col p-6 overflow-hidden">
          <DialogHeader className="border-b pb-4">
            <div className="flex items-center justify-between">
              <div>
                <DialogTitle className="text-xl font-black tracking-tight flex items-center gap-2">
                  <CalendarIcon className="h-5 w-5 text-primary" />
                  Institutional & Biometric Holiday Manager
                </DialogTitle>
                <DialogDescription className="text-xs text-muted-foreground mt-1">
                  Manage official Punjab Govt gazetted holidays, Institutional / Gurpurabs, and institutional off-days for biometric attendance calculations.
                </DialogDescription>
              </div>
              <div className="flex items-center gap-2">
                <Select value={String(selectedYear)} onValueChange={(val) => setSelectedYear(Number(val))}>
                  <SelectTrigger className="w-28 h-9 text-xs font-bold">
                    <SelectValue placeholder="Year" />
                  </SelectTrigger>
                  <SelectContent>
                    {[2024, 2025, 2026, 2027, 2028].map(y => (
                      <SelectItem key={y} value={String(y)} className="text-xs font-bold">Year {y}</SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            </div>
          </DialogHeader>

          {/* Preset Sync Buttons */}
          <div className="bg-slate-50 p-3 rounded-lg border flex flex-wrap items-center justify-between gap-2 mt-3">
            <div className="flex flex-wrap items-center gap-2">
              <span className="text-[10px] font-black uppercase tracking-wider text-slate-500 mr-1">
                1-Click Sync:
              </span>
              <Button
                type="button"
                size="sm"
                variant="outline"
                onClick={handleLoadPunjabGovt}
                className="h-8 text-xs font-bold border-blue-200 text-blue-800 hover:bg-blue-50"
              >
                <Landmark className="h-3.5 w-3.5 mr-1.5 text-blue-600" />
                Punjab Govt ({selectedYear})
              </Button>
              <Button
                type="button"
                size="sm"
                variant="outline"
                onClick={handleLoadSgpc}
                className="h-8 text-xs font-bold border-amber-200 text-amber-800 hover:bg-amber-50"
              >
                <Sparkles className="h-3.5 w-3.5 mr-1.5 text-amber-600" />
                Institutional / Gurpurabs ({selectedYear})
              </Button>
              <Button
                type="button"
                size="sm"
                variant="outline"
                onClick={handleLoadBoth}
                className="h-8 text-xs font-bold border-purple-200 text-purple-800 hover:bg-purple-50"
              >
                <Download className="h-3.5 w-3.5 mr-1.5 text-purple-600" />
                Both (PB Govt + SGPC Ledger)
              </Button>
              <Button
                type="button"
                size="sm"
                variant="outline"
                onClick={handleSyncGoogleCalendar}
                disabled={isSyncingGoogle}
                className="h-8 text-xs font-bold border-emerald-200 text-emerald-800 hover:bg-emerald-50"
              >
                {isSyncingGoogle ? <Loader2 className="h-3.5 w-3.5 mr-1.5 animate-spin" /> : <CalendarDays className="h-3.5 w-3.5 mr-1.5 text-emerald-600" />}
                Google Calendar
              </Button>
            </div>

            <Button
              type="button"
              size="sm"
              onClick={handleAddNew}
              className="h-8 text-xs font-bold bg-primary hover:bg-primary/90 text-primary-foreground ml-auto"
            >
              <Plus className="h-3.5 w-3.5 mr-1" /> Add Custom Holiday
            </Button>
          </div>

          {/* Filter Bar */}
          <div className="flex items-center gap-3 mt-3">
            <div className="relative flex-1">
              <Search className="absolute left-3 top-2.5 h-3.5 w-3.5 text-muted-foreground" />
              <Input
                placeholder="Search holidays by name or date..."
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                className="pl-9 h-8 text-xs"
              />
            </div>
            <Select value={selectedCategory} onValueChange={setSelectedCategory}>
              <SelectTrigger className="w-44 h-8 text-xs">
                <SelectValue placeholder="Filter Category" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">All Categories</SelectItem>
                <SelectItem value="punjab_govt">Punjab Govt</SelectItem>
                <SelectItem value="sgpc">Institutional / Gurpurabs</SelectItem>
                <SelectItem value="institutional">Institutional</SelectItem>
                <SelectItem value="national">National</SelectItem>
              </SelectContent>
            </Select>
            <div className="text-xs font-bold text-muted-foreground whitespace-nowrap">
              Showing {filteredItems.length} of {items.filter(i => i.date.startsWith(String(selectedYear))).length} for {selectedYear}
            </div>
          </div>

          {/* Holidays Table */}
          <div className="flex-1 overflow-y-auto mt-3 border rounded-md min-h-[260px] max-h-[420px]">
            {filteredItems.length === 0 ? (
              <div className="flex flex-col items-center justify-center p-12 text-center text-muted-foreground">
                <CalendarIcon className="h-10 w-10 text-muted-foreground/40 mb-2" />
                <p className="font-semibold text-sm">No holidays found for {selectedYear}</p>
                <p className="text-xs mt-1">Click &quot;Punjab Govt&quot; or &quot;Institutional / Gurpurabs&quot; above to instantly populate official holidays.</p>
              </div>
            ) : (
              <table className="w-full text-xs text-left">
                <thead className="bg-slate-100 text-slate-700 sticky top-0 uppercase font-black tracking-wider text-[10px] border-b">
                  <tr>
                    <th className="py-2.5 px-3">Date & Day</th>
                    <th className="py-2.5 px-3">Holiday Name</th>
                    <th className="py-2.5 px-3">Category</th>
                    <th className="py-2.5 px-3">Details</th>
                    <th className="py-2.5 px-3 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y">
                  {filteredItems.map(item => {
                    const dateObj = new Date(item.date + 'T00:00:00');
                    const formattedDate = isValid(dateObj) ? format(dateObj, 'EEE, dd MMM yyyy') : item.date;
                    return (
                      <tr key={item.id} className="hover:bg-slate-50 transition-colors">
                        <td className="py-2.5 px-3 font-mono font-bold whitespace-nowrap text-slate-800">
                          {formattedDate}
                        </td>
                        <td className="py-2.5 px-3 font-semibold text-slate-900">
                          {item.name}
                        </td>
                        <td className="py-2.5 px-3">
                          {getCategoryBadge(item.category)}
                        </td>
                        <td className="py-2.5 px-3 text-slate-500 text-[11px] truncate max-w-[200px]">
                          {item.description || '—'}
                        </td>
                        <td className="py-2.5 px-3 text-right space-x-1 whitespace-nowrap">
                          <Button
                            type="button"
                            size="icon"
                            variant="ghost"
                            onClick={() => handleNotifyStudents(item)}
                            disabled={notifyingId === item.id}
                            className="h-7 w-7 text-indigo-600 hover:text-indigo-700 hover:bg-indigo-50"
                            title="Notify students about this holiday"
                          >
                            {notifyingId === item.id ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Bell className="h-3.5 w-3.5" />}
                          </Button>
                          <Button
                            type="button"
                            size="icon"
                            variant="ghost"
                            onClick={() => handleEdit(item)}
                            className="h-7 w-7 text-slate-600 hover:text-primary"
                            title="Edit Holiday"
                          >
                            <Edit2 className="h-3.5 w-3.5" />
                          </Button>
                          <Button
                            type="button"
                            size="icon"
                            variant="ghost"
                            onClick={() => handleDelete(item.id, item.name)}
                            className="h-7 w-7 text-slate-400 hover:text-destructive"
                            title="Delete Holiday"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </Button>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            )}
          </div>

          <DialogFooter className="border-t pt-4 mt-3 flex items-center justify-between sm:justify-between w-full">
            <div className="text-xs text-muted-foreground flex items-center gap-1.5">
              <CheckCircle2 className="h-4 w-4 text-emerald-600" />
              <span>{items.length} total holiday dates registered</span>
            </div>
            <div className="flex gap-2">
              <Button type="button" variant="outline" onClick={() => onOpenChange(false)} disabled={isSaving}>
                Cancel
              </Button>
              <Button type="button" onClick={handleSaveAll} disabled={isSaving}>
                {isSaving && <Loader2 className="h-4 w-4 mr-2 animate-spin" />}
                Save All Holidays
              </Button>
            </div>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Add / Edit Single Holiday Sub-Dialog */}
      <Dialog open={isFormOpen} onOpenChange={setIsFormOpen}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle className="text-base font-bold">
              {editingId ? 'Edit Holiday' : 'Add New Holiday'}
            </DialogTitle>
            <DialogDescription className="text-xs">
              Define the holiday date, title, and institutional categorization.
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-4 py-2">
            <div className="space-y-1.5">
              <Label className="text-xs font-bold">Date (YYYY-MM-DD) *</Label>
              <Input
                type="date"
                value={formDate}
                onChange={(e) => setFormDate(e.target.value)}
                className="h-9 text-xs"
              />
            </div>
            <div className="space-y-1.5">
              <Label className="text-xs font-bold">Holiday Name / Title *</Label>
              <Input
                placeholder="e.g. Parkash Purab Guru Gobind Singh Ji"
                value={formName}
                onChange={(e) => setFormName(e.target.value)}
                className="h-9 text-xs"
              />
            </div>
            <div className="space-y-1.5">
              <Label className="text-xs font-bold">Category</Label>
              <Select value={formCategory} onValueChange={(val: any) => setFormCategory(val)}>
                <SelectTrigger className="h-9 text-xs">
                  <SelectValue placeholder="Select Category" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="sgpc">Institutional / Gurpurab / Religious Observance</SelectItem>
                  <SelectItem value="punjab_govt">Punjab Government Gazetted Holiday</SelectItem>
                  <SelectItem value="institutional">Institutional Holiday</SelectItem>
                  <SelectItem value="national">National Holiday</SelectItem>
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-1.5">
              <Label className="text-xs font-bold">Description / Note (Optional)</Label>
              <Input
                placeholder="Optional notes or references"
                value={formDesc}
                onChange={(e) => setFormDesc(e.target.value)}
                className="h-9 text-xs"
              />
            </div>
          </div>
          <DialogFooter className="gap-2">
            <Button type="button" variant="outline" onClick={() => setIsFormOpen(false)}>
              Cancel
            </Button>
            <Button type="button" onClick={handleSaveForm}>
              {editingId ? 'Update Holiday' : 'Add Holiday'}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
}
