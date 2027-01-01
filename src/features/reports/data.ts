import type { ReportRow } from '../../lib/report';
import { supabase } from '../../lib/supabase';
import { accountOf, type Account, type Project } from '../backtest/data';
import type { Firm } from '../backtest/prop';

export type Row = ReportRow & { id: string; project_id?: string; account?: Account };

/** Journal and historical figures come from different tables and are never combined. Row security decides what is returned. */
export async function fetchRows(source: 'journal' | 'backtest', owner: string, from: string, to: string): Promise<Row[]> {
  const rows: Row[] = [];
  const date = source === 'journal' ? 'trade_date' : 'historical_date';
  const columns = source === 'journal'
    ? 'id, owner_id, trade_date, created_at, instrument, direction, strategy, setup, result, r_multiple, rule_adherence, mistake_categories'
    : 'id, project_id, owner_id, historical_date, created_at, instrument, direction, setup, result, r_multiple, rule_adherence, backtest_projects(strategy, prop_firm_id)';
  for (let start = 0; ; start += 1000) {
    let query = supabase.from(source === 'journal' ? 'trades' : 'backtest_trades').select(columns);
    if (owner) query = query.eq('owner_id', owner);
    if (source === 'journal') query = query.is('archived_at', null);
    if (from) query = query.gte(date, from);
    if (to) query = query.lte(date, to);
    const { data, error } = await query.order(date).order('id').range(start, start + 999);
    if (error) throw error;
    rows.push(...(data as unknown as Record<string, unknown>[]).map((r) => {
      if (source === 'journal') return r as unknown as Row;
      const project = r.backtest_projects as { strategy: string; prop_firm_id?: string | null } | null;
      return { ...r, trade_date: r.historical_date, strategy: project?.strategy ?? null, account: accountOf(project ?? {}), mistake_categories: [] } as unknown as Row;
    }));
    if (data.length < 1000) return rows;
  }
}

/** Projects with their rule sets. A rule set the viewer may not read is simply missing from the list. */
export async function fetchLab(owner: string) {
  let projects = supabase.from('backtest_projects').select('*');
  let firms = supabase.from('prop_firms').select('*');
  if (owner) {
    projects = projects.eq('owner_id', owner);
    firms = firms.eq('owner_id', owner);
  }
  const [p, f] = await Promise.all([projects.order('start_date', { ascending: false }).limit(1000), firms.limit(1000)]);
  if (p.error) throw p.error;
  return { projects: p.data as Project[], firms: (f.data as Firm[] | null) ?? [] };
}
