import { movers } from "@/lib/derive";
import { day } from "@/lib/format";
import { weekHeadline, weekNumbers } from "@/lib/headlines";
import type { SiteData } from "@/lib/types";
import { HeadlineNumbers } from "./HeadlineNumbers";
import { MoversChart } from "./MoversChart";
import { Section } from "./Section";
import { UnusualList } from "./UnusualList";
import { WeekPicker } from "./WeekPicker";

export function ThisWeek({ data, week, latest, category, onWeek }: {
  data: SiteData; week: string; latest: string; category: string; onWeek: (w: string) => void;
}) {
  const { headline, summary } = weekHeadline(data, week, category);
  const moved = movers(data, week, category);
  return (
    <Section id="this-week" kicker={`${week === latest ? "This week · " : ""}Week of ${day(week)}`} title={headline} summary={summary}
      aside={<WeekPicker data={data} week={week} latest={latest} onWeek={onWeek} />}>
      <HeadlineNumbers n={weekNumbers(data, week, category)} category={category} />
      <div className="mt-10 grid grid-cols-1 gap-10 lg:grid-cols-2 [&>*]:min-w-0">
        <div>
          <h3 className="head text-xl font-semibold">Unusual that week</h3>
          <p className="mt-1 text-sm text-muted">Keywords with far more or far fewer stories than in a typical week.</p>
          <UnusualList data={data} week={week} category={category} />
        </div>
        <div>
          <h3 className="head text-xl font-semibold">Biggest movers</h3>
          <p className="mt-1 text-sm text-muted">Change in stories vs last week. Keywords with fewer than 5 stories in both weeks are left out.</p>
          {moved.length === 0 ? <p className="mt-4">No keyword with 5 or more stories changed that week.</p> : <MoversChart movers={moved} />}
        </div>
      </div>
    </Section>
  );
}
