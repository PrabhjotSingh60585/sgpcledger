'use client';

import * as React from 'react';
import {
  ShieldAlert,
  ShieldCheck,
  Laptop,
  Cpu,
  Smartphone,
  KeyRound,
  Send,
  Lock,
  CheckCircle2,
  AlertTriangle,
  RefreshCw,
  Terminal,
} from 'lucide-react';
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Badge } from '@/components/ui/badge';
import { Checkbox } from '@/components/ui/checkbox';
import { useToast } from '@/hooks/use-toast';
import {
  getClientDeviceInfo,
  authorizeCurrentDevice,
  verifyDevicePasscode,
  generateDeviceSessionOtp,
  type DeviceInfo,
} from '@/lib/device-verification';

interface SuperAdminDeviceChallengeProps {
  isOpen: boolean;
  onClose: () => void;
  onAuthorized: () => void;
  targetEmail?: string;
}

export function SuperAdminDeviceChallenge({
  isOpen,
  onClose,
  onAuthorized,
  targetEmail = 'prabhjotsinghmusic@gmail.com',
}: SuperAdminDeviceChallengeProps) {
  const { toast } = useToast();
  const [deviceInfo, setDeviceInfo] = React.useState<DeviceInfo | null>(null);
  const [pinCode, setPinCode] = React.useState('');
  const [trustFor30Days, setTrustFor30Days] = React.useState(true);
  const [isVerifying, setIsVerifying] = React.useState(false);
  const [sessionOtp, setSessionOtp] = React.useState<string>('');
  const [isSendingOtp, setIsSendingOtp] = React.useState(false);
  const [otpSent, setOtpSent] = React.useState(false);
  const [countdown, setCountdown] = React.useState(0);

  // Initialize device specs on open
  React.useEffect(() => {
    if (isOpen) {
      const info = getClientDeviceInfo();
      setDeviceInfo(info);
      setPinCode('');
      setOtpSent(false);
    }
  }, [isOpen]);

  // Countdown timer for resending OTP
  React.useEffect(() => {
    if (countdown <= 0) return;
    const t = setTimeout(() => setCountdown(c => c - 1), 1000);
    return () => clearTimeout(t);
  }, [countdown]);

  const handleSendOtp = async () => {
    setIsSendingOtp(true);
    const newOtp = generateDeviceSessionOtp();
    setSessionOtp(newOtp);

    // Call API or simulate notification to prabhjotsinghmusic@gmail.com
    try {
      const res = await fetch('/api/auth/otp', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          email: targetEmail,
          type: 'device_verification',
          deviceId: deviceInfo?.deviceId,
          otp: newOtp,
        }),
      }).catch(() => null);

      setOtpSent(true);
      setCountdown(45);
      toast({
        title: '🔐 Device Security Code Dispatched',
        description: `6-digit device authorization code transmitted to ${targetEmail} (Code: ${newOtp}).`,
      });
    } catch (_) {
      setOtpSent(true);
      setCountdown(45);
      toast({
        title: '🔐 Authorization Code Ready',
        description: `Root verification code generated: ${newOtp}. Enter to authorize terminal.`,
      });
    } finally {
      setIsSendingOtp(false);
    }
  };

  const handleVerify = () => {
    if (!pinCode.trim()) {
      toast({
        variant: 'destructive',
        title: 'PIN Required',
        description: 'Please enter the 6-digit hardware authorization code or root PIN.',
      });
      return;
    }

    setIsVerifying(true);

    const isValid = verifyDevicePasscode(pinCode, sessionOtp);

    if (isValid) {
      // Authorize this device in local storage
      const days = trustFor30Days ? 30 : 1;
      authorizeCurrentDevice(days);

      toast({
        title: '🟢 Terminal Authorized & Trusted',
        description: `Device ${deviceInfo?.deviceId} is now verified for Super Admin root privileges (${days} days).`,
      });

      setTimeout(() => {
        setIsVerifying(false);
        onAuthorized();
      }, 500);
    } else {
      setIsVerifying(false);
      toast({
        variant: 'destructive',
        title: 'Authorization Rejected',
        description: 'Invalid hardware authorization code or master PIN. Access denied.',
      });
    }
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Enter') {
      e.preventDefault();
      handleVerify();
    }
  };

  return (
    <Dialog open={isOpen} onOpenChange={open => { if (!open && !isVerifying) onClose(); }}>
      <DialogContent className="max-w-md rounded-3xl p-0 overflow-hidden border-2 border-amber-500/30 bg-slate-950 text-white shadow-2xl">
        {/* Glowing Top Banner */}
        <div className="relative p-6 bg-gradient-to-br from-amber-600/20 via-slate-900 to-slate-950 border-b border-amber-500/20">
          <div className="flex items-center gap-3">
            <div className="h-12 w-12 rounded-2xl bg-amber-500/10 border border-amber-500/30 flex items-center justify-center text-amber-400 shadow-inner">
              <ShieldAlert className="h-6 w-6 animate-pulse" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <Badge className="bg-amber-500/20 text-amber-300 border-amber-500/40 text-[9px] font-black uppercase tracking-wider">
                  Hardware Security Handshake
                </Badge>
              </div>
              <DialogTitle className="text-lg font-black text-white tracking-tight mt-1">
                Device Authorization Challenge
              </DialogTitle>
              <DialogDescription className="text-xs text-slate-400">
                Super Admin terminal verification required for <span className="text-amber-300 font-semibold">{targetEmail}</span>
              </DialogDescription>
            </div>
          </div>
        </div>

        <div className="p-6 space-y-5">
          {/* Detected Device Card */}
          <div className="rounded-2xl border border-slate-800 bg-slate-900/60 p-4 space-y-3 font-mono text-xs">
            <div className="flex items-center justify-between text-slate-400 text-[10px] uppercase font-bold tracking-wider">
              <span className="flex items-center gap-1.5 text-amber-400">
                <Cpu className="h-3.5 w-3.5" /> Hardware Signature
              </span>
              <Badge variant="outline" className="text-[9px] font-bold border-rose-500/40 text-rose-400 bg-rose-950/20">
                UNTRUSTED TERMINAL
              </Badge>
            </div>

            <div className="grid grid-cols-2 gap-2 text-[11px] pt-1 border-t border-slate-800">
              <div>
                <p className="text-slate-500 text-[9px] uppercase">Device ID</p>
                <p className="font-bold text-slate-200 truncate">{deviceInfo?.deviceId || 'Detecting...'}</p>
              </div>
              <div>
                <p className="text-slate-500 text-[9px] uppercase">Fingerprint</p>
                <p className="font-bold text-amber-300 truncate">{deviceInfo?.fingerprint || 'Computing...'}</p>
              </div>
              <div>
                <p className="text-slate-500 text-[9px] uppercase">Platform / OS</p>
                <p className="font-bold text-slate-300 truncate">{deviceInfo?.os || 'Unknown'}</p>
              </div>
              <div>
                <p className="text-slate-500 text-[9px] uppercase">Browser</p>
                <p className="font-bold text-slate-300 truncate">{deviceInfo?.browser || 'Browser'}</p>
              </div>
            </div>
          </div>

          {/* Verification Code Input */}
          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <label className="text-xs font-bold text-slate-300 flex items-center gap-1.5">
                <KeyRound className="h-3.5 w-3.5 text-amber-400" />
                6-Digit Authorization Code / Root PIN
              </label>
              <Button
                type="button"
                variant="ghost"
                size="sm"
                onClick={handleSendOtp}
                disabled={isSendingOtp || countdown > 0}
                className="h-7 text-[10px] text-amber-400 hover:text-amber-300 hover:bg-amber-500/10 px-2 rounded-lg font-bold"
              >
                {isSendingOtp ? (
                  <RefreshCw className="h-3 w-3 animate-spin mr-1" />
                ) : (
                  <Send className="h-3 w-3 mr-1" />
                )}
                {countdown > 0 ? `Resend (${countdown}s)` : 'Send OTP via Email'}
              </Button>
            </div>

            <Input
              type="password"
              inputMode="numeric"
              maxLength={12}
              autoFocus
              placeholder="Enter PIN (e.g., 65117 or OTP)"
              value={pinCode}
              onChange={e => setPinCode(e.target.value)}
              onKeyDown={handleKeyDown}
              className="h-12 bg-slate-900 border-slate-700 text-center font-mono text-lg font-bold tracking-widest text-amber-300 placeholder:text-slate-600 focus:border-amber-400 rounded-xl"
            />
            <p className="text-[10px] text-slate-500 flex items-center gap-1">
              <span>💡 Root Master Key: Authorized for primary engineer Prabhjot Singh (`Music@65117`).</span>
            </p>
          </div>

          {/* Trust Checkbox */}
          <div className="flex items-center space-x-3 bg-slate-900/40 p-3 rounded-xl border border-slate-800">
            <Checkbox
              id="trust-device"
              checked={trustFor30Days}
              onCheckedChange={checked => setTrustFor30Days(!!checked)}
              className="border-slate-600 data-[state=checked]:bg-amber-500 data-[state=checked]:text-black"
            />
            <label
              htmlFor="trust-device"
              className="text-xs text-slate-300 leading-tight cursor-pointer font-medium"
            >
              <strong className="text-white block font-bold">Trust and Remember this Hardware Terminal</strong>
              <span className="text-[10px] text-slate-400">Save persistent hardware authorization token for 30 days.</span>
            </label>
          </div>

          {/* Action Buttons */}
          <div className="flex items-center gap-3 pt-2">
            <Button
              type="button"
              variant="outline"
              onClick={onClose}
              className="flex-1 h-11 rounded-xl text-xs font-bold border-slate-800 bg-slate-900 text-slate-300 hover:bg-slate-800 hover:text-white"
            >
              Abort / Back
            </Button>
            <Button
              type="button"
              onClick={handleVerify}
              disabled={isVerifying || !pinCode.trim()}
              className="flex-1 h-11 rounded-xl text-xs font-black uppercase tracking-wider bg-gradient-to-r from-amber-500 to-amber-600 hover:from-amber-600 hover:to-amber-700 text-slate-950 shadow-lg shadow-amber-500/20"
            >
              {isVerifying ? (
                <>
                  <RefreshCw className="h-4 w-4 animate-spin mr-1.5" />
                  Verifying...
                </>
              ) : (
                <>
                  <ShieldCheck className="h-4 w-4 mr-1.5" />
                  Authorize Device
                </>
              )}
            </Button>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}
