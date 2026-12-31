// The application name and logo chosen by an administrator.
import { useEffect, useState } from 'react';
import { supabase } from './supabase';

export type Brand = { name: string; logo: string };
const fallback: Brand = { name: 'FOREX COMMAND', logo: '' };
const CHANGED = 'brand-changed';
export const brandChanged = () => window.dispatchEvent(new Event(CHANGED));

export function useBrand(): Brand {
  const [brand, setBrand] = useState(fallback);
  useEffect(() => {
    const load = () => void supabase.from('platform_settings').select('app_name, logo_path').maybeSingle().then(({ data }) => {
      if (!data) return;
      setBrand({
        name: data.app_name,
        logo: data.logo_path ? supabase.storage.from('branding').getPublicUrl(data.logo_path).data.publicUrl : '',
      });
      document.title = data.app_name;
    });
    load();
    window.addEventListener(CHANGED, load);
    return () => window.removeEventListener(CHANGED, load);
  }, []);
  return brand;
}
