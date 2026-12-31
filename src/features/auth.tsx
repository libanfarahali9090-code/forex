import type { Session } from '@supabase/supabase-js';
import { createContext, useCallback, useContext, useEffect, useState, type FormEvent, type ReactNode } from 'react';
import { Link, Navigate } from 'react-router-dom';
import { Eye, EyeOff } from 'lucide-react';
import AuthShell from '../components/AuthShell';
import { Button, ErrorNote, Input, Spinner } from '../components/ui';
import { supabase, type Profile } from '../lib/supabase';

type Auth = {
  session: Session | null;
  profile: Profile | null;
  loading: boolean;
  error: string;
  refresh: () => Promise<void>;
  signOut: () => Promise<void>;
};

export { AuthShell };

const AuthContext = createContext<Auth | null>(null);

export function useAuth() {
  const value = useContext(AuthContext);
  if (!value) throw new Error('AuthProvider missing');
  return value;
}

export function AuthProvider({ children }: { children: ReactNode }) {
  const [session, setSession] = useState<Session | null | undefined>(undefined);
  const [profile, setProfile] = useState<Profile | null>(null);
  const [loadedFor, setLoadedFor] = useState<string>();
  const [error, setError] = useState('');
  const userId = session?.user.id;

  useEffect(() => {
    const { data } = supabase.auth.onAuthStateChange((_event, next) => setSession(next));
    return () => data.subscription.unsubscribe();
  }, []);

  const refresh = useCallback(async () => {
    if (!userId) {
      setProfile(null);
      return;
    }
    const { data, error } = await supabase.from('profiles').select('*').eq('id', userId).single();
    setError(error ? 'Could not load your account. Check your connection and reload.' : '');
    setProfile(data as Profile | null);
    setLoadedFor(userId);
  }, [userId]);

  useEffect(() => { void refresh(); }, [refresh]);

  useEffect(() => {
    if (!profile) return;
    document.documentElement.dataset.theme = profile.theme;
    try { localStorage.setItem('theme', profile.theme); } catch { /* preference only */ }
  }, [profile]);

  const value: Auth = {
    session: session ?? null,
    profile: session && profile?.id === userId ? profile : null,
    loading: session === undefined || (!!userId && loadedFor !== userId),
    error,
    refresh,
    signOut: async () => { await supabase.auth.signOut({ scope: 'local' }); },
  };
  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function LoginPage() {
  const { session } = useAuth();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [visible, setVisible] = useState(false);

  if (session) return <Navigate to="/" replace />;

  async function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const form = new FormData(e.currentTarget);
    setBusy(true);
    setError('');
    const { error } = await supabase.auth.signInWithPassword({
      email: String(form.get('email')).trim(),
      password: String(form.get('password')),
    });
    setBusy(false);
    if (error) setError(error.message);
  }

  return (
    <AuthShell title="Welcome back" subtitle="Sign in to your account.">
      <form onSubmit={submit} className="grid gap-4">
        <Input label="Email" name="email" type="email" autoComplete="email" required />
        <div className="relative">
          <Input label="Password" name="password" type={visible ? 'text' : 'password'} autoComplete="current-password" required />
          <button type="button" onClick={() => setVisible(!visible)} aria-label={visible ? 'Hide password' : 'Show password'} aria-pressed={visible}
            className="absolute right-0 bottom-0 flex size-11 items-center justify-center text-muted hover:text-text md:size-9">
            {visible ? <EyeOff className="size-4.5" aria-hidden /> : <Eye className="size-4.5" aria-hidden />}
          </button>
        </div>
        <ErrorNote>{error}</ErrorNote>
        <Button type="submit" busy={busy}>Sign in</Button>
        <Link to="/forgot-password" className="py-1 text-center text-sm text-accent tap">Forgot password?</Link>
        <p className="text-center text-xs text-muted">Accounts are created by your administrator.</p>
      </form>
    </AuthShell>
  );
}

export function ForgotPasswordPage() {
  const [busy, setBusy] = useState(false);
  const [sent, setSent] = useState(false);
  const [error, setError] = useState('');

  async function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const email = String(new FormData(e.currentTarget).get('email')).trim();
    setBusy(true);
    setError('');
    const { error } = await supabase.auth.resetPasswordForEmail(email, {
      redirectTo: `${window.location.origin}/reset-password`,
    });
    setBusy(false);
    if (error) setError(error.message);
    else setSent(true);
  }

  return (
    <AuthShell title="Reset password">
      {sent ? (
        <p className="text-sm text-muted">If that email has an account, a reset link is on its way.</p>
      ) : (
        <form onSubmit={submit} className="grid gap-4">
          <Input label="Email" name="email" type="email" autoComplete="email" required />
          <ErrorNote>{error}</ErrorNote>
          <Button type="submit" busy={busy}>Send reset link</Button>
        </form>
      )}
      <Link to="/login" className="mt-4 block py-1 text-center text-sm text-accent tap">Back to sign in</Link>
    </AuthShell>
  );
}

export function PasswordForm({ onDone }: { onDone: () => void }) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  async function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const element = e.currentTarget;
    const form = new FormData(element);
    const password = String(form.get('password'));
    if (password !== form.get('confirm')) return setError('Passwords do not match.');
    setBusy(true);
    setError('');
    const { error } = await supabase.auth.updateUser({ password });
    setBusy(false);
    if (error) return setError(error.message);
    element.reset();
    onDone();
  }

  return (
    <form onSubmit={submit} className="grid gap-4">
      <Input label="New password" name="password" type="password" autoComplete="new-password" minLength={10} required hint="At least 10 characters." />
      <Input label="Confirm new password" name="confirm" type="password" autoComplete="new-password" minLength={10} required />
      <ErrorNote>{error}</ErrorNote>
      <Button type="submit" busy={busy}>Update password</Button>
    </form>
  );
}

export function ResetPasswordPage() {
  const { session, loading } = useAuth();
  const [done, setDone] = useState(false);

  if (loading) return <Spinner />;
  return (
    <AuthShell title="Choose a new password">
      {done ? (
        <>
          <p className="text-sm text-muted">Your password has been updated.</p>
          <Link to="/" className="mt-4 block py-1 text-center text-sm text-accent tap">Continue</Link>
        </>
      ) : session ? (
        <PasswordForm onDone={() => setDone(true)} />
      ) : (
        <>
          <p className="text-sm text-muted">This reset link is invalid or has expired.</p>
          <Link to="/forgot-password" className="mt-4 block py-1 text-center text-sm text-accent tap">Request a new link</Link>
        </>
      )}
    </AuthShell>
  );
}
