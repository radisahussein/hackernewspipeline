# TechPulse — HN Tech Trend Radar

End-to-end data pipeline. Daily HN ingestion → keyword detection → hype scoring → static Next.js site on Vercel.

---

## Engineering Workflow

Every change follows this loop. No exceptions.

### 1. What is the issue?

State the problem in one sentence before touching any code.

- What is broken or missing?
- What is the expected behavior?
- What is the actual behavior?

If you cannot state the issue in one sentence, you do not understand it yet. Read more.

### 2. Next steps

Write out the plan before writing code.

- Which files are affected?
- What is the minimum change that fixes the issue?
- What could this break downstream?

Do not begin implementation until the plan is clear.

### 3. Explore

Read the relevant code first.

- Find where the issue lives (exact file + line)
- Trace the data flow: what calls what, what writes what
- Check tests — does a test already cover this case?
- Check the DuckDB schema if the change touches data

Stop at 90% confidence. Do not read the entire codebase for a scoped change.

### 4. Implement minimum code

Write the smallest change that solves the problem.

- No speculative abstractions
- No extra error handling for cases that cannot happen
- No comments explaining what the code does — only *why* if it is non-obvious
- Follow existing patterns in the file you are editing
- Functions under 50 lines. Files under 400 lines.

### 5. Write tests

Write tests before or immediately after implementing. Never skip.

Test locations:
- `src/tests/test_client.py` — HN API client, fetch windows, cap split, retry
- `src/tests/test_storage.py` — DuckDBStore upsert and fetch start time
- `src/tests/test_flow.py` — the flow's quality checks
- `src/tests/test_detector.py` — keyword detection, false positive cases
- `src/tests/test_aggregation.py` — weekly rollup SQL correctness
- `src/tests/test_anomaly.py` — z-score, trending/crashing flags
- `src/tests/test_refresh_site.py` — the workflow's build-hook step, with a stand-in server
- `src/tests/test_site_taxonomy.py` — `web/data/categories.json` matches the taxonomy
- `web/tests/` — the site's data layer on an in-memory DuckDB (`cd web && npm test`), the old-link forwarding, the stack versions against `uv.lock`, and the Vercel setup script with stand-ins
- `src/tests/test_rebuild.py` — rebuilding the derived tables: repeatable, rolls back on error

Test rules:
- One assertion per test when possible
- Name tests: `test_<what>_<condition>_<expected>`
- Use `pytest` with fixtures in `conftest.py`
- Mock `httpx` for all API calls — never hit the real HN API in tests
- For DuckDB tests: use an in-memory DB (`duckdb.connect(':memory:')`)

### 6. Execute tests — minimum twice

```bash
uv run pytest src/tests/ -v
# Wait for all to pass.
uv run pytest src/tests/ -v
# Must pass again. Flaky = broken.
cd web && npm test   # the site's tests, also twice
```

Tests must pass twice in a row to be considered stable. If you see a pass then fail, find the race condition or shared state before committing.

### 7. If tests fail — start over from step 1

Do not patch tests to pass. Do not add `# noqa`. Do not skip a failing test.

Go back to step 1. Reread the problem. Something in your plan was wrong.

---

## Branch Strategy

Base branch: `main`

One branch per change, named for what it does (`feat/...`, `fix/...`, `docs/...`).

### Create branch

Always branch from `main`:

```bash
git checkout main
git pull origin main
git checkout -b fix/short-description
```

### Commit rules

- Commit every logical unit of work — not everything at once
- Only commit when tests for newly written code pass
- Message format: `<type>: <description>` (types: `feat`, `fix`, `test`, `chore`, `refactor`)
- Keep commits small and focused. A commit should answer: "what changed and why?"

### After every commit — log

After each commit, append to `progress.md` in the repo root:

```
## <commit hash> — <date>
**Done:** <one sentence: what this commit added or fixed>
**Next:** <one sentence: what comes immediately after>
```

### Work done — stop

When a piece of work is complete:
1. All tests pass twice
2. All commits are on the branch
3. Append a summary to `progress.md`:

```
## <Title> complete — <date>
**Done:** <bullet list of everything built>
**Next:** <bullet list of what comes next>
```

4. Stop. Do not start the next piece of work until told to.

Do not open a PR or merge unless explicitly asked.

---

## Project Layout

