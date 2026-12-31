// Files in private storage buckets. Every path starts with a folder the database rules check.
import { supabase } from './supabase';

export async function signedLinks(bucket: string, paths: string[]): Promise<Record<string, string>> {
  if (!paths.length) return {};
  const { data, error } = await supabase.storage.from(bucket).createSignedUrls(paths, 3600);
  if (error) throw error;
  return Object.fromEntries(data.map((d) => [d.path, d.signedUrl] as [string, string]));
}

export async function upload(bucket: string, path: string, file: File) {
  const { error } = await supabase.storage.from(bucket).upload(path, file, { contentType: file.type });
  if (error) throw error;
  return path;
}

export async function removeFiles(bucket: string, paths: (string | null)[]) {
  const found = paths.filter((p): p is string => Boolean(p));
  if (found.length) await supabase.storage.from(bucket).remove(found);
}
