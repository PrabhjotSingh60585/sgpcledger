
'use client';

import * as React from 'react';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { Mail, Loader2, CheckCircle2, ShieldCheck, Globe, AlertTriangle, ExternalLink } from 'lucide-react';
import { useData } from '@/context/data-context';
import { Avatar, AvatarFallback } from '@/components/ui/avatar';
import { useToast } from '@/hooks/use-toast';
import { GoogleAuthProvider, signInWithPopup, signInWithRedirect, getRedirectResult } from 'firebase/auth';
import { useAuth } from '@/firebase';
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert';
import { googleAuthConfig } from '@/firebase/config';
import { isElectronDesktopRuntime } from '@/lib/desktop-preferences';
import { launchDesktopGoogleOAuth, resolveDesktopGoogleDriveToken } from '@/lib/desktop-google-oauth';

export function AuthorizeGmailDialog({ open, onOpenChange }: { open: boolean; onOpenChange: (open: boolean) => void }) {
  const { authorizeGmail, disconnectGmail, currentUserProfile, currentUser, currentBranchId } = useData();
  const auth = useAuth();
  const { toast } = useToast();
  const [step, setStep] = React.useState<'intro' | 'connecting' | 'success'>('intro');
  const [waitingForDesktopOAuth, setWaitingForDesktopOAuth] = React.useState(false);

  React.useEffect(() => {
    if (!waitingForDesktopOAuth || !open || !isElectronDesktopRuntime()) return;
    let cancelled = false;
    let attempts = 0;
    let checking = false;
    const timer = window.setInterval(async () => {
      if (cancelled || checking) return;
      checking = true;
      attempts += 1;
      try {
        const connected = await resolveDesktopGoogleDriveToken(currentUser);
        if (cancelled) return;
        await authorizeGmail(connected.accessToken, connected.email);
        setWaitingForDesktopOAuth(false);
        setStep('success');
        toast({ title: 'Google account connected', description: `${connected.email} is ready for Drive and Workspace services.` });
        window.setTimeout(() => {
          onOpenChange(false);
          setStep('intro');
        }, 1200);
      } catch {
        if (attempts >= 180 && !cancelled) {
          setWaitingForDesktopOAuth(false);
          setStep('intro');
          toast({ variant: 'destructive', title: 'Google connection not detected', description: 'Complete authorization in your browser, then try connecting again.' });
        }
      } finally {
        checking = false;
      }
    }, 3500);
    return () => { cancelled = true; window.clearInterval(timer); };
  }, [waitingForDesktopOAuth, open, currentUser, authorizeGmail, onOpenChange, toast]);

  // Listen for Redirect Result if user returned from Google redirect mode
  React.useEffect(() => {
    if (!auth) return;
    getRedirectResult(auth)
      .then(async (result) => {
        if (!result) return;
        const credential = GoogleAuthProvider.credentialFromResult(result);
        const accessToken = credential?.accessToken;
        const email = result.user?.email;
        if (accessToken && email) {
          await authorizeGmail(accessToken, email);
          try {
            const token =
              currentUser && typeof currentUser.getIdToken === 'function'
                ? await currentUser.getIdToken().catch(() => '')
                : '';
            await fetch('/api/settings/smtp', {
              method: 'POST',
              headers: {
                'Content-Type': 'application/json',
                ...(token ? { Authorization: `Bearer ${token}` } : {}),
              },
              body: JSON.stringify({ action: 'oauth', accessToken, email }),
            });
          } catch (_) {}
          toast({
            title: 'Gmail Connected via Redirect Mode! 🟢',
            description: `Successfully linked ${email} with project ${googleAuthConfig.projectId}.`,
          });
          setStep('success');
          setTimeout(() => {
            onOpenChange(false);
            setStep('intro');
          }, 2000);
        }
      })
      .catch((err) => {
        console.warn('Redirect auth result notice:', err);
      });
  }, [auth, authorizeGmail, onOpenChange, toast]);

  const handleConnect = async (mode: 'popup' | 'redirect' = 'popup') => {
    if (!auth && !isElectronDesktopRuntime()) return;

    if (isElectronDesktopRuntime()) {
      try {
        setStep('connecting');
        await launchDesktopGoogleOAuth(currentUser, currentBranchId || currentUserProfile?.branchId || 'central', 'both');
        setWaitingForDesktopOAuth(true);
      } catch (error: unknown) {
        setStep('intro');
        toast({ variant: 'destructive', title: 'Google connection unavailable', description: (error instanceof Error ? error.message : String(error)) || 'Unable to start Google authorization.' });
      }
      return;
    }

    if (!auth) return;
    
    const provider = new GoogleAuthProvider();
    // Request required scopes for institutional ledger communication, bank receipt matching, drive and calendar
    provider.addScope('https://www.googleapis.com/auth/gmail.readonly');
    provider.addScope('https://www.googleapis.com/auth/gmail.send');
    provider.addScope('https://www.googleapis.com/auth/calendar.readonly');
    provider.addScope('https://www.googleapis.com/auth/calendar.events');
    provider.addScope('https://www.googleapis.com/auth/drive.readonly');
    provider.addScope('https://www.googleapis.com/auth/drive.file');
    provider.addScope('https://www.googleapis.com/auth/spreadsheets');
    
    // Firebase Auth uses the Client ID configured in the Firebase Console.
    // Ensure that Client ID has the Gmail scopes enabled in the Google Cloud Console.

    try {
      if (mode === 'popup') {
        setStep('connecting');
        const result = await signInWithPopup(auth, provider);
        const credential = GoogleAuthProvider.credentialFromResult(result);
        const accessToken = credential?.accessToken;
        const email = result.user.email;

        if (accessToken && email) {
          await authorizeGmail(accessToken, email);
          try {
            const token =
              currentUser && typeof currentUser.getIdToken === 'function'
                ? await currentUser.getIdToken().catch(() => '')
                : '';
            await fetch('/api/settings/smtp', {
              method: 'POST',
              headers: {
                'Content-Type': 'application/json',
                ...(token ? { Authorization: `Bearer ${token}` } : {}),
              },
              body: JSON.stringify({ action: 'oauth', accessToken, email }),
            });
          } catch (_) {}
          setStep('success');
          
          setTimeout(() => {
            onOpenChange(false);
            setStep('intro');
          }, 2000);
        } else {
          throw new Error("No access token received.");
        }
      } else {
        // Fallback for when popups are strictly blocked
        // This will navigate away and then return to the app
        await signInWithRedirect(auth, provider);
      }
    } catch (error: unknown) {
      console.error("Google Auth Error:", error);
      setStep('intro');
      
      let description = "Could not connect to Google services.";
      if ((error as { code?: string }).code === 'auth/popup-blocked') {
          description = "The login popup was blocked by your browser. Please allow popups or try 'Redirect Mode' below.";
      } else if ((error as { code?: string }).code === 'auth/popup-closed-by-user') {
          description = "Login window was closed before completion.";
      } else if ((error as { code?: string }).code === 'auth/operation-not-allowed') {
          description = "Google sign-in is not enabled in your Firebase Console.";
      }
      
      toast({ 
        variant: 'destructive', 
        title: 'Connection Failed', 
        description
      });
    }
  };

  return (
    <Dialog open={open} onOpenChange={(val) => {
        onOpenChange(val);
        if (!val) { setStep('intro'); setWaitingForDesktopOAuth(false); }
    }}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <Mail className="h-5 w-5 text-primary" />
            Connect Google Account
          </DialogTitle>
          <DialogDescription>
            Authorize access for Gmail sync, Google Calendar holidays, and Google Drive files.
          </DialogDescription>
        </DialogHeader>

        <div className="py-4 flex flex-col items-center justify-center text-center">
          {step === 'intro' && (
            <div className="space-y-6 w-full px-4">
              <Alert className="text-left bg-amber-50 border-amber-200">
                <AlertTriangle className="h-4 w-4 text-amber-600" />
                <AlertTitle className="text-amber-800 text-xs font-bold uppercase">{isElectronDesktopRuntime() ? 'Secure desktop sign-in' : 'Chrome Blocking Fix'}</AlertTitle>
                <AlertDescription className="text-amber-700 text-xs space-y-2">
                  <p>{isElectronDesktopRuntime() ? 'Google authorization opens in your default browser. Return to SGPC Ledger when consent is complete.' : <>If standard sign-in is blocked, click <strong>&quot;Use Redirect Mode&quot;</strong>. This handles authorization without using popups.</>}</p>
                  <p>Ensure project <strong>{googleAuthConfig.projectId}</strong> has the Gmail API enabled.</p>
                </AlertDescription>
              </Alert>

              <div className="flex justify-center -space-x-4">
                <Avatar className="h-16 w-16 border-4 border-background bg-muted shadow-lg">
                    <AvatarFallback className="bg-primary text-white text-xl font-bold">SG</AvatarFallback>
                </Avatar>
                <div className="h-16 w-16 rounded-full border-4 border-background bg-white flex items-center justify-center shadow-lg">
                    <svg viewBox="0 0 24 24" className="h-8 w-8">
                        <path d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z" fill="#4285F4"/>
                        <path d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z" fill="#34A853"/>
                        <path d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l3.66-2.84z" fill="#FBBC05"/>
                        <path d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z" fill="#EA4335"/>
                    </svg>
                </div>
              </div>
              
              <div className="space-y-3">
                <Button onClick={() => handleConnect('popup')} className="w-full h-12 text-base font-semibold bg-white text-black border shadow-sm hover:bg-gray-50 flex items-center justify-center gap-3 transition-all active:scale-95">
                    {isElectronDesktopRuntime() ? 'Continue in browser' : 'Sign in with Google'}
                </Button>
                {!isElectronDesktopRuntime() && <Button variant="secondary" onClick={() => handleConnect('redirect')} className="w-full h-10 flex items-center justify-center gap-2">
                    <ExternalLink className="h-4 w-4" />
                    Use Redirect Mode (Popup Fix)
                </Button>}
                {currentUserProfile?.gmailAuthorized && (
                  <Button
                    variant="outline"
                    onClick={async () => {
                      await disconnectGmail();
                      toast({ title: 'Gmail Disconnected', description: 'Google OAuth token revoked and disconnected.' });
                      onOpenChange(false);
                    }}
                    className="w-full h-10 border-red-200 text-red-600 hover:bg-red-50 font-bold text-xs"
                  >
                    Disconnect &amp; Revoke Token Access
                  </Button>
                )}
              </div>

              <div className="flex items-center gap-2 justify-center text-[10px] text-muted-foreground pt-4 border-t">
                <ShieldCheck className="h-3 w-3" />
                <span>Secure Google OAuth 2.0 Flow • Granular Scope Revocation</span>
              </div>
            </div>
          )}

          {step === 'connecting' && (
            <div className="space-y-4 py-8">
              <div className="relative h-16 w-16 mx-auto">
                <Loader2 className="h-16 w-16 text-primary animate-spin" />
                <Globe className="h-6 w-6 text-primary/40 absolute top-5 left-5" />
              </div>
              <p className="font-semibold text-lg animate-pulse">Waiting for Google...</p>
              <p className="text-sm text-muted-foreground px-8">{isElectronDesktopRuntime() ? 'Finish authorization in your default browser, then return here. The desktop app will detect the connection automatically.' : 'Please check the address bar or the popup window to complete authorization.'}</p>
              {isElectronDesktopRuntime() && (
                <Button variant="outline" onClick={() => { setWaitingForDesktopOAuth(false); setStep('intro'); }}>Cancel</Button>
              )}
            </div>
          )}

          {step === 'success' && (
            <div className="space-y-4 py-8 text-green-600">
              <div className="h-20 w-20 rounded-full bg-green-50 flex items-center justify-center mx-auto mb-4">
                <CheckCircle2 className="h-12 w-12 animate-bounce" />
              </div>
              <p className="text-2xl font-bold">Access Granted!</p>
              <p className="text-sm text-muted-foreground">Your Gmail inbox is now securely connected.</p>
            </div>
          )}
        </div>
      </DialogContent>
    </Dialog>
  );
}