```
├── CLAUDE.md
├── README.md
├── progress.md            # one entry per commit
├── pyproject.toml         # dependencies and pytest settings; uv.lock pins them
├── run_pipeline.py        # rebuild the derived tables without fetching
├── .github/workflows/
│   ├── daily_pipeline.yml # daily fetch + rebuild, uploads hn.duckdb to release v1.0.0, calls the Vercel build hook
│   └── tests.yml          # pytest, and the site's typecheck, tests and build, on every push and pull request
├── .github/scripts/refresh-site.sh  # build hook call + workflow re-enable
├── docs/site.png          # README screenshot
├── web/                   # Next.js static export: app/, components/, lib/ (queries, derive), tests/, scripts/
└── src/
    ├── ingestion/client.py      # fetch_stories(): 6-hour windows, split at Algolia's hit cap, retry
    ├── storage/db.py            # DuckDBStore: schema, upsert, fetch start time
    ├── transforms/
    │   ├── taxonomy.py          # TAXONOMY, patterns, NOT_KEYWORDS phrases
    │   ├── detector.py          # detect_keywords(title)
    │   ├── keyword_pipeline.py  # batch detection over raw_stories
    │   ├── rebuild.py           # rebuilds every derived table in one transaction
    │   ├── weekly_agg.py        # weekly_mentions: zero-filled grid with the hype score
    │   └── velocity.py          # keyword_velocity: change, z-score, trending/crashing flags
    ├── pipeline/flow.py         # Prefect flow: fetch, rebuild, quality checks
    └── tests/                   # conftest.py and one test_*.py per area listed above
```

The database `hn.duckdb` is not in Git: its home is the asset of the public release `v1.0.0`. The daily workflow downloads it, updates it and uploads it again; the site build and local runs download it from there. `*.duckdb` is git-ignored.

---

## Key Constraints

**DuckDB**: All state lives here. No in-memory state that survives a redeploy.

**Derived tables**: `keyword_events`, `weekly_mentions` and `keyword_velocity` are rebuilt from `raw_stories` on every run, in one transaction (`transforms/rebuild.py`). Never update them in place. Weekly tables are keyed by `week_start`, the Monday that starts the ISO week. `weekly_mentions` has a row for every keyword and every week from the first full week to the newest one, 0 mentions included.

**Idempotency**: Stories are upserted on `story_id`: a refetch updates only `score`, `num_comments` and `fetched_at`. Stored titles, URLs and `created_at` never change, and no row is ever deleted. Running twice must produce the same result.

**Keyword matching**: Titles only, never URLs. A keyword spelled with a capital keeps its first letter's case (`Go` never matches "go wrong", `GitLab` matches "Gitlab"); React, LoRA and Neon match only their exact spelling; all-caps and all-lowercase keywords also match their plural ("LLMs"); all-lowercase keywords match in any case. `"Go"` and `"R"` have full patterns in `AMBIGUOUS`. Add a phrase to `NOT_KEYWORDS` only when 10 or more stored titles hold it. Never match "going", "rusty", "go to". Test these explicitly.

**No real API calls in tests**: Mock `httpx.AsyncClient` in all client tests. HN Algolia has a 10k req/hr limit — tests must not consume it.

**Hype score formula**: `0.5 × rank(mentions) + 0.3 × rank(total points) + 0.2 × rank(total comments)`, where each rank is `PERCENT_RANK() × 100` among all keywords that week, so one outlier keyword or one viral story cannot set the scale.

**Anomaly threshold**: `z = (share − mean) / std`, where share is the keyword's fraction of that week's stories and mean and sample std are taken over the previous 12 calendar weeks, zero weeks included; z is NULL when std is 0. `is_trending = z > 2`, `is_crashing = z < -2`, each only when this week or the previous week has 5 or more mentions. Only complete weeks are scored: the newest week is still in progress. `change` is mentions minus the previous week's mentions.

**Site pages**: `/` is the project page (what it is, key numbers, trends preview, pipeline, stack); the dashboard is at `/dashboard`. Old root links carrying `week`, `kw`, `cat`, `period` or a dashboard `#section` are forwarded there by `ForwardOldLinks`. Python versions on the page live in `web/data/stack.json`, because the build sees only `web/`; a test keeps them equal to `uv.lock`, so update both together.

**Site data**: `web/` is a Next.js static export. `web/lib/queries.ts` reads the four tables once at build time and `web/lib/derive.ts` derives every view from that data in the browser; no query runs on a visit. Vercel Hobby only builds commits by the account owner, so the daily workflow makes no commit: it calls the `VERCEL_DEPLOY_HOOK` build hook and enables itself again.

---

## Commands

Dependencies and Python version: see `pyproject.toml` and `uv.lock`.

```bash
uv sync                                                  # install
uv run pytest src/tests/ -v                              # tests
(cd web && npm ci && npm run build && npm test)           # the site: downloads hn.duckdb, builds web/out, runs its tests
uv run python run_pipeline.py                            # rebuild the derived tables without fetching
uv run python src/pipeline/flow.py                       # fetch new stories, rebuild, quality checks
uv run python src/pipeline/flow.py --start 2024-05-18    # refetch every story since a date
```
