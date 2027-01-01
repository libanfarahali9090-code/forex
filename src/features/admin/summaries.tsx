// Admin dashboard additions: research contributions and each trader's journal summary.
import { useEffect, useState } from 'react';
import { Panel } from '../../components/dashboardParts';
import { signed } from '../../components/tradeViews';
import { Empty, ErrorNote, Spinner } from '../../components/ui';
import { tone } from '../records';
import { computeStats, type StatRow } from '../../lib/stats';
import { supabase } from '../../lib/supabase';

type Person = { id: string; full_name: string; email: string };
const head = { count: 'exact', head: true } as const;

function Counts({ list }: { list: [string, number][] }) {
  return (
    <dl className="-my-2 divide-y divide-line text-sm">
      {list.map(([label, value]) => (
        <div key={label} className="flex justify-between gap-3 py-2.5">
          <dt className="text-muted">{label}</dt><dd className="font-semibold tabular-nums">{value}</dd>
        </div>
      ))}
    </dl>
  );
}

export default function AdminSummaries({ records }: { records: [string, number][] }) {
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

  return (
    <div className="grid grid-cols-[minmax(0,1fr)] items-start gap-4 xl:grid-cols-3">
      <Panel title="Trader performance" note="Journal records, best net R first" link={{ to: '/reports', label: 'Full reports' }} className="xl:col-span-2">
        {failed ? <ErrorNote>Could not load trader summaries.</ErrorNote> : !data ? <Spinner /> : data.people.length === 0 ? <Empty>No traders yet.</Empty> : (
          <div className="max-h-80 overflow-auto" tabIndex={0} role="region" aria-label="Trader performance table">
            <table className="w-full text-sm">
              <thead className="sticky top-0 border-b border-line bg-card text-left text-xs text-muted">
                <tr>{['Trader', 'Records', 'Win rate', 'Net R'].map((h, i) => <th key={h} scope="col" className={`pb-2 font-medium ${i ? 'pl-3 text-right' : ''}`}>{h}</th>)}</tr>
              </thead>
              <tbody className="divide-y divide-line">
                {data.people.map((p) => (
                  <tr key={p.id}>
                    <td className="w-full max-w-0 truncate py-2.5 font-medium">{p.full_name || p.email}</td>
                    <td className="py-2.5 pl-3 text-right tabular-nums">{p.total}</td>
                    <td className="py-2.5 pl-3 text-right whitespace-nowrap tabular-nums">{p.winRate === null ? '—' : `${p.winRate}%`}</td>
                    <td className={`py-2.5 pl-3 text-right font-semibold tabular-nums ${tone(p.netR)}`}>{signed(p.netR)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Panel>
      <div className="grid grid-cols-[minmax(0,1fr)] gap-4">
        <Panel title="Platform records"><Counts list={records} /></Panel>
        <Panel title="Shared research">{data ? <Counts list={data.research} /> : failed ? <Empty>Not available.</Empty> : <Spinner />}</Panel>
      </div>
    </div>
  );
}
