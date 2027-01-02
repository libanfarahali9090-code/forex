import type { Outcome } from '../../lib/stats';
import { supabase } from '../../lib/supabase';

export const INSTRUMENTS = ['EURUSD', 'GBPUSD'];
export const TIMEFRAMES = ['1M', '5M', '15M', '30M', '1H', '4H', 'D', 'W'];
export const MISTAKES = ['Early entry', 'Late entry', 'Moved stop', 'Closed early', 'No setup', 'Oversized', 'Revenge trade'];
export const RESULTS: Record<Outcome, string> = { open: 'Open', win: 'Win', loss: 'Loss', breakeven: 'Break-even' };
export const MAX_BEFORE = 3;
export const MAX_IMAGE_BYTES = 5 * 1024 * 1024;
export const IMAGE_TYPES: Record<string, string> = { 'image/png': 'png', 'image/jpeg': 'jpg', 'image/webp': 'webp' };

export type Kind = 'before' | 'after';
export type Trade = {
  id: string;
  owner_id: string;
  trade_date: string;
  instrument: string;
  direction: 'buy' | 'sell';
  timeframe: string;
  entry_price: number | null;
  stop_loss: number | null;
  take_profit: number | null;
  exit_price: number | null;
  strategy: string | null;
  setup: string | null;
  result: Outcome;
  r_multiple: number | null;
  notes: string | null;
  rule_adherence: boolean | null;
  mistake_categories: string[];
  archived_at: string | null;
  created_at: string;
  updated_at: string;
  account_id?: string | null;
  profit?: number | null;
  before_analysis?: string | null;
  after_analysis?: string | null;
};
export type Attachment = { id: string; trade_id: string; kind: Kind; storage_path: string };

export const price = (n: number | null) => (n === null ? 'Not set' : Number(n).toFixed(5));
export const rText = (r: number | null) => (r === null ? 'n/a' : `${Number(r) > 0 ? '+' : ''}${Number(r).toFixed(2)}R`);

const bucket = () => supabase.storage.from('screenshots');

export async function signedUrls(paths: string[]): Promise<Record<string, string>> {
  if (!paths.length) return {};
  const { data, error } = await bucket().createSignedUrls(paths, 3600);
  if (error) throw error;
  return Object.fromEntries(data.map((d) => [d.path, d.signedUrl] as [string, string]));
}

export function checkImage(file: File) {
  if (!IMAGE_TYPES[file.type]) return 'Screenshots must be PNG, JPEG or WebP images.';
  if (file.size > MAX_IMAGE_BYTES) return 'Each screenshot must be 5 MB or smaller.';
  return '';
}

/** Uploads a screenshot. An after picture replaces the earlier one; before pictures are kept side by side. */
export async function saveScreenshot(ownerId: string, tradeId: string, kind: Kind, file: File) {
  const { data: previous, error: readError } = await supabase
    .from('trade_attachments').select('id, storage_path').eq('trade_id', tradeId).eq('kind', kind);
  if (readError) throw readError;

  const path = `${ownerId}/${tradeId}/${kind}-${crypto.randomUUID()}.${IMAGE_TYPES[file.type]}`;
  const upload = await bucket().upload(path, file, { contentType: file.type });
  if (upload.error) throw upload.error;
  const insert = await supabase.from('trade_attachments').insert({ trade_id: tradeId, kind, storage_path: path });
  if (insert.error) {
    await bucket().remove([path]);
    throw insert.error;
  }
  if (kind === 'after') await removeAttachments(previous);
}

export async function removeAttachments(rows: { id: string; storage_path: string }[]) {
  if (!rows.length) return;
  const { error } = await supabase.from('trade_attachments').delete().in('id', rows.map((r) => r.id));
  if (error) throw error;
  await bucket().remove(rows.map((r) => r.storage_path));
}

/** Deletes the record first; files are only removed once the record is gone. */
export async function deleteTrade(id: string) {
  const { data: files, error: readError } = await supabase
    .from('trade_attachments').select('storage_path').eq('trade_id', id);
  if (readError) throw readError;
  const { error } = await supabase.from('trades').delete().eq('id', id);
  if (error) throw error;
  if (files.length) await bucket().remove(files.map((f) => f.storage_path));
}
