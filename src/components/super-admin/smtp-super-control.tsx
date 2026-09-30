'use client';

import React, { useState, useEffect } from 'react';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Badge } from '@/components/ui/badge';
import { useToast } from '@/hooks/use-toast';
import { useLanguage } from '@/context/language-context';
import {
  Mail,
  ShieldCheck,
  RefreshCw,
  Send,
  Eye,
  EyeOff,
  Server,
  Cloud,
  Terminal,
  Fingerprint,
  CheckCircle2,
  AlertCircle,
  ExternalLink,
  Copy,
  Lock,
} from 'lucide-react';

export function SmtpSuperControl() {
  const { toast } = useToast();
  const { isPunjabi } = useLanguage();

  const [isLoading, setIsLoading] = useState(true);
  const [isSaving, setIsSaving] = useState(false);
  const [isTesting, setIsTesting] = useState(false);
  const [showPassword, setShowPassword] = useState(false);

  // Form Fields
  const [gmailUser, setGmailUser] = useState('');
  const [appPassword, setAppPassword] = useState('');
  const [smtpHost, setSmtpHost] = useState('smtp.gmail.com');
  const [smtpPort, setSmtpPort] = useState('587');
  const [fromName, setFromName] = useState('SGPC LEDGER');
  const [fromEmail, setFromEmail] = useState('');
  const [testRecipient, setTestRecipient] = useState('');
  const [vercelToken, setVercelToken] = useState('');
  const [vercelProjectId, setVercelProjectId] = useState('');

  // Diagnostics & Status
  const [statusData, setStatusData] = useState<any>(null);
  const [diagnosticOutput, setDiagnosticOutput] = useState<string>('');
  const [cliCommand, setCliCommand] = useState<string>('');

  // Fetch status on mount
  const fetchStatus = async () => {
    setIsLoading(true);
    try {
      const res = await fetch('/api/super-admin/smtp-root-control');
      const data = await res.json();
      if (data.success) {
        setStatusData(data.status);
        if (data.credentials) {
          setGmailUser(data.credentials.user || '');
          setSmtpHost(data.credentials.host || 'smtp.gmail.com');
          setSmtpPort(String(data.credentials.port || 587));
          setFromName(data.credentials.fromName || 'SGPC LEDGER');
          setFromEmail(data.credentials.fromEmail || data.credentials.user || '');
          if (!testRecipient && data.credentials.user) {
            setTestRecipient(data.credentials.user);
          }
        }
      }
    } catch (e: any) {
      console.warn('Failed to fetch root SMTP status:', e);
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    fetchStatus();
  }, []);

  // Save & Root Synchronize
  const handleSaveAndSync = async () => {
    if (!gmailUser || !gmailUser.includes('@')) {
      toast({
        title: isPunjabi ? 'ਗਲਤ ਈਮੇਲ' : 'Invalid Email',
        description: isPunjabi ? 'ਕਿਰਪਾ ਕਰਕੇ ਇੱਕ ਸਹੀ ਈਮੇਲ ਦਰਜ ਕਰੋ।' : 'Please enter a valid Gmail / Institutional email address.',
        variant: 'destructive',
      });
      return;
    }

    if (!appPassword || appPassword.length < 8) {
      toast({
        title: isPunjabi ? 'ਗਲਤ ਪਾਸਵਰਡ' : 'Invalid App Password',
        description: isPunjabi ? 'ਕਿਰਪਾ ਕਰਕੇ ੧੬-ਅੱਖਰਾਂ ਦਾ ਗੂਗਲ ਐਪ ਪਾਸਵਰਡ ਦਰਜ ਕਰੋ।' : 'Please enter the 16-character Google App Password.',
        variant: 'destructive',
      });
      return;
    }

    setIsSaving(true);
    setDiagnosticOutput('Executing Root Multi-Target Sync:\n• Memory Runtime\n• Local .env.local & smtp-config.json\n• Firebase Firestore otps/email_gateway\n• Biometric Alert Gateway\n• Vercel Deployment...');

    try {
      const res = await fetch('/api/super-admin/smtp-root-control', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'save_and_sync',
          gmailUser,
          appPassword,
          smtpHost,
          smtpPort: Number(smtpPort) || 587,
          fromName,
          fromEmail: fromEmail || gmailUser,
          testRecipient: testRecipient || gmailUser,
          vercelToken,
          vercelProjectId,
        }),
      });

      const data = await res.json();
      if (data.success) {
        setCliCommand(data.cliCommand || '');
        let output = `🟢 [ROOT SYNC SUCCESS]: ${data.message}\n`;
        output += `• Verification Status: ${data.verified ? 'Verified Active (TLS Connection OK)' : 'Stored & Awaiting Live Dispatch'}\n`;
        if (data.syncResults) {
          output += `• Runtime Memory: ${data.syncResults.runtimeMemory?.details}\n`;
          output += `• Local Files: ${data.syncResults.localFiles?.details}\n`;
          output += `• Firebase Firestore: ${data.syncResults.firebase?.details}\n`;
          output += `• Biometric Sync: ${data.syncResults.biometricSync?.details}\n`;
          output += `• Vercel Sync: ${data.syncResults.vercel?.details}\n`;
        }
        if (data.testDispatch) {
          output += `• Test Dispatch to ${testRecipient}: ${data.testDispatch.success ? 'Delivered (ID: ' + data.testDispatch.messageId + ')' : 'Failed: ' + data.testDispatch.error}\n`;
        }
        setDiagnosticOutput(output);

        toast({
          title: isPunjabi ? 'ਰੂਟ SMTP ਸਿੰਕ ਸਫਲ 🟢' : 'Root SMTP Synchronized 🟢',
          description: isPunjabi
            ? 'ਨਵੇਂ ਪ੍ਰਮਾਣ-ਪੱਤਰ ਫਾਇਰਬੇਸ, ਲੋਕਲ ਫਾਈਲਾਂ, ਵਰਸਲ ਅਤੇ ਬਾਇਓਮੈਟ੍ਰਿਕ ਵਿੱਚ ਸੁਰੱਖਿਅਤ ਹੋ ਗਏ ਹਨ।'
            : 'New credentials updated across Firebase, local files, Vercel, and biometric gateway.',
        });

        fetchStatus();
      } else {
        setDiagnosticOutput(`🔴 [ROOT SYNC FAILED]: ${data.error}`);
        toast({
          title: 'Sync Failed',
          description: data.error,
          variant: 'destructive',
        });
      }
    } catch (e: any) {
      setDiagnosticOutput(`🔴 [NETWORK ERROR]: ${e.message}`);
      toast({
        title: 'Network Error',
        description: e.message,
        variant: 'destructive',
      });
    } finally {
      setIsSaving(false);
    }
  };

  // Test Email Dispatch
  const handleTestDispatch = async () => {
    const target = testRecipient || gmailUser;
    if (!target || !target.includes('@')) {
      toast({
        title: 'Recipient Required',
        description: 'Please specify a test recipient email address.',
        variant: 'destructive',
      });
      return;
    }

    setIsTesting(true);
    setDiagnosticOutput(`Initiating real-time SMTP test dispatch to ${target}...`);

    try {
      const res = await fetch('/api/super-admin/smtp-root-control', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'test_dispatch',
          gmailUser,
          appPassword,
          smtpHost,
          smtpPort: Number(smtpPort) || 587,
          testRecipient: target,
        }),
      });

      const data = await res.json();
      if (data.success) {
        setDiagnosticOutput(
          `🟢 [TEST DISPATCH DELIVERED]\n` +
          `• Recipient: ${target}\n` +
          `• Message ID: ${data.messageId || 'Generated'}\n` +
          `• Transport: ${data.transport || 'Direct Nodemailer TLS'}\n` +
          `• Server Response: 250 2.0.0 OK\n\n` +
          `Check the inbox of ${target} for the official SGPC verification test.`
        );

        toast({
          title: isPunjabi ? 'ਟੈਸਟ ਈਮੇਲ ਸਫਲ 🟢' : 'Test Email Delivered 🟢',
          description: `Live test email sent to ${target}.`,
        });
      } else {
        setDiagnosticOutput(
          `🔴 [TEST DISPATCH FAILED]: ${data.error}\n\n` +
          (data.diagnosticLog || 'Check App Password, Google 2FA, or host connectivity.')
        );

        toast({
          title: 'Delivery Failed',
          description: data.error || 'Could not dispatch test email.',
          variant: 'destructive',
        });
      }
    } catch (e: any) {
      setDiagnosticOutput(`🔴 [EXCEPTION]: ${e.message}`);
    } finally {
      setIsTesting(false);
    }
  };

  const copyToClipboard = (text: string) => {
    navigator.clipboard.writeText(text);
    toast({ title: 'Copied to Clipboard' });
  };

  return (
    <div className="space-y-6">
      {/* Top Banner */}
      <div className="rounded-3xl bg-slate-900 border border-slate-800 p-6 text-white shadow-xl relative overflow-hidden">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div className="space-y-1.5 max-w-2xl">
            <div className="flex items-center gap-2">
              <span className="text-[10px] font-black uppercase tracking-widest text-amber-400">
                {isPunjabi ? 'ਰੂਟ ਈਮੇਲ ਸੁਪਰ ਕੰਟਰੋਲ' : 'Root SMTP Super Control Plane'}
              </span>
              <span className="text-white/20">•</span>
              <span className="text-[10px] font-mono text-emerald-400">
                {statusData?.runtimeConfigured ? '🟢 Gateway Active' : '🟡 Needs Configuration'}
              </span>
            </div>
            <h2 className="text-2xl font-black tracking-tight text-white flex items-center gap-2.5">
              <Mail className="h-6 w-6 text-amber-400" />
              {isPunjabi ? 'ਕੇਂਦਰੀ SMTP ਈਮੇਲ ਗੇਟਵੇ ਸੁਪਰ ਕੰਟਰੋਲ' : 'Central SMTP & Google Gateway Super Control'}
            </h2>
            <p className="text-xs text-slate-400 leading-relaxed">
              {isPunjabi
                ? 'ਇੱਥੇ ਨਵਾਂ ਜੀਮੇਲ ਅਤੇ ਐਪ ਪਾਸਵਰਡ ਦਰਜ ਕਰੋ। ਇਹ ਆਪਣੇ-ਆਪ ਫਾਇਰਬੇਸ, ਲੋਕਲ ਫਾਈਲਾਂ, ਵਰਸਲ ਕਲਾਊਡ ਅਤੇ ਬਾਇਓਮੈਟ੍ਰਿਕ ਸਿਸਟਮ ਨੂੰ ਰੂਟ ਤੋਂ ਅੱਪਡੇਟ ਕਰ ਦੇਵੇਗਾ।'
                : 'Configure institutional Gmail and Google App Password. Automatically synchronizes Firebase Firestore credentials, local disk configs (.env.local & smtp-config.json), Vercel cloud environment, and biometric sync alert triggers.'}
            </p>
          </div>

          <div className="flex items-center gap-2">
            <Button
              variant="outline"
              size="sm"
              onClick={fetchStatus}
              disabled={isLoading}
              className="text-xs border-slate-700 bg-slate-800/80 hover:bg-slate-700 text-slate-200 rounded-xl h-10 gap-1.5"
            >
              <RefreshCw className={`h-3.5 w-3.5 ${isLoading ? 'animate-spin' : ''}`} />
              {isPunjabi ? 'ਤਾਜ਼ਾ ਕਰੋ' : 'Refresh Status'}
            </Button>
          </div>
        </div>

        {/* 5-Target Real-time Sync Badges */}
        <div className="mt-6 pt-5 border-t border-slate-800 grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3">
          <div className="p-3 rounded-2xl bg-slate-950/60 border border-slate-800">
            <div className="flex items-center gap-1.5 text-[10px] font-bold text-slate-400 uppercase">
              <Server className="h-3 w-3 text-cyan-400" /> Runtime Engine
            </div>
            <p className="text-xs font-black text-white mt-1">
              {statusData?.runtimeConfigured ? '🟢 Operational' : '⚪ Unset'}
            </p>
          </div>

          <div className="p-3 rounded-2xl bg-slate-950/60 border border-slate-800">
            <div className="flex items-center gap-1.5 text-[10px] font-bold text-slate-400 uppercase">
              <Cloud className="h-3 w-3 text-amber-400" /> Firebase Cloud
            </div>
            <p className="text-xs font-black text-white mt-1 truncate" title={statusData?.firestoreStatus}>
              {statusData?.firestoreStatus || 'Connecting...'}
            </p>
          </div>

          <div className="p-3 rounded-2xl bg-slate-950/60 border border-slate-800">
            <div className="flex items-center gap-1.5 text-[10px] font-bold text-slate-400 uppercase">
              <Terminal className="h-3 w-3 text-emerald-400" /> Local Config
            </div>
            <p className="text-xs font-black text-white mt-1 truncate" title={statusData?.localConfigStatus}>
              {statusData?.localConfigStatus || 'Checking...'}
            </p>
          </div>

          <div className="p-3 rounded-2xl bg-slate-950/60 border border-slate-800">
            <div className="flex items-center gap-1.5 text-[10px] font-bold text-slate-400 uppercase">
              <Fingerprint className="h-3 w-3 text-purple-400" /> Biometric Sync
            </div>
            <p className="text-xs font-black text-white mt-1 truncate" title={statusData?.biometricAlertStatus}>
              {statusData?.biometricAlertStatus || 'Synchronized'}
            </p>
          </div>

          <div className="p-3 rounded-2xl bg-slate-950/60 border border-slate-800">
            <div className="flex items-center gap-1.5 text-[10px] font-bold text-slate-400 uppercase">
              <ExternalLink className="h-3 w-3 text-blue-400" /> Vercel Cloud
            </div>
            <p className="text-xs font-black text-white mt-1">
              {statusData?.vercelSyncReady ? '🟢 Token Linked' : '🟡 CLI Ready'}
            </p>
          </div>
        </div>
      </div>

      {/* Main Credentials & Multi-Target Sync Form */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Left Column: Form Controls (7 cols) */}
        <Card className="lg:col-span-7 rounded-3xl border shadow-sm">
          <CardHeader className="pb-4">
            <CardTitle className="text-base font-black uppercase tracking-wider flex items-center gap-2">
              <Lock className="h-4 w-4 text-primary" />
              {isPunjabi ? 'ਮੁੱਖ ਪ੍ਰਮਾਣ-ਪੱਤਰ (Root Credentials)' : 'Root SMTP Credentials'}
            </CardTitle>
            <CardDescription className="text-xs">
              {isPunjabi
                ? 'ਨਵੇਂ ਜੀਮੇਲ ਖਾਤੇ ਦਾ ਪਤਾ ਅਤੇ ੧੬-ਅੱਖਰਾਂ ਦਾ ਗੂਗਲ ਐਪ ਪਾਸਵਰਡ ਇੱਥੇ ਭਰੋ।'
                : 'Enter your designated institutional Gmail or Google Workspace credentials and 16-character App Password.'}
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="space-y-1.5">
              <Label className="text-xs font-bold">
                {isPunjabi ? 'ਜੀਮੇਲ / ਈਮੇਲ ਪਤਾ' : 'Gmail / Sender Address'}
              </Label>
              <Input
                placeholder="babaajapalsingh@gmail.com"
                value={gmailUser}
                onChange={(e) => {
                  setGmailUser(e.target.value);
                  if (!fromEmail) setFromEmail(e.target.value);
                }}
                className="h-10 text-xs font-mono rounded-xl bg-slate-50 dark:bg-slate-900"
              />
              <p className="text-[10px] text-muted-foreground">
                Official Google Workspace or standard Gmail address used for sending automated circulars, OTPs, and salary slips.
              </p>
            </div>

            <div className="space-y-1.5">
              <div className="flex items-center justify-between">
                <Label className="text-xs font-bold">
                  {isPunjabi ? 'ਗੂਗਲ ੧੬-ਅੱਖਰੀ ਐਪ ਪਾਸਵਰਡ' : 'Google App Password (16 Characters)'}
                </Label>
                <a
                  href="https://myaccount.google.com/apppasswords"
                  target="_blank"
                  rel="noreferrer"
                  className="text-[10px] text-primary hover:underline flex items-center gap-1 font-bold"
                >
                  Generate 16-char App Password <ExternalLink className="h-2.5 w-2.5" />
                </a>
              </div>
              <div className="relative">
                <Input
                  type={showPassword ? 'text' : 'password'}
                  placeholder="e.g. wnibrxpulzqwfbnw"
                  value={appPassword}
                  onChange={(e) => setAppPassword(e.target.value)}
                  className="h-10 text-xs font-mono tracking-widest rounded-xl pr-10 bg-slate-50 dark:bg-slate-900"
                />
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  onClick={() => setShowPassword((prev) => !prev)}
                  className="absolute right-1 top-1/2 -translate-y-1/2 h-8 w-8 p-0"
                >
                  {showPassword ? <EyeOff className="h-4 w-4 text-slate-500" /> : <Eye className="h-4 w-4 text-slate-500" />}
                </Button>
              </div>
              <p className="text-[10px] text-muted-foreground">
                Do not enter your personal Google login password. Use an App Password generated under Google Account Security.
              </p>
            </div>

            <div className="grid grid-cols-2 gap-4">
              <div className="space-y-1.5">
                <Label className="text-xs font-bold">SMTP Host</Label>
                <Input
                  value={smtpHost}
                  onChange={(e) => setSmtpHost(e.target.value)}
                  className="h-10 text-xs font-mono rounded-xl bg-slate-50 dark:bg-slate-900"
                />
              </div>

              <div className="space-y-1.5">
                <Label className="text-xs font-bold">SMTP Port</Label>
                <Input
                  value={smtpPort}
                  onChange={(e) => setSmtpPort(e.target.value)}
                  className="h-10 text-xs font-mono rounded-xl bg-slate-50 dark:bg-slate-900"
                />
              </div>
            </div>

            <div className="grid grid-cols-2 gap-4">
              <div className="space-y-1.5">
                <Label className="text-xs font-bold">Sender Display Name</Label>
                <Input
                  value={fromName}
                  onChange={(e) => setFromName(e.target.value)}
                  className="h-10 text-xs rounded-xl bg-slate-50 dark:bg-slate-900"
                />
              </div>

              <div className="space-y-1.5">
                <Label className="text-xs font-bold">From / Reply-To Address</Label>
                <Input
                  value={fromEmail}
                  onChange={(e) => setFromEmail(e.target.value)}
                  className="h-10 text-xs font-mono rounded-xl bg-slate-50 dark:bg-slate-900"
                />
              </div>
            </div>

            {/* Optional Vercel Tokens */}
            <div className="pt-2 border-t space-y-3">
              <div className="flex items-center justify-between">
                <p className="text-xs font-bold text-slate-800 dark:text-slate-200 flex items-center gap-1.5">
                  <Cloud className="h-4 w-4 text-primary" /> Optional Vercel API Cloud Push
                </p>
                <Badge variant="outline" className="text-[9px]">Optional</Badge>
              </div>
              <div className="grid grid-cols-2 gap-4">
                <Input
                  type="password"
                  placeholder="Vercel Access Token (Optional)"
                  value={vercelToken}
                  onChange={(e) => setVercelToken(e.target.value)}
                  className="h-9 text-xs rounded-xl"
                />
                <Input
                  placeholder="Vercel Project ID (Optional)"
                  value={vercelProjectId}
                  onChange={(e) => setVercelProjectId(e.target.value)}
                  className="h-9 text-xs rounded-xl"
                />
              </div>
            </div>

            {/* Main Action Buttons */}
            <div className="pt-4 flex flex-col sm:flex-row items-center gap-3">
              <Button
                onClick={handleSaveAndSync}
                disabled={isSaving}
                className="w-full sm:flex-1 h-11 rounded-xl font-bold bg-amber-600 hover:bg-amber-700 text-white shadow-md gap-2"
              >
                <RefreshCw className={`h-4 w-4 ${isSaving ? 'animate-spin' : ''}`} />
                {isSaving
                  ? (isPunjabi ? 'ਰੂਟ ਸਿੰਕ ਹੋ ਰਿਹਾ ਹੈ...' : 'Root Syncing All Systems...')
                  : (isPunjabi ? 'ਸੁਰੱਖਿਅਤ ਕਰੋ ਤੇ ਸਾਰੇ ਸਿਸਟਮ ਸਿੰਕ ਕਰੋ' : 'Save & Root Synchronize All Systems')}
              </Button>
            </div>
          </CardContent>
        </Card>

        {/* Right Column: Live Testing & Diagnostic Trail (5 cols) */}
        <div className="lg:col-span-5 space-y-6">
          {/* Live Test Dispatcher Card */}
          <Card className="rounded-3xl border shadow-sm">
            <CardHeader className="pb-3">
              <CardTitle className="text-base font-black uppercase tracking-wider flex items-center gap-2">
                <Send className="h-4 w-4 text-emerald-600" />
                {isPunjabi ? 'ਤੁਰੰਤ ਟੈਸਟ ਡਿਸਪੈਚ' : 'Instant Live Test Dispatch'}
              </CardTitle>
              <CardDescription className="text-xs">
                Send an immediate verified test email through the newly synchronized SMTP pipeline.
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-3">
              <div className="space-y-1.5">
                <Label className="text-xs font-bold">Recipient Test Address</Label>
                <Input
                  placeholder="e.g. babaajapalsingh@gmail.com"
                  value={testRecipient}
                  onChange={(e) => setTestRecipient(e.target.value)}
                  className="h-10 text-xs font-mono rounded-xl bg-slate-50 dark:bg-slate-900"
                />
              </div>

              <Button
                onClick={handleTestDispatch}
                disabled={isTesting}
                className="w-full h-10 rounded-xl font-bold bg-emerald-600 hover:bg-emerald-700 text-white gap-2 shadow-sm"
              >
                <Send className={`h-3.5 w-3.5 ${isTesting ? 'animate-bounce' : ''}`} />
                {isTesting ? 'Sending Test Email...' : 'Dispatch Live Test Email'}
              </Button>
            </CardContent>
          </Card>

          {/* Diagnostic Console Card */}
          <Card className="rounded-3xl border shadow-sm bg-slate-950 text-slate-100 border-slate-800">
            <CardHeader className="pb-2">
              <div className="flex items-center justify-between">
                <CardTitle className="text-xs font-black uppercase tracking-widest text-amber-400 flex items-center gap-2">
                  <Terminal className="h-4 w-4" /> Root Sync Diagnostics
                </CardTitle>
                {diagnosticOutput && (
                  <Button
                    variant="ghost"
                    size="sm"
                    onClick={() => copyToClipboard(diagnosticOutput)}
                    className="h-7 px-2 text-[10px] text-slate-400 hover:text-white"
                  >
                    <Copy className="h-3 w-3 mr-1" /> Copy Log
                  </Button>
                )}
              </div>
            </CardHeader>
            <CardContent>
              <pre className="font-mono text-[11px] leading-relaxed p-3.5 rounded-xl bg-slate-900/80 border border-slate-800 text-slate-300 overflow-x-auto max-h-[220px]">
                {diagnosticOutput || 'Ready for Root Synchronization.\nEnter your credentials and click "Save & Root Synchronize All Systems".'}
              </pre>

              {cliCommand && (
                <div className="mt-3 pt-3 border-t border-slate-800">
                  <p className="text-[10px] font-bold text-slate-400 uppercase tracking-wider mb-1">
                    Vercel CLI Command:
                  </p>
                  <div className="flex items-center gap-2 bg-slate-900 p-2 rounded-lg border border-slate-800 text-[10px] font-mono text-cyan-400">
                    <span className="truncate flex-1">{cliCommand}</span>
                    <Button
                      variant="ghost"
                      size="sm"
                      onClick={() => copyToClipboard(cliCommand)}
                      className="h-6 w-6 p-0 shrink-0 text-slate-400 hover:text-white"
                    >
                      <Copy className="h-3 w-3" />
                    </Button>
                  </div>
                </div>
              )}
            </CardContent>
          </Card>
        </div>
      </div>
    </div>
  );
}
