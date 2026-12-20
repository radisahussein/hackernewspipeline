"""Tests for the dashboard's data layer and database refresh — no Streamlit UI."""
import os
from datetime import date, datetime, timedelta

import duckdb
import pytest

import dashboard.app as app
from storage.db import DERIVED_SQL, SCHEMA_SQL, DuckDBStore
from transforms.rebuild import rebuild

PREVIOUS_WEEK = date(2024, 1, 8)
WEEK = date(2024, 1, 15)
IN_PROGRESS_WEEK = date(2024, 1, 22)


@pytest.fixture
def db(monkeypatch):
    """An in-memory store the dashboard's queries read through their own cursor."""
    store = DuckDBStore(db_path=":memory:")
    store.conn.execute(DERIVED_SQL)
    monkeypatch.setattr(app, "_connect", lambda: store.conn.cursor())
    yield store
    store.close()


def _week(db, keyword, previous, stories, z=0.0, trending=False, crashing=False):
    """One keyword's stories in the previous and the scored week, as the rebuild stores them."""
    db.conn.execute(
        "INSERT INTO weekly_mentions (keyword, week_start, mention_count, hype_score) VALUES (?, ?, ?, 50), (?, ?, ?, 50)",
        [keyword, PREVIOUS_WEEK, previous, keyword, WEEK, stories],
    )
    db.conn.execute(
        "INSERT INTO keyword_velocity (keyword, week_start, change, baseline_mentions, z_score, is_trending, is_crashing)"
        " VALUES (?, ?, ?, 1.0, ?, ?, ?)",
        [keyword, WEEK, stories - previous, z, trending, crashing],
    )


def _story(db, story_id, keyword, created_at, score=10):
    db.conn.execute(
        "INSERT INTO raw_stories (story_id, title, score, num_comments, created_at) VALUES (?, ?, ?, 1, ?)",
        [story_id, f"{keyword} story {story_id}", score, created_at],
    )
    db.conn.execute("INSERT INTO keyword_events VALUES (?, ?)", [story_id, keyword])


# ── This week ─────────────────────────────────────────────────────────────────

def test_get_movers_companies_lists_each_keyword_once_with_signed_change(db):
    for row in [("HashiCorp", 0, 19), ("Anthropic", 52, 61), ("Databricks", 5, 0),
                ("OpenAI", 71, 50), ("Snowflake", 7, 7), ("Python", 10, 30)]:
        _week(db, *row)
    movers = app.get_movers.__wrapped__(WEEK, "Companies")
    assert list(zip(movers["keyword"], movers["label"])) == [
        ("HashiCorp", "+19 (0 → 19)"),
        ("Anthropic", "+9 (52 → 61)"),
        ("Databricks", "-5 (5 → 0)"),
        ("OpenAI", "-21 (71 → 50)"),
    ]


def test_get_movers_keyword_under_five_stories_in_both_weeks_left_out(db):
    _week(db, "Posit", 2, 4)
    _week(db, "Confluent", 5, 1)
    assert app.get_movers.__wrapped__(WEEK, "All")["keyword"].tolist() == ["Confluent"]


def test_get_movers_keeps_six_biggest_each_way(db):
    risers = ["Python", "Rust", "Go", "Zig", "Kotlin", "Swift", "Ruby", "Java"]
    fallers = ["Docker", "Kubernetes", "Terraform", "Kafka", "Airflow", "Helm", "Ansible", "Pulumi"]
    for i, (up, down) in enumerate(zip(risers, fallers)):
        _week(db, up, 20, 21 + i)
        _week(db, down, 20, 19 - i)
    movers = app.get_movers.__wrapped__(WEEK, "All")
    assert movers["keyword"].tolist() == [
        "Java", "Ruby", "Swift", "Kotlin", "Zig", "Go",
        "Terraform", "Kafka", "Airflow", "Helm", "Ansible", "Pulumi",
    ]


def test_get_unusual_lists_each_flagged_keyword_once_before_the_limit(db):
    _week(db, "Rust", 2, 6, z=5.0, trending=True)
    _week(db, "Zig", 0, 5, z=3.0, trending=True)
    for i in range(6):
        _story(db, 100 + i, "Rust", datetime(2024, 1, 15 + i, 10), score=500 + i)
    _story(db, 200, "Zig", datetime(2024, 1, 16, 10), score=1)
    assert app.get_unusual.__wrapped__(WEEK, "All")["keyword"].tolist() == ["Rust", "Zig"]


def test_get_unusual_top_story_comes_from_that_week(db):
    _week(db, "Rust", 2, 5, z=5.0, trending=True)
    _story(db, 1, "Rust", datetime(2024, 1, 14, 23), score=900)  # Sunday of the week before
    _story(db, 2, "Rust", datetime(2024, 1, 21, 23), score=50)   # Sunday of this week
    _story(db, 3, "Rust", datetime(2024, 1, 15, 0), score=40)
    assert app.get_unusual.__wrapped__(WEEK, "All")["story_id"].tolist() == [2]


def test_get_unusual_lists_crashing_keyword_with_no_stories(db):
    _week(db, "Swift", 9, 0, z=-3.0, crashing=True)
    assert app.get_unusual.__wrapped__(WEEK, "All")["keyword"].tolist() == ["Swift"]


