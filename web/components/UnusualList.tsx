import { day, plural, storyUrl, typical } from "@/lib/format";
import { flagsOf } from "@/lib/headlines";
import type { SiteData } from "@/lib/types";

export function UnusualList({ data, week, category }: { data: SiteData; week: string; category: string }) {
  const flags = flagsOf(data, week, category);
  if (flags.length === 0) return <p className="mt-4">Nothing unusual that week: every keyword is within its normal range.</p>;
  return (
    <ul className="mt-4 space-y-5">
      {flags.map((f) => {
        const k = data.keywords[f.keyword];
        const s = f.story === null ? null : data.storyIndex[f.story];
        return (
          <li key={f.keyword} className="border-t-[1.5px] border-ink pt-3">
            <p>
              <span className="head text-lg font-semibold">{f.keyword}</span>{" "}
              <span className="ml-1 border border-ink px-1.5 py-0.5 text-xs">{k.category}</span>{" "}
              <span className={`ml-1 text-xs font-semibold ${f.z > 0 ? "text-rise" : "text-fall"}`}>{f.z > 0 ? "Up" : "Down"}</span>
            </p>
            <p className="num text-sm">
              {plural(k.stories[data.weeks.indexOf(week)], "story", "stories")} that week vs {typical(f.typical)} in a typical week
            </p>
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
  );
}
