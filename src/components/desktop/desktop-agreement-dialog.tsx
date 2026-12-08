'use client';

import * as React from 'react';
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
  DialogFooter,
} from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { FileCheck2, ShieldCheck, CheckCircle2 } from 'lucide-react';
import {
  CURRENT_APP_VERSION,
  CURRENT_BUILD_NUMBER,
  DEVELOPER_CREDIT,
  PRODUCT_TITLE,
  VERIFIED_COPYRIGHT,
} from '@/lib/desktop-release-manifest';
import { useLanguage } from '@/context/language-context';

interface DesktopAgreementDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
}

const AGREEMENT_ACCEPTED_KEY = 'sgpc_desktop_agreement_accepted_v6';

export function DesktopAgreementDialog({ open, onOpenChange }: DesktopAgreementDialogProps) {
  const { language } = useLanguage();
  const isPa = language === 'pa';
  const [acceptedAt, setAcceptedAt] = React.useState<string | null>(null);

  React.useEffect(() => {
    if (!open) return;
    try {
      setAcceptedAt(localStorage.getItem(AGREEMENT_ACCEPTED_KEY));
    } catch { }
  }, [open]);

  const handleAcknowledge = () => {
    const stamp = new Date().toISOString().slice(0, 10);
    try {
      localStorage.setItem(AGREEMENT_ACCEPTED_KEY, stamp);
      setAcceptedAt(stamp);
    } catch { }
    onOpenChange(false);
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-2xl p-0 overflow-hidden border-[#D4A843]/40 bg-[#0A1D37] text-slate-100 rounded-2xl shadow-2xl">
        <DialogHeader className="px-6 py-5 bg-gradient-to-r from-[#071426] via-[#102D50] to-[#0A1D37] border-b border-[#D4A843]/30 text-left">
          <div className="flex items-center justify-between gap-3 flex-wrap">
            <div className="flex items-center gap-3">
              <div className="h-11 w-11 rounded-xl bg-[#D4A843]/15 border border-[#D4A843]/45 flex items-center justify-center text-[#F8D26A] shrink-0">
                <FileCheck2 className="h-5 w-5" />
              </div>
              <div>
                <DialogTitle className="text-lg font-black text-white">
                  {isPa
                    ? 'ਸੰਸਥਾਗਤ ਸਾਫਟਵੇਅਰ ਲਾਇਸੈਂਸ ਅਤੇ ਵਰਤੋਂ ਸਮਝੌਤਾ'
                    : 'Institutional Software License & Governance Agreement'}
                </DialogTitle>
                <DialogDescription className="text-xs font-semibold text-[#F8D26A] mt-0.5">
                  {PRODUCT_TITLE} v{CURRENT_APP_VERSION} · Build {CURRENT_BUILD_NUMBER} · {DEVELOPER_CREDIT}
                </DialogDescription>
              </div>
            </div>
            {acceptedAt && (
              <Badge className="bg-emerald-500/20 text-emerald-300 border border-emerald-400/40 text-[10px] font-bold gap-1">
                <CheckCircle2 className="h-3 w-3" />
                {isPa ? `ਪ੍ਰਵਾਨਿਤ (${acceptedAt})` : `Acknowledged (${acceptedAt})`}
              </Badge>
            )}
          </div>
        </DialogHeader>

        <div className="px-6 py-5 max-h-[58vh] overflow-y-auto space-y-4 text-xs leading-relaxed text-slate-200">
          <section className="rounded-xl border border-white/10 bg-[#071426]/70 p-4 space-y-1.5">
            <h3 className="text-xs font-black uppercase tracking-wider text-[#F8D26A]">
              {isPa ? '1. ਅਧਿਕਾਰਤ ਸੰਸਥਾਗਤ ਵਰਤੋਂ' : '1. Authorized Institutional Scope'}
            </h3>
            <p>
              {isPa
                ? 'SGPC ਲੈਜਰ ਡੈਸਕਟਾਪ ਐਪਲੀਕੇਸ਼ਨ ਸ਼੍ਰੋਮਣੀ ਗੁਰਦੁਆਰਾ ਪ੍ਰਬੰਧਕ ਕਮੇਟੀ (SGPC) ਦੀਆਂ ਸੰਸਥਾਵਾਂ, ਸਕੂਲਾਂ, ਕਾਲਜਾਂ, ਪ੍ਰਬੰਧਕੀ ਦਫ਼ਤਰਾਂ ਅਤੇ ਆਡਿਟ ਸਮੀਖਿਆ ਲਈ ਤਿਆਰ ਕੀਤੀ ਗਈ ਹੈ। ਅਣਅਧਿਕਾਰਤ ਵੰਡ ਜਾਂ ਬਾਹਰੀ ਵਪਾਰਕ ਵਰਤੋਂ ਵਰਜਿਤ ਹੈ।'
                : 'SGPC Ledger Desktop is licensed exclusively for authorized Shiromani Gurdwara Parbandhak Committee (SGPC) institutions, schools, colleges, directorates, and official audit workflows. Unauthorized redistribution or reverse engineering is prohibited.'}
            </p>
          </section>

          <section className="rounded-xl border border-white/10 bg-[#071426]/70 p-4 space-y-1.5">
            <h3 className="text-xs font-black uppercase tracking-wider text-[#F8D26A]">
              {isPa ? '2. ਭੂਮਿਕਾ-ਆਧਾਰਿਤ ਸੁਰੱਖਿਆ ਅਤੇ 2FA ਪਾਲਣਾ' : '2. Role-Based Access, 2FA & Audit Integrity'}
            </h3>
            <p>
              {isPa
                ? 'ਹਰੇਕ ਪੋਰਟਲ (ਸੰਸਥਾ, ਆਡਿਟ, ਪ੍ਰਿੰਸੀਪਲ, ਸਟਾਫ਼, ਸਕੱਤਰ ਸਿੱਖਿਆ, ਸਹਾਇਕ ਡਾਇਰੈਕਟਰ) ਕੇਵਲ ਪ੍ਰਮਾਣਿਤ ਉਪਭੋਗਤਾਵਾਂ ਅਤੇ ਦੋ-ਪੜਾਵੀ ਤਸਦੀਕ (2FA) ਨਾਲ ਹੀ ਖੁੱਲ੍ਹਦਾ ਹੈ। ਸਾਰੀਆਂ ਵਿੱਤੀ ਐਂਟਰੀਆਂ, ਪ੍ਰਵਾਨਗੀਆਂ ਅਤੇ ਰਿਪੋਰਟ ਐਕਸਪੋਰਟ ਆਡਿਟ ਟ੍ਰੇਲ ਵਿੱਚ ਦਰਜ ਰਹਿੰਦੇ ਹਨ।'
                : 'Each portal enforces strict role segregation and Two-Factor Authentication (2FA). All vouchers, salary runs, fee collections, procurement approvals, and report exports remain traceable in the institutional audit trail.'}
            </p>
          </section>

          <section className="rounded-xl border border-white/10 bg-[#071426]/70 p-4 space-y-1.5">
            <h3 className="text-xs font-black uppercase tracking-wider text-[#F8D26A]">
              {isPa ? '3. ਸਥਾਨਕ ਵਾਲਟ, ਬੈਕਅੱਪ ਅਤੇ ਡਿਵਾਈਸ ਅਧਿਕਾਰ' : '3. Local Vault, Backups & Hardware Permissions'}
            </h3>
            <p>
              {isPa
                ? 'ਆਫਲਾਈਨ ਡਰਾਫਟ, ਬਾਇਓਮੈਟ੍ਰਿਕ ਡਿਵਾਈਸ ਸਿੰਕ, ਟੈਲੀ (127.0.0.1:9000) ਅਤੇ ਸਥਾਨਕ ਪ੍ਰਿੰਟਿੰਗ ਸੰਸਥਾ ਦੇ ਨਿਯੰਤਰਣ ਹੇਠ ਚੱਲਦੇ ਹਨ। ਕਲਾਊਡ ਸਿੰਕ ਅਤੇ ਆਟੋਮੈਟਿਕ ਅੱਪਡੇਟ ਕੇਵਲ ਅਧਿਕਾਰਤ SGPC ਸਰਵਰਾਂ ਨਾਲ ਹੀ ਜੁੜਦੇ ਹਨ।'
                : 'Offline encrypted vaults, biometric ADMS/SQL bridges, Tally Live Sync (127.0.0.1:9000), and local WIA/printer access operate strictly within institutional device permissions and approved SGPC endpoints.'}
            </p>
          </section>

          <section className="rounded-xl border border-white/10 bg-[#071426]/70 p-4 space-y-1.5">
            <h3 className="text-xs font-black uppercase tracking-wider text-[#F8D26A]">
              {isPa ? '4. ਬੌਧਿਕ ਸੰਪਤੀ ਅਤੇ ਪ੍ਰਕਾਸ਼ਕ' : '4. Intellectual Property & Verified Publisher'}
            </h3>
            <p>{VERIFIED_COPYRIGHT}</p>
          </section>
        </div>

        <DialogFooter className="px-6 py-4 bg-[#071426] border-t border-white/10 flex flex-col sm:flex-row items-center justify-between gap-3">
          <div className="flex items-center gap-2 text-[11px] text-slate-400">
            <ShieldCheck className="h-4 w-4 text-emerald-400 shrink-0" />
            <span>{isPa ? 'ਡਿਜੀਟਲ ਤੌਰ ਤੇ ਦਸਤਖਤਸ਼ੁਦਾ · Prabhjot Singh' : 'Digitally Signed Release · Prabhjot Singh'}</span>
          </div>
          <div className="flex items-center gap-2">
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => onOpenChange(false)}
              className="border-white/20 bg-white/5 text-white hover:bg-white/10 text-xs"
            >
              {isPa ? 'ਬੰਦ ਕਰੋ' : 'Close'}
            </Button>
            <Button
              type="button"
              size="sm"
              onClick={handleAcknowledge}
              className="bg-[#D4A843] hover:bg-[#e5b952] text-[#0A1D37] font-black text-xs"
            >
              {isPa ? 'ਸਮਝੌਤਾ ਪ੍ਰਵਾਨ ਕਰੋ' : 'Acknowledge Agreement'}
            </Button>
          </div>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
