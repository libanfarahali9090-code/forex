import { Camera, LogOut, Mail, Settings } from 'lucide-react';
import { useState, type ChangeEvent, type FormEvent } from 'react';
import { Link } from 'react-router-dom';
import Avatar from '../components/Avatar';
import { Button, Card, ErrorNote, Input, PageHeader, Select, useToast } from '../components/ui';
import { smallPhoto } from '../lib/photo';
import { formatDate, supabase } from '../lib/supabase';
import { PasswordForm, useAuth } from './auth';

const tile = 'flex h-12 items-center justify-center gap-2 rounded-xl border border-line bg-card text-sm font-medium shadow-card';

function useProfileSave(message: string) {
  const { profile, refresh } = useAuth();
  const toast = useToast();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  async function save(values: Record<string, string | null>) {
    setBusy(true);
    setError('');
    const { error } = await supabase.from('profiles').update(values).eq('id', profile!.id);
    if (error) setError(error.message);
    else {
      await refresh();
      toast(message);
    }
    setBusy(false);
  }
  return { save, busy, error };
}

export function ProfilePage() {
  const { profile: current, signOut } = useAuth();
  const profile = current!;
  const { save, busy, error } = useProfileSave('Profile saved');
  const [photoError, setPhotoError] = useState('');

  async function pick(e: ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setPhotoError('');
    try {
      await save({ avatar_path: await smallPhoto(file) });
    } catch {
      setPhotoError(/hei[cf]/i.test(`${file.type} ${file.name}`)
        ? 'This photo is in HEIC format. Take a screenshot of it and choose the screenshot.'
        : `Could not open that picture (${file.type || file.name}). Try a screenshot of it.`);
    }
  }

  function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const form = new FormData(e.currentTarget);
    void save({
      full_name: String(form.get('full_name')).trim(),
      phone: String(form.get('phone')).trim() || null,
    });
  }

  return (
    <div className="grid max-w-xl grid-cols-[minmax(0,1fr)] gap-4">
      <PageHeader title="Profile" />
      <section className="overflow-hidden rounded-2xl border border-line bg-card text-center shadow-card">
        <div aria-hidden className="h-24 bg-linear-to-br from-accent-btn to-accent/40" />
        <div className="px-4 pb-5">
          <div className="relative mx-auto -mt-14 w-28">
            <Avatar profile={profile} className="size-28 rounded-full border-4 border-card bg-bg text-4xl" />
            <label className="absolute right-0 bottom-0 flex size-11 cursor-pointer items-center justify-center rounded-full border-2 border-card bg-accent-btn text-on-accent shadow-md has-focus-visible:outline-2">
              <Camera className="size-5" aria-hidden />
              <input type="file" accept="image/*" className="sr-only" aria-label="Change profile picture" disabled={busy} onChange={pick} />
            </label>
          </div>
          <h2 className="mt-3 truncate text-xl font-semibold">{profile.full_name || 'Your name'}</h2>
          <p className="mt-0.5 flex items-center justify-center gap-1.5 text-sm text-muted">
            <Mail className="size-4 shrink-0" aria-hidden /><span className="truncate">{profile.email}</span>
          </p>
          <div className="mt-3 flex flex-wrap justify-center gap-2 text-xs">
            <span className="rounded-full bg-accent/12 px-3 py-1 font-semibold text-accent capitalize">{profile.role}</span>
            <span className="rounded-full border border-line px-3 py-1 text-muted">Since {formatDate(profile.created_at)}</span>
          </div>
          {profile.avatar_path && (
            <button type="button" disabled={busy} onClick={() => save({ avatar_path: null })} className="mt-2 min-h-11 text-sm font-medium text-danger">Remove picture</button>
          )}
          <ErrorNote>{photoError}</ErrorNote>
        </div>
      </section>

      <Card title="Your details">
        <form onSubmit={submit} className="grid gap-4">
          <Input label="Full name" name="full_name" defaultValue={profile.full_name} maxLength={120} required />
          <Input label="Phone (optional)" name="phone" type="tel" defaultValue={profile.phone ?? ''} maxLength={40} />
          <ErrorNote>{error}</ErrorNote>
          <Button type="submit" busy={busy} className="md:justify-self-start">Save changes</Button>
        </form>
      </Card>

      <div className="grid grid-cols-2 gap-3">
        <Link to="/settings" className={`${tile} text-text`}><Settings className="size-4.5" aria-hidden />Settings</Link>
        <button type="button" onClick={signOut} className={`${tile} text-danger`}><LogOut className="size-4.5" aria-hidden />Sign out</button>
      </div>
    </div>
  );
}

export function SettingsPage() {
  const profile = useAuth().profile!;
  const toast = useToast();
  const { save, busy, error } = useProfileSave('Settings saved');
  const zones = Intl.supportedValuesOf('timeZone');

  function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const form = new FormData(e.currentTarget);
    void save({ theme: String(form.get('theme')), timezone: String(form.get('timezone')) });
  }

  return (
    <>
      <PageHeader title="Settings" />
      <div className="grid max-w-xl gap-4">
        <Card title="Preferences">
          <form onSubmit={submit} className="grid gap-4">
            <Select key={profile.theme} label="Theme" name="theme" defaultValue={profile.theme}>
              <option value="dark">Dark</option>
              <option value="light">Light</option>
            </Select>
            <Select label="Time zone" name="timezone" defaultValue={profile.timezone}>
              {!zones.includes(profile.timezone) && <option>{profile.timezone}</option>}
              {zones.map((z) => <option key={z}>{z}</option>)}
            </Select>
            <ErrorNote>{error}</ErrorNote>
            <Button type="submit" busy={busy} className="md:justify-self-start">Save preferences</Button>
          </form>
        </Card>
        <Card title="Password">
          <PasswordForm onDone={() => toast('Password updated')} />
        </Card>
      </div>
    </>
  );
}
