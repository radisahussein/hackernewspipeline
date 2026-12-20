# TechPulse — HN Tech Trend Radar

[![Tests](https://github.com/radisahussein/hackernewspipeline/actions/workflows/tests.yml/badge.svg)](https://github.com/radisahussein/hackernewspipeline/actions/workflows/tests.yml)

TechPulse answers which languages, tools and AI names Hacker News is talking about, and which of them are suddenly talked about more or less than usual. A daily pipeline fetches every new story, finds the technologies named in its title, scores each one per week and flags the unusual weeks on a Streamlit dashboard.

![The dashboard's This week view: unusual keywords with their top story, and the biggest movers](docs/dashboard.png)

## By the numbers

Counted on a copy of the production database (newest story 19 Dec 2026), rebuilt with the code in this repository.

| | |
|---|---|
| Stories stored | 812,770, from 18 May 2024 to 19 Dec 2026 |
| Keywords tracked | 132, in 6 categories |
| Keyword mentions found in titles | 116,878, in 104,346 stories (12.8% of all stories) |
| Weeks scored | 122 complete weeks, 12 Aug 2024 to the week of 7 Dec 2026 |
| Keyword-weeks flagged | 3.42% trending (521), 0.66% crashing (101) |
| Most mentioned keywords | LLM (15,888), Claude (10,842), Rust (7,472), OpenAI (7,183), Python (5,308) |

## How it works

```mermaid
flowchart LR
    A["GitHub Actions<br/>daily, 06:00 UTC"] -->|"fetch 6-hour windows"| B["HN Algolia API<br/>search_by_date"]
    B -->|"upsert stories"| C["DuckDB tables<br/>raw_stories, keyword_events,<br/>weekly_mentions, keyword_velocity"]
    C -->|"upload"| D["Release asset<br/>hn.duckdb"]
    D -->|"download, at most daily"| E["Streamlit Cloud<br/>dashboard"]
```

Each run downloads `hn.duckdb`, fetches stories created since the newest stored story, or 3 days ago if that is earlier, rebuilds every derived table from `raw_stories` in one transaction and uploads the file again. Only `raw_stories` carries over between runs, so a change to the keyword list or the scoring reaches every stored story on the next run, and a failed rebuild leaves the previous tables in place.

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

```bash
uv sync
curl -L -o hn.duckdb https://github.com/radisahussein/hackernewspipeline/releases/download/v1.0.0/hn.duckdb
uv run streamlit run src/dashboard/app.py
```

If the app says the data is missing or out of date, the download was built before the current schema: run `uv run python run_pipeline.py` to rebuild its derived tables, then reload.

Run the tests with `uv run pytest src/tests/ -v`.

### Rebuild from scratch

```bash
uv run python run_pipeline.py                      # rebuild the derived tables from stored stories, no fetching
uv run python src/pipeline/flow.py                 # fetch new stories, rebuild, run quality checks
uv run python src/pipeline/flow.py --start 2024-05-18   # refetch every story since a date, then rebuild
```

## Deploy

The dashboard runs on Streamlit Cloud with `src/dashboard/app.py` as the main file; it installs the locked dependencies from `pyproject.toml` and `uv.lock`. Set the `DUCKDB_DOWNLOAD_URL` secret to the release page or the file's download URL above. When its local `hn.duckdb` is missing, unreadable, built for an older schema or a day old, the app downloads the release asset (at most once an hour) and swaps it in only if it is usable; otherwise it shows a one-line message.

`.github/workflows/daily_pipeline.yml` runs the pipeline every day and on demand, with an optional `start_date` input for a refetch. Runs never overlap, and each keeps the database it downloaded as a 7-day artifact before changing anything. The workflow then commits `last_pipeline_run.txt` to `main`: that bot commit records the last run, restarts the Streamlit app and counts as repository activity, which stops GitHub pausing the schedule after 60 days without any. `.github/workflows/tests.yml` runs the test suite on every push and pull request.

## Known limitations

- **Missing stories.** Before the fetch split its windows at Algolia's 1,000-hit cap, daily runs lost the stories past the cap: 395 hours since 18 May 2026 hold no stories at all, and 14-18 June 2026 is missing (none on 15-17 June). A manual run of the daily workflow with `start_date` 2026-05-18 refetches them.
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

- **One DuckDB file, shipped as a release asset.** The dashboard needs no database server and a run's result is one file; the cost is a single writer and a download on every refresh.
- **Rebuild instead of update.** Derived tables are recomputed from `raw_stories` every run, so scoring rules never leave old and new numbers mixed.
- **Percent ranks instead of min-max scaling.** One keyword that dominates a week would otherwise squash every other score toward zero.
- **Share instead of counts for anomalies.** Hacker News volume varies by week; a keyword's share of that week's stories does not.
