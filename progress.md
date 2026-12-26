# TechPulse — Progress Log

## 053b905 — 2026-05-18
**Done:** Initialized project layout with `pyproject.toml`, all deps (httpx, duckdb, pandas, prefect, scipy, scikit-learn, streamlit), and `src/` directory scaffold.
**Next:** Implement `HNClient` with pagination and retry logic.

## 9a06f2e — 2026-05-18
**Done:** Added `HNClient` (`src/ingestion/client.py`) with full pagination loop, exponential backoff on 429/5xx (3 retries), and story parsing with null guards.
**Next:** Tests for HNClient.

## 4497f1b — 2026-05-18
**Done:** 10 tests for `HNClient` covering pagination, 429 retry, empty-hits stop, and parse edge cases (null title, null ID, non-integer ID).
**Next:** Implement `DuckDBStore`.

## ab236f1 — 2026-05-18
**Done:** Added `DuckDBStore` (`src/storage/db.py`) — creates all 4 tables, idempotent upsert via `INSERT OR IGNORE`, `get_last_fetched_at()`, `row_count()`.
**Next:** Tests for DuckDBStore.

## 3829514 — 2026-05-18
**Done:** 9 DuckDB in-memory tests covering schema creation, insert count, dedup, empty insert, `last_fetched_at` on empty/populated DB, `fetched_at` write, and null score default.
**Next:** Backfill and incremental fetch scripts.

## 377e1f9 — 2026-05-18
**Done:** Added `backfill.py` (7-day window loop, 2-year range) and `incremental.py` (delta fetch using `last_fetched_at`).
**Next:** Phase 1 complete. Phase 2 — keyword detection system.

---

## Phase 1 complete — 2026-05-18
**Done:**
- Project scaffold: `pyproject.toml`, `uv` deps, `src/` layout with all module packages
- `HNClient` (`src/ingestion/client.py`): async pagination, exponential backoff on 429/5xx, story parsing with null guards
- `DuckDBStore` (`src/storage/db.py`): 4-table schema, idempotent upsert, `last_fetched_at`, `row_count`
- `backfill.py`: 7-day window loop over 2 years, idempotent
- `incremental.py`: delta fetch using `last_fetched_at`
- 19 tests (10 client, 9 storage) — all pass twice, no warnings

**Next:**
- Create `phase/2-keyword-detection` branch from `stage`
- Implement `TAXONOMY` dict (150+ terms, 6 categories) in `src/transforms/taxonomy.py`
- Implement `detect_keywords(title, url)` with word-boundary regex and ambiguous-term guards
- Implement `keyword_pipeline.py` batch processor
- Implement `tfidf_discovery.py` for emerging term detection
- Write `test_detector.py` with explicit false-positive cases for "Go"/"Rust"

## cd40436 — 2026-05-18
**Done:** Added `taxonomy.py` — 150+ terms across 6 categories, `AMBIGUOUS` patterns with `re.IGNORECASE`, precompiled `_SIMPLE_PATTERNS` and `_AMBIGUOUS_PATTERNS`.
**Next:** Implement `detect_keywords` function.

## 66273c2 — 2026-05-18
**Done:** Added `detector.py` — `detect_keywords(title, url)` with word-boundary regex, URL path extraction converting hyphens/slashes to spaces for matching.
**Next:** Tests for detector.

## a4cd647 — 2026-05-18
**Done:** 22 detector tests covering Rust false positives ("rusty"), Go false positives ("going", "go to", "go ahead", "go back"), URL path matching, multi-keyword, dedup, edge cases.
**Next:** Batch keyword pipeline and TF-IDF discovery.

## 9f7d2bc — 2026-05-18
**Done:** Added `keyword_pipeline.py` (batch 10k-story processor writing to `keyword_events`) and `tfidf_discovery.py` (sklearn TF-IDF on weekly corpus, top-20 non-taxonomy terms).
**Next:** Phase 2 complete. Phase 3 — aggregation, hype scoring, anomaly detection.

---

## Phase 2 complete — 2026-05-18
**Done:**
- `taxonomy.py`: 150+ terms, 6 categories, precompiled regex patterns with IGNORECASE; AMBIGUOUS dict for Go/Rust/R/C/RAG/MCP
- `detector.py`: `detect_keywords(title, url)` — word-boundary regex + URL path extraction
- `keyword_pipeline.py`: batch processor, 10k-story chunks, skips already-processed stories
- `tfidf_discovery.py`: TF-IDF on weekly title corpus, surfaces top-20 unlisted emerging terms
- 22 detector tests — explicit false positives for Go/Rust; all 41 suite tests pass twice

