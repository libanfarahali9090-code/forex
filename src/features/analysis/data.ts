import { supabase } from '../../lib/supabase';
import { IMAGE_TYPES } from '../journal/data';

export const PAIRS = ['EURUSD', 'GBPUSD', 'DXY'];

export const FIELDS = [
  ['daily_trend', 'Daily trend'],
  ['h4_structure', '4H structure'],
  ['h1_structure', '1H structure'],
  ['m15_momentum', '15M momentum'],
  ['important_levels', 'Important levels'],
  ['observations', 'Market observations'],
  ['bullish_scenario', 'Bullish scenario'],
  ['bearish_scenario', 'Bearish scenario'],
  ['invalidation', 'Invalidation conditions'],
  ['review_notes', 'Review notes'],
] as const;
export type Field = (typeof FIELDS)[number][0];

export type Analysis = Record<Field, string | null> & {
  id: string;
  owner_id: string;
  analysis_date: string;
  period: 'daily' | 'weekly';
  instrument: string;
  screenshot_path: string | null;
  visibility: 'private' | 'shared';
};

export type Template = {
  id: string;
  name: string;
  period: 'daily' | 'weekly';
  content: Partial<Record<Field, string>>;
};

export const TEMPLATE_SETUP = 'Templates need the Phase 4 database update (20261230000004_research.sql).';

export async function authorNames(): Promise<Record<string, string>> {
  const { data } = await supabase.rpc('shared_authors');
  return Object.fromEntries(((data as { id: string; full_name: string }[] | null) ?? []).map((a) => [a.id, a.full_name]));
}

const bucket = () => supabase.storage.from('screenshots');

/** Uploads (or, with no file, removes) the screenshot and deletes the replaced file. */
export async function setChart(analysis: Analysis, ownerId: string, file: File | null) {
  const path = file ? `${ownerId}/analysis/${analysis.id}/${crypto.randomUUID()}.${IMAGE_TYPES[file.type]}` : null;
  if (file) {
    const { error } = await bucket().upload(path!, file, { contentType: file.type });
    if (error) throw error;
  }
  const { error } = await supabase.from('market_analyses').update({ screenshot_path: path }).eq('id', analysis.id);
  if (error) {
    if (path) await bucket().remove([path]);
    throw error;
  }
  if (analysis.screenshot_path) await bucket().remove([analysis.screenshot_path]);
}

export async function deleteAnalysis(analysis: Analysis) {
  const { error } = await supabase.from('market_analyses').delete().eq('id', analysis.id);
  if (error) throw error;
  if (analysis.screenshot_path) await bucket().remove([analysis.screenshot_path]);
}
