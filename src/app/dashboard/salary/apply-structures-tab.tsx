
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
import { Input } from '@/components/ui/input';
import { Switch } from '@/components/ui/switch';

export default function ApplyStructuresTab() {
  const { salaryStructures, employees, applyStructureToEmployees, isLoading, employeeGroups } = useData();
  const { toast } = useToast();
  const [selectedStructureId, setSelectedStructureId] = React.useState('');
  const [effectiveDate, setEffectiveDate] = React.useState<string>(new Date().toISOString().split('T')[0]);
  const [endDate, setEndDate] = React.useState<string>('');
  const [advancedDateRange, setAdvancedDateRange] = React.useState(false);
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
    if (!selectedStructureId || selectedEmployeeIds.length === 0) {
      toast({
        variant: 'destructive',
        title: 'Error',
        description: 'Please select a structure and at least one employee.',
      });
      return;
    }
    setIsSubmitting(true);
    try {
      const structureIdToApply = selectedStructureId === 'unassign' ? null : selectedStructureId;
      if (advancedDateRange && endDate && endDate < effectiveDate) {
        throw new Error('End date cannot be before the start date.');
      }
      await applyStructureToEmployees(structureIdToApply, selectedEmployeeIds, effectiveDate, advancedDateRange ? endDate || undefined : undefined, advancedDateRange);
      toast({
        title: 'Structure Applied',
        description: `Successfully applied structure with effective date: ${effectiveDate}`,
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
        <CardTitle>Apply Salary Structure to Employees</CardTitle>
        <CardDescription>
          Select a salary structure and then choose which employees to apply it to. You can also unassign structures.
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-6">
        <div className="flex flex-col sm:flex-row sm:items-end gap-4">
          <div className="grid gap-2 flex-1">
            <Label htmlFor="salary-structure-select">Salary Structure</Label>
            <Select
              value={selectedStructureId}
              onValueChange={setSelectedStructureId}
            >
              <SelectTrigger id="salary-structure-select">
                <SelectValue placeholder="Select an action" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="unassign">-- Unassign Structure --</SelectItem>
                {salaryStructures.map(s => (
                  <SelectItem key={s.id} value={s.id}>
                    {s.name}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          <div className="grid gap-2 w-full sm:w-48">
            <Label htmlFor="effective-date">Apply From Date</Label>
            <Input
              id="effective-date"
              type="date"
              value={effectiveDate}
              onChange={(e) => setEffectiveDate(e.target.value)}
              className="h-10 font-bold"
            />
          </div>
          {advancedDateRange && (
            <div className="grid gap-2 w-full sm:w-48">
              <Label htmlFor="end-date">Apply To Date (optional)</Label>
              <Input id="end-date" type="date" value={endDate} onChange={(e) => setEndDate(e.target.value)} className="h-10 font-bold" />
            </div>
          )}
          <div className="flex items-center gap-2 pb-2">
            <Switch id="advanced-date-range" checked={advancedDateRange} onCheckedChange={setAdvancedDateRange} />
            <Label htmlFor="advanced-date-range" className="text-xs font-bold">Advanced date range</Label>
          </div>
          <Button onClick={handleApply} disabled={isSubmitting || !selectedStructureId || selectedEmployeeIds.length === 0 || (advancedDateRange && !effectiveDate)}>
            {isSubmitting && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
            Apply to {selectedEmployeeIds.length} Employee(s)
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
                <TableHead>Current Structure</TableHead>
                <TableHead>Effective Date / Range</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {isLoading ? (
                <TableRow>
                  <TableCell colSpan={6} className="h-24 text-center">Loading employees...</TableCell>
                </TableRow>
              ) : filteredEmployees.length > 0 ? (
                filteredEmployees.map(employee => {
                  const currentStructureName = salaryStructures.find(s => s.id === employee.salaryStructureId)?.name || 'N/A';
                  return (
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
                      <TableCell className="font-semibold">{employee.name}</TableCell>
                      <TableCell>{employee.designation}</TableCell>
                      <TableCell className='text-muted-foreground font-medium'>{currentStructureName}</TableCell>
                      <TableCell className='text-xs font-bold text-emerald-700 dark:text-emerald-400'>
                        {employee.salaryStructureAssignments?.length
                          ? employee.salaryStructureAssignments.map(a => `${a.fromDate}${a.toDate ? ` to ${a.toDate}` : ' onward'}`).join(', ')
                          : employee.salaryStructureEffectiveDate || 'Immediate'}
                      </TableCell>
                    </TableRow>
                  );
                })
              ) : (
                <TableRow>
                  <TableCell colSpan={6} className="h-24 text-center">No employees found.</TableCell>
                </TableRow>
              )}
            </TableBody>
          </Table>
        </div>
      </CardContent>
    </Card>
  );
}