def test_get_overview_week_is_latest_complete_week(db):
    _week(db, "Rust", 2, 5)
    db.conn.execute("INSERT INTO weekly_mentions (keyword, week_start, mention_count) VALUES ('Rust', ?, 1)",
                    [IN_PROGRESS_WEEK])
    assert app.get_overview.__wrapped__()["week"].date() == WEEK


# ── Trends ────────────────────────────────────────────────────────────────────

def test_get_trend_sparse_keyword_has_every_week_with_zeros(db):
    monday = datetime(2024, 1, 1, 12)
    stories = [{"story_id": i, "title": f"Rust news {i}", "created_at": monday + timedelta(weeks=i)}
               for i in range(8)]
    stories += [{"story_id": 100 + w, "title": "Zig 0.13 released", "created_at": monday + timedelta(weeks=w)}
                for w in (1, 5)]
    for story in stories:
        story.update(url=None, score=1, num_comments=0)
    db.upsert_stories(stories)
    rebuild(db)
    trend = app.get_trend.__wrapped__(("Zig",), date(2024, 1, 1))
    assert list(zip(trend["week_start"].dt.date, trend["stories"])) == [
        (date(2024, 1, 1) + timedelta(weeks=w), 1 if w in (1, 5) else 0) for w in range(8)
    ]


def test_get_keywords_category_most_stories_first(db):
    _week(db, "Python", 5, 10)
    _week(db, "Rust", 5, 30)
    _week(db, "Claude", 90, 90)
    assert app.get_keywords.__wrapped__("Languages") == ["Rust", "Python"]


def test_colour_slots_adding_keyword_keeps_existing_colours():
    assert app._colour_slots({"Rust": 0, "Go": 1}, ["Rust", "Go", "Zig"], 6) == {"Rust": 0, "Go": 1, "Zig": 2}


def test_colour_slots_removing_keyword_keeps_the_others_and_frees_its_slot():
    slots = app._colour_slots({"Rust": 0, "Go": 1, "Zig": 2}, ["Rust", "Zig", "C++"], 6)
    assert slots == {"Rust": 0, "Zig": 2, "C++": 1}


# ── Database refresh ──────────────────────────────────────────────────────────

def _db_file(path, sql):
    with duckdb.connect(str(path)) as con:
        con.execute(sql)
    return path


@pytest.fixture
def local_db(tmp_path, monkeypatch):
    """An old-schema hn.duckdb (raw_stories only) the app would read, with no download set."""
    path = _db_file(tmp_path / "hn.duckdb", SCHEMA_SQL)
    monkeypatch.setattr(app, "DB_PATH", str(path))
    monkeypatch.delenv("DUCKDB_DOWNLOAD_URL", raising=False)
    app._download.clear()
    yield path
    app._download.clear()


def test_db_ready_old_schema_without_download_is_not_ready(local_db):
    assert app._db_ready() is False


def test_db_ready_old_schema_replaced_by_usable_download(local_db, tmp_path, monkeypatch):
    published = _db_file(tmp_path / "published.duckdb", SCHEMA_SQL + DERIVED_SQL)
    monkeypatch.setenv("DUCKDB_DOWNLOAD_URL", published.as_uri())
    assert app._db_ready() is True


def _age(path, days):
    then = datetime.now().timestamp() - days * 86400
    os.utime(path, (then, then))


def _published_with_one_story(tmp_path, monkeypatch):
    published = _db_file(tmp_path / "published.duckdb", SCHEMA_SQL + DERIVED_SQL +
                         "INSERT INTO raw_stories (story_id, title) VALUES (1, 'Rust 2.0')")
    monkeypatch.setenv("DUCKDB_DOWNLOAD_URL", published.as_uri())


def _stories(path):
    with duckdb.connect(str(path), read_only=True) as con:
        return con.execute("SELECT COUNT(*) FROM raw_stories").fetchone()[0]


def test_db_ready_unusable_download_keeps_usable_file(local_db, tmp_path, monkeypatch):
    _db_file(local_db, DERIVED_SQL)
    _age(local_db, 2)
    old = _db_file(tmp_path / "old.duckdb", SCHEMA_SQL)
    monkeypatch.setenv("DUCKDB_DOWNLOAD_URL", old.as_uri())
    assert app._db_ready() is True


def test_db_ready_usable_file_over_a_day_old_is_replaced(local_db, tmp_path, monkeypatch):
    _db_file(local_db, DERIVED_SQL)
    _age(local_db, 2)
    _published_with_one_story(tmp_path, monkeypatch)
    app._db_ready()
    assert _stories(local_db) == 1


def test_db_ready_usable_file_under_a_day_old_is_kept(local_db, tmp_path, monkeypatch):
    _db_file(local_db, DERIVED_SQL)
    _published_with_one_story(tmp_path, monkeypatch)
    app._db_ready()
    assert _stories(local_db) == 0


def test_db_ready_missing_file_is_not_ready(tmp_path, monkeypatch):
    monkeypatch.setattr(app, "DB_PATH", str(tmp_path / "hn.duckdb"))
    monkeypatch.delenv("DUCKDB_DOWNLOAD_URL", raising=False)
    assert app._db_ready() is False
