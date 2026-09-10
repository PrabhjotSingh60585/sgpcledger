

'use client';

import * as React from 'react';
import { useData } from '@/context/data-context';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Loader2, PlusCircle, Trash2, Edit, Lock, Unlock } from 'lucide-react';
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

export default function ShiftsTab() {
  const { shifts, addShift, updateShift, deleteShift, isLoading, lockAllShifts, unlockAllShifts, currentUser } = useData();
  const { toast } = useToast();
  const [newShiftName, setNewShiftName] = React.useState('');
  const [newShiftTiming, setNewShiftTiming] = React.useState('');
  const [editingShiftId, setEditingShiftId] = React.useState<string | null>(null);
  const [editingShiftName, setEditingShiftName] = React.useState('');
  const [editingShiftTiming, setEditingShiftTiming] = React.useState('');
  const [isSubmitting, setIsSubmitting] = React.useState(false);
  const isSuperAdmin = currentUser?.uid === '8zH7VYp5CzOTFTowKJiwcPf9f023';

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
    } catch (error: any) {
      toast({ variant: 'destructive', title: 'Error', description: error.message });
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
    } catch (error: any) {
      toast({ variant: 'destructive', title: 'Error', description: error.message });
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <Card>
      <CardHeader>
        <CardTitle>Manage Employee Shifts</CardTitle>
        <CardDescription>Create, edit, and delete employee shifts. These can be assigned to employees.</CardDescription>
      </CardHeader>
      <CardContent className="space-y-6">
        <div className="flex w-full items-end space-x-2">
          <div className="grid flex-1 gap-1.5">
            <Label htmlFor="new-shift-name">New Shift Name</Label>
            <Input
              id="new-shift-name"
              value={newShiftName}
              onChange={(e) => setNewShiftName(e.target.value)}
              placeholder="e.g., Morning Shift"
              disabled={isSubmitting}
            />
          </div>
          <div className="grid flex-1 gap-1.5">
            <Label htmlFor="new-shift-timing">Timing</Label>
            <Input
              id="new-shift-timing"
              value={newShiftTiming}
              onChange={(e) => setNewShiftTiming(e.target.value)}
              placeholder="e.g., 9:00 AM - 5:00 PM"
              disabled={isSubmitting}
            />
          </div>
          <Button onClick={handleAddShift} disabled={isSubmitting}>
            {isSubmitting ? <Loader2 className="h-4 w-4 animate-spin" /> : <PlusCircle className="mr-2 h-4 w-4" />}
            Add Shift
          </Button>
        </div>

        {isSuperAdmin && (
          <div className='flex items-center gap-2'>
            <Button size="sm" variant="destructive" onClick={lockAllShifts}><Lock className="mr-2 h-4 w-4" /> Lock All Shifts</Button>
            <Button size="sm" variant="outline" onClick={unlockAllShifts}><Unlock className="mr-2 h-4 w-4" /> Unlock All Shifts</Button>
          </div>
        )}

        <div className="space-y-4">
          <h4 className="text-sm font-medium text-muted-foreground">Existing Shifts</h4>
          {isLoading ? (
            <p>Loading shifts...</p>
          ) : shifts && shifts.length > 0 ? (
            <div className="space-y-2">
              {shifts.map((shift) => (
                <div key={shift.id} className="flex items-center justify-between rounded-md border p-3">
                  {editingShiftId === shift.id ? (
                    <div className="flex flex-1 items-center gap-2">
                      <Input
                        value={editingShiftName}
                        onChange={(e) => setEditingShiftName(e.target.value)}
                        className="h-9 flex-1"
                        disabled={isSubmitting}
                      />
                       <Input
                        value={editingShiftTiming}
                        onChange={(e) => setEditingShiftTiming(e.target.value)}
                        className="h-9 flex-1"
                        disabled={isSubmitting}
                      />
                      <Button size="sm" onClick={() => handleUpdateShift(shift.id)} disabled={isSubmitting}>
                        {isSubmitting ? 'Saving...' : 'Save'}
                      </Button>
                      <Button size="sm" variant="ghost" onClick={() => setEditingShiftId(null)}>
                        Cancel
                      </Button>
                    </div>
                  ) : (
                    <>
                      <div>
                        <p className="font-medium flex items-center gap-2">{shift.isLocked && <Lock className='h-3 w-3 text-destructive'/>} {shift.name}</p>
                        <p className='text-xs text-muted-foreground'>{shift.timing}</p>
                      </div>
                      <div className="flex items-center gap-2">
                         {isSuperAdmin && (
                            shift.isLocked ? (
                                <Button variant="outline" size="icon" className="h-8 w-8" onClick={() => updateShift(shift.id, { isLocked: false })}><Unlock className="h-4 w-4" /></Button>
                            ) : (
                                <Button variant="destructive" size="icon" className="h-8 w-8" onClick={() => updateShift(shift.id, { isLocked: true })}><Lock className="h-4 w-4" /></Button>
                            )
                        )}
                        <Button
                          variant="outline"
                          size="icon"
                          className="h-8 w-8"
                          disabled={shift.isLocked}
                          onClick={() => {
                            setEditingShiftId(shift.id);
                            setEditingShiftName(shift.name);
                            setEditingShiftTiming(shift.timing);
                          }}
                        >
                          <Edit className="h-4 w-4" />
                        </Button>
                        <AlertDialog>
                          <AlertDialogTrigger asChild>
                            <Button variant="destructive" size="icon" className="h-8 w-8" disabled={shift.isLocked}>
                              <Trash2 className="h-4 w-4" />
                            </Button>
                          </AlertDialogTrigger>
                          <AlertDialogContent>
                            <AlertDialogHeader>
                              <AlertDialogTitle>Are you sure?</AlertDialogTitle>
                              <AlertDialogDescription>
                                This will permanently delete the "{shift.name}" shift.
                              </AlertDialogDescription>
                            </AlertDialogHeader>
                            <AlertDialogFooter>
                              <AlertDialogCancel>Cancel</AlertDialogCancel>
                              <AlertDialogAction onClick={() => deleteShift(shift.id)}>Delete</AlertDialogAction>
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
            <p className="text-sm text-muted-foreground">No shifts created yet.</p>
          )}
        </div>
      </CardContent>
    </Card>
  );
}
