'use client';

import { useEffect, useState, type FormEvent } from 'react';
import { useRouter } from 'next/navigation';

type PortalRole = 'executive' | 'assistant_director' | 'head_office';

const PORTAL_LABELS: Record<PortalRole, string> = {
  executive: 'Secretary Education',
  assistant_director: 'Assistant Director',
  head_office: 'Head Office',
};

export function OneTimePortalSignup({ role }: { role: PortalRole }) {
  const [available, setAvailable] = useState<boolean | null>(null);
  const [open, setOpen] = useState(false);
  const [displayName, setDisplayName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');
  const [isError, setIsError] = useState(false);
  const router = useRouter();
  const portalLabel = PORTAL_LABELS[role];

  useEffect(() => {
    let active = true;
    fetch(`/api/auth/portal-signup?role=${encodeURIComponent(role)}`, { cache: 'no-store' })
      .then(async response => ({ ok: response.ok, data: await response.json() }))
      .then(({ ok, data }) => {
        if (active) setAvailable(ok && data.available === true);
      })
      .catch(() => { if (active) setAvailable(false); });
    return () => { active = false; };
  }, [role]);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setMessage('');
    setIsError(false);
    if (password !== confirmPassword) {
      setMessage('Passwords do not match.');
      setIsError(true);
      return;
    }
    setBusy(true);
    try {
      const response = await fetch('/api/auth/portal-signup', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ role, displayName, email, password }),
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || 'Signup failed.');
      setAvailable(false);
      setMessage('Account created successfully. You can now sign in. This portal will not accept another signup.');
      setDisplayName('');
      setEmail('');
      setPassword('');
      setConfirmPassword('');
      setOpen(false);
      router.refresh();
    } catch (error) {
      setMessage(error instanceof Error ? error.message : 'Signup failed. Please try again.');
      setIsError(true);
      if (error instanceof Error && error.message.includes('already been used')) setAvailable(false);
    } finally {
      setBusy(false);
    }
  }

  if (available === false) {
    return (
      <div className="mt-5 rounded-xl border border-white/10 bg-white/[0.03] p-3 text-center text-xs text-white/45">
        Signup closed · This portal allows only one account.
        {message && <p className="mt-2 text-emerald-300">{message}</p>}
      </div>
    );
  }

  return (
    <div className="mt-5">
      {available === null ? (
        <p className="text-center text-xs text-white/40">Checking one-time signup availability…</p>
      ) : (
        <button
          type="button"
          onClick={() => { setOpen(value => !value); setMessage(''); }}
          className="w-full rounded-xl border border-emerald-400/30 bg-emerald-400/10 px-4 py-3 text-sm font-bold text-emerald-200 transition hover:bg-emerald-400/15"
        >
          {open ? 'Cancel Signup' : `Create the First ${portalLabel} Account`}
        </button>
      )}

      {open && available && (
        <form onSubmit={submit} className="mt-4 space-y-3 rounded-xl border border-white/10 bg-black/20 p-4">
          <p className="text-xs leading-relaxed text-white/55">
            One-time registration: after the first account is created, signup closes permanently for this portal.
          </p>
          <input
            aria-label="Full name"
            autoComplete="name"
            required
            minLength={2}
            maxLength={100}
            value={displayName}
            onChange={event => setDisplayName(event.target.value)}
            placeholder="Full name"
            className="h-11 w-full rounded-lg border border-white/15 bg-white/5 px-3 text-sm text-white placeholder:text-white/35 outline-none focus:border-emerald-400"
          />
          <input
            aria-label="Email"
            type="email"
            autoComplete="email"
            required
            value={email}
            onChange={event => setEmail(event.target.value)}
            placeholder="Official email address"
            className="h-11 w-full rounded-lg border border-white/15 bg-white/5 px-3 text-sm text-white placeholder:text-white/35 outline-none focus:border-emerald-400"
          />
          <input
            aria-label="Password"
            type="password"
            autoComplete="new-password"
            required
            minLength={10}
            value={password}
            onChange={event => setPassword(event.target.value)}
            placeholder="Password (minimum 10 characters)"
            className="h-11 w-full rounded-lg border border-white/15 bg-white/5 px-3 text-sm text-white placeholder:text-white/35 outline-none focus:border-emerald-400"
          />
          <input
            aria-label="Confirm password"
            type="password"
            autoComplete="new-password"
            required
            minLength={10}
            value={confirmPassword}
            onChange={event => setConfirmPassword(event.target.value)}
            placeholder="Confirm password"
            className="h-11 w-full rounded-lg border border-white/15 bg-white/5 px-3 text-sm text-white placeholder:text-white/35 outline-none focus:border-emerald-400"
          />
          {message && <p role="status" className={`text-xs ${isError ? 'text-red-300' : 'text-emerald-300'}`}>{message}</p>}
          <button
            type="submit"
            disabled={busy}
            className="w-full rounded-lg bg-emerald-400 px-4 py-3 text-sm font-extrabold text-slate-950 disabled:cursor-not-allowed disabled:opacity-50"
          >
            {busy ? 'Creating account…' : 'Create One-Time Account'}
          </button>
        </form>
      )}
      {!open && message && <p role="status" className={`mt-2 text-center text-xs ${isError ? 'text-red-300' : 'text-emerald-300'}`}>{message}</p>}
    </div>
  );
}
