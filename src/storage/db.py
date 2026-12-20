import datetime
from pathlib import Path
from typing import Any

import duckdb
import pandas as pd

DEFAULT_DB_PATH = Path(__file__).parent.parent.parent / "hn.duckdb"

SCHEMA_SQL = """
CREATE TABLE IF NOT EXISTS raw_stories (
    story_id     INTEGER PRIMARY KEY,
    title        TEXT    NOT NULL,
    url          TEXT,
    score        INTEGER DEFAULT 0,
    num_comments INTEGER DEFAULT 0,
    created_at   TIMESTAMP,
    fetched_at   TIMESTAMP
);
"""

# Every table built from raw_stories. Each run replaces them all, so a rule change reaches every row.
DERIVED_SQL = """
CREATE OR REPLACE TABLE keyword_events (
    story_id INTEGER,
    keyword  TEXT
);

CREATE OR REPLACE TABLE weekly_mentions (
    keyword        TEXT,
    week_start     DATE,
    mention_count  INTEGER,
    share          DOUBLE,  -- fraction of all stories that week
    total_points   INTEGER,
    total_comments INTEGER,
    hype_score     DOUBLE,  -- 0-100, relative to the other keywords that week
    PRIMARY KEY (keyword, week_start)
);

CREATE OR REPLACE TABLE keyword_velocity (
    keyword            TEXT,
    week_start         DATE,
    change             INTEGER,  -- mentions minus the previous week's
    baseline_share     DOUBLE,   -- mean share over the previous 12 weeks
    baseline_share_std DOUBLE,
    baseline_mentions  DOUBLE,   -- mean mentions over the previous 12 weeks
    z_score            DOUBLE,
    is_trending        BOOLEAN,
    is_crashing        BOOLEAN,
    PRIMARY KEY (keyword, week_start)
);
"""


class DuckDBStore:
    def __init__(self, db_path: str | Path = DEFAULT_DB_PATH):
        self._path = str(db_path)
        self.conn = duckdb.connect(self._path)
        self.init_schema()

    def init_schema(self) -> None:
        self.conn.execute(SCHEMA_SQL)

    def fetch_start_ts(self) -> int:
        """Unix time the next fetch starts from: the newest stored story, or 3 days ago if
        that is earlier, so recent stories get their points and comments refreshed."""
        return self.conn.execute(
            "SELECT LEAST(epoch(MAX(created_at)), epoch(current_timestamp) - 3 * 86400)::BIGINT"
            " FROM raw_stories"
        ).fetchone()[0]

    def upsert_stories(self, stories: list[dict[str, Any]]) -> int:
        """Insert new stories and refresh points and comments of stored ones; titles, URLs and
        created_at never change. Returns the number of new rows."""
        if not stories:
            return 0
        # One statement cannot upsert a key twice: older DuckDB raises, newer keeps the first copy.
        batch = pd.DataFrame(stories).drop_duplicates("story_id", keep="last")
        fetched_at = datetime.datetime.now(datetime.UTC).replace(tzinfo=None)
        before = self.row_count("raw_stories")
        # Updating only changed rows keeps a repeated batch from touching fetched_at.
        self.conn.execute(
            """
            INSERT INTO raw_stories
                (story_id, title, url, score, num_comments, created_at, fetched_at)
            SELECT story_id, title, url, COALESCE(score, 0), COALESCE(num_comments, 0),
                   created_at, $fetched_at
            FROM batch
            ON CONFLICT (story_id) DO UPDATE SET
                score = excluded.score,
                num_comments = excluded.num_comments,
                fetched_at = excluded.fetched_at
            WHERE score IS DISTINCT FROM excluded.score
               OR num_comments IS DISTINCT FROM excluded.num_comments
            """,
            {"fetched_at": fetched_at},
        )
        return self.row_count("raw_stories") - before

    def row_count(self, table: str) -> int:
        return self.conn.execute(f"SELECT COUNT(*) FROM {table}").fetchone()[0]

    def close(self) -> None:
        self.conn.close()

    def __enter__(self):
        return self

    def __exit__(self, *_):
        self.close()
