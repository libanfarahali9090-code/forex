// Admin dashboard data: research contributions and each trader's journal summary.
import { useEffect, useState } from 'react';
import { computeStats, type StatRow } from '../../lib/stats';
import { supabase } from '../../lib/supabase';

type Person = { id: string; full_name: string; email: string };
const head = { count: 'exact', head: true } as const;

export default function useTraderSummaries() {
  const [data, setData] = useState<{ research: [string, number][]; people: (Person & ReturnType<typeof computeStats>)[] }>();
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    async function load() {
      const counts = await Promise.all([
        supabase.from('market_analyses').select('id', head).eq('visibility', 'shared'),
        supabase.from('news_events').select('id', head).eq('is_shared', true),
        supabase.from('books').select('id', head).eq('is_shared', true),
      ]);
      const people = await supabase.from('profiles').select('id, full_name, email').eq('role', 'trader').order('full_name').limit(1000);
      if (people.error || counts.some((c) => c.error)) throw new Error('load');
      const rows: (StatRow & { owner_id: string })[] = [];
      for (let start = 0; ; start += 1000) {
        const page = await supabase.from('trades').select('owner_id, result, r_multiple, trade_date')
          .is('archived_at', null).order('id').range(start, start + 999);
        if (page.error) throw page.error;
        rows.push(...(page.data as (StatRow & { owner_id: string })[]));
        if (page.data.length < 1000) break;
      }
      setData({
        research: [['Shared market analyses', counts[0].count ?? 0], ['Shared news events', counts[1].count ?? 0], ['Shared books', counts[2].count ?? 0]],
        people: (people.data as Person[]).map((p) => ({ ...p, ...computeStats(rows.filter((r) => r.owner_id === p.id)) }))
          .sort((a, b) => b.netR - a.netR),
      });
    }
    load().catch(() => setFailed(true));
  }, []);

  return { data, failed };
}
