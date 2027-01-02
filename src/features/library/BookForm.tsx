import { useEffect, useState, type FormEvent } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { plainLink, TextArea } from '../../components/research';
import { Button, Card, Empty, ErrorNote, Input, PageHeader, Select, Spinner, useToast } from '../../components/ui';
import { supabase } from '../../lib/supabase';
import { useAuth } from '../auth';
import { checkCover, checkPdf, setBookFile, type Book } from './data';

const fileInput = 'min-h-11 w-full min-w-0 text-sm font-normal text-muted file:mr-3 file:h-11 file:rounded-md file:border file:border-line file:bg-bg-2 file:px-3 file:text-text md:file:h-9';

function Editor({ book, categories }: { book: Book | null; categories: { id: string; name: string }[] }) {
  const profile = useAuth().profile!;
  const navigate = useNavigate();
  const toast = useToast();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [pdf, setPdf] = useState<File>();
  const [cover, setCover] = useState<File>();
  // Set once the row exists, so a retry after a failed upload does not create a second book.
  const [saved, setSaved] = useState<Book | null>(book);

  function pick(input: HTMLInputElement, check: (f: File) => string, keep: (f?: File) => void) {
    const file = input.files?.[0];
    const problem = file ? check(file) : '';
    setError(problem);
    if (problem) input.value = '';
    keep(problem ? undefined : file);
  }

  async function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const form = new FormData(e.currentTarget);
    const text = (name: string) => String(form.get(name) ?? '').trim() || null;
    if (!text('title')) return setError('Enter a title.');
    const row = { title: text('title'), author: text('author'), category_id: text('category_id'), description: text('description') };
    setBusy(true);
    setError('');
    const result = saved
      ? await supabase.from('books').update(row).eq('id', saved.id).select('*').single()
      : await supabase.from('books').insert({ ...row, is_shared: form.get('is_shared') === 'on' }).select('*').single();
    if (result.error) {
      setBusy(false);
      return setError(result.error.message);
    }
    const current = result.data as Book;
    setSaved(current);
    try {
      if (pdf) await setBookFile(current, 'file_path', pdf);
      if (cover) await setBookFile(current, 'cover_path', cover);
    } catch {
      setBusy(false);
      return setError('The details were saved, but a file did not upload. Check your connection and save again.');
    }
    toast('Book saved');
    navigate(`/library/${current.id}`, { replace: true });
  }

  return (
    <form onSubmit={submit} className="grid gap-4">
      <Card>
        <div className="grid gap-4 sm:grid-cols-2">
          <Input label="Title" name="title" defaultValue={book?.title} maxLength={200} required />
          <Input label="Author" name="author" defaultValue={book?.author ?? ''} maxLength={200} />
          <Select label="Category" name="category_id" defaultValue={book?.category_id ?? ''}>
            <option value="">None</option>{categories.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
          </Select>
          <div className="sm:col-span-2"><TextArea label="Description" name="description" defaultValue={book?.description ?? ''} /></div>
          <label className="grid min-w-0 content-start gap-1.5 text-sm font-medium">
            Book file (PDF)
            <input type="file" accept="application/pdf" className={fileInput} onChange={(e) => pick(e.target, checkPdf, setPdf)} />
            <span className="text-xs font-normal text-muted">Up to 50 MB.{book?.file_path && ' Choosing a file replaces the current one.'}</span>
          </label>
          <label className="grid min-w-0 content-start gap-1.5 text-sm font-medium">
            Cover image
            <input type="file" accept="image/png,image/jpeg,image/webp" className={fileInput} onChange={(e) => pick(e.target, checkCover, setCover)} />
            <span className="text-xs font-normal text-muted">PNG, JPEG or WebP, up to 5 MB.{book?.cover_path && ' Choosing a file replaces the current one.'}</span>
          </label>
          {!book && profile.role === 'admin' && (
            <label className="flex min-h-11 items-center gap-2 text-sm sm:col-span-2">
              <input type="checkbox" name="is_shared" className="size-4" disabled={Boolean(saved)} />
              Share with all traders (cannot be changed later)
            </label>
          )}
        </div>
      </Card>
      <ErrorNote>{error}</ErrorNote>
      <div className="flex justify-end gap-2">
        <Link to={book ? `/library/${book.id}` : '/library?view=books'} className={plainLink}>Cancel</Link>
        <Button type="submit" busy={busy}>Save book</Button>
      </div>
    </form>
  );
}

export default function BookFormPage() {
  const { id } = useParams();
  const profile = useAuth().profile!;
  const [data, setData] = useState<{ book: Book | null; categories: { id: string; name: string }[] }>();
  const [error, setError] = useState('');

  useEffect(() => {
    void Promise.all([
      id ? supabase.from('books').select('*').eq('id', id).maybeSingle() : Promise.resolve({ data: null, error: null }),
      supabase.from('categories').select('id, name').eq('kind', 'library').order('name'),
    ]).then(([b, c]) => {
      const book = b.data as Book | null;
      const editable = !id || (book && (book.is_shared ? profile.role === 'admin' : book.owner_id === profile.id));
      if (b.error || c.error || !editable) return setError('Book not found, or you cannot edit it.');
      setData({ book, categories: c.data ?? [] });
    });
  }, [id, profile.id, profile.role]);

  return (
    <>
      <PageHeader title={id ? 'Edit book' : 'Add book'} />
      {error ? <Empty>{error}</Empty> : data ? <Editor {...data} /> : <Spinner />}
    </>
  );
}
