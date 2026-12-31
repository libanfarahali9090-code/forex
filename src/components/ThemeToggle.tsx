import { Moon, Sun } from 'lucide-react';
import { useState } from 'react';
import { useAuth } from '../features/auth';
import { supabase } from '../lib/supabase';
import { useToast } from './ui';

/** Switches between dark and light and saves the choice to the profile. */
export default function ThemeToggle() {
  const { profile, refresh } = useAuth();
  const toast = useToast();
  const [busy, setBusy] = useState(false);
  if (!profile) return null;
  const next = profile.theme === 'dark' ? 'light' : 'dark';
  const Icon = next === 'light' ? Sun : Moon;

  async function change() {
    setBusy(true);
    // Apply first, so the page responds at once and charts read the new colours.
    document.documentElement.dataset.theme = next;
    const { error } = await supabase.from('profiles').update({ theme: next }).eq('id', profile!.id);
    if (error) {
      document.documentElement.dataset.theme = profile!.theme;
      toast('Could not change the theme');
    } else await refresh();
    setBusy(false);
  }

  return (
    <button type="button" onClick={change} disabled={busy} aria-label={`Switch to ${next} theme`} title={`Switch to ${next} theme`}
      className="flex size-11 items-center justify-center rounded-lg text-muted hover:bg-bg hover:text-text md:size-9">
      <Icon className="size-4.5" aria-hidden />
    </button>
  );
}