**Next:**
- Create `phase/3-scoring` branch from `stage` (after merge)
- Implement `weekly_agg.py` — SQL rollup into `weekly_mentions`
- Implement `hype_score.py` — 0–100 composite (0.5×mentions + 0.3×weighted_score + 0.2×avg_comments)
- Implement `velocity.py` — z-score on 12-week rolling avg, `is_trending`/`is_crashing` flags
- Write `test_aggregation.py` and `test_anomaly.py`

## 07324ba — 2026-05-18
**Done:** Added `weekly_agg.py` — SQL rollup of `keyword_events + raw_stories` into `weekly_mentions` (mention_count, weighted_score, avg_comments) per keyword per ISO week.
**Next:** Hype score normalization.

## d2114fb — 2026-05-18
**Done:** Added `hype_score.py` — min-max normalizes mention_count/weighted_score/avg_comments across all keywords per week, writes composite hype_score (0.5×mentions + 0.3×weighted + 0.2×comments).
**Next:** Velocity and z-score anomaly.

## 09d26bc — 2026-05-18
**Done:** Added `velocity.py` — WoW % velocity, 12-week rolling z-score, `is_trending`/`is_crashing` flags. Handles flat-baseline std=0 via proportional synthetic z-score (50% change → |z|=2).
**Next:** Tests.

## f481397 — 2026-05-18
**Done:** 14 tests across `test_aggregation.py` and `test_anomaly.py` — mention count, weighted score, avg comments, hype range 0–100, spike/crash z-score flags, stable week not flagged, velocity sign.
**Next:** Phase 3 complete. Phase 4 — Prefect orchestration.

---

## Phase 3 complete — 2026-05-18
**Done:**
- `weekly_agg.py`: SQL rollup → `weekly_mentions` with mention_count, weighted_score, avg_comments
- `hype_score.py`: min-max normalization per week, composite score with 0.5/0.3/0.2 weights
- `velocity.py`: WoW velocity %, 12-week rolling z-score, is_trending/is_crashing; flat-baseline handled via proportional synthetic z
- 14 tests (7 agg, 7 anomaly) — 55 total suite tests pass twice

**Next:**
- Create `phase/4-orchestration` branch from `stage` (after merge)
- Implement Prefect `@flow` + `@task` in `src/pipeline/flow.py`
- Tasks: fetch, keyword detection, weekly agg (last 2 weeks), hype scores, velocity, quality checks
- Quality checks: assert new_stories > 0, keyword_events grew, max(created_at) < 26h ago
- Deploy notes to README (Prefect Cloud free tier setup)

## c140dbf — 2026-05-18
**Done:** Added `pipeline/flow.py` — Prefect `@flow` + 6 `@task` (fetch, detect, aggregate, hype, velocity, quality checks). Quality checks assert: new stories >0, keyword_events not empty, max(created_at) <26h.
**Next:** Phase 4 complete. Phase 5 — Streamlit dashboard.

---

## Phase 4 complete — 2026-05-18
**Done:**
- `pipeline/flow.py`: `daily_pipeline()` Prefect flow orchestrating full ETL + quality gates
- 6 tasks with retries (fetch 3×, transforms 2×, quality check 1×)
- Quality assertions: HN API liveness, detector health, data freshness (26h SLA)
- `_current_and_prev_iso_weeks()` ensures last 2 weeks always recomputed
- All 55 tests still pass

**Next:**
- Create `phase/5-dashboard` branch from `stage` (after merge)
- Implement `src/dashboard/app.py` — Streamlit 3-tab layout (Trending Now, Hype Cycles, Emerging Terms)
- Sidebar: category filter, time window, last pipeline run metadata
- Tab 1: top 5 risers/fallers by velocity, anomaly feed with HN story links
- Tab 2: multi-keyword hype cycle line chart, anomaly markers, compare mode
- Tab 3: TF-IDF emerging terms table
- Add `@st.cache_data(ttl=3600)` on all query functions
- Write `test_dashboard.py` (query layer only)

## 7f3c622 — 2026-05-18
**Done:** Added `dashboard/app.py` — Streamlit 3-tab app (Trending Now, Hype Cycles, Emerging Terms), sidebar with category/time filters, `@st.cache_data(ttl=3600)` on all 7 query functions.
**Next:** Dashboard tests.

