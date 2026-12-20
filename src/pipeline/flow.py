"""Prefect daily pipeline: fetch → rebuild derived tables → quality check."""
import argparse
import asyncio
import calendar
import datetime
import sys
import time
from pathlib import Path

sys.path.insert(0, str(Path(__file__).parent.parent))

from prefect import flow, task, get_run_logger
from prefect.cache_policies import NO_CACHE

from ingestion.client import fetch_stories
from storage.db import DuckDBStore
from transforms.rebuild import rebuild


@task(retries=3, retry_delay_seconds=60, cache_policy=NO_CACHE)
async def fetch_new_stories(db: DuckDBStore, start_ts: int) -> int:
    logger = get_run_logger()
    stories = await fetch_stories(start_ts)
    inserted = db.upsert_stories(stories)
    logger.info("Fetched %d stories since %s, %d new",
                len(stories), datetime.datetime.fromtimestamp(start_ts, datetime.UTC), inserted)
    return inserted


# No retries: the rebuild is deterministic, so a second try would fail the same way.
@task(cache_policy=NO_CACHE)
def rebuild_derived_tables(db: DuckDBStore) -> None:
    started = time.monotonic()
    rebuild(db)
    get_run_logger().info(
        "Rebuilt derived tables in %.1f s: keyword_events=%d weekly_mentions=%d keyword_velocity=%d",
        time.monotonic() - started, db.row_count("keyword_events"),
        db.row_count("weekly_mentions"), db.row_count("keyword_velocity"),
    )


@task(cache_policy=NO_CACHE)
def run_quality_checks(db: DuckDBStore, start_rows: int, new_stories_count: int) -> None:
    end_rows = db.row_count("raw_stories")
    if end_rows < start_rows + new_stories_count:
        raise ValueError(
            f"Quality check FAILED: raw_stories lost rows: {start_rows} at the start + "
            f"{new_stories_count} new, but {end_rows} at the end"
        )

    if new_stories_count == 0:
        raise ValueError("Quality check FAILED: no new stories fetched — HN API may be down")

    keyword_events_count = db.row_count("keyword_events")
    if keyword_events_count == 0:
        raise ValueError("Quality check FAILED: keyword_events is empty — detector produced zero hits")

    max_created_at = db.conn.execute(
        "SELECT MAX(created_at) FROM raw_stories"
    ).fetchone()[0]
    if max_created_at is not None:
        if isinstance(max_created_at, datetime.datetime):
            age_hours = (datetime.datetime.now(datetime.UTC) - max_created_at.replace(tzinfo=datetime.UTC)).total_seconds() / 3600
            if age_hours > 26:
                raise ValueError(
                    f"Quality check FAILED: most recent story is {age_hours:.1f}h old (threshold: 26h)"
                )

    get_run_logger().info(
        "Quality checks PASSED: new_stories=%d keyword_events=%d",
        new_stories_count,
        keyword_events_count,
    )


@flow(name="hn-tech-radar-daily", log_prints=True)
async def daily_pipeline(start_date: datetime.date | None = None) -> None:
    db = DuckDBStore()
    start_rows = db.row_count("raw_stories")
    start_ts = calendar.timegm(start_date.timetuple()) if start_date else db.fetch_start_ts()

    new_count = await fetch_new_stories(db, start_ts)
    rebuild_derived_tables(db)
    run_quality_checks(db, start_rows, new_count)

    db.close()


if __name__ == "__main__":
    parser = argparse.ArgumentParser()
    parser.add_argument("--start", type=datetime.date.fromisoformat,
                        help="refetch every story created since this UTC date (YYYY-MM-DD)")
    asyncio.run(daily_pipeline(parser.parse_args().start))
