"""Tests for week-over-week change and z-score anomaly flags."""
from datetime import date, timedelta

import pytest

from storage.db import DERIVED_SQL, DuckDBStore
from transforms.velocity import compute_velocity
from transforms.weekly_agg import run_weekly_aggregation

FIRST_MONDAY = date(2024, 1, 1)


@pytest.fixture
def db():
    store = DuckDBStore(db_path=":memory:")
    store.conn.execute(DERIVED_SQL)
    yield store
    store.close()


def _week(index: int) -> date:
    return FIRST_MONDAY + timedelta(weeks=index)


def _seed(db, keyword: str, mentions: list[int]) -> None:
    """Week i holds 100 untracked stories plus mentions[i] stories about keyword.
    The last listed week is the newest one, still in progress."""
    story_id = 0
    for index, count in enumerate(mentions):
        for tracked, n in ((False, 100), (True, count)):
            db.conn.execute(
                "INSERT INTO raw_stories (story_id, title, created_at) "
                "SELECT ? + i, 'A story', ?::TIMESTAMP + INTERVAL 10 HOUR FROM range(?) t(i)",
                [story_id, _week(index), n],
            )
            if tracked:
                db.conn.execute(
                    "INSERT INTO keyword_events SELECT ? + i, ? FROM range(?) t(i)", [story_id, keyword, n]
                )
            story_id += n
    run_weekly_aggregation(db)
    compute_velocity(db)


def _velocity(db, column: str, keyword: str, week: int):
    return db.conn.execute(
        f"SELECT {column} FROM keyword_velocity WHERE keyword = ? AND week_start = ?", [keyword, _week(week)]
    ).fetchone()[0]


# Twelve baseline weeks, then the scored week 12, then week 13 in progress.

def test_spike_triggers_is_trending(db):
    _seed(db, "Rust", [4, 6] * 6 + [30, 0])
    assert _velocity(db, "is_trending", "Rust", 12) is True


def test_fall_from_10_mentions_to_0_triggers_is_crashing(db):
    _seed(db, "Python", [9, 11, 10] * 4 + [0, 0])
    assert _velocity(db, "is_crashing", "Python", 12) is True


def test_stable_week_not_flagged(db):
    _seed(db, "Docker", [9, 11, 10] * 4 + [10, 0])
    assert _velocity(db, "is_trending OR is_crashing", "Docker", 12) is False


def test_one_story_this_week_never_flagged(db):
    # The share alone gives z above 3; fewer than 5 stories in both weeks keeps it unflagged.
    _seed(db, "GCP", [1] + [0] * 11 + [1, 0])
    assert _velocity(db, "is_trending", "GCP", 12) is False


def test_partial_week_carries_no_flag(db):
    _seed(db, "Rust", [4, 6] * 6 + [30])
    flagged = db.conn.execute(
        "SELECT COUNT(*) FROM keyword_velocity WHERE week_start = ? AND (is_trending OR is_crashing)", [_week(12)]
    ).fetchone()[0]
    assert flagged == 0


def test_baseline_spans_12_calendar_weeks_when_keyword_absent(db):
    _seed(db, "Zig", [6] + [0] * 10 + [6] + [6, 0])
    assert _velocity(db, "baseline_mentions", "Zig", 12) == 1.0


def test_change_is_mentions_minus_previous_week(db):
    _seed(db, "Go", [5] * 11 + [9, 5, 0])
    assert _velocity(db, "change", "Go", 12) == -4


def test_flat_baseline_z_score_is_null(db):
    _seed(db, "MCP", [0] * 12 + [8, 0])
    assert _velocity(db, "z_score", "MCP", 12) is None


def test_week_without_12_weeks_before_it_not_scored(db):
    _seed(db, "Rust", [4, 6] * 5 + [30, 0])
    assert db.row_count("keyword_velocity") == 0
