import { BaselineSeries, ColorType, createChart } from 'lightweight-charts';
import { useEffect, useRef } from 'react';

export default function RChart({ points, theme }: { points: { time: string; value: number }[]; theme: string }) {
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const style = getComputedStyle(document.documentElement);
    const color = (name: string) => style.getPropertyValue(name).trim();
    const chart = createChart(ref.current!, {
      autoSize: true,
      layout: { background: { type: ColorType.Solid, color: 'transparent' }, textColor: color('--muted') },
      grid: { vertLines: { visible: false }, horzLines: { color: color('--line') } },
      rightPriceScale: { borderVisible: false },
      timeScale: { borderVisible: false },
      // Let touch users scroll the page past the chart.
      handleScroll: false,
      handleScale: false,
    });
    const series = chart.addSeries(BaselineSeries, {
      baseValue: { type: 'price', price: 0 },
      topLineColor: color('--accent'),
      bottomLineColor: color('--danger'),
      topFillColor1: `${color('--accent')}40`,
      topFillColor2: `${color('--accent')}05`,
      bottomFillColor1: `${color('--danger')}05`,
      bottomFillColor2: `${color('--danger')}40`,
      priceFormat: { type: 'custom', formatter: (v: number) => `${v.toFixed(1)}R`, minMove: 0.01 },
      pointMarkersVisible: points.length < 40,
    });
    series.setData(points);
    chart.timeScale().fitContent();
    return () => chart.remove();
  }, [points, theme]);

  return <div ref={ref} className="h-56 w-full min-w-0 md:h-72" role="img" aria-label={`Cumulative R, currently ${points.at(-1)?.value ?? 0}R`} />;
}
