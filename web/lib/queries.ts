import { DuckDBInstance, type DuckDBConnection } from "@duckdb/node-api";
import categoriesFile from "../data/categories.json";
import { periodFrom } from "./period";
import { PERIODS, type Flag, type PeriodId, type SiteData, type Story } from "./types";

const STORY_COLUMNS = `rs.story_id::INTEGER AS id, rs.title, rs.score::INTEGER AS score,
  rs.num_comments::INTEGER AS comments, strftime(rs.created_at, '%Y-%m-%d') AS day`;

type Row = Record<string, string | number | null>;
type Index = Record<number, Story>;

const keywordCategory: Record<string, string> = Object.fromEntries(
  Object.entries(categoriesFile.categories).flatMap(([cat, kws]) => kws.map((k) => [k, cat])),
);

async function rows(con: DuckDBConnection, sql: string): Promise<Row[]> {
  const reader = await con.runAndReadAll(sql);
  return reader.getRowObjectsJson() as Row[];
}

function story(r: Row): Story {
  return { id: Number(r.id), title: String(r.title), score: Number(r.score), comments: Number(r.comments), day: String(r.day) };
}

async function topStories(con: DuckDBConnection, since: string, index: Index): Promise<Record<string, number[]>> {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(since)) throw new Error(`bad date ${since}`);
  const found = await rows(con, `
    SELECT keyword, ${STORY_COLUMNS}
    FROM keyword_events ke JOIN raw_stories rs USING (story_id)
    WHERE rs.created_at >= DATE '${since}'
    QUALIFY row_number() OVER (PARTITION BY keyword ORDER BY rs.score DESC, rs.story_id) <= 10
    ORDER BY keyword, rs.score DESC, rs.story_id`);
  const byKeyword: Record<string, number[]> = {};
  for (const r of found) {
    index[Number(r.id)] = story(r);
    (byKeyword[String(r.keyword)] ??= []).push(Number(r.id));
  }
  return byKeyword;
}

async function flagsByWeek(con: DuckDBConnection, index: Index): Promise<Record<string, Flag[]>> {
  const found = await rows(con, `
    WITH week_stories AS (
      SELECT ke.keyword, date_trunc('week', rs.created_at)::DATE AS wk, ${STORY_COLUMNS}
      FROM keyword_events ke JOIN raw_stories rs USING (story_id)
    )
    SELECT strftime(kv.week_start, '%Y-%m-%d') AS week, kv.keyword, kv.baseline_mentions AS typical,
           kv.z_score AS z, s.id, s.title, s.score, s.comments, s.day
    FROM keyword_velocity kv
    LEFT JOIN week_stories s ON s.keyword = kv.keyword AND s.wk = kv.week_start
    WHERE kv.is_trending OR kv.is_crashing
    QUALIFY row_number() OVER (PARTITION BY kv.week_start, kv.keyword ORDER BY s.score DESC NULLS LAST, s.id) = 1
    ORDER BY kv.week_start, abs(kv.z_score) DESC`);
  const flags: Record<string, Flag[]> = {};
  for (const r of found) {
    if (r.id !== null) index[Number(r.id)] = story(r);
    (flags[String(r.week)] ??= []).push({
      keyword: String(r.keyword), typical: Number(r.typical), z: Number(r.z), story: r.id === null ? null : Number(r.id),
    });
  }
  return flags;
}

async function keywordSeries(con: DuckDBConnection, weeks: string[]): Promise<SiteData["keywords"]> {
  const grid = await rows(con, `
    SELECT keyword, strftime(week_start, '%Y-%m-%d') AS week, mention_count::INTEGER AS stories,
           round(hype_score, 1) AS hype
    FROM weekly_mentions ORDER BY keyword, week_start`);
  const column = new Map(weeks.map((w, i) => [w, i]));
  const keywords: SiteData["keywords"] = {};
  for (const r of grid) {
    const k = String(r.keyword);
    const category = keywordCategory[k];
    if (!category) throw new Error(`Keyword ${k} is not in web/data/categories.json`);
    keywords[k] ??= { category, stories: weeks.map(() => 0), hype: weeks.map(() => 0) };
    keywords[k].stories[column.get(String(r.week))!] = Number(r.stories);
    keywords[k].hype[column.get(String(r.week))!] = Number(r.hype ?? 0);
  }
  return keywords;
}

