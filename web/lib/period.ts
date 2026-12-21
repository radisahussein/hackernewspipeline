import { PERIODS, type PeriodId } from "./types";

/** First day of a period, counted back from the latest scored week. The newest week is in
 * progress, so a period of N weeks starts N-2 weeks before the latest scored one. */
export function periodFrom(period: PeriodId, latest: string): string {
  const weeks = PERIODS[period];
  if (weeks === null) return "0001-01-01";
  const d = new Date(`${latest}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() - 7 * (weeks - 2));
  return d.toISOString().slice(0, 10);
}
