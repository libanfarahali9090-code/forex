import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { Badge, Button, Card, Empty, ErrorNote, Input, Modal, PageHeader, Select, Spinner, useToast } from '../components/ui';
import { formatDate, supabase, type Profile } from '../lib/supabase';
import { Link } from 'react-router-dom';

const PAGE = 10;

async function updateTrader(t: Profile) {
  const { error } = await supabase.rpc('admin_update_trader', {
    target: t.id, new_full_name: t.full_name, new_status: t.status, new_can_share: t.can_share_analysis,
  });
  return error?.message ?? '';
}

function CreateTrader({ onClose, onDone }: { onClose: () => void; onDone: () => void }) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  async function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const body = Object.fromEntries(new FormData(e.currentTarget));
    setBusy(true);
    setError('');
    const { error } = await supabase.functions.invoke('create-trader', { body });
    setBusy(false);
    if (!error) return onDone();
    const response = (error as { context?: unknown }).context;
    const detail = response instanceof Response ? await response.json().catch(() => null) : null;
    setError(detail?.error ?? 'Could not create the account. Check that the create-trader function is deployed.');
  }

  return (
    <Modal title="Create trader" onClose={onClose}>
      <form onSubmit={submit} className="grid gap-4">
        <Input label="Full name" name="full_name" maxLength={120} required />
        <Input label="Email" name="email" type="email" autoComplete="off" required />
        <Input label="Temporary password" name="password" type="text" autoComplete="off" minLength={10} required
          hint="At least 10 characters. Share it privately and ask the trader to change it." />
        <ErrorNote>{error}</ErrorNote>
        <div className="flex justify-end gap-2">
          <Button variant="secondary" onClick={onClose}>Cancel</Button>
          <Button type="submit" busy={busy}>Create account</Button>
        </div>
      </form>
    </Modal>
  );
}

function EditTrader({ trader, onClose, onDone }: { trader: Profile; onClose: () => void; onDone: () => void }) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  async function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const form = new FormData(e.currentTarget);
    setBusy(true);
    const message = await updateTrader({
      ...trader,
      full_name: String(form.get('full_name')).trim(),
      can_share_analysis: form.get('can_share') === 'yes',
    });
    setBusy(false);
    if (message) setError(message);
    else onDone();
  }

  return (
    <Modal title="Trader profile" onClose={onClose}>
      <dl className="mb-4 grid grid-cols-[auto_1fr] gap-x-4 gap-y-1 text-sm">
        <dt className="text-muted">Email</dt><dd className="break-all">{trader.email}</dd>
        <dt className="text-muted">Phone</dt><dd>{trader.phone || 'Not provided'}</dd>
        <dt className="text-muted">Time zone</dt><dd>{trader.timezone}</dd>
        <dt className="text-muted">Joined</dt><dd>{formatDate(trader.created_at)}</dd>
      </dl>
      <form onSubmit={submit} className="grid gap-4">
        <Input label="Full name" name="full_name" defaultValue={trader.full_name} maxLength={120} required />
        <Select label="May share market analysis" name="can_share" defaultValue={trader.can_share_analysis ? 'yes' : 'no'}>
          <option value="yes">Yes</option>
          <option value="no">No</option>
        </Select>
        <ErrorNote>{error}</ErrorNote>
        <div className="flex justify-end gap-2">
          <Button variant="secondary" onClick={onClose}>Cancel</Button>
          <Button type="submit" busy={busy}>Save</Button>
        </div>
      </form>
    </Modal>
  );
}

