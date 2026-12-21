import { inCategory } from "./derive";
import { monthName, plural, typical } from "./format";
import type { Flag, SiteData } from "./types";
import type { TrendSeries } from "./derive";

export type WeekNumbers = { stories: number; named: number; share: number; mentioned: number; keywords: number; unusual: number };

/** The week's flagged keywords, most unusual first. */
export function flagsOf(data: SiteData, week: string, category: string): Flag[] {
  return (data.flags[week] ?? []).filter((f) => inCategory(data, f.keyword, category));
}

export function weekNumbers(data: SiteData, week: string, category: string): WeekNumbers {
  const i = data.weeks.indexOf(week);
  const names = Object.keys(data.keywords).filter((k) => inCategory(data, k, category));
  const stories = data.totals[i];
  const named = data.named[category]?.[i] ?? 0;
  return {
    stories, named, share: stories ? (100 * named) / stories : 0,
    mentioned: names.filter((k) => data.keywords[k].stories[i] > 0).length, keywords: names.length,
    unusual: flagsOf(data, week, category).length,
  };
}

/** The finding of the week's unusual keywords: the most unusual one, and how many there were. */
export function weekHeadline(data: SiteData, week: string, category: string): { headline: string; summary: string } {
  const flags = flagsOf(data, week, category);
  if (flags.length === 0) return { headline: "Nothing unusual that week", summary: "Every keyword is within its normal range." };
  const i = data.weeks.indexOf(week);
  const top = flags[0];
  const up = flags.filter((f) => f.z > 0).length;
  const direction = up === flags.length ? "up" : up === 0 ? "down" : null;
  const how = direction === null ? `${up} up and ${flags.length - up} down`
    : flags.length === 1 ? `and it was ${direction}` : `all of them ${direction}`;
  return {
    headline: `${top.keyword}: ${plural(data.keywords[top.keyword].stories[i], "story", "stories")}, against ${typical(top.typical)} in a typical week`,
    summary: `${flags.length === 1 ? "1 keyword was" : `${flags.length} keywords were`} unusual that week, ${how}.`,
  };
}

/** The finding of a trend chart: the picked keyword whose weekly stories changed most over the period. */
export function trendHeadline(weeks: string[], series: TrendSeries[], lastComplete: string): string {
  const end = weeks.indexOf(lastComplete);
  const change = (s: TrendSeries) => s.stories[end] - s.stories[0];
  const top = series.reduce((a, s) => (Math.abs(change(s)) > Math.abs(change(a)) ? s : a));
  const from = top.stories[0];
  const to = top.stories[end];
  const sameYear = weeks[0].slice(0, 4) === lastComplete.slice(0, 4);
  const when = `${monthName(weeks[0])}${sameYear ? "" : ` ${weeks[0].slice(0, 4)}`}`;
  if (from === to) return `${top.keyword} held at ${plural(to, "story", "stories")} a week since ${when}`;
  return `${top.keyword} ${to > from ? "went" : "fell"} from ${plural(from, "story", "stories")} a week in ${when} to ${to}`;
}

/** The finding of the keyword table: which keyword led the week and how many were mentioned at all. */
export function tableHeadline(rows: { keyword: string; stories: number }[]): string {
  const mentioned = rows.filter((r) => r.stories > 0).length;
  const lead = rows[0];
  return `${lead.keyword} led with ${plural(lead.stories, "story", "stories")}; ${mentioned} of ${rows.length} keywords were mentioned`;
}
