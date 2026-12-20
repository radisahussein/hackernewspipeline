"""Tests for DuckDBStore — all use in-memory DB."""
import time

import pytest

from storage.db import DuckDBStore


@pytest.fixture
def db():
    store = DuckDBStore(db_path=":memory:")
    yield store
    store.close()


def _story(
    story_id: int,
    title: str = "Test",
    score: int = 10,
    num_comments: int = 5,
    created_at: str = "2024-01-15T10:00:00.000Z",
) -> dict:
    return {
        "story_id": story_id,
        "title": title,
        "url": f"https://example.com/{story_id}",
        "score": score,
        "num_comments": num_comments,
        "created_at": created_at,
    }


def _rows(db: DuckDBStore) -> list[tuple]:
    return db._conn.execute("SELECT * FROM raw_stories ORDER BY story_id").fetchall()


@pytest.fixture(params=["America/New_York", "Asia/Tokyo"])
def local_tz(request, monkeypatch):
    monkeypatch.setenv("TZ", request.param)
    time.tzset()
    yield
    monkeypatch.undo()
    time.tzset()


def test_init_schema_creates_tables(db):
    tables = db._conn.execute(
        "SELECT table_name FROM information_schema.tables WHERE table_schema='main'"
    ).fetchall()
    table_names = {row[0] for row in tables}
    assert "raw_stories" in table_names
    assert "keyword_events" in table_names
    assert "weekly_mentions" in table_names
    assert "keyword_velocity" in table_names


def test_upsert_stories_returns_inserted_count(db):
    assert db.upsert_stories([_story(1), _story(2), _story(3)]) == 3


def test_upsert_stories_counts_only_new_story_ids(db):
    db.upsert_stories([_story(1), _story(2)])
    assert db.upsert_stories([_story(1), _story(3)]) == 1


def test_upsert_stories_empty_list_returns_zero(db):
    assert db.upsert_stories([]) == 0


def test_upsert_stories_existing_story_refreshes_points_and_comments_only(db):
    db.upsert_stories([_story(1, title="Original", score=3, num_comments=0)])
    db.upsert_stories([_story(1, title="Edited", score=250, num_comments=90, created_at="2025-01-01T00:00:00Z")])
    row = db._conn.execute("SELECT title, score, num_comments, created_at::VARCHAR FROM raw_stories").fetchone()
    assert row == ("Original", 250, 90, "2024-01-15 10:00:00")


def test_upsert_stories_existing_story_keeps_row_count(db):
    db.upsert_stories([_story(1, score=3)])
    db.upsert_stories([_story(1, score=250)])
    assert db.row_count("raw_stories") == 1


def test_upsert_stories_same_batch_twice_gives_identical_table(db):
    batch = [_story(1), _story(2, score=40)]
    db.upsert_stories(batch)
    first = _rows(db)
    db.upsert_stories(batch)
    assert _rows(db) == first


def test_upsert_stories_duplicate_story_id_in_batch_keeps_last_copy(db):
    db.upsert_stories([_story(1, score=5), _story(1, score=6)])
    assert db._conn.execute("SELECT score FROM raw_stories").fetchall() == [(6,)]


def test_fetch_start_ts_old_story_is_its_utc_epoch_in_any_local_zone(db, local_tz):
    db.upsert_stories([_story(1, created_at="2024-06-15T10:00:00Z"), _story(2, created_at="2024-06-20T10:00:00Z")])
    assert db.fetch_start_ts() == 1718877600  # 2024-06-20T10:00:00Z


def test_fetch_start_ts_recent_story_starts_three_days_back(db):
    db.upsert_stories([_story(1, created_at=time.strftime("%Y-%m-%dT%H:%M:%SZ", time.gmtime()))])
    assert abs(db.fetch_start_ts() - (time.time() - 3 * 86400)) < 60


def test_row_count_returns_correct_count(db):
    db.upsert_stories([_story(1), _story(2)])
    assert db.row_count("raw_stories") == 2


def test_upsert_stories_sets_fetched_at(db):
    db.upsert_stories([_story(1)])
    row = db._conn.execute("SELECT fetched_at FROM raw_stories WHERE story_id=1").fetchone()
    assert row[0] is not None


def test_upsert_stories_null_score_defaults_to_zero(db):
    story = _story(1)
    story["score"] = None
    db.upsert_stories([story])
    row = db._conn.execute("SELECT score FROM raw_stories WHERE story_id=1").fetchone()
    assert row[0] == 0
