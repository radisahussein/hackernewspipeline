import type { TopStory, TrendSeries } from "@/lib/derive";
import { day, plural, storyUrl } from "@/lib/format";

export function NumbersTable({ weeks, series }: { weeks: string[]; series: TrendSeries[] }) {
  return (
    <details className="mt-4">
      <summary className="cursor-pointer text-sm">Numbers behind this chart</summary>
      <div className="mt-2 max-h-80 overflow-auto" tabIndex={0} aria-label="Numbers behind the chart, scrolls">
        <table className="num w-full text-sm">
          <thead className="sticky top-0 bg-paper text-left">
            <tr>
              <th scope="col" className="py-1">Week of</th>
              {series.map((s) => <th key={s.keyword} scope="col" className="text-right">{s.keyword}</th>)}
            </tr>
          </thead>
          <tbody>
            {[...weeks.keys()].reverse().map((i) => (
              <tr key={weeks[i]} className="border-t border-rule">
                <th scope="row" className="py-1 text-left font-normal">{day(weeks[i])}</th>
                {series.map((s) => <td key={s.keyword} className="text-right">{s.stories[i]}</td>)}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </details>
  );
}

export function TopStories({ stories, keywords }: { stories: TopStory[]; keywords: string[] }) {
  return (
    <>
      <h3 className="head mt-10 text-xl font-semibold">Top stories</h3>
      <p className="mt-1 text-sm text-muted">Most points in this period, for {keywords.join(", ")}.</p>
      <ol className="mt-4 space-y-4">
        {stories.map((s) => (
          <li key={s.id}>
            <a href={storyUrl(s.id)}>{s.title}</a>
            <br />
            <span className="num text-sm text-muted">
              {plural(s.score, "point", "points")} · {plural(s.comments, "comment", "comments")} · {day(s.day)} · {s.keywords.join(", ")}
            </span>
          </li>
        ))}
      </ol>
    </>
  );
}
