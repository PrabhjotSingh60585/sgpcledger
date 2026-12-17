
'use client';

import * as React from 'react';
import { useData } from '@/context/data-context';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';
import { Checkbox } from '@/components/ui/checkbox';
import { useToast } from '@/hooks/use-toast';
import { Loader2 } from 'lucide-react';
import { Label } from '@/components/ui/label';
import { Employee } from '@/lib/types';

export default function ApplyGroupsTab() {
  const { employeeGroups, employees, getGroupName, isLoading, applyGroupToEmployees } = useData();
  const { toast } = useToast();
  const [selectedGroupId, setSelectedGroupId] = React.useState('');
  const [selectedEmployeeIds, setSelectedEmployeeIds] = React.useState<string[]>([]);
  const [isSubmitting, setIsSubmitting] = React.useState(false);
  const [groupFilter, setGroupFilter] = React.useState('all');

  const filteredEmployees = React.useMemo(() => {
    const sortedEmployees = [...employees].sort((a,b) => (a.srNo || 9999) - (b.srNo || 9999));
    if (groupFilter === 'all') {
      return sortedEmployees;
    }
    if (groupFilter === 'unassigned') {
      return sortedEmployees.filter(e => !e.groupId);
    }
    return sortedEmployees.filter(e => e.groupId === groupFilter);
  }, [employees, groupFilter]);


  const handleApply = async () => {
    if (!selectedGroupId || selectedEmployeeIds.length === 0) {
      toast({
        variant: 'destructive',
        title: 'Error',
        description: 'Please select a group and at least one employee.',
      });
      return;
    }

    const groupToApply = employeeGroups.find(g => g.id === selectedGroupId);
    if (!groupToApply) return;

    setIsSubmitting(true);
    try {
      await applyGroupToEmployees(selectedGroupId, selectedEmployeeIds);
      
      const updatedEmployees = employees.filter(e => selectedEmployeeIds.includes(e.id) && !e.isLocked);
      const skippedCount = selectedEmployeeIds.length - updatedEmployees.length;
      const toastDescription = `Assigned ${updatedEmployees.length} employee(s) to the group "${groupToApply.name}". ${skippedCount > 0 ? `${skippedCount} were locked and skipped.` : 'Calculation sources were updated automatically.'}`;

      toast({
        title: 'Success',
        description: toastDescription,
      });
      setSelectedEmployeeIds([]);
    } catch (e: unknown) {
      toast({ variant: 'destructive', title: 'Error', description: (e instanceof Error ? e.message : String(e)) });
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleSelectAll = (checked: boolean | string) => {
    if (checked) {
      setSelectedEmployeeIds(filteredEmployees.map(e => e.id));
    } else {
      setSelectedEmployeeIds([]);
    }
  };

  const isAllSelected = filteredEmployees.length > 0 && selectedEmployeeIds.length === filteredEmployees.length;

  return (
    <Card>
      <CardHeader>
        <CardTitle>Assign Employees to Group</CardTitle>
        <CardDescription>
          Select a group and then choose which employees belong to it. The employee&apos;s salary calculation source will be automatically updated.
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-6">
        <div className="flex flex-col sm:flex-row sm:items-end gap-4">
          <div className="grid gap-2 flex-1">
            <Label htmlFor="group-select">Employee Group</Label>
            <Select
              value={selectedGroupId}
              onValueChange={setSelectedGroupId}
            >
              <SelectTrigger id="group-select">
                <SelectValue placeholder="Select a group to assign" />
              </SelectTrigger>
              <SelectContent>
                {employeeGroups.map(g => (
                  <SelectItem key={g.id} value={g.id}>
                    {g.name}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          <Button onClick={handleApply} disabled={isSubmitting || !selectedGroupId || selectedEmployeeIds.length === 0}>
            {isSubmitting && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
            Assign to Group
          </Button>
        </div>

        <div className="grid gap-2 max-w-xs">
            <Label>Filter by Group</Label>
            <Select value={groupFilter} onValueChange={setGroupFilter}>
                <SelectTrigger>
                    <SelectValue placeholder="Select Group" />
                </SelectTrigger>
                <SelectContent>
                    <SelectItem value="all">All Groups</SelectItem>
                    <SelectItem value="unassigned">Unassigned</SelectItem>
                    {employeeGroups.map(g => (
                        <SelectItem key={g.id} value={g.id}>{g.name}</SelectItem>
                    ))}
                </SelectContent>
            </Select>
        </div>
        
        <div className="rounded-md border">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead className="w-12">
                  <Checkbox
                    checked={isAllSelected}
                    onCheckedChange={handleSelectAll}
                    aria-label="Select all"
                  />
                </TableHead>
                <TableHead>Sr. No.</TableHead>
                <TableHead>Employee Name</TableHead>
                <TableHead>Designation</TableHead>
                <TableHead>Current Group</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {isLoading ? (
                <TableRow>
                  <TableCell colSpan={5} className="h-24 text-center">Loading employees...</TableCell>
                </TableRow>
              ) : filteredEmployees.length > 0 ? (
                filteredEmployees.map(employee => (
                  <TableRow key={employee.id}>
                    <TableCell className="w-12">
                      <Checkbox
                        checked={selectedEmployeeIds.includes(employee.id)}
                        onCheckedChange={(checked) => {
                          setSelectedEmployeeIds(prev =>
                            checked
                              ? [...prev, employee.id]
                              : prev.filter(id => id !== employee.id)
                          );
                        }}
                      />
                    </TableCell>
                    <TableCell>{employee.srNo}</TableCell>
                    <TableCell>{employee.name}</TableCell>
                    <TableCell>{employee.designation}</TableCell>
                    <TableCell className='text-muted-foreground'>{getGroupName(employee.groupId)}</TableCell>
                  </TableRow>
                ))
              ) : (
                <TableRow>
                  <TableCell colSpan={5} className="h-24 text-center">No employees found.</TableCell>
                </TableRow>
              )}
            </TableBody>
          </Table>
        </div>
      </CardContent>
    </Card>
  );
}
