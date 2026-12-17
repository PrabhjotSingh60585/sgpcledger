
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
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { KeyRound } from 'lucide-react';
import { useToast } from '@/hooks/use-toast';
import type { TeamMember } from '@/lib/types';
import { useData } from '@/context/data-context';
import { updateAuthUserPassword } from '@/app/actions';
import { validatePasswordPolicy } from '@/lib/password-policy';
import { PasswordPolicyChecklist } from '@/components/auth/password-policy-checklist';

const passwordFormSchema = z.object({
  newPassword: z.string().refine((val) => validatePasswordPolicy(val).isValid, {
    message: 'Password must be at least 12 characters with uppercase, lowercase, number, and symbol.',
  }),
  confirmPassword: z.string(),
}).refine(data => data.newPassword === data.confirmPassword, {
  message: "Passwords don't match.",
  path: ['confirmPassword'],
});

type PasswordFormValues = z.infer<typeof passwordFormSchema>;

interface EditUserPasswordDialogProps {
  member: TeamMember;
}

export function EditUserPasswordDialog({ member }: EditUserPasswordDialogProps) {
  const { updateUserProfile, updateTeamMember, currentUser } = useData();
  const [open, setOpen] = React.useState(false);
  const [isSubmitting, setIsSubmitting] = React.useState(false);
  const { toast } = useToast();
  
  const form = useForm<PasswordFormValues>({
    resolver: zodResolver(passwordFormSchema),
    defaultValues: {
      newPassword: '',
      confirmPassword: '',
    },
  });

  async function onSubmit(data: PasswordFormValues) {
    if (!currentUser) {
      toast({ variant: 'destructive', title: 'Update Failed', description: 'Sign in again before changing this password.' });
      return;
    }
    setIsSubmitting(true);
    try {
      const idToken = await currentUser.getIdToken(true);
      const result = await updateAuthUserPassword(member.id, data.newPassword, member.email, idToken);
      
      if (result.success) {
        try {
          await updateUserProfile({
            mustChangePassword: false,
            isTemporaryPassword: false,
            temporaryPassword: '',
            inviteStatus: 'active',
          }, member.id);
          await updateTeamMember(member.id, {
            mustChangePassword: false,
            isTemporaryPassword: false,
            temporaryPassword: '',
            inviteStatus: 'active',
          });
        } catch (e) {
          console.warn('Could not sync user profile state:', e);
        }
        toast({ title: 'Password Updated 🟢', description: `Password for ${member.name} has been updated successfully.` });
        setOpen(false);
        form.reset();
      } else {
        toast({
          variant: 'destructive',
          title: 'Update Failed',
          description: result.error || 'Could not update password.',
          duration: 7000,
        });
      }
    } catch (err: unknown) {
      toast({
        variant: 'destructive',
        title: 'Network / System Error',
        description: (err instanceof Error ? err.message : String(err)) || 'Failed to update password. Please check your connection and try again.',
        duration: 7000,
      });
    } finally {
      setIsSubmitting(false);
    }
  }

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <Button
          variant="outline"
          size="icon"
          className="h-8 w-8 rounded-xl shadow-sm hover:border-amber-500 hover:text-amber-500 text-slate-700 dark:text-slate-200"
          title={`Change Password for ${member.name}`}
        >
            <KeyRound className="h-4 w-4" />
        </Button>
      </DialogTrigger>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>Change Password for {member.name}</DialogTitle>
          <DialogDescription>Enter a new password for this user.</DialogDescription>
        </DialogHeader>
        <Form {...form}>
          <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-4">
            <FormField
              control={form.control}
              name="newPassword"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>New Password (12+ Chars, Upper, Lower, Number & Symbol)</FormLabel>
                  <FormControl>
                    <Input type="password" placeholder="e.g. Waheguru@2026!Sec" {...field} />
                  </FormControl>
                  {field.value && <PasswordPolicyChecklist password={field.value} />}
                  <FormMessage />
                </FormItem>
              )}
            />
            <FormField
              control={form.control}
              name="confirmPassword"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>Confirm New Password</FormLabel>
                  <FormControl>
                    <Input type="password" {...field} />
                  </FormControl>
                  <FormMessage />
                </FormItem>
              )}
            />
            <DialogFooter className="gap-2 pt-2">
              <Button type="button" variant="ghost" onClick={() => setOpen(false)} disabled={isSubmitting}>Cancel</Button>
              <Button type="submit" disabled={isSubmitting} className="font-bold">
                {isSubmitting ? 'Updating...' : 'Update Password'}
              </Button>
            </DialogFooter>
          </form>
        </Form>
      </DialogContent>
    </Dialog>
  );
}
