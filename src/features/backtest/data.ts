// Historical simulation only. Nothing here reads or writes the trading journal.
import { computeStats, maxDrawdown, type HistoryRow, type Outcome } from '../../lib/stats';
import { supabase } from '../../lib/supabase';
import { IMAGE_TYPES, type Kind } from '../journal/data';

export const SESSIONS = ['Asia', 'London', 'New York', 'London / New York overlap'];
export const STATUSES: Record<string, string> = {
  planned: 'Planned', in_progress: 'In progress', completed: 'Completed', archived: 'Archived',
};
/** A project with prop firm rules is a prop firm test; one without is the trader's own account. The two are never added together. */
export type Account = 'personal' | 'prop';
export const ACCOUNTS: Record<Account, string> = { personal: 'Personal account', prop: 'Prop firm' };
export const accountOf = (p: { prop_firm_id?: string | null }): Account => (p.prop_firm_id ? 'prop' : 'personal');

export const HISTORY_RESULTS = { win: 'Win', loss: 'Loss', breakeven: 'Break-even' } as const;
export const MONTHS = Array.from({ length: 12 }, (_, i) =>
  new Intl.DateTimeFormat('en-GB', { month: 'long', timeZone: 'UTC' }).format(Date.UTC(2000, i, 1)));

export type Project = {
  id: string;
  owner_id: string;
  name: string;
  year: number;
  month: number | null;
  instrument: string;
  strategy: string;
  start_date: string;
  end_date: string;
  status: string;
  description: string | null;
  prop_firm_id?: string | null;
};

export type HistoryTrade = {
  id: string;
  project_id: string;
  instrument: string;
  historical_date: string;
  session: string | null;
  timeframe: string;
  direction: 'buy' | 'sell';
  setup: string | null;
  entry_price: number;
  stop_loss: number | null;
  take_profit: number | null;
  exit_price: number | null;
  result: Outcome;
  r_multiple: number | null;
  before_path: string | null;
  after_path: string | null;
  comments: string | null;
  rule_adherence: boolean | null;
  created_at: string;
};

export type Row = HistoryRow & { project_id: string; direction: 'buy' | 'sell'; session: string | null; setup: string | null };

/** All of the owner's historical results, fetched in pages (the API caps one request at 1000 rows). */
export async function fetchRows(ownerId: string, projectId?: string): Promise<Row[]> {
  const rows: Row[] = [];
  for (let start = 0; ; start += 1000) {
    let query = supabase.from('backtest_trades')
      .select('project_id, result, r_multiple, historical_date, created_at, direction, session, setup').eq('owner_id', ownerId);
    if (projectId) query = query.eq('project_id', projectId);
    const { data, error } = await query.order('id').range(start, start + 999);
    if (error) throw error;
    rows.push(...data.map((d) => ({ ...d, trade_date: d.historical_date as string }) as Row));
    if (data.length < 1000) return rows;
  }
}

export async function fetchProjects(ownerId: string): Promise<Project[]> {
  const { data, error } = await supabase.from('backtest_projects').select('*').eq('owner_id', ownerId)
    .order('year', { ascending: false }).order('month', { ascending: false, nullsFirst: false })
    .order('instrument').order('name').limit(1000);
  if (error) throw error;
  return data as Project[];
}

export function analyse(rows: HistoryRow[]) {
  const s = computeStats(rows);
  return { ...s, maxDrawdown: maxDrawdown(rows) };
}
export type Analysis = ReturnType<typeof analyse>;

const show = (n: number | null, suffix = '') => (n === null ? '—' : `${n}${suffix}`);

/** Label and value pairs, shared by tiles and tables so they always agree. */
export const METRICS: [string, (a: Analysis) => string][] = [
  ['Records', (a) => String(a.total)],
  ['Wins', (a) => String(a.wins)],
  ['Losses', (a) => String(a.losses)],
  ['Break-even', (a) => String(a.breakeven)],
  ['Win rate', (a) => show(a.winRate, '%')],
  ['Average R', (a) => show(a.averageR, 'R')],
  ['Profit factor', (a) => show(a.profitFactor)],
  ['Expectancy', (a) => show(a.averageR, 'R')],
  ['Net R', (a) => `${a.netR}R`],
  ['Max drawdown', (a) => `${a.maxDrawdown}R`],
];

const bucket = () => supabase.storage.from('screenshots');
const column = (kind: Kind) => (kind === 'before' ? 'before_path' : 'after_path');

/** Uploads (or, with no file, removes) one screenshot and deletes the replaced file. */
export async function setScreenshot(trade: HistoryTrade, ownerId: string, kind: Kind, file: File | null) {
  const path = file ? `${ownerId}/backtest/${trade.id}/${kind}-${crypto.randomUUID()}.${IMAGE_TYPES[file.type]}` : null;
  if (file) {
    const { error } = await bucket().upload(path!, file, { contentType: file.type });
    if (error) throw error;
  }
  const { error } = await supabase.from('backtest_trades').update({ [column(kind)]: path }).eq('id', trade.id);
  if (error) {
    if (path) await bucket().remove([path]);
    throw error;
  }
  const previous = trade[column(kind)];
  if (previous) await bucket().remove([previous]);
}

const paths = (rows: { before_path: string | null; after_path: string | null }[]) =>
  rows.flatMap((r) => [r.before_path, r.after_path]).filter((p): p is string => Boolean(p));

export async function deleteHistoryTrade(trade: HistoryTrade) {
  const { error } = await supabase.from('backtest_trades').delete().eq('id', trade.id);
  if (error) throw error;
  const files = paths([trade]);
  if (files.length) await bucket().remove(files);
}

/** Deleting a project also deletes its records (database cascade) and their files. */
export async function deleteProject(id: string) {
  const files: string[] = [];
  for (let start = 0; ; start += 1000) {
    const { data, error } = await supabase.from('backtest_trades')
      .select('before_path, after_path').eq('project_id', id).order('id').range(start, start + 999);
    if (error) throw error;
    files.push(...paths(data));
    if (data.length < 1000) break;
  }
  const { error } = await supabase.from('backtest_projects').delete().eq('id', id);
  if (error) throw error;
  for (let i = 0; i < files.length; i += 100) await bucket().remove(files.slice(i, i + 100));
}
