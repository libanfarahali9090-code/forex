// What the trader should see first: how today is going and what is still unfinished.
import { useEffect, useState } from 'react';
import { Calculator, CheckCheck, Hourglass, Minus, TrendingDown, TrendingUp, type LucideIcon } from 'lucide-react';
import { Link } from 'react-router-dom';
import { signed } from '../components/tradeViews';
import { ErrorNote } from '../components/ui';
import { computeStats, todayIn, type StatRow } from '../lib/stats';
import { supabase } from '../lib/supabase';
import { useAuth } from './auth';
import type { Trade } from './journal/data';
import { tone } from './records';

type Open = Pick<Trade, 'id'>;

/** One big tappable square: a picture first, then a figure and a single word. */
function Tile({ to, label, value, word, icon: Icon, tint, color = 'text-text', badge }: {
  to: string; label: string; value: string; word: string; icon: LucideIcon; tint: string; color?: string; badge?: number;
}) {
  return (
    <Link to={to} aria-label={label}
      className="flex min-w-0 flex-col items-center gap-1 rounded-2xl border border-line bg-card px-1 py-4 text-center shadow-card transition-colors hover:border-accent sm:flex-row sm:justify-center sm:gap-4 sm:text-left">
      <span aria-hidden className={`relative mb-1 flex size-14 shrink-0 items-center justify-center rounded-full ring-4 sm:mb-0 ${tint}`}>
        <Icon className="size-7" />
        {Boolean(badge) && <span className="absolute -top-1 -right-1 flex h-6 min-w-6 items-center justify-center rounded-full bg-danger px-1 text-xs font-bold text-white">{badge}</span>}
      </span>
      <span className="min-w-0 max-w-full">
        <span className={`block truncate text-xl font-semibold tabular-nums sm:text-2xl ${color}`}>{value}</span>
        <span className="block truncate text-sm text-muted">{word}</span>
      </span>
    </Link>
  );
}

export default function Today() {
  const profile = useAuth().profile!;
  const today = todayIn(profile.timezone);
  const [data, setData] = useState<{ rows: StatRow[]; open: Open[]; openTotal: number }>();
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    const mine = () => supabase.from('trades');
    void Promise.all([
      mine().select('result, r_multiple, trade_date').eq('owner_id', profile.id).is('archived_at', null).eq('trade_date', today),
      mine().select('id', { count: 'exact' }).eq('owner_id', profile.id)
        .is('archived_at', null).eq('result', 'open').order('trade_date').limit(1),
    ]).then(([day, open]) => {
      if (day.error || open.error) return setFailed(true);
      setData({ rows: day.data as StatRow[], open: open.data as Open[], openTotal: open.count ?? 0 });
    });
  }, [profile.id, today]);

  if (failed) return <ErrorNote>Could not load today's records.</ErrorNote>;
  const { netR, total } = computeStats(data?.rows ?? []);
  const open = data?.openTotal ?? 0;
  const up = netR > 0;
  const down = netR < 0;

  return (
    <section aria-label="Today" className="grid grid-cols-3 gap-2 sm:gap-4">
      <Tile to={`/journal?from=${today}&to=${today}`} word="Today" value={data ? signed(netR) : '…'} color={tone(netR)}
        label={`Today: ${signed(netR)} from ${total} ${total === 1 ? 'record' : 'records'}. Open them in the journal`}
        icon={up ? TrendingUp : down ? TrendingDown : Minus}
        tint={up ? 'bg-success/15 text-success ring-success/10' : down ? 'bg-danger/15 text-danger ring-danger/10' : 'bg-info/15 text-info ring-info/10'} />
      <Tile to={open === 1 && data ? `/journal/${data.open[0].id}/edit` : open ? '/journal?result=open' : '/journal'}
        word={open ? 'Open' : 'All done'} value={data ? String(open) : '…'} badge={open}
        label={open ? `${open} open ${open === 1 ? 'record' : 'records'} to finish` : 'All records have a result. Open the journal'}
        icon={open ? Hourglass : CheckCheck}
        tint={open ? 'bg-warn/15 text-warn ring-warn/10' : 'bg-success/15 text-success ring-success/10'} />
      <Tile to="/calculator" word="Calculator" value="Lot size" label="Size your next trade with the calculator"
        icon={Calculator} tint="bg-accent/15 text-accent ring-accent/10" />
    </section>
  );
}