/** Stories per week, and how many of them named a keyword, overall and within each category. */
async function weekTotals(con: DuckDBConnection, weeks: string[]): Promise<Pick<SiteData, "totals" | "named">> {
  const column = new Map(weeks.map((w, i) => [w, i]));
  const series = () => weeks.map(() => 0);
  const names = Object.entries(keywordCategory).map(([k, c]) => `('${k.replaceAll("'", "''")}', '${c}')`).join(", ");
  const total = await rows(con, `
    SELECT strftime(date_trunc('week', created_at), '%Y-%m-%d') AS week, COUNT(*)::INTEGER AS n
    FROM raw_stories GROUP BY 1`);
  const named = await rows(con, `
    WITH kc(keyword, category) AS (VALUES ${names}),
    hits AS (
      SELECT DISTINCT ke.story_id, kc.category, date_trunc('week', rs.created_at)::DATE AS wk
      FROM keyword_events ke JOIN raw_stories rs USING (story_id) JOIN kc USING (keyword)
    )
    SELECT strftime(wk, '%Y-%m-%d') AS week, COALESCE(category, 'All') AS category, COUNT(DISTINCT story_id)::INTEGER AS n
    FROM hits GROUP BY GROUPING SETS ((wk, category), (wk))`);
  const result: Pick<SiteData, "totals" | "named"> = { totals: series(), named: {} };
  for (const r of total) if (column.has(String(r.week))) result.totals[column.get(String(r.week))!] = Number(r.n);
  for (const r of named) {
    if (!column.has(String(r.week))) continue;
    (result.named[String(r.category)] ??= series())[column.get(String(r.week))!] = Number(r.n);
  }
  return result;
}

/** Read the four tables once and return everything the page needs. */
export async function loadSiteData(dbPath: string): Promise<SiteData> {
  const instance = await DuckDBInstance.create(dbPath, { access_mode: "READ_ONLY" });
  const con = await instance.connect();
  try {
    return await build(con);
  } finally {
    con.closeSync();
    instance.closeSync();
  }
}

export async function build(con: DuckDBConnection): Promise<SiteData> {
  const [overview] = await rows(con, `
    SELECT COUNT(*)::INTEGER AS stories, strftime(MIN(created_at), '%Y-%m-%d') AS since,
           strftime(MAX(fetched_at), '%Y-%m-%dT%H:%M:%SZ') AS updated
    FROM raw_stories`);
  const weekRows = await rows(con, "SELECT DISTINCT strftime(week_start, '%Y-%m-%d') AS week FROM weekly_mentions ORDER BY 1");
  const scoredRows = await rows(con, "SELECT DISTINCT strftime(week_start, '%Y-%m-%d') AS week FROM keyword_velocity ORDER BY 1");
  if (!weekRows.length || !scoredRows.length) throw new Error("The database has no weekly data");
  const weeks = weekRows.map((r) => String(r.week));
  const scored = scoredRows.map((r) => String(r.week));

  const storyIndex: Index = {};
  const keywords = await keywordSeries(con, weeks);
  const flags = await flagsByWeek(con, storyIndex);
  const top: SiteData["top"] = {};
  for (const period of Object.keys(PERIODS) as PeriodId[]) {
    const byKeyword = await topStories(con, periodFrom(period, scored[scored.length - 1]), storyIndex);
    for (const k of Object.keys(keywords)) (top[k] ??= {} as Record<PeriodId, number[]>)[period] = byKeyword[k] ?? [];
  }

  return {
    storyCount: Number(overview.stories), since: String(overview.since), updated: String(overview.updated),
    weeks, scored, categories: Object.keys(categoriesFile.categories), keywords, flags, storyIndex, top,
    ...(await weekTotals(con, weeks)),
  };
}
