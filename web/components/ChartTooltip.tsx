import type { TrendSeries } from "@/lib/derive";
import { day } from "@/lib/format";

export function ChartTooltip({ weeks, index, series, colours, left }: {
  weeks: string[]; index: number; series: TrendSeries[]; colours: string[]; left: number;
}) {
  const last = weeks.length - 1;
  return (
    <div role="status" className="num pointer-events-none absolute top-10 border border-ink bg-paper px-3 py-2 text-xs shadow"
      style={{ left, transform: index > last / 2 ? "translateX(calc(-100% - 12px))" : "translateX(12px)" }}>
      <p className="font-semibold">Week of {day(weeks[index])}{index === last ? " (in progress)" : ""}</p>
      {series.map((s, k) => (
        <p key={s.keyword} style={{ color: colours[k] }}>{s.keyword}: {s.stories[index]} stories, hype {Math.round(s.hype[index])}</p>
      ))}
    </div>
  );
}
