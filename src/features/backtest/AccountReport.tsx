// The two account views of a project report: a prop firm challenge and the trader's own money.
import { lazy, Suspense, useMemo, useState } from 'react';
import { signed } from '../../components/tradeViews';
import { Card, Input, Spinner } from '../../components/ui';
import { monthsFrom, personalAccount, reportStart } from '../../lib/account';
import { simulate } from '../../lib/propfirm';
import { formatDate } from '../../lib/supabase';
import { useAuth } from '../auth';
import { tone } from '../records';
import { MONTHS, type Project, type Row } from './data';
import { ChallengeCard, useFirms } from './prop';

const RChart = lazy(() => import('../RChart'));
const money = (n: number) => `${n < 0 ? '−' : ''}$${Math.abs(n).toLocaleString('en-US', { maximumFractionDigits: 2 })}`;
const monthName = (key: string) => `${MONTHS[Number(key.slice(5)) - 1]} ${key.slice(0, 4)}`;

type Line = { key: string; detail: string; value: string; color?: string; balance: string };

function MonthByMonth({ title, lines }: { title: string; lines: Line[] }) {
  return (
    <Card title={title}>
      <ul className="divide-y divide-line">
        {lines.map((line) => (
          <li key={line.key} className="flex items-center justify-between gap-3 py-2.5 first:pt-0 last:pb-0">
            <div className="min-w-0">
              <p className="text-sm font-medium">{monthName(line.key)}</p>
              <p className="text-xs text-muted">{line.detail}</p>
            </div>
            <div className="shrink-0 text-right tabular-nums">
              <p className={`text-sm font-semibold ${line.color ?? ''}`}>{line.value}</p>
              <p className="text-xs text-muted">{line.balance}</p>
            </div>
          </li>
        ))}
      </ul>
    </Card>
  );
}

function PropFirm({ project, rows, onFirm }: { project: Project; rows: Row[]; onFirm: (id: string | null) => void }) {
  const owner = useAuth().profile!.id;
  const { firms } = useFirms(owner);
  const firm = firms?.find((f) => f.id === project.prop_firm_id);
  const lines = !firm ? [] : monthsFrom(project.start_date, rows).map((key) => {
    // The standing at the end of the month, by replaying everything up to it.
    const until = simulate(firm, rows.filter((t) => t.trade_date.slice(0, 7) <= key));
    const phase = until.phases.at(-1)!;
    const count = rows.filter((t) => t.trade_date.startsWith(key)).length;
    const state = until.status === 'failed' ? 'Failed' : until.status === 'passed' ? 'Passed' : phase.label;
    return {
      key, detail: `${count} ${count === 1 ? 'trade' : 'trades'} · ${state}`,
      value: money(until.balance), color: tone(until.balance - Number(firm.account_size)), balance: 'phase balance',
    };
  });
  return (
    <>
      <ChallengeCard owner={owner} projectId={project.id} firmId={project.prop_firm_id ?? null} rows={rows} onChange={onFirm} />
      {firm && <MonthByMonth title="Prop firm, month by month" lines={lines} />}
    </>
  );
}

// Remembered per project on this device.
function savedSettings(id: string) {
  try {
    const value = JSON.parse(localStorage.getItem(`personal-account-${id}`) ?? '{}') as { size?: string; risk?: string };
    return { size: value.size ?? '10000', risk: value.risk ?? '1' };
  } catch {
    return { size: '10000', risk: '1' };
  }
}

function Personal({ project, rows }: { project: Project; rows: Row[] }) {
  const { theme } = useAuth().profile!;
  const [settings, setSettings] = useState(() => savedSettings(project.id));
  const size = Number(settings.size);
  const risk = Number(settings.risk);
  const valid = size > 0 && risk > 0 && risk <= 100;
  const account = useMemo(() => (valid ? personalAccount(rows, project.start_date, size, risk) : null), [rows, project.start_date, size, risk, valid]);

  function change(name: 'size' | 'risk', value: string) {
    const next = { ...settings, [name]: value };
    setSettings(next);
    try { localStorage.setItem(`personal-account-${project.id}`, JSON.stringify(next)); } catch { /* preference only */ }
  }

  return (
    <>
      <Card title="Personal account">
        <div className="grid grid-cols-2 gap-3 sm:max-w-md">
          <Input label="Starting balance ($)" type="number" inputMode="decimal" min="1" value={settings.size} onChange={(e) => change('size', e.target.value)} />
          <Input label="Risk per trade (%)" type="number" inputMode="decimal" min="0.1" max="100" step="0.1" value={settings.risk} onChange={(e) => change('risk', e.target.value)} />
        </div>
        {!account ? <p className="mt-3 text-sm text-danger">Enter a balance and a risk above zero.</p> : (
          <>
            <dl className="mt-3 grid grid-cols-2 gap-2 lg:grid-cols-4">
              {[['Balance now', money(account.balance), ''], ['Profit', money(account.profit), tone(account.profit)],
                ['Return', `${account.returnPct > 0 ? '+' : ''}${account.returnPct}%`, tone(account.profit)],
                ['Largest drawdown', `${money(account.drawdown)} (${account.drawdownPct}%)`, '']].map(([label, value, color]) => (
                <div key={label} className="min-w-0 rounded-lg bg-bg p-3">
                  <dt className="text-xs text-muted">{label}</dt>
                  <dd className={`font-semibold break-words tabular-nums ${color}`}>{value}</dd>
                </div>
              ))}
            </dl>
            <p className="mt-3 text-xs text-muted">Each trade risks {money(account.risk)}, the same amount every time.</p>
          </>
        )}
      </Card>
      {account && (
        <>
          {account.points.length > 1 && (
            <Card title={`Balance since ${formatDate(reportStart(project.start_date, rows))}`}>
              <Suspense fallback={<Spinner />}><RChart points={account.points} theme={theme} base={size} format={money} label="Balance" /></Suspense>
            </Card>
          )}
          <MonthByMonth title="Personal account, month by month" lines={account.months.map((m) => ({
            key: m.key, detail: `${m.trades} ${m.trades === 1 ? 'trade' : 'trades'} · ${signed(m.r)}`,
            value: money(m.profit), color: tone(m.profit), balance: money(m.balance),
          }))} />
        </>
      )}
    </>
  );
}

export default function AccountReport({ project, rows, onFirm }: { project: Project; rows: Row[]; onFirm: (id: string | null) => void }) {
  const [account, setAccount] = useState<'prop' | 'personal'>('prop');
  const last = rows.reduce((day, t) => (t.trade_date > day ? t.trade_date : day), '');
  return (
    <div className="grid grid-cols-[minmax(0,1fr)] gap-3">
      <p className="text-sm text-muted">
        Report from <span className="font-medium text-text">{formatDate(reportStart(project.start_date, rows))}</span>
        {last ? <> to <span className="font-medium text-text">{formatDate(last)}</span></> : ', the backtest start date'}.
      </p>
      <div className="grid grid-cols-2 gap-1 rounded-xl border border-line bg-card p-1 sm:w-96" role="group" aria-label="Account">
        {([['prop', 'Prop firm'], ['personal', 'Personal account']] as const).map(([value, label]) => (
          <button key={value} type="button" aria-pressed={account === value} onClick={() => setAccount(value)}
            className={`h-10 rounded-lg text-sm font-medium md:h-8 ${account === value ? 'bg-accent-btn text-on-accent' : 'text-muted hover:text-text'}`}>
            {label}
          </button>
        ))}
      </div>
      {account === 'prop' ? <PropFirm project={project} rows={rows} onFirm={onFirm} /> : <Personal project={project} rows={rows} />}
    </div>
  );
}
