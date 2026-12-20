# TechPulse — HN Tech Trend Radar

> Daily Hacker News ingestion → keyword detection → hype scoring → live dashboard

[![Tests](https://img.shields.io/badge/tests-131%20passing-brightgreen)](src/tests/)

---

## Architecture

```mermaid
graph TD
    A[Prefect Scheduler — daily 06:00 UTC] --> B[HN Algolia API]
    B --> C[raw_stories]
    C --> D[Keyword Detection\ntaxonomy regex on titles]
    D --> E[keyword_events]
    E --> F[Weekly SQL Rollup\nweekly_mentions]
    F --> G[Hype Score\n0.5×mentions + 0.3×points + 0.2×comments, ranked per week]
    G --> H[Z-Score Anomaly\nshare vs previous 12 weeks]
    H --> I[DuckDB]
    I --> J[Streamlit Dashboard\nThis week · Trends · cached queries]
```

---

## What this demonstrates

| Skill | Where |
|-------|-------|
| Async HTTP with retry | `src/ingestion/client.py` — exponential backoff on 429/5xx |
| Idempotent ingestion | `src/storage/db.py` — bulk upsert on `story_id` that refreshes only points and comments |
| Custom NLP pipeline | `src/transforms/detector.py` — word-boundary regex, false-positive guards |
| Analytical SQL | `src/transforms/weekly_agg.py`, `velocity.py` — zero-filled week grid, window functions (`PERCENT_RANK`, `LAG`, rolling `AVG`/`STDDEV_SAMP`) |
| Composite scoring | `src/transforms/weekly_agg.py` — percent-rank normalization, weighted sum |
| Anomaly detection | `src/transforms/velocity.py` — z-score of weekly share against the previous 12 calendar weeks |
| Emerging term discovery | `src/transforms/tfidf_discovery.py` — TF-IDF on weekly corpus |
| Prod-grade orchestration | `src/pipeline/flow.py` — Prefect `@flow` + `@task` with quality gates |
| Data-layer UI | `src/dashboard/app.py` — Streamlit with `@st.cache_data` |
| Test discipline | 131 tests, all passing twice — zero flaky |

---

## How hype score works

For each keyword in each week (Monday to Sunday), three totals are computed:

- **mention_count** — how many HN stories mention the keyword in their title
- **total_points** — the points of those stories added up (community validation signal)
- **total_comments** — their comments added up (engagement signal)

Each total is turned into a percent rank, 0–100, *among all keywords that week*, keywords with no stories included, so scores are relative to the week, not absolute. The composite is:

```
hype_score = 0.5 × rank(mention_count) + 0.3 × rank(total_points) + 0.2 × rank(total_comments)
```

**Weight rationale:** Mentions dominate because volume is the primary signal for trend detection. Points capture quality and comments capture depth of discussion. Ranks instead of min-max scaling mean one very frequent keyword cannot squash every other score, and a keyword with one viral story cannot outscore one with more stories and more points.

---

## Anomaly detection

Anomalies are measured on a keyword's **share**: its stories divided by all stories that week, so a quiet week on Hacker News does not look like a crash. Each complete week is compared with the 12 calendar weeks before it, weeks in which the keyword had no stories counted as 0:

```
z = (share_this_week - mean_share_12w) / std_share_12w
```

A keyword is flagged `is_trending` when `z > 2` and `is_crashing` when `z < -2`, but only when this week or the previous week has 5 or more stories, so a single story never raises a flag. The week in progress is not scored. `change` is the plain difference in stories from the previous week.

---

## Running locally

```bash
# Install
uv sync

# Fetch every story since a date (one-time) and run the daily pipeline
uv run python src/pipeline/flow.py --start 2024-05-18

# Rebuild the keyword and weekly tables from stored stories, without fetching
uv run python run_pipeline.py

# Run dashboard
uv run streamlit run src/dashboard/app.py

# Run tests
uv run pytest src/tests/ -v
```

---

## Project layout

```
src/
├── ingestion/
│   └── client.py          # Windowed async fetch, split at Algolia's hit cap, with retry
├── storage/
│   └── db.py              # DuckDBStore — raw_stories schema, derived table definitions, idempotent upsert
├── transforms/
│   ├── taxonomy.py        # 150+ keyword taxonomy, ambiguous term patterns
│   ├── detector.py        # detect_keywords(title) — word-boundary regex on the title
│   ├── keyword_pipeline.py # Batch processor over raw_stories
│   ├── rebuild.py         # Rebuilds every derived table in one transaction
│   ├── tfidf_discovery.py  # Emerging term detection via TF-IDF
│   ├── weekly_agg.py      # SQL rollup → weekly_mentions, with the hype score
│   └── velocity.py        # SQL: weekly change, z-score, trending/crashing flags
├── pipeline/
│   └── flow.py            # Prefect @flow — daily_pipeline()
├── dashboard/
│   └── app.py             # Streamlit — This week and Trends views, cached DuckDB queries
└── tests/                 # 131 tests, all in-memory DuckDB
```

---

## DuckDB schema

```sql
raw_stories      (story_id PK, title, url, score, num_comments, created_at, fetched_at)
keyword_events   (story_id, keyword)
weekly_mentions  (keyword, week_start PK, mention_count, share, total_points, total_comments, hype_score)
keyword_velocity (keyword, week_start PK, change, baseline_share, baseline_share_std, baseline_mentions, z_score, is_trending, is_crashing)
```

Only `raw_stories` carries over between runs. Each run rebuilds the other three tables from it in one transaction, so a change to the taxonomy or the scoring reaches every stored story, and a failed rebuild leaves the previous tables in place. `week_start` is the Monday that starts the ISO week, so a week that spans New Year is one week. `weekly_mentions` holds every keyword for every week, with 0 for weeks without stories.

---

## Deploy (Streamlit Cloud)

1. Connect the repository in Streamlit Cloud with `src/dashboard/app.py` as the main file
2. Set the `DUCKDB_DOWNLOAD_URL` environment variable (a top-level secret in Streamlit Cloud) to the GitHub Release that holds `hn.duckdb`: its release page URL or the file's download URL

The app downloads `hn.duckdb` from that URL when its copy is missing, unreadable, built for an older schema or more than a day old, at most once an hour per process. It downloads to a temporary file and renames it into place only when it holds the current schema. With no usable database the app shows a one-line message instead of the dashboard.

---

## Known limitations

### Data coverage
- **Stories lost before the windowed fetch.** Until the fetch moved to 6-hour windows that split at Algolia's 1,000-hit cap, daily runs lost the stories past the cap (about 490 hours from May to December 2026), and no stories exist for 14-18 June 2026. Running the daily workflow once with `start_date` 2026-05-18 refetches them.
- **Taxonomy is static.** The 150+ keyword list in `taxonomy.py` requires a manual edit to add new terms. TF-IDF discovery (`tfidf_discovery.py`) surfaces candidates but there is no automated promotion path — a human has to copy terms into the taxonomy.
- **TF-IDF not wired into the daily pipeline.** `tfidf_discovery.py` is not called in `flow.py`, and the dashboard does not show emerging terms; the discovery function has to be run manually.

### Scoring accuracy
- **Hype scores are week-relative, not absolute.** A score of 90 means the keyword ranked above most keywords that week, not that it had a given number of stories. Compare story counts across weeks, not scores.
- **A keyword with no stories in the previous 12 weeks is never flagged.** Its baseline has no spread, so its z-score is undefined (NULL) however many stories it gets, as in MCP's first week (25 Nov 2024, 8 stories). Its `change` still shows the jump.
- **Flags start after 12 weeks of data.** `keyword_velocity` begins with the 13th full week, because earlier weeks have no complete baseline.

### Architecture
- **No concurrent access guard.** DuckDB in file mode does not support concurrent writers. If the dashboard's read-only connection and the pipeline's write connection overlap, the pipeline will error. There is no lock file, queue, or retry on `database is locked`.
- **Short-lived backup only.** A single `hn.duckdb` file holds all state. Each daily run keeps the database it downloaded as a workflow artifact for 7 days; there is no longer-term snapshot.

---

## Roadmap

### High-value, low-effort

| Feature | Where | Notes |
|---------|-------|-------|
| Wire TF-IDF into daily pipeline | `flow.py` | Add `discover_emerging_terms(db, week)` as a `@task` after `rebuild_derived_tables` |
| `emerging_terms` in `SCHEMA_SQL` | `db.py` | Move table creation out of `tfidf_discovery.py` into the shared schema init |

### Medium effort

**Category-level trend aggregation**
Roll up `weekly_mentions` by category (Languages, AI/ML, Frameworks, etc.) and add a dashboard view showing category-level hype over time. Useful for the "is AI/ML still growing vs Frameworks?" question.

**Auto-taxonomy expansion**
After N consecutive weeks where a TF-IDF-discovered term appears with high frequency, automatically promote it into `taxonomy.py` and re-run keyword detection on the historical corpus. Keeps the taxonomy fresh without manual edits.

**Momentum score**
Extend `keyword_velocity` with a `streak` column — how many consecutive weeks a keyword has been `is_trending`. A keyword trending for 4 straight weeks is a different signal than a one-week spike. Surface this as a "sustained momentum" filter in the dashboard.

**Keyword co-occurrence graph**
For each story, compute which tracked keywords co-appear in the title. Store co-occurrence counts in a new table and visualize as a network graph in the dashboard (e.g., Rust ↔ WebAssembly, LLM ↔ RAG). Reveals ecosystem clusters.

### Larger features

**Multi-source ingestion**
Add `RedditClient` (r/programming, r/MachineLearning), GitHub Trending (daily scrape via GitHub API), and Lobste.rs (RSS). Each source gets a `source` column in `raw_stories`. Hype scores weighted by source authority (HN score vs Reddit upvotes are different scales).

**Alert / digest system**
Weekly email or Slack message when a keyword crosses the trending threshold. Configurable per-keyword subscriptions. Minimal implementation: `resend` or `smtplib` + a cron job that queries `keyword_velocity WHERE is_trending = true AND week_start = last_week`.

**Sentiment signal**
HN comment data is accessible via the Algolia API (`/items/<story_id>`). Fetching top-level comments for trending stories and running a simple sentiment classifier (VADER or a small transformer) adds a "community sentiment" dimension to the hype score.

**REST API layer**
Expose `/trending`, `/hype/{keyword}`, `/emerging` as a FastAPI service in front of DuckDB. Enables embedding the data in other tools (Notion, Obsidian, custom CLI) without going through the Streamlit UI.

**Historical event markers**
Maintain a YAML file of notable tech events with dates (e.g., "2022-11-30: ChatGPT launched", "2024-04-11: Llama 3 released"). Overlay these as vertical markers on hype-cycle line charts. Provides interpretability — you can see exactly why a keyword spiked.
