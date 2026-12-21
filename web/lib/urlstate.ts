import { PERIODS, type PeriodId } from "./types";

export type View = { week: string | null; category: string; keywords: string[] | null; period: PeriodId };

export const DEFAULT_VIEW: View = { week: null, category: "All", keywords: null, period: "6m" };

/** Read the picks kept in the address. Anything unknown is dropped, so a stale link still opens. */
export function parseView(search: string, weeks: string[], categories: string[], known: (k: string) => boolean): View {
  const q = new URLSearchParams(search);
  const week = q.get("week");
  const category = q.get("cat");
  const period = q.get("period") as PeriodId | null;
  const kw = q.get("kw");
  return {
    week: week && weeks.includes(week) ? week : null,
    category: category && categories.includes(category) ? category : "All",
    keywords: kw === null ? null : kw.split(",").filter((k) => known(k)),
    period: period && period in PERIODS ? period : "6m",
  };
}

/** The address for a view; defaults are left out so the plain page keeps a plain address. */
export function viewSearch(view: View): string {
  const q = new URLSearchParams();
  if (view.week) q.set("week", view.week);
  if (view.category !== "All") q.set("cat", view.category);
  if (view.keywords) q.set("kw", view.keywords.join(","));
  if (view.period !== "6m") q.set("period", view.period);
  const s = q.toString().replace(/%2C/g, ",");
  return s ? `?${s}` : "";
}
