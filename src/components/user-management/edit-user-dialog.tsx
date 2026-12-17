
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

import { Phone, Mail, Lock, UserCheck, UserX } from 'lucide-react';
import { updateAuthUserPassword } from '@/app/actions';
import { validatePasswordPolicy } from '@/lib/password-policy';
import { PasswordPolicyChecklist } from '@/components/auth/password-policy-checklist';

const EditUserFormSchema = (isBranch: boolean) => z.object({
  name: z.string().min(2, 'Name must be at least 2 characters.'),
  email: z.string().email('Please enter a valid email address.').optional().or(z.literal('')),
  phone: z.string().optional(),
  newPassword: z.string().optional(),
  status: z.enum(['active', 'suspended']).default('active'),
  role: isBranch ? z.string().min(1, 'Please select a designation.') : z.string().optional(),
});

interface EditUserDialogProps {
  member: TeamMember & { phone?: string; status?: 'active' | 'suspended' | 'deleted' };
}

export function EditUserDialog({ member }: EditUserDialogProps) {
  const { updateTeamMember, roles, currentUserRole, updateUserProfile, currentUser } = useData();
  const [open, setOpen] = React.useState(false);
  const [isSubmitting, setIsSubmitting] = React.useState(false);
  const { toast } = useToast();
  const isAdmin = currentUserRole === 'admin' || currentUserRole === 'superadmin';
  const isBranch = currentUserRole === 'branch';
  
  const form = useForm<z.infer<ReturnType<typeof EditUserFormSchema>>>({
    resolver: zodResolver(EditUserFormSchema(isBranch)),
    defaultValues: {
      name: member.name || '',
      email: member.email || '',
      phone: (member as any).phone || '',
      newPassword: '',
      status: member.status === 'suspended' ? 'suspended' : 'active',
      role: member.role || '',
    },
  });

  // Keep form updated when dialog opens or member changes
  React.useEffect(() => {
    if (open) {
      form.reset({
        name: member.name || '',
        email: member.email || '',
        phone: (member as any).phone || '',
        newPassword: '',
        status: member.status === 'suspended' ? 'suspended' : 'active',
        role: member.role || '',
      });
    }
  }, [open, member, form]);

  async function onSubmit(data: z.infer<ReturnType<typeof EditUserFormSchema>>) {
    setIsSubmitting(true);
    try {
      const updates: any = {
        name: data.name,
        displayName: data.name,
        email: data.email || member.email,
        phone: data.phone || '',
        status: data.status,
      };

      if (isBranch && data.role) {
        updates.role = data.role;
      }

      // 1. Update password if provided
      if (data.newPassword && data.newPassword.trim().length > 0) {
        const policy = validatePasswordPolicy(data.newPassword.trim());
        if (!policy.isValid) {
          toast({
            variant: 'destructive',
            title: 'Password Security Policy',
            description: policy.errors[0] || 'Password must be at least 12 characters with uppercase, lowercase, number, and symbol.',
          });
          setIsSubmitting(false);
          return;
        }
        if (currentUser) {
          const idToken = await currentUser.getIdToken();
          const pwdResult = await updateAuthUserPassword(member.id, data.newPassword.trim(), data.email || member.email, idToken);
          if (!pwdResult.success) {
            toast({ variant: 'destructive', title: 'Password Notice', description: pwdResult.error || 'Could not update auth password.' });
            setIsSubmitting(false);
            return;
          } else {
            updates.mustChangePassword = false;
            updates.isTemporaryPassword = false;
          }
        }
      }

      // 2. Persist profile updates in Firestore
      await updateUserProfile(updates, member.id);
      await updateTeamMember(member.id, updates).catch(() => {});
      
      toast({
        title: 'User Updated 🟢',
        description: `Profile & security settings for "${data.name}" successfully updated.`,
      });
      setOpen(false);
    } catch (error: unknown) {
      toast({
        variant: 'destructive',
        title: 'Update Error',
        description: (error instanceof Error ? error.message : String(error)) || 'Could not update user. Please try again.',
      });
    } finally {
      setIsSubmitting(false);
    }
  }

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <Button variant="outline" size="icon" className="h-8 w-8 rounded-xl shadow-sm hover:border-primary hover:text-primary" title="Edit User Details">
          <Edit className="h-4 w-4" />
        </Button>
      </DialogTrigger>
      <DialogContent className="sm:max-w-lg rounded-3xl border-none shadow-2xl">
        <DialogHeader>
          <DialogTitle className="text-xl font-black">Edit User Profile & Credentials</DialogTitle>
          <DialogDescription className="font-medium text-xs">Update identity, contact phone, email, status, or set a new password for {member.name}.</DialogDescription>
        </DialogHeader>
        <Form {...form}>
          <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-4 pt-2">
            <FormField
              control={form.control}
              name="name"
              render={({ field }) => (
                <FormItem>
                  <FormLabel className="text-[10px] font-black uppercase text-muted-foreground ml-1">Full Name*</FormLabel>
                  <FormControl>
                    <Input {...field} className="h-10 rounded-xl font-bold bg-muted/40 border-none" />
                  </FormControl>
                  <FormMessage />
                </FormItem>
              )}
            />

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <FormField
                control={form.control}
                name="email"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel className="text-[10px] font-black uppercase text-muted-foreground ml-1 flex items-center gap-1">
                      <Mail className="h-3 w-3" /> Email Address
                    </FormLabel>
                    <FormControl>
                      <Input {...field} placeholder="user@domain.org" className="h-10 rounded-xl font-mono text-xs bg-muted/40 border-none" />
                    </FormControl>
                    <FormMessage />
                  </FormItem>
                )}
              />

              <FormField
                control={form.control}
                name="phone"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel className="text-[10px] font-black uppercase text-muted-foreground ml-1 flex items-center gap-1">
                      <Phone className="h-3 w-3" /> Phone Number
                    </FormLabel>
                    <FormControl>
                      <Input {...field} placeholder="+91 98765 43210" className="h-10 rounded-xl font-mono text-xs bg-muted/40 border-none" />
                    </FormControl>
                    <FormMessage />
                  </FormItem>
                )}
              />
            </div>

            <FormField
              control={form.control}
              name="newPassword"
              render={({ field }) => (
                <FormItem>
                  <FormLabel className="text-[10px] font-black uppercase text-muted-foreground ml-1 flex items-center gap-1">
                    <Lock className="h-3 w-3 text-amber-500" /> New Password (Optional)
                  </FormLabel>
                  <FormControl>
                    <Input {...field} type="password" placeholder="Leave blank to keep existing password, or enter new password" className="h-10 rounded-xl font-mono text-xs bg-muted/40 border-none" />
                  </FormControl>
                  {field.value && field.value.length > 0 && (
                    <div className="pt-1">
                      <PasswordPolicyChecklist password={field.value} />
                    </div>
                  )}
                  <FormMessage />
                </FormItem>
              )}
            />

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <FormField
                control={form.control}
                name="status"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel className="text-[10px] font-black uppercase text-muted-foreground ml-1">Account State</FormLabel>
                    <Select onValueChange={field.onChange} value={field.value}>
                      <FormControl>
                        <SelectTrigger className="h-10 rounded-xl font-bold bg-muted/40 border-none">
                          <SelectValue placeholder="Select status" />
                        </SelectTrigger>
                      </FormControl>
                      <SelectContent className="rounded-xl shadow-xl">
                        <SelectItem value="active" className="font-bold text-emerald-600">
                          🟢 Active (Enabled)
                        </SelectItem>
                        <SelectItem value="suspended" className="font-bold text-rose-600">
                          ⛔ Suspended (Disabled)
                        </SelectItem>
                      </SelectContent>
                    </Select>
                    <FormMessage />
                  </FormItem>
                )}
              />

              {isBranch ? (
                <FormField
                  control={form.control}
                  name="role"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel className="text-[10px] font-black uppercase text-muted-foreground ml-1">Designation</FormLabel>
                      <FormControl>
                        <DesignationSelect
                          value={field.value}
                          onValueChange={field.onChange}
                          placeholder="Select a designation"
                          className="h-10 rounded-xl bg-muted/40 border-none font-bold"
                        />
                      </FormControl>
                      <FormMessage />
                    </FormItem>
                  )}
                />
              ) : (
                <FormItem>
                  <FormLabel className="text-[10px] font-black uppercase text-muted-foreground ml-1">System Role</FormLabel>
                  <Input value={member.role || 'User'} disabled className="h-10 rounded-xl font-bold bg-muted/20 border-none opacity-80" />
                </FormItem>
              )}
            </div>

            <DialogFooter className="gap-2 pt-4 border-t">
              <Button type="button" variant="ghost" className="rounded-xl font-bold h-10 px-6 border" onClick={() => setOpen(false)}>Cancel</Button>
              <Button type="submit" disabled={isSubmitting} className="rounded-xl font-black h-10 px-8 bg-primary text-white shadow-lg">
                {isSubmitting ? 'Saving...' : 'Save User Details'}
              </Button>
            </DialogFooter>
          </form>
        </Form>
      </DialogContent>
    </Dialog>
  );
}
