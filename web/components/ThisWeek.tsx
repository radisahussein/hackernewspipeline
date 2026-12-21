import { movers } from "@/lib/derive";
import { day, plural, storyUrl } from "@/lib/format";
import type { SiteData } from "@/lib/types";
import { MoversChart } from "./MoversChart";

export function Section({ id, title, children, aside }: { id: string; title: string; children: React.ReactNode; aside?: React.ReactNode }) {
  return (
    <section id={id} className="scroll-mt-20 pt-12">
      <div className="flex flex-wrap items-end justify-between gap-4 border-b border-rule pb-3">
        <h2 className="head text-3xl font-semibold">{title}</h2>
        {aside}
      </div>
      <div className="pt-6">{children}</div>
    </section>
  );
}

function WeekPicker({ data, week, latest, onWeek }: { data: SiteData; week: string; latest: string; onWeek: (w: string) => void }) {
  const i = data.scored.indexOf(week);
  const step = (by: number) => onWeek(data.scored[i + by]);
  const btn = "border border-ink px-3 py-1 text-sm hover:bg-rule disabled:cursor-not-allowed disabled:opacity-40 disabled:hover:bg-transparent";
  return (
    <div className="flex flex-wrap items-center gap-2 text-sm">
      <button type="button" className={btn} disabled={i === 0} onClick={() => step(-1)} aria-label="Previous week">←</button>
      <label className="flex items-center gap-2">
        <span className="text-muted">Week of</span>
        <select
          value={week}
          onChange={(e) => onWeek(e.target.value)}
          className="border border-ink bg-paper px-2 py-1"
        >
          {[...data.scored].reverse().map((w) => (
            <option key={w} value={w}>
              {day(w)}
              {w === latest ? " (latest)" : ""}
            </option>
          ))}
        </select>
      </label>
      <button type="button" className={btn} disabled={i === data.scored.length - 1} onClick={() => step(1)} aria-label="Next week">→</button>
    </div>
  );
}

export function ThisWeek({ data, week, latest, category, onWeek }: {
  data: SiteData; week: string; latest: string; category: string; onWeek: (w: string) => void;
}) {
  const flags = (data.flags[week] ?? []).filter((f) => category === "All" || data.keywords[f.keyword].category === category);
  const moved = movers(data, week, category);
  return (
    <Section id="this-week" title={week === latest ? `This week: ${day(week)}` : `Week of ${day(week)}`}
      aside={<WeekPicker data={data} week={week} latest={latest} onWeek={onWeek} />}>
      <div className="grid gap-10 lg:grid-cols-2">
        <div>
          <h3 className="head text-xl font-semibold">Unusual that week</h3>
          <p className="mt-1 text-sm text-muted">Keywords with far more or far fewer stories than in a typical week.</p>
          {flags.length === 0 && <p className="mt-4">Nothing unusual that week: every keyword is within its normal range.</p>}
          <ul className="mt-4 space-y-5">
            {flags.map((f) => {
              const k = data.keywords[f.keyword];
              const stories = k.stories[data.weeks.indexOf(week)];
              const typical = f.typical >= 1 ? `about ${Math.round(f.typical)}` : "fewer than 1";
              const s = f.story === null ? null : data.storyIndex[f.story];
              return (
                <li key={f.keyword} className="border-t-[1.5px] border-ink pt-3">
                  <p>
                    <span className="head text-lg font-semibold">{f.keyword}</span>{" "}
                    <span className="ml-1 border border-ink px-1.5 py-0.5 text-xs">{k.category}</span>{" "}
                    <span className={`ml-1 text-xs font-semibold ${f.z > 0 ? "text-rise" : "text-fall"}`}>{f.z > 0 ? "trending" : "crashing"}</span>
                  </p>
                  <p className="num text-sm">{plural(stories, "story", "stories")} that week vs {typical} in a typical week</p>
                  {s && (
                    <p className="mt-2">
                      <a href={storyUrl(s.id)}>{s.title}</a>
                      <br />
                      <span className="num text-sm text-muted">
                        {plural(s.score, "point", "points")} · {plural(s.comments, "comment", "comments")} · {day(s.day)}
                      </span>
                    </p>
                  )}
                </li>
              );
            })}
          </ul>
        </div>
        <div>
          <h3 className="head text-xl font-semibold">Biggest movers</h3>
          <p className="mt-1 text-sm text-muted">Change in stories vs last week. Keywords with fewer than 5 stories in both weeks are left out.</p>
          {moved.length === 0 ? (
            <p className="mt-4">No keyword with 5 or more stories changed that week.</p>
          ) : (
            <MoversChart movers={moved} />
          )}
        </div>
      </div>
    </Section>
  );
}
