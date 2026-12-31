type Slice = { label: string; value: number; color: string };

/** Ring chart with the total in the middle and a legend that carries the figures. */
export default function Donut({ slices, caption }: { slices: Slice[]; caption: string }) {
  const total = slices.reduce((sum, s) => sum + s.value, 0);
  let used = 0;
  return (
    <div className="flex flex-wrap items-center justify-center gap-5">
      <div className="relative size-36 shrink-0">
        <svg viewBox="0 0 36 36" className="size-full -rotate-90" aria-hidden>
          <circle cx="18" cy="18" r="15" fill="none" strokeWidth="5" className="stroke-line" />
          {total > 0 && slices.filter((s) => s.value > 0).map((s) => {
            const share = (s.value / total) * 100;
            const offset = -used;
            used += share;
            return <circle key={s.label} cx="18" cy="18" r="15" fill="none" strokeWidth="5" pathLength="100"
              stroke={s.color} strokeDasharray={`${share} ${100 - share}`} strokeDashoffset={offset} />;
          })}
        </svg>
        <div className="absolute inset-0 flex flex-col items-center justify-center">
          <span className="text-2xl font-semibold tabular-nums">{total}</span>
          <span className="text-xs text-muted">{caption}</span>
        </div>
      </div>
      <ul className="grid min-w-32 flex-1 gap-2 text-sm">
        {slices.map((s) => (
          <li key={s.label} className="flex items-center gap-2">
            <span className="size-2.5 shrink-0 rounded-full" style={{ background: s.color }} aria-hidden />
            <span className="text-muted">{s.label}</span>
            <span className="ml-auto font-medium tabular-nums">{s.value}</span>
          </li>
        ))}
      </ul>
    </div>
  );
}
