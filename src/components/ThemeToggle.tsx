import { Moon, Sun } from 'lucide-react';
import { useState } from 'react';
import { useAuth } from '../features/auth';
import { supabase, type Profile } from '../lib/supabase';
import { useToast } from './ui';

/** Changes between dark and light and saves the choice to the profile. */
function useTheme() {
  const { profile, refresh } = useAuth();
  const toast = useToast();
  const [busy, setBusy] = useState(false);
  const theme: Profile['theme'] = profile?.theme ?? 'dark';

  async function change(next: Profile['theme']) {
    if (!profile || next === theme) return;
    setBusy(true);
    // Apply first, so the page responds at once and charts read the new colours.
    document.documentElement.dataset.theme = next;
    const { error } = await supabase.from('profiles').update({ theme: next }).eq('id', profile.id);
    if (error) {
      document.documentElement.dataset.theme = theme;
      toast('Could not change the theme');
    } else await refresh();
    setBusy(false);
  }

  return { theme, busy, change };
}

const choices = [
  { value: 'light', label: 'Light', icon: Sun },
  { value: 'dark', label: 'Dark', icon: Moon },
] as const;

/** Two-part Light / Dark switch. `compact` shows one button, for the icon-only menu. */
export default function ThemeSwitch({ compact, className = '' }: { compact: boolean; className?: string }) {
  const { theme, busy, change } = useTheme();
  if (compact) {
    const next = theme === 'dark' ? 'light' : 'dark';
    const Icon = next === 'light' ? Sun : Moon;
    return (
      <button type="button" onClick={() => change(next)} disabled={busy} aria-label={`Switch to ${next} theme`} title={`Switch to ${next} theme`}
        className={`mx-auto size-11 items-center justify-center rounded-xl bg-bg text-muted hover:text-text ${className || 'flex'}`}>
        <Icon className="size-4.5" aria-hidden />
      </button>
    );
  }
  return (
    <div role="group" aria-label="Theme" className={`grid-cols-2 gap-1 rounded-xl bg-bg p-1 ${className || 'grid'}`}>
      {choices.map(({ value, label, icon: Icon }) => (
        <button key={value} type="button" onClick={() => change(value)} disabled={busy} aria-pressed={theme === value}
          className={`flex h-9 items-center justify-center gap-2 rounded-lg text-sm ${theme === value ? 'bg-card font-medium text-text shadow-card' : 'text-muted hover:text-text'}`}>
          <Icon className="size-4" aria-hidden />
          {label}
        </button>
      ))}
    </div>
  );
}
