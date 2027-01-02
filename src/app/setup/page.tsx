'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle, CardFooter } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Logo } from '@/components/icons/logo';
import { Loader2, ShieldCheck, Lock } from 'lucide-react';
import { useToast } from '@/hooks/use-toast';
import '@/app/login/portal-gallery.css';
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert';

export default function SetupPage() {
  const [role, setRole] = useState('superadmin');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [setupToken, setSetupToken] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);
  const router = useRouter();
  const { toast } = useToast();

  const handleSetup = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!email || password.length < 10 || !setupToken.trim()) {
      toast({
        variant: 'destructive',
        title: 'Validation Error',
        description: 'Provide a valid email, a password of at least 10 characters, and the server setup token.',
      });
      return;
    }

    setIsSubmitting(true);
    try {
      const res = await fetch('/api/setup', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'x-setup-token': setupToken.trim(),
        },
        body: JSON.stringify({ email, password, role }),
      });

      const data = await res.json();

      if (!res.ok) {
        throw new Error(data.error || 'Failed to setup super admin.');
      }

      toast({
        title: 'Setup Complete',
        description: 'Super Admin account provisioned successfully. You can now log in.',
      });

      router.push('/login');
    } catch (err: unknown) {
      toast({
        variant: 'destructive',
        title: 'Setup Failed',
        description: (err instanceof Error ? err.message : String(err)),
      });
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div className="flex min-h-screen w-full items-center justify-center bg-gradient-to-br from-[#061321] via-[#0b2842] to-[#061321] p-4 relative overflow-hidden">
      <div className="sgpc-auth-orbital-stage" aria-hidden="true">
        <div className="sgpc-login-3d-ring" />
        <div className="sgpc-login-3d-ring is-secondary" />
      </div>
      <Card className="sgpc-auth-glass-card relative z-10 w-full max-w-md shadow-2xl border-[#d4a843]/30 bg-[#0b2842]/85 text-white">
        <CardHeader className="space-y-3 pb-6 flex flex-col items-center">
          <Logo />
          <div className="text-center">
            <CardTitle className="text-2xl font-black text-amber-400">Database Setup</CardTitle>
            <CardDescription className="text-slate-400 mt-2">
              Provision the initial Super Admin account for your Ledger. This can only be done once.
            </CardDescription>
          </div>
        </CardHeader>
        <CardContent>
          <form onSubmit={handleSetup} className="space-y-4">
            <div className="space-y-2">
              <Label htmlFor="role" className="text-slate-300">Account Role</Label>
              <select
                id="role"
                value={role}
                onChange={(e) => setRole(e.target.value)}
                className="flex h-10 w-full rounded-md border border-slate-700 bg-slate-800 px-3 py-2 text-sm text-white focus:border-amber-400 focus:outline-none"
              >
                <option value="superadmin">Super Admin</option>
                <option value="branch">Branch Admin</option>
              </select>
            </div>

            <div className="space-y-2">
              <Label htmlFor="email" className="text-slate-300">Admin Email</Label>
              <Input 
                id="email" 
                type="email" 
                placeholder="admin@example.com"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                className="bg-slate-800 border-slate-700 text-white focus:border-amber-400"
              />
            </div>
            
            <div className="space-y-2">
              <Label htmlFor="password" className="text-slate-300">Secure Password</Label>
              <Input 
                id="password" 
                type="password"
                placeholder="Min 10 characters"
                required
                minLength={10}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                className="bg-slate-800 border-slate-700 text-white focus:border-amber-400"
              />
            </div>

            <div className="space-y-2">
              <Label htmlFor="setupToken" className="text-slate-300">Server Setup Token</Label>
              <Input
                id="setupToken"
                type="password"
                placeholder="INITIAL_SETUP_TOKEN"
                required
                value={setupToken}
                onChange={(e) => setSetupToken(e.target.value)}
                className="bg-slate-800 border-slate-700 text-white focus:border-amber-400"
              />
            </div>

            <Button 
              type="submit" 
              className="w-full bg-amber-500 hover:bg-amber-600 text-slate-900 font-bold mt-4"
              disabled={isSubmitting}
            >
              {isSubmitting ? (
                <><Loader2 className="mr-2 h-4 w-4 animate-spin" /> Provisioning...</>
              ) : (
                <><Lock className="mr-2 h-4 w-4" /> Initialize Super Admin</>
              )}
            </Button>
          </form>
        </CardContent>
        <CardFooter className="justify-center border-t border-slate-800 pt-4">
          <Button variant="link" className="text-slate-400 text-xs" onClick={() => router.push('/login')}>
            Already setup? Return to Login
          </Button>
        </CardFooter>
      </Card>
    </div>
  );
}
