// Admin dashboard additions: research contributions and each trader's journal summary.
import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Card, Empty, ErrorNote, Spinner } from '../../components/ui';
import { computeStats, type StatRow } from '../../lib/stats';
import { supabase } from '../../lib/supabase';

type Person = { id: string; full_name: string; email: string };
const head = { count: 'exact', head: true } as const;

export default function AdminSummaries() {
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
        people: (people.data as Person[]).map((p) => ({ ...p, ...computeStats(rows.filter((r) => r.owner_id === p.id)) })),
      });
    }
    load().catch(() => setFailed(true));
  }, []);

  if (failed) return <ErrorNote>Could not load trader summaries.</ErrorNote>;
  if (!data) return <Spinner />;
  return (
    <div className="grid gap-4 xl:grid-cols-3">
      <Card title="Research contributions">
        <dl className="divide-y divide-line text-sm">
          {data.research.map(([label, value]) => (
            <div key={label} className="flex justify-between gap-3 py-3">
              <dt className="text-muted">{label}</dt><dd className="font-medium tabular-nums">{value}</dd>
            </div>
          ))}
        </dl>
      </Card>
      <Card title="Trader journal performance" className="xl:col-span-2">
        {data.people.length === 0 ? <Empty>No traders yet.</Empty> : (
          <div className="max-h-80 overflow-auto" tabIndex={0} role="region" aria-label="Trader journal performance">
            <table className="w-full text-sm">
              <thead className="border-b border-line text-left text-xs text-muted">
                <tr>{['Trader', 'Records', 'Win rate', 'Net R'].map((h) => <th key={h} scope="col" className="py-2 pr-3 font-medium">{h}</th>)}</tr>
              </thead>
              <tbody className="divide-y divide-line">
                {data.people.map((p) => (
                  <tr key={p.id}>
                    <td className="max-w-40 truncate py-2 pr-3">{p.full_name || p.email}</td>
                    <td className="py-2 pr-3 tabular-nums">{p.total}</td>
                    <td className="py-2 pr-3 tabular-nums">{p.winRate === null ? '—' : `${p.winRate}%`}</td>
                    <td className="py-2 tabular-nums">{p.netR}R</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
        <Link to="/reports" className="mt-2 inline-block py-2 text-sm text-accent tap">Open full reports</Link>
      </Card>
    </div>
  );
}
