import { useCallback, useEffect, useState } from 'react';
import type { Lesson } from '../../lib/courses';
import { supabase } from '../../lib/supabase';

/** Shared links. `grouped` is false until the database has the course columns. */
export function useLessons() {
  const [data, setData] = useState<{ lessons: Lesson[]; grouped: boolean }>();
  const [error, setError] = useState('');

  const load = useCallback(async () => {
    const query = (columns: string) => supabase.from('shared_resources').select(columns).eq('kind', 'resource').order('created_at');
    let grouped = true;
    let result = await query('id, title, body, url, course, position, created_at');
    // 42703: the column does not exist yet.
    if (result.error?.code === '42703') {
      grouped = false;
      result = await query('id, title, body, url, created_at');
    }
    if (result.error) return setError('Could not load the courses.');
    setData({ lessons: result.data as unknown as Lesson[], grouped });
  }, []);
  useEffect(() => { void load(); }, [load]);

  return { data, error, load };
}
