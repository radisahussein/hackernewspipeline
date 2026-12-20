"""Tests for the weekly rollup and its hype score."""
from datetime import date

import pytest

from storage.db import DERIVED_SQL, DuckDBStore
from transforms.weekly_agg import run_weekly_aggregation


@pytest.fixture
def db():
    store = DuckDBStore(db_path=":memory:")
    store.conn.execute(DERIVED_SQL)
    yield store
    store.close()


def _insert_story(db, story_id, score=10, num_comments=1, created_at="2024-01-15 10:00:00"):
    db.conn.execute(
        "INSERT INTO raw_stories (story_id, title, score, num_comments, created_at) VALUES (?, ?, ?, ?, ?)",
        [story_id, f"Story {story_id}", score, num_comments, created_at],
    )


def _insert_keyword_event(db, story_id, keyword):
    db.conn.execute("INSERT INTO keyword_events (story_id, keyword) VALUES (?, ?)", [story_id, keyword])


def _insert_mentions(db, keyword, first_id, points):
    """One story about keyword per entry of points, all in WEEK."""
    for offset, score in enumerate(points):
        _insert_story(db, first_id + offset, score=score, num_comments=score // 10)
        _insert_keyword_event(db, first_id + offset, keyword)


def _value(db, column, keyword, week):
    return db.conn.execute(
        f"SELECT {column} FROM weekly_mentions WHERE keyword = ? AND week_start = ?", [keyword, week]
    ).fetchone()[0]


WEEK = date(2024, 1, 15)


def test_weekly_agg_correct_mention_count(db):
    _insert_mentions(db, "Rust", 1, [100, 200])
    run_weekly_aggregation(db)
    assert _value(db, "mention_count", "Rust", WEEK) == 2


def test_weekly_agg_total_points_sums_story_points(db):
    _insert_mentions(db, "Rust", 1, [100, 200])
    run_weekly_aggregation(db)
    assert _value(db, "total_points", "Rust", WEEK) == 300


def test_weekly_agg_total_comments_sums_story_comments(db):
    _insert_mentions(db, "Python", 1, [100, 300])
    run_weekly_aggregation(db)
    assert _value(db, "total_comments", "Python", WEEK) == 40


def test_weekly_agg_share_is_fraction_of_all_stories_that_week(db):
    _insert_mentions(db, "Go", 1, [10])
    for story_id in (2, 3, 4):
        _insert_story(db, story_id)
    run_weekly_aggregation(db)
    assert _value(db, "share", "Go", WEEK) == 0.25


def test_weekly_agg_multiple_keywords(db):
    _insert_story(db, 1, score=50, num_comments=5)
    _insert_keyword_event(db, 1, "Go")
    _insert_keyword_event(db, 1, "Docker")

    run_weekly_aggregation(db)

    rows = db.conn.execute(
        "SELECT keyword FROM weekly_mentions WHERE week_start=? ORDER BY keyword",
        [WEEK],
    ).fetchall()
    assert rows == [("Docker",), ("Go",)]


def test_weekly_agg_week_without_stories_of_keyword_has_zero_row(db):
    _insert_mentions(db, "Zig", 1, [10])
    _insert_story(db, 2, created_at="2024-01-22 10:00:00")
    _insert_story(db, 3, created_at="2024-01-29 10:00:00")
    _insert_keyword_event(db, 3, "Zig")

    run_weekly_aggregation(db)

    assert _value(db, "mention_count", "Zig", date(2024, 1, 22)) == 0


def test_weekly_agg_partial_first_week_left_out(db):
    _insert_story(db, 1, created_at="2024-01-13 10:00:00")
    _insert_story(db, 2, created_at="2024-01-15 10:00:00")
    _insert_keyword_event(db, 1, "Rust")
    _insert_keyword_event(db, 2, "Rust")

    run_weekly_aggregation(db)

    assert db.conn.execute("SELECT week_start FROM weekly_mentions").fetchall() == [(WEEK,)]


def test_weekly_agg_no_data_returns_zero(db):
    assert run_weekly_aggregation(db) == 0


def test_hype_score_within_0_100_range(db):
    _insert_mentions(db, "Python", 1, [500] * 10)
    _insert_mentions(db, "Rust", 100, [200] * 5)
    _insert_mentions(db, "Go", 200, [100])

    run_weekly_aggregation(db)

    low, high = db.conn.execute("SELECT MIN(hype_score), MAX(hype_score) FROM weekly_mentions").fetchone()
    assert 0.0 <= low and high <= 100.0


def test_hype_score_highest_for_most_mentioned(db):
    _insert_mentions(db, "Python", 1, [100] * 50)
    _insert_mentions(db, "Go", 100, [100] * 5)

    run_weekly_aggregation(db)

    assert _value(db, "hype_score", "Python", WEEK) > _value(db, "hype_score", "Go", WEEK)


def test_hype_one_viral_story_not_above_keyword_with_more_mentions_and_points(db):
    _insert_story(db, 1, score=1000, num_comments=500)
    _insert_keyword_event(db, 1, "Hetzner")
    _insert_mentions(db, "Rust", 100, [220] * 5)
    _insert_mentions(db, "Python", 200, [100] * 20)

    run_weekly_aggregation(db)

    assert _value(db, "hype_score", "Hetzner", WEEK) < _value(db, "hype_score", "Rust", WEEK)


# Weeks are calendar weeks starting on Monday, so a week that spans New Year is one row.

def test_weekly_agg_week_spanning_new_year_2027_one_week_start(db):
    _insert_story(db, 1, score=10, num_comments=1, created_at="2026-12-28 09:00:00")
    _insert_story(db, 2, score=10, num_comments=1, created_at="2027-01-03 21:00:00")
    _insert_keyword_event(db, 1, "Rust")
    _insert_keyword_event(db, 2, "Rust")

    run_weekly_aggregation(db)

    rows = db.conn.execute("SELECT week_start, mention_count FROM weekly_mentions").fetchall()
    assert rows == [(date(2026, 12, 28), 2)]


def test_weekly_agg_week_spanning_new_year_2026_one_week_start(db):
    _insert_story(db, 1, score=10, num_comments=1, created_at="2025-12-29 09:00:00")
    _insert_story(db, 2, score=10, num_comments=1, created_at="2026-01-01 21:00:00")
    _insert_keyword_event(db, 1, "Rust")
    _insert_keyword_event(db, 2, "Rust")

    run_weekly_aggregation(db)

    rows = db.conn.execute("SELECT week_start, mention_count FROM weekly_mentions").fetchall()
    assert rows == [(date(2025, 12, 29), 2)]
