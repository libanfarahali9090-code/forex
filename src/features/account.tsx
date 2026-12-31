import { useState, type FormEvent } from 'react';
import { Button, Card, ErrorNote, Input, PageHeader, Select, useToast } from '../components/ui';
import { formatDate, supabase } from '../lib/supabase';
import { PasswordForm, useAuth } from './auth';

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
  const profile = useAuth().profile!;
  const { save, busy, error } = useProfileSave('Profile saved');

  function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const form = new FormData(e.currentTarget);
    void save({
      full_name: String(form.get('full_name')).trim(),
      phone: String(form.get('phone')).trim() || null,
    });
  }

  return (
    <>
      <PageHeader title="Profile" />
      <Card title="Your details" className="max-w-xl">
        <form onSubmit={submit} className="grid gap-4">
          <Input label="Full name" name="full_name" defaultValue={profile.full_name} maxLength={120} required />
          <Input label="Phone (optional)" name="phone" type="tel" defaultValue={profile.phone ?? ''} maxLength={40} />
          <Input label="Email" value={profile.email} disabled readOnly />
          <p className="text-xs text-muted capitalize">{profile.role} account, created {formatDate(profile.created_at)}</p>
          <ErrorNote>{error}</ErrorNote>
          <Button type="submit" busy={busy} className="md:justify-self-start">Save changes</Button>
        </form>
      </Card>
    </>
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
