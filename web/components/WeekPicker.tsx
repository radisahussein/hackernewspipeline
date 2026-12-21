import { day } from "@/lib/format";
import type { SiteData } from "@/lib/types";

const BUTTON = "border border-ink px-3 py-1 text-sm hover:bg-rule disabled:cursor-not-allowed disabled:opacity-40 disabled:hover:bg-transparent";

export function WeekPicker({ data, week, latest, onWeek }: { data: SiteData; week: string; latest: string; onWeek: (w: string) => void }) {
  const i = data.scored.indexOf(week);
  return (
    <div className="flex flex-wrap items-center gap-2 text-sm">
      <button type="button" className={BUTTON} disabled={i === 0} onClick={() => onWeek(data.scored[i - 1])} aria-label="Previous week">←</button>
      <label className="flex items-center gap-2">
        <span className="text-muted">Week of</span>
        <select value={week} onChange={(e) => onWeek(e.target.value)} className="border border-ink bg-paper px-2 py-1">
          {[...data.scored].reverse().map((w) => (
            <option key={w} value={w}>{day(w)}{w === latest ? " (latest)" : ""}</option>
          ))}
        </select>
      </label>
      <button type="button" className={BUTTON} disabled={i === data.scored.length - 1} onClick={() => onWeek(data.scored[i + 1])} aria-label="Next week">→</button>
    </div>
  );
}
