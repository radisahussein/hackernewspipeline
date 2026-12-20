"""Tests for weekly aggregation and hype score computation."""
from datetime import date

import pytest

from storage.db import DERIVED_SQL, DuckDBStore
from transforms.weekly_agg import run_weekly_aggregation
from transforms.hype_score import compute_hype_scores


@pytest.fixture
def db():
    store = DuckDBStore(db_path=":memory:")
    store.conn.execute(DERIVED_SQL)
    yield store
    store.close()


def _insert_story(db, story_id, score, num_comments, created_at="2024-01-15 10:00:00"):
    db.conn.execute(
        "INSERT INTO raw_stories (story_id, title, score, num_comments, created_at) VALUES (?, ?, ?, ?, ?)",
        [story_id, f"Story {story_id}", score, num_comments, created_at],
    )


def _insert_keyword_event(db, story_id, keyword):
    db.conn.execute("INSERT INTO keyword_events (story_id, keyword) VALUES (?, ?)", [story_id, keyword])


WEEK = date(2024, 1, 15)


def test_weekly_agg_correct_mention_count(db):
    _insert_story(db, 1, score=100, num_comments=10)
    _insert_story(db, 2, score=200, num_comments=20)
    _insert_keyword_event(db, 1, "Rust")
    _insert_keyword_event(db, 2, "Rust")

    run_weekly_aggregation(db)

    row = db.conn.execute(
        "SELECT mention_count FROM weekly_mentions WHERE keyword='Rust' AND week_start=?",
        [WEEK],
    ).fetchone()
    assert row is not None
    assert row[0] == 2


def test_weekly_agg_correct_weighted_score(db):
    _insert_story(db, 1, score=100, num_comments=10)
    _insert_story(db, 2, score=200, num_comments=20)
    _insert_keyword_event(db, 1, "Rust")
    _insert_keyword_event(db, 2, "Rust")

    run_weekly_aggregation(db)

    row = db.conn.execute(
        "SELECT weighted_score FROM weekly_mentions WHERE keyword='Rust' AND week_start=?",
        [WEEK],
    ).fetchone()
    assert row is not None
    assert abs(row[0] - 150.0) < 0.01  # (100+200)/2


def test_weekly_agg_correct_avg_comments(db):
    _insert_story(db, 1, score=100, num_comments=10)
    _insert_story(db, 2, score=200, num_comments=30)
    _insert_keyword_event(db, 1, "Python")
    _insert_keyword_event(db, 2, "Python")

    run_weekly_aggregation(db)

    row = db.conn.execute(
        "SELECT avg_comments FROM weekly_mentions WHERE keyword='Python' AND week_start=?",
        [WEEK],
    ).fetchone()
    assert row is not None
    assert abs(row[0] - 20.0) < 0.01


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


def test_hype_score_within_0_100_range(db):
    # Insert 3 keywords with varied counts so normalization has range
    for i, (kw, mentions, score, comments) in enumerate([
        ("Python", 100, 500, 50),
        ("Rust",   50,  200, 20),
        ("Go",     10,  100, 5),
    ]):
        for j in range(mentions if i == 0 else (50 if i == 1 else 10)):
            sid = i * 1000 + j
            _insert_story(db, sid, score=score // max(mentions, 1), num_comments=comments // max(mentions, 1))
            _insert_keyword_event(db, sid, kw)

    run_weekly_aggregation(db)
    compute_hype_scores(db, WEEK)

    rows = db.conn.execute(
        "SELECT keyword, hype_score FROM weekly_mentions WHERE week_start=?", [WEEK]
    ).fetchall()
    assert len(rows) >= 3
    for kw, hs in rows:
        assert hs is not None, f"{kw} has NULL hype_score"
        assert 0.0 <= hs <= 100.0, f"{kw} hype_score {hs} out of range"


def test_hype_score_highest_for_most_mentioned(db):
    # Python: 50 mentions, Go: 5 mentions — Python should score higher
    for j in range(50):
        _insert_story(db, j, score=100, num_comments=10)
        _insert_keyword_event(db, j, "Python")
    for j in range(50, 55):
        _insert_story(db, j, score=100, num_comments=10)
        _insert_keyword_event(db, j, "Go")

    run_weekly_aggregation(db)
    compute_hype_scores(db, WEEK)

    python_score = db.conn.execute(
        "SELECT hype_score FROM weekly_mentions WHERE keyword='Python' AND week_start=?", [WEEK]
    ).fetchone()[0]
    go_score = db.conn.execute(
        "SELECT hype_score FROM weekly_mentions WHERE keyword='Go' AND week_start=?", [WEEK]
    ).fetchone()[0]
    assert python_score > go_score


def test_weekly_agg_no_data_returns_zero(db):
    assert run_weekly_aggregation(db) == 0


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