## 7db505a — 2026-05-18
**Done:** 8 dashboard query layer tests — trending list shape/ordering, hype cycle shape/null-check/limit, keyword list sorted, latest week format, story count, unknown keyword empty.
**Next:** Phase 5 complete. Phase 6 — deploy prep.

---

## Phase 5 complete — 2026-05-18
**Done:**
- `dashboard/app.py`: full 3-tab Streamlit UI, sidebar (category filter, metadata), no in-memory state
- 7 `@st.cache_data(ttl=3600)` query functions: trending, hype cycle, anomaly feed, emerging terms, available keywords, latest week, pipeline metadata
- Tab 1 (Trending Now): top-5 risers/fallers metric cards + anomaly feed with HN story links
- Tab 2 (Hype Cycles): multi-keyword line chart, compare mode diff bar chart
- Tab 3 (Emerging Terms): TF-IDF discovery table
- 8 query layer tests; 63 total suite tests pass twice

**Next:**
- Create `phase/6-deploy` branch from `stage` (after merge)
- Set up `startup.sh` for Streamlit Cloud (download pre-loaded DuckDB)
- Write `README.md` with architecture diagram, screenshots placeholder, hype score explanation
- Add `.streamlit/config.toml`
- Add `.gitignore` for build files and `*.duckdb`

## 0ecaffe — 2026-05-18
**Done:** Added `.gitignore`, `.streamlit/config.toml` (dark theme), `startup.sh` (downloads DuckDB from `$DUCKDB_DOWNLOAD_URL` on Streamlit Cloud), and `README.md` with architecture Mermaid diagram, hype score explanation, anomaly detection rationale, and deploy instructions.
**Next:** Phase 6 complete. Project done — run backfill, deploy to Streamlit Cloud.

---

## Phase 6 complete — 2026-05-18
**Done:**
- `.gitignore`: excludes `.venv/`, `__pycache__/`, `*.duckdb` (the database is a release asset, not in Git)
- `.streamlit/config.toml`: dark theme with brand colors
- `startup.sh`: idempotent database download for Streamlit Cloud
- `README.md`: full architecture diagram, skills table, hype score formula explanation, anomaly detection rationale, local dev instructions, DuckDB schema, deploy guide
- 63 tests passing twice, zero flaky

**Project complete.** To go live:
1. Run `uv run python src/ingestion/backfill.py` (2-year HN backfill)
2. Run keyword pipeline + aggregation
3. Upload `hn.duckdb` as GitHub Release asset
4. Set `DUCKDB_DOWNLOAD_URL` in Streamlit Cloud env
5. Deploy from GitHub


## 5ce15a0 — 2026-12-20
**Done:** Locked dependencies (uv.lock, Python 3.12), made pytest find src, added a tests workflow, and removed scipy, scikit-learn, requirements.txt, the emerging-terms feature and the unused incremental fetch.
**Next:** Make ingestion complete and protect the release database.

## a2ef47f — 2026-12-21
**Done:** Stories are written in one bulk upsert that refreshes only points and comments, and the next fetch starts at the newest story or 3 days back, computed in UTC.
**Next:** Fetch in 6-hour windows that split at Algolia's 1,000-hit cap.

## ae99862 — 2026-12-21
**Done:** One windowed fetch splits any window that reaches the hit cap, replaces backfill.py, and the flow takes --start to refetch from a date.
**Next:** Fail runs that lose stories and protect the release database in the daily workflow.

## 4b7db87 — 2026-12-21
**Done:** The flow fails when raw_stories loses rows, and the daily workflow gains a concurrency group, a 7-day restore-point artifact and a start_date input.
**Next:** Rebuild the derived tables every run with a title-only detector and calendar weeks.

## 18adb5e — 2026-12-21
**Done:** The store's DuckDB connection is public as `conn`, so transforms, the flow and tests stop reaching into a private attribute.
**Next:** Detect keywords in titles only.

## 3ada717 — 2026-12-21
**Done:** Keywords are matched in titles only, with a first-letter case rule, exact spelling for React, LoRA, Neon and Solid, C++/C#/F# support and guards for Title Case phrases seen in 10 or more titles.
**Next:** Rebuild every derived table from raw_stories on each run.

## 135a286 — 2026-12-21
**Done:** Each run rebuilds keyword_events, weekly_mentions and keyword_velocity from raw_stories in one transaction, keyed by week_start (the Monday of the ISO week), and the flow is fetch, rebuild, quality checks.
**Next:** Update the README and CLAUDE.md.

