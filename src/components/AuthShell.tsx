import { BookOpen, ChartCandlestick, ChartLine, Download, FlaskConical, NotebookPen } from 'lucide-react';
import type { ReactNode } from 'react';
import { useBrand } from '../lib/brand';
import { useInstalled } from '../lib/install';
import { askToInstall } from './InstallApp';

const features = [
  { icon: NotebookPen, title: 'Trade journal', text: 'Record every trade with screenshots.' },
  { icon: FlaskConical, title: 'Backtesting', text: 'Test a strategy and measure the results.' },
  { icon: ChartLine, title: 'Market analysis', text: 'Plan the week before the market opens.' },
  { icon: BookOpen, title: 'Trading library', text: 'Keep your study material together.' },
];

// Decorative candles: left edge, wick top, wick bottom, body top, body height, rising.
const candles = [
  [8, 62, 112, 74, 26, 0], [36, 70, 118, 82, 24, 1], [64, 48, 96, 58, 28, 1], [92, 52, 92, 62, 18, 0],
  [120, 34, 86, 42, 32, 1], [148, 38, 76, 46, 18, 0], [176, 22, 70, 30, 28, 1], [204, 28, 64, 36, 16, 0],
  [232, 8, 56, 16, 30, 1], [260, 4, 40, 10, 22, 1],
];

/** Frame for the sign-in and password screens. */
export default function AuthShell({ title, subtitle, children }: { title: string; subtitle?: string; children: ReactNode }) {
  const { name, logo } = useBrand();
  const installed = useInstalled();
  const mark = (
    <span className="flex items-center gap-2.5 font-bold tracking-wide">
      {logo ? <img src={logo} alt="" className="size-9 object-contain" /> : (
        <span className="flex size-9 items-center justify-center rounded-xl bg-accent-btn text-on-accent"><ChartCandlestick className="size-5" aria-hidden /></span>
      )}
      {name}
    </span>
  );
  return (
    <main className="grid min-h-dvh lg:grid-cols-[1.1fr_1fr]">
      <aside className="relative hidden flex-col justify-between gap-8 overflow-hidden bg-linear-to-br from-[#0f766e] via-[#0b4a4a] to-[#08222a] p-10 text-white lg:flex xl:p-14">
        <span className="flex items-center gap-2.5 font-bold tracking-wide">
          <img src={logo || '/icon-192.png'} alt="" className="size-10 rounded-xl object-contain ring-1 ring-white/25" />{name}
        </span>
        <div>
          <p className="max-w-md text-4xl leading-tight font-bold xl:text-5xl">Trade with a plan. Learn from every record.</p>
          <ul className="mt-8 grid gap-3 xl:grid-cols-2">
            {features.map(({ icon: Icon, title: heading, text }) => (
              <li key={heading} className="rounded-2xl border border-white/15 bg-white/8 p-4">
                <Icon className="size-5 text-[#7ff0d4]" aria-hidden />
                <p className="mt-2 text-sm font-semibold">{heading}</p>
                <p className="mt-1 text-sm text-white/75">{text}</p>
              </li>
            ))}
          </ul>
        </div>
        <svg viewBox="0 0 280 124" className="h-28 w-full max-w-lg [@media(max-height:850px)]:hidden" aria-hidden>
          {candles.map(([x, top, bottom, y, height, up]) => (
            <g key={x} fill={up ? '#7ff0d4' : '#ffffff'} opacity={up ? 0.9 : 0.45}>
              <rect x={x + 6} y={top} width="2" height={bottom - top} />
              <rect x={x} y={y} width="14" height={height} rx="2" />
            </g>
          ))}
        </svg>
      </aside>

      <div className="flex flex-col items-center justify-center gap-6 px-4 py-10">
        <div className="lg:hidden">{mark}</div>
        <div className="w-full max-w-sm rounded-2xl border border-line bg-card p-6 shadow-card sm:p-8">
          <h1 className="text-2xl font-bold">{title}</h1>
          {subtitle && <p className="mt-1 text-sm text-muted">{subtitle}</p>}
          <div className="mt-6">{children}</div>
        </div>
        {!installed && (
          <button type="button" onClick={askToInstall} className="inline-flex items-center gap-2 rounded-full border border-line bg-card px-4 py-2 text-sm font-medium hover:border-accent">
            <Download className="size-4 text-accent" aria-hidden /> Download the app
          </button>
        )}
      </div>
    </main>
  );
}
