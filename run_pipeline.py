"""Rebuild the derived tables of hn.duckdb from raw_stories, without fetching."""
import sys

sys.path.insert(0, "src")

from storage.db import DuckDBStore
from transforms.rebuild import rebuild

with DuckDBStore() as db:
    rebuild(db)
    for table in ("keyword_events", "weekly_mentions", "keyword_velocity"):
        print(f"{table}: {db.row_count(table)} rows")