## a284383 — 2026-12-21
**Done:** README and CLAUDE.md describe the rebuild, title-only matching and week_start keys.
**Next:** Replace the hype score and velocity computations, which the rebuild runs over every week for now.

## 24f1cc8 — 2026-12-21
**Done:** weekly_mentions is a zero-filled keyword x week grid with share, total points, total comments and a percent-rank hype score, and keyword_velocity scores complete weeks on share against the previous 12 calendar weeks with a 5-story floor, each in one SQL statement.
**Next:** Describe the new hype score and anomaly rule in CLAUDE.md and the README.

## 6cd1330 — 2026-12-21
**Done:** CLAUDE.md and the README describe the percent-rank hype score, the share-based z-score, the change column and the new table columns.
**Next:** Redesign the dashboard around stories per week and explained anomalies.

## a99e697 — 2026-12-21
**Done:** The project requires Streamlit 1.68, which has st.pills, st.segmented_control and badges, and declares Altair, which the dashboard imports directly.
**Next:** Rebuild the dashboard on those components.

## 9efdeec — 2026-12-21
**Done:** The dashboard has a This week view (unusual keywords with a plain sentence and their top story, biggest movers with signed changes and a 5-story floor, a table of every keyword) and a Trends view (zero-filled weekly lines with a fixed colour per keyword and the week in progress as a hollow point), category pills applied in SQL, a How the numbers work expander and its theme in .streamlit/config.toml.
**Next:** Let the app fetch its own database on Streamlit Cloud.

## ae5ae82 — 2026-12-21
**Done:** The app downloads hn.duckdb from DUCKDB_DOWNLOAD_URL when it is missing, unreadable, on an older schema or more than a day old, at most once an hour, and renames it into place only when it holds the current schema; startup.sh is gone.
**Next:** Update the README and CLAUDE.md.

## ddbf77e — 2026-12-21
**Done:** The README and CLAUDE.md describe the two views and the app's own database download, without the startup.sh steps.
**Next:** Rewrite the README around the redesigned dashboard.

## 57a2ed0 — 2026-12-21
**Done:** CLAUDE.md names main as the base branch, the release asset as the database's home, the full layout and only working commands; the original plan and the Git LFS attributes are deleted.
**Next:** Rewrite the README from the final code and numbers.

## 26e6d19 — 2026-12-21
**Done:** The README opens with what TechPulse answers, a dashboard screenshot and the tests badge, with a By the numbers table, a diagram, the formulas, Data, local setup, Deploy and the limitations that are still true.
**Next:** Correct the Git LFS line in progress.md.

## 27dc6d1 — 2026-12-21
**Done:** progress.md says the database is a release asset, not in Git LFS.
**Next:** Ship the program's pull request.

## b1c242c — 2026-12-21
**Done:** The README says which database its figures come from.
**Next:** Fix the review findings.

## 14d426e — 2026-12-21
**Done:** Plural keywords count (LLMs, Transformers) and Solid and Express are dropped.
**Next:** Close the store on failure.

## f353550 — 2026-12-21
**Done:** The flow closes its store on failure and the unreachable lost-rows check is gone.
**Next:** Give the daily workflow more time.

## 084a8e7 — 2026-12-21
**Done:** The daily workflow may run 60 minutes.
**Next:** Show every flagged keyword.

## 760e8d5 — 2026-12-21
**Done:** Unusual lists every flag and the chips and chart labels read well; the Measure control is gone.
**Next:** Recount the README numbers.

## 10ea4fb — 2026-12-21
**Done:** The README numbers and limitations are recounted.
**Next:** Fix the review findings.

## 447b13f — 2026-12-21
**Done:** The week view says that week throughout, the flag rule is written once, the unused transform loggers are gone, the README percentages and CLAUDE.md are corrected and the unusual test flags six keywords.
**Next:** Retake the screenshot.

## 76af1bc — 2026-12-21
**Done:** The unusual test uses keywords the taxonomy knows.
**Next:** Retake the screenshot.

## c2d08a9 — 2026-12-21
**Done:** docs/dashboard.png shows the current week view at 1280x800.
**Next:** Ship the program's pull request, then start the daily workflow by hand so the release database gets the new schema.