export default function TradersPage() {
  const toast = useToast();
  const [search, setSearch] = useState('');
  const [status, setStatus] = useState('');
  const [page, setPage] = useState(0);
  const [rows, setRows] = useState<Profile[]>();
  const [total, setTotal] = useState(0);
  const [error, setError] = useState('');
  const [creating, setCreating] = useState(false);
  const [editing, setEditing] = useState<Profile>();
  const [confirming, setConfirming] = useState<Profile>();
  const [busy, setBusy] = useState(false);
  const [version, setVersion] = useState(0);

  const load = useCallback(async (isStale: () => boolean) => {
    let query = supabase.from('profiles').select('*', { count: 'exact' }).eq('role', 'trader');
    if (status) query = query.eq('status', status);
    // Strip characters that have meaning in PostgREST filter syntax.
    const term = search.replace(/[,()*%\\"]/g, ' ').trim();
    if (term) query = query.or(`full_name.ilike.%${term}%,email.ilike.%${term}%`);
    const { data, count, error } = await query
      .order('created_at', { ascending: false }).range(page * PAGE, page * PAGE + PAGE - 1);
    if (isStale()) return;
    setError(error ? 'Could not load traders.' : '');
    setRows((data as Profile[] | null) ?? []);
    setTotal(count ?? 0);
  }, [search, status, page]);

  useEffect(() => {
    let stale = false;
    void load(() => stale);
    return () => { stale = true; };
  }, [load, version]);

  const done = (message: string) => {
    setCreating(false);
    setEditing(undefined);
    setConfirming(undefined);
    setVersion((v) => v + 1);
    toast(message);
  };

  async function toggleStatus(trader: Profile) {
    setBusy(true);
    const next = trader.status === 'active' ? 'suspended' : 'active';
    const message = await updateTrader({ ...trader, status: next });
    setBusy(false);
    if (message) { setConfirming(undefined); setError(message); }
    else done(next === 'active' ? 'Account activated' : 'Account suspended');
  }

  return (
    <>
      <PageHeader title="Trader Management" action={<Button onClick={() => setCreating(true)}>Create trader</Button>} />
      <Card>
        <div className="mb-4 grid gap-3 sm:grid-cols-[1fr_12rem]">
          <Input label="Search" type="search" placeholder="Name or email" value={search}
            onChange={(e) => { setSearch(e.target.value); setPage(0); }} />
          <Select label="Status" value={status} onChange={(e) => { setStatus(e.target.value); setPage(0); }}>
            <option value="">All</option>
            <option value="active">Active</option>
            <option value="suspended">Suspended</option>
            <option value="pending">Pending</option>
          </Select>
        </div>
        <ErrorNote>{error}</ErrorNote>
        {!rows ? <Spinner /> : rows.length === 0 ? (
          <Empty>{search || status ? 'No traders match these filters.' : 'No traders yet. Create the first account.'}</Empty>
        ) : (
          <ul className="divide-y divide-line">
            {rows.map((t) => (
              <li key={t.id} className="flex flex-col gap-3 py-3 md:flex-row md:items-center">
                <div className="min-w-0 flex-1">
                  <p className="truncate text-sm font-medium">{t.full_name || 'Unnamed'}</p>
                  <p className="truncate text-sm text-muted">{t.email}</p>
                </div>
                <div className="flex items-center gap-3 md:w-56">
                  <Badge status={t.status} />
                  <span className="text-xs text-muted">{formatDate(t.created_at)}</span>
                </div>
                <div className="grid grid-cols-3 gap-2 md:flex">
                  <Link to={`/live?trader=${t.id}`} className="inline-flex h-11 items-center justify-center rounded-md border border-line bg-card px-3 text-sm font-medium whitespace-nowrap hover:bg-bg-2 md:h-9">Prop firm</Link>
                  <Button variant="secondary" onClick={() => setEditing(t)}>View / edit</Button>
                  <Button variant={t.status === 'active' ? 'danger' : 'secondary'} className="md:w-24" onClick={() => setConfirming(t)}>
                    {t.status === 'active' ? 'Suspend' : 'Activate'}
                  </Button>
                </div>
              </li>
            ))}
          </ul>
        )}
        {total > PAGE && (
          <div className="mt-4 flex items-center justify-between gap-3 text-sm">
            <Button variant="secondary" disabled={page === 0} onClick={() => setPage(page - 1)}>Previous</Button>
            <span className="text-muted">Page {page + 1} of {Math.ceil(total / PAGE)}</span>
            <Button variant="secondary" disabled={(page + 1) * PAGE >= total} onClick={() => setPage(page + 1)}>Next</Button>
          </div>
        )}
      </Card>

      {creating && <CreateTrader onClose={() => setCreating(false)} onDone={() => done('Trader account created')} />}
      {editing && <EditTrader trader={editing} onClose={() => setEditing(undefined)} onDone={() => done('Trader updated')} />}
      {confirming && (
        <Modal title={confirming.status === 'active' ? 'Suspend account?' : 'Activate account?'} onClose={() => setConfirming(undefined)}>
          <p className="mb-4 text-sm text-muted">
            {confirming.full_name || confirming.email}{' '}
            {confirming.status === 'active'
              ? 'will immediately lose access to all records and files until reactivated.'
              : 'will be able to access their workspace again.'}
          </p>
          <div className="flex justify-end gap-2">
            <Button variant="secondary" onClick={() => setConfirming(undefined)}>Cancel</Button>
            <Button busy={busy} onClick={() => toggleStatus(confirming)}>Confirm</Button>
          </div>
        </Modal>
      )}
    </>
  );
}
