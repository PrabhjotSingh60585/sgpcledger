'use client';

import * as React from 'react';
import { useData } from '@/context/data-context';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Badge } from '@/components/ui/badge';
import { 
  Loader2, 
  PlusCircle, 
  Trash2, 
  Edit, 
  Lock, 
  Unlock, 
  Clock, 
  Sun, 
  Sunset, 
  Moon, 
  Sparkles,
  Timer,
  CheckCircle2
} from 'lucide-react';
import { useToast } from '@/hooks/use-toast';
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from "@/components/ui/alert-dialog";

const SHIFT_TEMPLATES = [
  {
    name: 'Morning General Shift (ਸਵੇਰ ਦੀ ਆਮ ਸ਼ਿਫਟ)',
    timing: '08:00 AM - 02:00 PM',
    grace: '15 Mins Grace',
    icon: Sun,
    badge: 'Standard School',
    color: 'border-amber-200 bg-amber-50/50 text-amber-800'
  },
  {
    name: 'Full Day Administrative Shift (ਦਫ਼ਤਰੀ ਪੂਰਾ ਦਿਨ)',
    timing: '09:00 AM - 05:00 PM',
    grace: '15 Mins Grace',
    icon: Clock,
    badge: 'Office & Accounts',
    color: 'border-blue-200 bg-blue-50/50 text-blue-800'
  },
  {
    name: 'Afternoon / Hostel Shift (ਦੁਪਹਿਰ / ਹੋਸਟਲ ਡਿਊਟੀ)',
    timing: '02:00 PM - 08:00 PM',
    grace: '15 Mins Grace',
    icon: Sunset,
    badge: 'Hostel & Wardens',
    color: 'border-orange-200 bg-orange-50/50 text-orange-800'
  },
  {
    name: 'Night Watch & Security Shift (ਰਾਤ ਦੀ ਚੌਕੀਦਾਰੀ)',
    timing: '08:00 PM - 08:00 AM',
    grace: '30 Mins Grace',
    icon: Moon,
    badge: 'Security Guards',
    color: 'border-indigo-200 bg-indigo-50/50 text-indigo-800'
  },
  {
    name: 'Half Day / Flexi Shift (ਅੱਧਾ ਦਿਨ / ਫਲੈਕਸੀ ਸ਼ਿਫਟ)',
    timing: '09:00 AM - 01:00 PM',
    grace: '10 Mins Grace',
    icon: Timer,
    badge: 'Part Time / Visiting',
    color: 'border-emerald-200 bg-emerald-50/50 text-emerald-800'
  }
];