## 04abf9d — 2026-12-21
**Done:** Selected keyword chips on the Trends view show dark text on the orange chip instead of white.
**Next:** After merge, run the daily workflow once by hand with start_date 2026-05-18, so the release database gets the new schema and the missing stories.

## cd3670c — 2026-12-21
**Done:** A page request that times out or loses its connection is retried on its own instead of failing the whole fetch.
**Next:** After merge, run the daily workflow once by hand with start_date 2026-05-18.

## e16b401 — 2026-12-21
**Done:** The README counts the refetched published database, drops the missing-stories limitation and shows a new dashboard screenshot.
**Next:** Merge the README update.

## 9ac4453 — 2026-12-21
**Done:** web/ holds a Next.js static-export site (Editorial look, category pills, past weeks, trends, keyword table) that reads hn.duckdb at build time, with data tests on an in-memory DuckDB.
**Next:** Remove the Streamlit app.

## d88904e — 2026-12-21
**Done:** The Streamlit app, its theme, its tests, the daily timestamp file and the streamlit and altair packages are gone.
**Next:** Switch the daily workflow to a build hook.

## c7b8f67 — 2026-12-21
**Done:** The daily workflow no longer commits; it calls the Vercel build hook and enables itself again, and CI builds web/.
**Next:** Update the docs.

## Vercel site complete — 2026-12-21
**Done:**
- web/ static site replaces the Streamlit dashboard, with browsable past weeks and picks kept in the address
- Daily workflow calls the VERCEL_DEPLOY_HOOK build hook and re-enables itself; no bot commit
- CI job builds web/; README and CLAUDE.md describe the site
- web/scripts/connect-vercel.mjs, tested with stand-ins, connects radisa-techpulse and creates the hook
**Next:**
- After merge, run connect-vercel.mjs once with the kept Vercel token and store VERCEL_DEPLOY_HOOK (needs approval)
- Delete the Streamlit app on streamlit.app when the site is live

## 2efb60e — 2026-12-21
**Done:** Review fixes: site rebuilt with headline numbers, finding headlines, line-end names, dark mode and width-aware charts; Vercel setup script now uses the documented CLI; tests for headlines; docs and keep-alive source note.
**Next:** Independent review of this version, then proof.

## 9819aab — 2026-12-21
**Done:** Documented the static site, its deploy and the daily refresh in README and CLAUDE.md.
**Next:** Review fixes for the site.

## 47d95b3 — 2026-12-21
**Done:** Trend-chart names now sit at the last complete week and stay inside the plot; tests that had no failing run were checked against deliberate breaks; refresh-site.sh comment corrected.
**Next:** Re-review, then live proof.

## e76aeb7 — 2026-12-21
**Done:** Added a test for the top limit of the chart names and recorded failing runs for both limits.
**Next:** Re-review, then live proof.

## 0f20ac8 — 2026-12-21
**Done:** The hype column has room for 100.
**Next:** Movers label room, then proof.

## 7546d9d — 2026-12-21
**Done:** The movers chart leaves room for its longest value label, found while retaking the proof pictures.
**Next:** Re-review of the two small fixes, then the merge card.

## 3ab5ec6 — 2026-12-21
**Done:** The movers chart picks the largest scale at which every value label fits beside its own bar, with tests for the layout.
**Next:** Re-review, then the merge card.

## a53d832 — 2026-12-21
**Done:** The movers scale floor is 30px across the largest rise and fall again, with a phone-width test, and the no-fallers test has a recorded failing run.
**Next:** Re-review, then the merge card.

## fix(web): show why the Vercel setup stopped and try the REST link route — 2026-12-22
**Done:** The setup script now prints the CLI's real error (the first run showed only its spinner line) and falls back to the REST project-link route when git connect fails; tests cover both.
**Next:** Run the final setup once with its output logged, then deliver this fix.

## fix(web): correct the setup docs and guard the new error output — 2026-12-22
**Done:** Updated the script header, cliComplaint comment and README to say git linking can use the REST route; tests now assert the spinner line is gone and that a failing CLI cannot leak the token or hook address; targeted breaks recorded.
**Next:** Review of this version.

## feat(web): add copyright and contact footer — 2026-12-22
**Done:** The dashboard ends with a footer: © 2026 Radisa Rachmadi plus email, GitHub and LinkedIn links, with a render test.
**Next:** Review and merge.

## 39a14d8 — 2026-12-26
**Done:** Added the project page at the root, moved the dashboard to /dashboard and forwarded old root links.
**Next:** Wait for review.
