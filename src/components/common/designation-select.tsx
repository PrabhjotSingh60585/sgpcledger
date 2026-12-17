'use client';

import * as React from 'react';
import { useData } from '@/context/data-context';
import { getUnifiedDesignations } from '@/lib/designations-and-contracts';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { PlusCircle, Briefcase, Search } from 'lucide-react';
import { useToast } from '@/hooks/use-toast';

interface DesignationSelectProps {
  value?: string;
  onValueChange: (value: string) => void;
  placeholder?: string;
  className?: string;
  disabled?: boolean;
  required?: boolean;
}

export function DesignationSelect({
  value,
  onValueChange,
  placeholder = 'Select Designation',
  className,
  disabled = false,
}: DesignationSelectProps) {
  const { roles, employees, addRole } = useData();
  const { toast } = useToast();

  const [isAddOpen, setIsAddOpen] = React.useState(false);
  const [newDesignation, setNewDesignation] = React.useState('');
  const [isSaving, setIsSaving] = React.useState(false);
  const [searchTerm, setSearchTerm] = React.useState('');

  const allDesignations = React.useMemo(() => {
    const list = getUnifiedDesignations(roles, employees);
    if (value && value.trim()) {
      const valTrimmed = value.trim();
      if (!list.some((d) => d.toLowerCase() === valTrimmed.toLowerCase())) {
        return [valTrimmed, ...list];
      }
    }
    return list;
  }, [roles, employees, value]);

  const filteredDesignations = React.useMemo(() => {
    if (!searchTerm.trim()) return allDesignations;
    const term = searchTerm.toLowerCase();
    return allDesignations.filter((d) => d.toLowerCase().includes(term));
  }, [allDesignations, searchTerm]);

  const handleCreateNew = async (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    const trimmed = newDesignation.trim();
    if (!trimmed) {
      toast({ variant: 'destructive', title: 'Invalid Designation', description: 'Designation name cannot be empty.' });
      return;
    }

    setIsSaving(true);
    try {
      await addRole({
        name: trimmed,
        description: 'Created via Staff Form',
      });
      onValueChange(trimmed);
      toast({ title: 'Designation Added', description: `"${trimmed}" is now available across the entire app.` });
      setNewDesignation('');
      setIsAddOpen(false);
    } catch (error: unknown) {
      toast({ variant: 'destructive', title: 'Save Failed', description: (error instanceof Error ? error.message : String(error)) || 'Could not save designation.' });
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <>
      <Select
        value={value || undefined}
        onValueChange={(val) => {
          if (val === '__ADD_NEW__') {
            setIsAddOpen(true);
          } else {
            onValueChange(val);
          }
        }}
        disabled={disabled}
      >
        <SelectTrigger className={className || 'h-11 rounded-2xl bg-muted/50 border-none font-bold text-slate-900 shadow-inner'}>
          <SelectValue placeholder={placeholder} />
        </SelectTrigger>
        <SelectContent className="rounded-2xl max-h-80 shadow-2xl p-1 z-50">
          <div className="p-2 border-b mb-1">
            <div className="flex items-center gap-2 px-2 py-1.5 rounded-xl bg-muted/50 border text-xs">
              <Search className="h-3.5 w-3.5 text-muted-foreground shrink-0" />
              <input
                type="text"
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                placeholder="Search designation..."
                className="w-full bg-transparent border-none outline-none font-medium text-xs placeholder:text-muted-foreground"
                onClick={(e) => e.stopPropagation()}
                onKeyDown={(e) => e.stopPropagation()}
              />
            </div>
          </div>

          <div
            onClick={(e) => {
              e.preventDefault();
              e.stopPropagation();
              setIsAddOpen(true);
            }}
            className="flex items-center gap-2 px-3 py-2 text-xs font-black text-primary bg-primary/10 hover:bg-primary/20 rounded-xl cursor-pointer mb-1.5 transition-colors"
          >
            <PlusCircle className="h-4 w-4 shrink-0" />
            <span>+ Add New Designation</span>
          </div>

          <div className="overflow-y-auto max-h-56">
            {filteredDesignations.map((desig) => (
              <SelectItem key={desig} value={desig} className="font-bold py-2 rounded-xl text-xs">
                {desig}
              </SelectItem>
            ))}

            {filteredDesignations.length === 0 && (
              <div className="p-3 text-center text-xs text-muted-foreground font-semibold">
                No matching designations.
                <button
                  type="button"
                  onClick={() => {
                    setNewDesignation(searchTerm);
                    setIsAddOpen(true);
                  }}
                  className="block mx-auto mt-2 text-xs font-black text-primary hover:underline"
                >
                  Create &quot;{searchTerm}&quot;
                </button>
              </div>
            )}
          </div>
        </SelectContent>
      </Select>

      {/* Add New Designation Modal */}
      <Dialog open={isAddOpen} onOpenChange={setIsAddOpen}>
        <DialogContent className="sm:max-w-[420px] rounded-3xl p-6 shadow-2xl border bg-white dark:bg-slate-900">
          <DialogHeader>
            <DialogTitle className="text-lg font-black flex items-center gap-2">
              <Briefcase className="h-5 w-5 text-primary" /> Add New Designation
            </DialogTitle>
            <DialogDescription className="text-xs font-medium">
              Create a new institutional designation. It will instantly sync across Staff Dossiers, Salary Desk, and Reports.
            </DialogDescription>
          </DialogHeader>

          <form onSubmit={handleCreateNew} className="space-y-4 pt-2">
            <div className="space-y-1.5">
              <Label className="text-xs font-bold uppercase tracking-wider text-muted-foreground">
                Designation Title <span className="text-destructive">*</span>
              </Label>
              <Input
                value={newDesignation}
                onChange={(e) => setNewDesignation(e.target.value)}
                placeholder="e.g. Senior Lecturer, IT Coordinator..."
                className="h-11 rounded-xl font-bold bg-muted/30"
                autoFocus
              />
            </div>

            <DialogFooter className="gap-2 pt-2">
              <Button
                type="button"
                variant="ghost"
                className="rounded-xl font-bold"
                onClick={() => setIsAddOpen(false)}
              >
                Cancel
              </Button>
              <Button
                type="submit"
                disabled={isSaving || !newDesignation.trim()}
                className="rounded-xl font-black bg-primary text-white shadow-md"
              >
                {isSaving ? 'Saving...' : 'Add & Select'}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </>
  );
}
