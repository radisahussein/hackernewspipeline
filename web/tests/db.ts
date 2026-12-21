import { DuckDBInstance, type DuckDBConnection } from "@duckdb/node-api";
import { build } from "@/lib/queries";

export const PREVIOUS_WEEK = "2024-01-08";
export const WEEK = "2024-01-15";
export const IN_PROGRESS_WEEK = "2024-01-22";

/** The tables the site reads, as the pipeline's DERIVED_SQL and SCHEMA_SQL define them. */
const DDL = `
CREATE TABLE raw_stories (story_id INTEGER PRIMARY KEY, title TEXT NOT NULL, url TEXT, score INTEGER DEFAULT 0,
  num_comments INTEGER DEFAULT 0, created_at TIMESTAMP, fetched_at TIMESTAMP);
CREATE TABLE keyword_events (story_id INTEGER, keyword TEXT);
CREATE TABLE weekly_mentions (keyword TEXT, week_start DATE, mention_count INTEGER, share DOUBLE,
  total_points INTEGER, total_comments INTEGER, hype_score DOUBLE, PRIMARY KEY (keyword, week_start));
CREATE TABLE keyword_velocity (keyword TEXT, week_start DATE, change INTEGER, baseline_share DOUBLE,
  baseline_share_std DOUBLE, baseline_mentions DOUBLE, z_score DOUBLE, is_trending BOOLEAN, is_crashing BOOLEAN,
  PRIMARY KEY (keyword, week_start));
INSERT INTO raw_stories (story_id, title, created_at, fetched_at) VALUES (1, 'seed', '2024-01-01', '2024-01-22 12:00:00');
`;

export class Fixture {
  constructor(readonly con: DuckDBConnection) {}

  static async create(): Promise<Fixture> {
    const con = await (await DuckDBInstance.create(":memory:")).connect();
    await con.run(DDL);
    return new Fixture(con);
  }

  /** One keyword's stories in the previous and the scored week, as the rebuild stores them. */
  async week(keyword: string, previous: number, stories: number, o: { z?: number; trending?: boolean; crashing?: boolean; hype?: number } = {}) {
    await this.con.run(
      `INSERT INTO weekly_mentions (keyword, week_start, mention_count, hype_score)
       VALUES ('${keyword}', '${PREVIOUS_WEEK}', ${previous}, ${o.hype ?? 50}), ('${keyword}', '${WEEK}', ${stories}, ${o.hype ?? 50})`);
    await this.con.run(
      `INSERT INTO keyword_velocity (keyword, week_start, change, baseline_mentions, z_score, is_trending, is_crashing)
       VALUES ('${keyword}', '${WEEK}', ${stories - previous}, 1.0, ${o.z ?? 0}, ${!!o.trending}, ${!!o.crashing})`);
  }

  async story(id: number, keyword: string, createdAt: string, score = 10) {
    await this.con.run(
      `INSERT INTO raw_stories (story_id, title, score, num_comments, created_at) VALUES (${id}, '${keyword} story ${id}', ${score}, 1, '${createdAt}')`);
    await this.con.run(`INSERT INTO keyword_events VALUES (${id}, '${keyword}')`);
  }

  async inProgress(keyword: string, stories: number) {
    await this.con.run(`INSERT INTO weekly_mentions (keyword, week_start, mention_count, hype_score) VALUES ('${keyword}', '${IN_PROGRESS_WEEK}', ${stories}, 0)`);
  }

  site() {
    return build(this.con);
  }
}
