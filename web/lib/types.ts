export type Story = { id: number; title: string; score: number; comments: number; day: string };

export type Flag = {
  keyword: string;
  /** Mean stories per week over the previous 12 weeks. */
  typical: number;
  z: number;
  /** Id into SiteData.storyIndex; null when the keyword had no story that week. */
  story: number | null;
};

export type KeywordSeries = {
  category: string;
  /** One value per entry of SiteData.weeks. */
  stories: number[];
  hype: number[];
};

export const PERIODS = { "3m": 13, "6m": 26, "1y": 52, all: null } as const;
export type PeriodId = keyof typeof PERIODS;

export type SiteData = {
  storyCount: number;
  since: string;
  updated: string;
  /** Every Monday from the first full week to the week in progress, ISO dates, ascending. */
  weeks: string[];
  /** Weeks that have a score: every week but the one in progress, and the first 12. */
  scored: string[];
  /** Stories posted each week, aligned to weeks. */
  totals: number[];
  /** Stories that named a keyword each week, overall ("All") and within each category. */
  named: Record<string, number[]>;
  categories: string[];
  keywords: Record<string, KeywordSeries>;
  flags: Record<string, Flag[]>;
  storyIndex: Record<number, Story>;
  /** Per keyword and period, the ids of its 10 stories with most points. */
  top: Record<string, Record<PeriodId, number[]>>;
};
