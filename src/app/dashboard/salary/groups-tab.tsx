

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
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Employee } from '@/lib/types';

export default function GroupsTab() {
  const { employeeGroups, addEmployeeGroup, updateEmployeeGroup, deleteEmployeeGroup, isLoading, lockAllEmployeeGroups, unlockAllEmployeeGroups, currentUser, isSuperAdmin } = useData();
  const { toast } = useToast();
  const [newGroupName, setNewGroupName] = React.useState('');
  const [newGroupSrNo, setNewGroupSrNo] = React.useState<number | string>('');
  const [newGroupCalcSource, setNewGroupCalcSource] = React.useState<Employee['calculationSource'] | ''>('');
  const [editingGroupId, setEditingGroupId] = React.useState<string | null>(null);
  const [editingGroupName, setEditingGroupName] = React.useState('');
  const [editingGroupSrNo, setEditingGroupSrNo] = React.useState<number | string>('');
  const [editingGroupCalcSource, setEditingGroupCalcSource] = React.useState<Employee['calculationSource'] | ''>('');
  const [isSubmitting, setIsSubmitting] = React.useState(false);
  
  const nextSrNo = React.useMemo(() => {
    if (employeeGroups.length === 0) return 1;
    return Math.max(...employeeGroups.map(g => g.srNo || 0)) + 1;
  }, [employeeGroups]);

  React.useEffect(() => {
    setNewGroupSrNo(nextSrNo);
  }, [nextSrNo])

  const handleAddGroup = async () => {
    if (!newGroupName.trim()) {
      toast({ variant: 'destructive', title: 'Error', description: 'Group name cannot be empty.' });
      return;
    }
    setIsSubmitting(true);
    try {
      await addEmployeeGroup(newGroupName.trim(), newGroupSrNo ? Number(newGroupSrNo) : undefined, newGroupCalcSource || undefined);
      toast({ title: 'Success', description: `Group "${newGroupName.trim()}" has been created.` });
      setNewGroupName('');
      setNewGroupSrNo(nextSrNo + 1);
      setNewGroupCalcSource('');
    } catch (error: unknown) {
      toast({ variant: 'destructive', title: 'Error', description: (error instanceof Error ? error.message : String(error)) });
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleUpdateGroup = async (groupId: string) => {
    if (!editingGroupName.trim()) {
      toast({ variant: 'destructive', title: 'Error', description: 'Group name cannot be empty.' });
      return;
    }
    setIsSubmitting(true);
    try {
      await updateEmployeeGroup(groupId, { 
        name: editingGroupName.trim(), 
        srNo: editingGroupSrNo ? Number(editingGroupSrNo) : undefined, 
        calculationSource: editingGroupCalcSource || undefined 
      });
      toast({ title: 'Success', description: 'Group has been updated.' });
      setEditingGroupId(null);
      setEditingGroupName('');
      setEditingGroupSrNo('');
      setEditingGroupCalcSource('');
    } catch (error: unknown) {
      toast({ variant: 'destructive', title: 'Error', description: (error instanceof Error ? error.message : String(error)) });
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <Card>
      <CardHeader>
        <CardTitle>Manage Employee Groups</CardTitle>
        <CardDescription>Create, edit, and delete employee groups. You can set a default salary calculation source for each group.</CardDescription>
      </CardHeader>
      <CardContent className="space-y-6">
        <div className="flex w-full items-end space-x-2">
          <div className="grid flex-1 gap-1.5">
            <Label htmlFor="new-group-name">New Group Name</Label>
            <Input
              id="new-group-name"
              value={newGroupName}
              onChange={(e) => setNewGroupName(e.target.value)}
              placeholder="e.g., Teaching Staff"
              disabled={isSubmitting}
            />
          </div>
          <div className="grid w-24 gap-1.5">
            <Label htmlFor="new-group-srno">Sr. No.</Label>
            <Input
              id="new-group-srno"
              type="number"
              value={newGroupSrNo}
              onChange={(e) => setNewGroupSrNo(e.target.value)}
              disabled={isSubmitting}
            />
          </div>
          <div className="grid w-48 gap-1.5">
            <Label>Calc. Source</Label>
            <Select value={newGroupCalcSource} onValueChange={(v) => setNewGroupCalcSource(v as any)}>
              <SelectTrigger><SelectValue placeholder="Select source" /></SelectTrigger>
              <SelectContent>
                <SelectItem value="Basic Salary">Basic Salary</SelectItem>
                <SelectItem value="Daily Wage">Daily Wage</SelectItem>
                <SelectItem value="Monthly Rent">Monthly Rent</SelectItem>
                <SelectItem value="Gross Salary">Gross Salary</SelectItem>
                <SelectItem value="Part-time">Part-time</SelectItem>
              </SelectContent>
            </Select>
          </div>
          <Button onClick={handleAddGroup} disabled={isSubmitting}>
            {isSubmitting ? <Loader2 className="h-4 w-4 animate-spin" /> : <PlusCircle className="mr-2 h-4 w-4" />}
            Add Group
          </Button>
        </div>
        
        {isSuperAdmin && (
          <div className='flex items-center gap-2'>
            <Button size="sm" variant="destructive" onClick={lockAllEmployeeGroups}><Lock className="mr-2 h-4 w-4" /> Lock All Groups</Button>
            <Button size="sm" variant="outline" onClick={unlockAllEmployeeGroups}><Unlock className="mr-2 h-4 w-4" /> Unlock All Groups</Button>
          </div>
        )}

        <div className="space-y-4">
          <h4 className="text-sm font-medium text-muted-foreground">Existing Groups</h4>
          {isLoading ? (
            <p>Loading groups...</p>
          ) : employeeGroups.length > 0 ? (
            <div className="space-y-2">
              {employeeGroups.map((group) => (
                <div key={group.id} className="flex items-center justify-between rounded-md border p-3">
                  {editingGroupId === group.id ? (
                    <div className="flex flex-1 items-center gap-2">
                      <Input
                        value={editingGroupName}
                        onChange={(e) => setEditingGroupName(e.target.value)}
                        className="h-9 flex-1"
                        disabled={isSubmitting}
                      />
                       <Input
                        type="number"
                        value={editingGroupSrNo}
                        onChange={(e) => setEditingGroupSrNo(e.target.value)}
                        className="h-9 w-24"
                        disabled={isSubmitting}
                      />
                      <Select value={editingGroupCalcSource} onValueChange={(v) => setEditingGroupCalcSource(v as any)}>
                          <SelectTrigger className="h-9 w-48"><SelectValue placeholder="Select source" /></SelectTrigger>
                          <SelectContent>
                            <SelectItem value="Basic Salary">Basic Salary</SelectItem>
                            <SelectItem value="Daily Wage">Daily Wage</SelectItem>
                            <SelectItem value="Monthly Rent">Monthly Rent</SelectItem>
                            <SelectItem value="Gross Salary">Gross Salary</SelectItem>
                            <SelectItem value="Part-time">Part-time</SelectItem>
                          </SelectContent>
                        </Select>
                      <Button size="sm" onClick={() => handleUpdateGroup(group.id)} disabled={isSubmitting}>
                        {isSubmitting ? 'Saving...' : 'Save'}
                      </Button>
                      <Button size="sm" variant="ghost" onClick={() => setEditingGroupId(null)}>
                        Cancel
                      </Button>
                    </div>
                  ) : (
                    <>
                      <div>
                        <span className="font-medium flex items-center gap-2">{group.isLocked && <Lock className='h-3 w-3 text-destructive' />} {group.srNo}. {group.name}</span>
                        {group.calculationSource && <p className='text-xs text-muted-foreground'>Source: {group.calculationSource}</p>}
                      </div>
                      <div className="flex items-center gap-2">
                        {isSuperAdmin && (
                            group.isLocked ? (
                                <Button variant="outline" size="icon" className="h-8 w-8" onClick={() => updateEmployeeGroup(group.id, { isLocked: false })}><Unlock className="h-4 w-4" /></Button>
                            ) : (
                                <Button variant="destructive" size="icon" className="h-8 w-8" onClick={() => updateEmployeeGroup(group.id, { isLocked: true })}><Lock className="h-4 w-4" /></Button>
                            )
                        )}
                        <Button
                          variant="outline"
                          size="icon"
                          className="h-8 w-8"
                          disabled={group.isLocked}
                          onClick={() => {
                            setEditingGroupId(group.id);
                            setEditingGroupName(group.name);
                            setEditingGroupSrNo(group.srNo || '');
                            setEditingGroupCalcSource(group.calculationSource || '');
                          }}
                        >
                          <Edit className="h-4 w-4" />
                        </Button>
                        <AlertDialog>
                          <AlertDialogTrigger asChild>
                            <Button variant="destructive" size="icon" className="h-8 w-8" disabled={group.isLocked}>
                              <Trash2 className="h-4 w-4" />
                            </Button>
                          </AlertDialogTrigger>
                          <AlertDialogContent>
                            <AlertDialogHeader>
                              <AlertDialogTitle>Are you sure?</AlertDialogTitle>
                              <AlertDialogDescription>
                                This will permanently delete the &quot;{group.name}&quot; group. Employees in this group will become ungrouped.
                              </AlertDialogDescription>
                            </AlertDialogHeader>
                            <AlertDialogFooter>
                              <AlertDialogCancel>Cancel</AlertDialogCancel>
                              <AlertDialogAction onClick={() => deleteEmployeeGroup(group.id)}>Delete</AlertDialogAction>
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
            <p className="text-sm text-muted-foreground">No groups created yet.</p>
          )}
        </div>
      </CardContent>
    </Card>
  );
}
