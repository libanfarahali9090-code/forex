import { useEffect, useState, type FormEvent } from 'react';
import { Button, Card, ErrorNote, Input, PageHeader, Select, Spinner, useToast } from '../../components/ui';
import { brandChanged } from '../../lib/brand';
import { removeFiles, upload } from '../../lib/files';
import { supabase } from '../../lib/supabase';
import { checkImage, IMAGE_TYPES } from '../journal/data';

type Settings = { app_name: string; logo_path: string | null; default_theme: 'dark' | 'light'; notifications_enabled: boolean };
const SETUP = 'The logo needs the latest database update (20261231000005_platform.sql).';

export default function SystemPage() {
  const toast = useToast();
  const [settings, setSettings] = useState<Settings>();
  const [logo, setLogo] = useState<File>();
  const [remove, setRemove] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    void supabase.from('platform_settings').select('app_name, logo_path, default_theme, notifications_enabled').single()
      .then(({ data, error }) => (error ? setError('Could not load the settings.') : setSettings(data as Settings)));
  }, []);

  async function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const element = e.currentTarget;
    const form = new FormData(element);
    const name = String(form.get('app_name') ?? '').trim();
    if (!name) return setError('Enter an application name.');
    setBusy(true);
    setError('');
    let path = remove ? null : settings!.logo_path;
    try {
      if (logo) path = await upload('branding', `${crypto.randomUUID()}.${IMAGE_TYPES[logo.type]}`, logo);
    } catch {
      setBusy(false);
      return setError(SETUP);
    }
    const row: Settings = {
      app_name: name, logo_path: path, default_theme: form.get('default_theme') as Settings['default_theme'],
      notifications_enabled: form.get('notifications') === 'on',
    };
    const saved = await supabase.from('platform_settings').update(row).eq('id', true);
    setBusy(false);
    if (saved.error) return setError('Could not save the settings.');
    if (path !== settings!.logo_path) await removeFiles('branding', [settings!.logo_path]);
    setSettings(row);
    setLogo(undefined);
    setRemove(false);
    element.querySelector<HTMLInputElement>('input[type=file]')!.value = '';
    brandChanged();
    toast('Settings saved');
  }

  return (
    <>
      <PageHeader title="System settings" />
      {!settings ? (error ? <ErrorNote>{error}</ErrorNote> : <Spinner />) : (
        <Card className="max-w-xl">
          <form onSubmit={submit} className="grid gap-4">
            <Input label="Application name" name="app_name" defaultValue={settings.app_name} maxLength={40} required />
            <label className="grid gap-1.5 text-sm font-medium">
              Logo
              <input type="file" accept="image/png,image/jpeg,image/webp"
                className="min-h-11 w-full min-w-0 text-sm font-normal text-muted file:mr-3 file:h-11 file:rounded-md file:border file:border-line file:bg-bg-2 file:px-3 file:text-text md:file:h-9"
                onChange={(e) => {
                  const file = e.target.files?.[0];
                  const problem = file ? checkImage(file) : '';
                  setError(problem);
                  if (problem) e.target.value = '';
                  setLogo(problem ? undefined : file);
                }} />
            </label>
            {settings.logo_path && !logo && (
              <label className="flex min-h-11 items-center gap-2 text-sm md:min-h-8">
                <input type="checkbox" className="size-4" checked={remove} onChange={(e) => setRemove(e.target.checked)} />Remove the current logo
              </label>
            )}
            <Select label="Default theme for new accounts" name="default_theme" defaultValue={settings.default_theme}>
              <option value="dark">Dark</option><option value="light">Light</option>
            </Select>
            <label className="flex min-h-11 items-center gap-2 text-sm md:min-h-8">
              <input type="checkbox" name="notifications" className="size-4" defaultChecked={settings.notifications_enabled} />
              Show announcements on dashboards
            </label>
            <ErrorNote>{error}</ErrorNote>
            <Button type="submit" busy={busy} className="md:justify-self-start">Save settings</Button>
          </form>
        </Card>
      )}
    </>
  );
}