export default function ShiftsTab() {
  const { shifts, addShift, updateShift, deleteShift, isLoading, lockAllShifts, unlockAllShifts, currentUser, isSuperAdmin } = useData();
  const { toast } = useToast();
  const [newShiftName, setNewShiftName] = React.useState('');
  const [newShiftTiming, setNewShiftTiming] = React.useState('');
  const [editingShiftId, setEditingShiftId] = React.useState<string | null>(null);
  const [editingShiftName, setEditingShiftName] = React.useState('');
  const [editingShiftTiming, setEditingShiftTiming] = React.useState('');
  const [isSubmitting, setIsSubmitting] = React.useState(false);

  const handleApplyTemplate = (tpl: typeof SHIFT_TEMPLATES[0]) => {
    setNewShiftName(tpl.name);
    setNewShiftTiming(tpl.timing);
  };

  const handleAddShift = async () => {
    if (!newShiftName.trim() || !newShiftTiming.trim()) {
      toast({ variant: 'destructive', title: 'Error', description: 'Shift name and timing cannot be empty.' });
      return;
    }
    setIsSubmitting(true);
    try {
      await addShift(newShiftName.trim(), newShiftTiming.trim());
      toast({ title: 'Success', description: `Shift "${newShiftName.trim()}" has been created.` });
      setNewShiftName('');
      setNewShiftTiming('');
    } catch (error: unknown) {
      toast({ variant: 'destructive', title: 'Error', description: (error instanceof Error ? error.message : String(error)) });
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleUpdateShift = async (shiftId: string) => {
    if (!editingShiftName.trim() || !editingShiftTiming.trim()) {
      toast({ variant: 'destructive', title: 'Error', description: 'Shift name and timing cannot be empty.' });
      return;
    }
    setIsSubmitting(true);
    try {
      await updateShift(shiftId, { name: editingShiftName.trim(), timing: editingShiftTiming.trim() });
      toast({ title: 'Success', description: 'Shift has been updated.' });
      setEditingShiftId(null);
      setEditingShiftName('');
      setEditingShiftTiming('');
    } catch (error: unknown) {
      toast({ variant: 'destructive', title: 'Error', description: (error instanceof Error ? error.message : String(error)) });
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* 1. Quick Shift Presets & Templates */}
      <Card className="border shadow-sm rounded-2xl bg-gradient-to-br from-slate-50 to-white dark:from-slate-900 dark:to-slate-950">
        <CardHeader className="pb-3">
          <div className="flex items-center gap-2">
            <div className="p-2 bg-emerald-100 dark:bg-emerald-900/40 rounded-xl text-emerald-800 dark:text-emerald-300">
              <Sparkles className="h-5 w-5" />
            </div>
            <div>
              <CardTitle className="text-base font-black">Standard Institutional Shifts (ਮਿਆਰੀ ਸੰਸਥਾਗਤ ਸ਼ਿਫਟਾਂ)</CardTitle>
              <CardDescription className="text-xs">Click any preset to automatically populate the shift creator with SGPC Ledger school standard timings.</CardDescription>
            </div>
          </div>
        </CardHeader>
        <CardContent>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
            {SHIFT_TEMPLATES.map((tpl, i) => {
              const IconComp = tpl.icon;
              return (
                <div 
                  key={i} 
                  onClick={() => handleApplyTemplate(tpl)}
                  className={`p-3.5 rounded-xl border cursor-pointer hover:shadow-md transition-all ${tpl.color} flex flex-col justify-between group`}
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <IconComp className="h-4 w-4 shrink-0" />
                      <span className="text-xs font-bold leading-tight line-clamp-1">{tpl.name}</span>
                    </div>
                    <Badge variant="outline" className="text-[9px] font-black shrink-0 bg-white/70">{tpl.badge}</Badge>
                  </div>
                  <div className="mt-3 flex items-center justify-between text-[11px] font-mono">
                    <span className="font-bold">{tpl.timing}</span>
                    <span className="text-[10px] font-sans opacity-80">{tpl.grace}</span>
                  </div>
                </div>
              );
            })}
          </div>
        </CardContent>
      </Card>

      {/* 2. Custom Shift Creation / Editing */}
      <Card className="border shadow-sm rounded-2xl">
        <CardHeader>
          <div className="flex items-center justify-between">
            <div>
              <CardTitle className="text-base font-black">Manage Employee Shifts &amp; Work Hours (ਕਰਮਚਾਰੀ ਸ਼ਿਫਟ ਪ੍ਰਬੰਧਨ)</CardTitle>
              <CardDescription className="text-xs">Create, edit, lock and delete working shifts assigned to teaching and non-teaching personnel.</CardDescription>
            </div>
            {isSuperAdmin && (
              <div className='flex items-center gap-2'>
                <Button size="sm" variant="destructive" onClick={lockAllShifts} className="h-8 text-xs font-bold rounded-xl"><Lock className="mr-1.5 h-3.5 w-3.5" /> Lock All Shifts</Button>
                <Button size="sm" variant="outline" onClick={unlockAllShifts} className="h-8 text-xs font-bold rounded-xl"><Unlock className="mr-1.5 h-3.5 w-3.5" /> Unlock All Shifts</Button>
              </div>
            )}
          </div>
        </CardHeader>
        <CardContent className="space-y-6">
          <div className="grid grid-cols-1 sm:grid-cols-12 gap-3 items-end p-4 bg-muted/30 rounded-2xl border">
            <div className="sm:col-span-6 grid gap-1.5">
              <Label htmlFor="new-shift-name" className="text-xs font-bold">Shift Title / Name (ਸ਼ਿਫਟ ਦਾ ਨਾਮ)</Label>
              <Input
                id="new-shift-name"
                value={newShiftName}
                onChange={(e) => setNewShiftName(e.target.value)}
                placeholder="e.g., Morning General Shift (08:00 AM - 02:00 PM)"
                disabled={isSubmitting}
                className="h-10 text-xs font-medium"
              />
            </div>
            <div className="sm:col-span-4 grid gap-1.5">
              <Label htmlFor="new-shift-timing" className="text-xs font-bold">Daily Hours / Timing (ਸਮਾਂ)</Label>
              <Input
                id="new-shift-timing"
                value={newShiftTiming}
                onChange={(e) => setNewShiftTiming(e.target.value)}
                placeholder="e.g., 08:00 AM - 02:00 PM"
                disabled={isSubmitting}
                className="h-10 text-xs font-medium font-mono"
              />
            </div>
            <div className="sm:col-span-2">
              <Button onClick={handleAddShift} disabled={isSubmitting} className="w-full h-10 font-bold text-xs rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white">
                {isSubmitting ? <Loader2 className="h-4 w-4 animate-spin" /> : <PlusCircle className="mr-1.5 h-4 w-4" />}
                Add Shift
              </Button>
            </div>
          </div>

          <div className="space-y-3">
            <div className="flex items-center justify-between">
              <h4 className="text-xs font-black uppercase tracking-wider text-muted-foreground">Configured Shifts Roster ({shifts?.length || 0})</h4>
            </div>

            {isLoading ? (
              <div className="p-8 text-center text-xs text-muted-foreground">
                <Loader2 className="h-6 w-6 animate-spin mx-auto mb-2 text-primary" />
                Loading institutional shifts...
              </div>
            ) : shifts && shifts.length > 0 ? (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                {shifts.map((shift) => (
                  <div key={shift.id} className="flex items-center justify-between rounded-xl border p-4 bg-card shadow-sm hover:border-primary/20 transition-all">
                    {editingShiftId === shift.id ? (
                      <div className="flex flex-1 items-center gap-2">
                        <Input
                          value={editingShiftName}
                          onChange={(e) => setEditingShiftName(e.target.value)}
                          className="h-9 flex-1 text-xs"
                          disabled={isSubmitting}
                        />
                         <Input
                          value={editingShiftTiming}
                          onChange={(e) => setEditingShiftTiming(e.target.value)}
                          className="h-9 w-40 text-xs font-mono"
                          disabled={isSubmitting}
                        />
                        <Button size="sm" onClick={() => handleUpdateShift(shift.id)} disabled={isSubmitting} className="h-9 text-xs font-bold bg-emerald-600 text-white">
                          {isSubmitting ? 'Saving...' : 'Save'}
                        </Button>
                        <Button size="sm" variant="ghost" onClick={() => setEditingShiftId(null)} className="h-9 text-xs">
                          Cancel
                        </Button>
                      </div>
                    ) : (
                      <>
                        <div className="space-y-1">
                          <p className="font-bold text-sm text-slate-900 dark:text-slate-100 flex items-center gap-2">
                            {shift.isLocked && <Lock className='h-3.5 w-3.5 text-rose-500'/>} 
                            {shift.name}
                          </p>
                          <div className="flex items-center gap-2">
                            <span className="text-xs font-mono font-medium text-emerald-700 bg-emerald-50 dark:bg-emerald-950/40 px-2 py-0.5 rounded-md border border-emerald-200 dark:border-emerald-900/60">
                              {shift.timing}
                            </span>
                            {shift.isLocked && (
                              <Badge variant="destructive" className="text-[9px] uppercase font-black">Locked</Badge>
                            )}
                          </div>
                        </div>
                        <div className="flex items-center gap-1.5">
                           {isSuperAdmin && (
                              shift.isLocked ? (
                                  <Button variant="outline" size="icon" className="h-8 w-8 rounded-lg" onClick={() => updateShift(shift.id, { isLocked: false })} title="Unlock Shift"><Unlock className="h-3.5 w-3.5" /></Button>
                              ) : (
                                  <Button variant="destructive" size="icon" className="h-8 w-8 rounded-lg" onClick={() => updateShift(shift.id, { isLocked: true })} title="Lock Shift"><Lock className="h-3.5 w-3.5" /></Button>
                              )
                          )}
                          <Button
                            variant="outline"
                            size="icon"
                            className="h-8 w-8 rounded-lg"
                            disabled={shift.isLocked}
                            onClick={() => {
                              setEditingShiftId(shift.id);
                              setEditingShiftName(shift.name);
                              setEditingShiftTiming(shift.timing);
                            }}
                            title="Edit Shift"
                          >
                            <Edit className="h-3.5 w-3.5" />
                          </Button>
                          <AlertDialog>
                            <AlertDialogTrigger asChild>
                              <Button variant="destructive" size="icon" className="h-8 w-8 rounded-lg" disabled={shift.isLocked} title="Delete Shift">
                                <Trash2 className="h-3.5 w-3.5" />
                              </Button>
                            </AlertDialogTrigger>
                            <AlertDialogContent>
                              <AlertDialogHeader>
                                <AlertDialogTitle>Delete Shift</AlertDialogTitle>
                                <AlertDialogDescription>
                                  This will permanently remove the &quot;{shift.name}&quot; shift. Employees currently assigned to this shift may need reassignment.
                                </AlertDialogDescription>
                              </AlertDialogHeader>
                              <AlertDialogFooter>
                                <AlertDialogCancel>Cancel</AlertDialogCancel>
                                <AlertDialogAction onClick={() => deleteShift(shift.id)} className="bg-destructive text-destructive-foreground">Delete</AlertDialogAction>
                              </AlertDialogFooter>
                            </AlertDialogContent>
                          </AlertDialog>
                        </div>
                      </>
                    )}
                  </div>
                ))}
              </div>
            ) : (
              <div className="p-8 text-center text-xs text-muted-foreground border-2 border-dashed rounded-2xl">
                No custom shifts created yet. Select one of the presets above or type a new shift name and timing to create one.
              </div>
            )}
          </div>
        </CardContent>
      </Card>
    </div>
  );
}