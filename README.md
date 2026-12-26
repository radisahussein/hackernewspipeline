# TechPulse — HN Tech Trend Radar

[![Tests](https://github.com/radisahussein/hackernewspipeline/actions/workflows/tests.yml/badge.svg)](https://github.com/radisahussein/hackernewspipeline/actions/workflows/tests.yml)

TechPulse answers which languages, tools and AI names Hacker News is talking about, and which of them are suddenly talked about more or less than usual. A daily pipeline fetches every new story, finds the technologies named in its title, scores each one per week and flags the unusual weeks on a static website at [techpulse.radisa.cc](https://techpulse.radisa.cc).

![The site's week view: unusual keywords with their top story, and the biggest movers](docs/site.png)

## By the numbers

Counted on the published database (newest story 20 Dec 2026).

| | |
|---|---|
| Stories stored | 839,970, from 18 May 2024 to 20 Dec 2026 |
| Keywords tracked | 132, in 6 categories |
| Keyword mentions found in titles | 121,461, in 108,409 stories (12.9% of all stories) |
| Weeks scored | 122 complete weeks, 12 Aug 2024 to the week of 7 Dec 2026 |
| Keyword-weeks flagged | 3.30% trending (531), 0.63% crashing (101) |
| Most mentioned keywords | LLM (16,521), Claude (11,402), Rust (7,792), OpenAI (7,412), Python (5,471) |

## How it works

```mermaid
flowchart LR
    A["GitHub Actions<br/>daily, 06:00 UTC"] -->|"fetch 6-hour windows"| B["HN Algolia API<br/>search_by_date"]
    B -->|"upsert stories"| C["DuckDB tables<br/>raw_stories, keyword_events,<br/>weekly_mentions, keyword_velocity"]
    C -->|"upload"| D["Release asset<br/>hn.duckdb"]
    A -->|"build hook"| E["Vercel build<br/>reads hn.duckdb, bakes static pages"]
    D -->|"download at build time"| E
```

Each run downloads `hn.duckdb`, fetches stories created since the newest stored story, or 3 days ago if that is earlier, rebuilds every derived table from `raw_stories` in one transaction, uploads the file again and asks Vercel to rebuild the site. Only `raw_stories` carries over between runs, so a change to the keyword list or the scoring reaches every stored story on the next run, and a failed rebuild leaves the previous tables in place.

**Detection.** A story counts for a keyword when its title names it (titles only, never URLs). Patterns match whole words. A keyword spelled with a capital keeps the case of its first letter (`Go` does not match "go wrong"; `GitLab` matches "Gitlab"), React, LoRA and Neon match only their exact spelling, and all-lowercase keywords match in any case. All-caps and all-lowercase keywords also match their plural ("LLMs"). A few phrases that name something else ("Taylor Swift", "Franz Kafka") are removed first. A story can name several keywords.

**Hype score.** For each keyword and week (Monday to Sunday, UTC) the pipeline sums stories, points and comments. Each total becomes a percent rank, 0 to 100, among all keywords that week, and `hype = 0.5 × rank(stories) + 0.3 × rank(points) + 0.2 × rank(comments)`. Ranks mean one outlier keyword or one viral story cannot set the scale. The score compares keywords within a week; it is not a count.

**Unusual weeks.** A keyword's share is its stories divided by all stories that week, so a quiet week on Hacker News does not look like a crash. For each complete week, `z = (share − mean) / std`, where the mean and sample standard deviation cover the previous 12 calendar weeks, weeks without stories included. It is flagged trending when `z > 2` and crashing when `z < -2`, but only if this week or the week before has 5 or more stories. It is a screening rule, not a significance test. The week in progress is not scored.

## Data

- **Source:** the public [HN Algolia API](https://hn.algolia.com/api), every story from 18 May 2024. Comments and job posts are not stored.
- **Updates:** the daily workflow adds new stories, and refreshes points and comments for stories up to 3 days old; older counts stay as last fetched.
- **Download:** [`hn.duckdb`](https://github.com/radisahussein/hackernewspipeline/releases/download/v1.0.0/hn.duckdb), the asset of release `v1.0.0`.
- **Ownership:** story titles and links belong to their authors and to Hacker News; this project only counts them.

```sql
raw_stories      (story_id PK, title, url, score, num_comments, created_at, fetched_at)
keyword_events   (story_id, keyword)
weekly_mentions  (keyword, week_start PK, mention_count, share, total_points, total_comments, hype_score)
keyword_velocity (keyword, week_start PK, change, baseline_share, baseline_share_std, baseline_mentions, z_score, is_trending, is_crashing)
```

`week_start` is the Monday that starts the ISO week, so a week that spans New Year is one week. `weekly_mentions` has a row for every keyword and every week, with 0 for weeks without stories.

## Run it locally

The site lives in `web/` (Next.js, a static export): a project page at `/` and the dashboard at `/dashboard`. It reads `hn.duckdb` while it builds and bakes every number into the page, so nothing runs when someone visits.

```bash
cd web
npm ci
npm run build                     # downloads the published hn.duckdb to web/.data/, writes web/out/
HN_DB_PATH=/path/to/hn.duckdb npm run build   # or build from a local copy
npm run dev                       # development server (needs web/.data/hn.duckdb or HN_DB_PATH)
npm test                          # the site's data tests, on an in-memory DuckDB
```

If the build says a table or column is missing, the database was built before the current schema: run `uv run python run_pipeline.py` on a copy of it to rebuild its derived tables.

The pipeline: `uv sync`, then `uv run pytest src/tests/ -v`.

### Rebuild from scratch

```bash
uv run python run_pipeline.py                      # rebuild the derived tables from stored stories, no fetching
uv run python src/pipeline/flow.py                 # fetch new stories, rebuild, run quality checks
uv run python src/pipeline/flow.py --start 2024-05-18   # refetch every story since a date, then rebuild
```

## Deploy

The site is the Vercel project `radisa-techpulse` (Hobby plan, non-commercial use), with `web` as its root folder and `main` as its production branch, served at techpulse.radisa.cc. Each build downloads the release asset and reads it with `@duckdb/node-api`. If a build fails, the previous site stays up.

`.github/workflows/daily_pipeline.yml` runs the pipeline every day and on demand, with an optional `start_date` input for a refetch. Runs never overlap, and each keeps the database it downloaded as a 7-day artifact before changing anything. After uploading the database, the last step (`.github/scripts/refresh-site.sh`) calls the Vercel build hook stored as the `VERCEL_DEPLOY_HOOK` secret, then enables the workflow again through GitHub's API so the schedule is not paused after 60 days without repository activity. GitHub's documentation does not say that this resets the 60-day count; community tools rely on it. If the schedule ever stops, enable the workflow in the Actions tab or start a run by hand. The workflow makes no commit: Vercel's Hobby plan only builds commits by the account owner, so a bot commit would be refused. `.github/workflows/tests.yml` runs the Python tests and builds the site on every push and pull request.

`web/scripts/connect-vercel.mjs` is the one-off setup that connects the Vercel project to this repository (through the Vercel command line, or Vercel's REST link route when the command line cannot), sets the project's build settings and domain, creates the build hook and stores it as the `VERCEL_DEPLOY_HOOK` secret. `web/data/categories.json` copies the keyword categories from `src/transforms/taxonomy.py`; regenerate it with `uv run python web/scripts/export_taxonomy.py` after changing the taxonomy (a test fails when it is stale).

## Known limitations

- **Counts freeze.** Points and comments of a story stop updating 3 days after it was posted.
- **Titles only.** A story that names a technology only in its link or text is not counted, and some keywords that are also common words, such as Render, Railway, Neon, Temporal, Crystal, Remix and Posit, match many titles that name something else (3D rendering, railways, neon signs).
- **Scores are relative.** A hype score of 90 means the keyword ranked above most keywords that week, not that it had a given number of stories.
- **Some jumps cannot be flagged.** A keyword with no stories in the previous 12 weeks has no spread, so its z-score is undefined, as for MCP's first week (25 Nov 2024). Flags start at the 13th full week, 12 Aug 2024.
- **Fixed keyword list.** The 132 keywords live in `src/transforms/taxonomy.py`; adding one is an edit and a rebuild.

## Roadmap

- Category-level trend lines (is AI/ML growing faster than Frameworks?).
- Keyword co-occurrence: which technologies appear in the same titles.
- A weekly digest of the unusual keywords.

## Design decisions

- **One DuckDB file, shipped as a release asset.** The site needs no database server and a run's result is one file; the cost is a single writer and a download on every site build.
- **Static site instead of a server.** Every number is computed at build time, so a visit costs nothing and cannot fail; the cost is that data is as fresh as the last build, at most a day old.
- **Rebuild instead of update.** Derived tables are recomputed from `raw_stories` every run, so scoring rules never leave old and new numbers mixed.
- **Percent ranks instead of min-max scaling.** One keyword that dominates a week would otherwise squash every other score toward zero.
- **Share instead of counts for anomalies.** Hacker News volume varies by week; a keyword's share of that week's stories does not.
