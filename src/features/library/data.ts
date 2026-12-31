import { removeFiles, upload } from '../../lib/files';
import { supabase } from '../../lib/supabase';
import { IMAGE_TYPES, MAX_IMAGE_BYTES } from '../journal/data';

export const STATUSES = { to_read: 'To read', reading: 'Reading', finished: 'Finished' };
export const NOTE_KINDS = { note: 'Chapter note', highlight: 'Highlight', summary: 'Summary', bookmark: 'Bookmark' };
export type Status = keyof typeof STATUSES;
export type NoteKind = keyof typeof NOTE_KINDS;

export type Progress = { book_id: string; status: Status; progress: number };
export type Book = {
  id: string;
  owner_id: string;
  is_shared: boolean;
  title: string;
  author: string | null;
  category_id: string | null;
  description: string | null;
  file_path: string | null;
  cover_path: string | null;
  categories?: { name: string } | null;
  /** Row level security returns only the signed-in user's progress. */
  reading_progress?: Progress[];
};
export type Note = {
  id: string;
  book_id: string;
  kind: NoteKind;
  chapter: string | null;
  page: number | null;
  body: string;
  updated_at: string;
  books?: { title: string } | null;
};
export type Resource = { id: string; title: string; body: string | null; url: string | null };

export const MAX_PDF_BYTES = 50 * 1024 * 1024;

export function checkPdf(file: File) {
  if (file.type !== 'application/pdf') return 'The book file must be a PDF.';
  if (file.size > MAX_PDF_BYTES) return 'The PDF must be 50 MB or smaller.';
  return '';
}

export function checkCover(file: File) {
  if (!IMAGE_TYPES[file.type]) return 'The cover must be a PNG, JPEG or WebP image.';
  if (file.size > MAX_IMAGE_BYTES) return 'The cover must be 5 MB or smaller.';
  return '';
}

/** Uploads a PDF or cover, records it on the book, then deletes the file it replaced. */
export async function setBookFile(book: Book, column: 'file_path' | 'cover_path', file: File) {
  const folder = book.is_shared ? 'shared' : book.owner_id;
  const extension = column === 'file_path' ? 'pdf' : IMAGE_TYPES[file.type];
  const path = await upload('library', `${folder}/${book.id}/${crypto.randomUUID()}.${extension}`, file);
  const { error } = await supabase.from('books').update({ [column]: path }).eq('id', book.id).select('id').single();
  if (error) {
    await removeFiles('library', [path]);
    throw error;
  }
  await removeFiles('library', [book[column]]);
}

export async function deleteBook(book: Book) {
  const { error } = await supabase.from('books').delete().eq('id', book.id).select('id').single();
  if (error) throw error;
  await removeFiles('library', [book.file_path, book.cover_path]);
}
