"""Tests for rebuilding the derived tables from raw_stories."""
import pytest

import transforms.rebuild as rebuild_mod
from transforms.rebuild import rebuild

DERIVED_TABLES = ("keyword_events", "weekly_mentions", "keyword_velocity")

# Stored Hacker News stories, spread over consecutive weeks.
STORIES = [
    (42280570, "Safe relational database queries using the Rust type system", 270, 172, "2024-11-30 09:29:39"),
    (42293723, "KlongPy: High-Performance Array Programming in Python", 128, 78, "2024-12-02 06:40:53"),
    (42336207, "Trailbase: Fast, single-file, open-source app server built using Rust and SQLite", 314, 99, "2024-12-06 04:00:19"),
    (42378843, "Limbo: A complete rewrite of SQLite in Rust", 373, 232, "2024-12-10 17:16:12"),
    (42434947, "Go Protobuf: The New Opaque API", 287, 212, "2024-12-16 20:18:01"),
    (42479233, "Query Apple's FindMy network with Python", 483, 179, "2024-12-21 12:14:55"),
]


@pytest.fixture
def db(in_memory_db):
    in_memory_db.conn.executemany(
        "INSERT INTO raw_stories (story_id, title, score, num_comments, created_at) VALUES (?, ?, ?, ?, ?)",
        STORIES,
    )
    return in_memory_db


def _snapshot(db) -> dict[str, list[tuple]]:
    return {t: db.conn.execute(f"SELECT * FROM {t} ORDER BY ALL").fetchall() for t in DERIVED_TABLES}


def test_rebuild_twice_identical_tables(db):
    rebuild(db)
    first = _snapshot(db)
    rebuild(db)
    assert _snapshot(db) == first


def test_rebuild_error_midway_keeps_previous_tables(db, monkeypatch):
    rebuild(db)
    before = _snapshot(db)
    db.conn.execute(
        "INSERT INTO raw_stories (story_id, title, score, num_comments, created_at) "
        "VALUES (42618130, 'Zig''s comptime is bonkers good', 469, 265, '2025-01-07 01:15:07')"
    )

    def fail(*args):
        raise RuntimeError("velocity failed")

    monkeypatch.setattr(rebuild_mod, "compute_velocity", fail)
    with pytest.raises(RuntimeError):
        rebuild(db)
    assert _snapshot(db) == before
