import { removeFiles } from '../../lib/files';
import { supabase } from '../../lib/supabase';

export const KINDS = { daily: 'Daily entry', weekly: 'Weekly review', monthly: 'Monthly review' };
export type EntryKind = keyof typeof KINDS;

export const FIELDS = [
  ['reflection', 'Daily reflection'],
  ['lessons', 'Lessons learned'],
  ['mistakes', 'Mistakes'],
  ['improvements', 'Improvements'],
  ['study_progress', 'Study progress'],
  ['observations', 'Personal observations'],
] as const;
type Field = (typeof FIELDS)[number][0];

export const fieldLabel = (field: Field, label: string, kind: EntryKind) =>
  field === 'reflection' && kind !== 'daily' ? 'Review' : label;

export type Entry = Record<Field, string | null> & {
  id: string;
  owner_id: string;
  entry_date: string;
  kind: EntryKind;
  title: string;
  attachment_paths: string[];
};

export const MAX_ATTACHMENTS = 5;
export const MAX_ATTACHMENT_BYTES = 10 * 1024 * 1024;
const TYPES = ['image/png', 'image/jpeg', 'image/webp', 'application/pdf'];

export function checkAttachment(file: File) {
  if (!TYPES.includes(file.type)) return 'Attachments must be PNG, JPEG, WebP or PDF files.';
  if (file.size > MAX_ATTACHMENT_BYTES) return 'Each attachment must be 10 MB or smaller.';
  return '';
}

/** The original name is kept at the end of the path so it can be shown again. */
export const attachmentPath = (ownerId: string, entryId: string, file: File) =>
  `${ownerId}/${entryId}/${crypto.randomUUID()}_${file.name.replace(/[^A-Za-z0-9.-]+/g, '-').slice(-80)}`;
export const attachmentName = (path: string) => path.slice(path.indexOf('_', path.lastIndexOf('/')) + 1);

export async function deleteEntry(entry: Entry) {
  const { error } = await supabase.from('journal_entries').delete().eq('id', entry.id).select('id').single();
  if (error) throw error;
  await removeFiles('journal', entry.attachment_paths);
}
