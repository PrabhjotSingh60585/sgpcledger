
'use client';

import * as React from 'react';
import { zodResolver } from '@hookform/resolvers/zod';
import { useForm } from 'react-hook-form';
import { z } from 'zod';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from '@/components/ui/dialog';
import {
  Form,
  FormControl,
  FormField,
  FormItem,
  FormLabel,
  FormMessage,
} from '@/components/ui/form';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Edit } from 'lucide-react';
import { useToast } from '@/hooks/use-toast';
import { DesignationSelect } from '@/components/common/designation-select';
import type { TeamMember, UserProfile } from '@/lib/types';
import { useData } from '@/context/data-context';

const EditUserFormSchema = (isBranch: boolean) => z.object({
  name: z.string().min(2, 'Name must be at least 2 characters.'),
  role: isBranch ? z.string().min(1, 'Please select a designation.') : z.string().optional(),
});


interface EditUserDialogProps {
  member: TeamMember;
}

export function EditUserDialog({ member }: EditUserDialogProps) {
  const { updateTeamMember, roles, currentUserRole, updateUserProfile } = useData();
  const [open, setOpen] = React.useState(false);
  const { toast } = useToast();
  const isAdmin = currentUserRole === 'admin';
  const isBranch = currentUserRole === 'branch';
  
  const form = useForm<z.infer<ReturnType<typeof EditUserFormSchema>>>({
    resolver: zodResolver(EditUserFormSchema(isBranch)),
    defaultValues: {
      name: member.name,
      role: member.role,
    },
  });

  async function onSubmit(data: z.infer<ReturnType<typeof EditUserFormSchema>>) {
    try {
      if (isBranch) {
        // Branch user updates their team member's name and role/designation
        await updateTeamMember(member.id, {
          name: data.name,
          role: data.role,
        });
      } else if (isAdmin) {
        // Admin updates a user's name. The system role is not changed here.
        await updateUserProfile({
          displayName: data.name,
        }, member.id);
      }
      
      toast({
        title: 'User Updated',
        description: `"${data.name}" has been successfully updated.`,
      });
      setOpen(false);
    } catch (error) {
      toast({
        variant: 'destructive',
        title: 'Error',
        description: 'Could not update user. Please try again.',
      });
    }
  }

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <Button variant="outline" size="icon" className="h-8 w-8">
            <Edit className="h-4 w-4" />
        </Button>
      </DialogTrigger>
      <DialogContent className="sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>Edit User</DialogTitle>
          <DialogDescription>Update details for {member.name}.</DialogDescription>
        </DialogHeader>
        <Form {...form}>
          <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-6">
            <FormField
              control={form.control}
              name="name"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>Full Name</FormLabel>
                  <FormControl>
                    <Input {...field} />
                  </FormControl>
                  <FormMessage />
                </FormItem>
              )}
            />
            {isBranch && (
              <FormField
                control={form.control}
                name="role"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>Designation</FormLabel>
                    <FormControl>
                      <DesignationSelect
                        value={field.value}
                        onValueChange={field.onChange}
                        placeholder="Select a designation"
                        className="h-10 rounded-xl bg-muted/50 border font-medium"
                      />
                    </FormControl>
                    <FormMessage />
                  </FormItem>
                )}
              />
            )}
            <FormItem>
                <FormLabel>Email</FormLabel>
                <Input value={member.email} disabled />
            </FormItem>
            <FormItem>
                <FormLabel>System Role</FormLabel>
                <Input value={isAdmin ? 'Branch' : member.role} disabled />
            </FormItem>
            <DialogFooter>
              <Button type="button" variant="ghost" onClick={() => setOpen(false)}>Cancel</Button>
              <Button type="submit">Save Changes</Button>
            </DialogFooter>
          </form>
        </Form>
      </DialogContent>
    </Dialog>
  );
}
