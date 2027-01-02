import { createClient } from '@supabase/supabase-js';

const url = import.meta.env.VITE_SUPABASE_URL;
const key = import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY;

export const configured = Boolean(url && key);

// Placeholder values only keep the module loadable; the app shows a setup screen instead.
export const supabase = createClient(url || 'http://localhost:54321', key || 'unconfigured');

export type Profile = {
  id: string;
  email: string;
  full_name: string;
  role: 'admin' | 'trader';
  status: 'pending' | 'active' | 'suspended';
  phone: string | null;
  timezone: string;
  theme: 'dark' | 'light';
  can_share_analysis: boolean;
  avatar_path?: string | null;
  created_at: string;
};

export const formatDate = (iso: string) =>
  new Intl.DateTimeFormat('en-GB', { day: '2-digit', month: 'short', year: 'numeric' }).format(new Date(iso));

export const formatDateTime = (iso: string) =>
  new Intl.DateTimeFormat('en-GB', {
    day: '2-digit', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit',
  }).format(new Date(iso));
