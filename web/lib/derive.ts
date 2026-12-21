import { periodFrom } from "./period";
import { type PeriodId, type SiteData, type Story } from "./types";

export type Category = "All" | string;

export type Mover = { keyword: string; change: number; stories: number; previous: number; label: string };
export type TableRow = { keyword: string; category: string; stories: number; change: number; trend: number[]; hype: number };

export function inCategory(data: SiteData, keyword: string, category: Category): boolean {
  return category === "All" || data.keywords[keyword].category === category;
}

function at(data: SiteData, keyword: string, index: number): number {
  return index < 0 ? 0 : data.keywords[keyword].stories[index];
}

function byChangeThenName(a: Mover, b: Mover): number {
  return b.change - a.change || a.keyword.localeCompare(b.keyword);
}

/** Up to 6 risers and 6 fallers by change in stories vs the week before. Keywords with fewer
 * than 5 stories in both weeks are left out. */
export function movers(data: SiteData, week: string, category: Category): Mover[] {
  const i = data.weeks.indexOf(week);
  const all: Mover[] = [];
  for (const keyword of Object.keys(data.keywords)) {
    if (!inCategory(data, keyword, category)) continue;
    const stories = at(data, keyword, i);
    const previous = at(data, keyword, i - 1);
    const change = stories - previous;
    if (change === 0 || Math.max(stories, previous) < 5) continue;
    const sign = change > 0 ? "+" : "-";
    all.push({ keyword, change, stories, previous, label: `${sign}${Math.abs(change)} (${previous} → ${stories})` });
  }
  const biggest = (a: Mover, b: Mover) => Math.abs(b.change) - Math.abs(a.change) || a.keyword.localeCompare(b.keyword);
  const keep = (rising: boolean) => all.filter((m) => m.change > 0 === rising).sort(biggest).slice(0, 6);
  return [...keep(true), ...keep(false)].sort(byChangeThenName);
}

/** Every keyword's stories, change and hype for the week, with its 12 weeks of stories up to it. */
export function weekTable(data: SiteData, week: string, category: Category): TableRow[] {
  const i = data.weeks.indexOf(week);
  return Object.keys(data.keywords)
    .filter((k) => inCategory(data, k, category))
    .map((keyword) => ({
      keyword,
      category: data.keywords[keyword].category,
      stories: at(data, keyword, i),
      change: at(data, keyword, i) - at(data, keyword, i - 1),
      trend: data.keywords[keyword].stories.slice(Math.max(0, i - 11), i + 1),
      hype: data.keywords[keyword].hype[i],
    }))
    .sort((a, b) => b.stories - a.stories || a.keyword.localeCompare(b.keyword));
}

/** The category's keywords, most stories in the last 26 weeks first. */
export function keywordsOf(data: SiteData, category: Category): string[] {
  const total = (k: string) => data.keywords[k].stories.slice(-26).reduce((a, b) => a + b, 0);
  return Object.keys(data.keywords)
    .filter((k) => inCategory(data, k, category))
    .sort((a, b) => total(b) - total(a) || a.localeCompare(b));
}

export function periodStart(data: SiteData, period: PeriodId): string {
  return periodFrom(period, data.scored[data.scored.length - 1]);
}

export type TrendSeries = { keyword: string; stories: number[]; hype: number[] };

/** Stories and hype per keyword for every week of the period, weeks without stories included. */
export function trend(data: SiteData, keywords: string[], period: PeriodId) {
  const from = data.weeks.findIndex((w) => w >= periodStart(data, period));
  const weeks = data.weeks.slice(from);
  const series: TrendSeries[] = keywords.map((keyword) => ({
    keyword,
    stories: data.keywords[keyword].stories.slice(from),
    hype: data.keywords[keyword].hype.slice(from),
  }));
  return { weeks, series };
}

export type TopStory = Story & { keywords: string[] };

/** The 10 stories with most points in the period that name any of the keywords. */
export function topStories(data: SiteData, keywords: string[], period: PeriodId): TopStory[] {
  const found = new Map<number, string[]>();
  for (const keyword of keywords) {
    for (const id of data.top[keyword][period]) found.set(id, [...(found.get(id) ?? []), keyword]);
  }
  return [...found]
    .map(([id, names]) => ({ ...data.storyIndex[id], keywords: names.sort() }))
    .sort((a, b) => b.score - a.score || a.id - b.id)
    .slice(0, 10);
}
