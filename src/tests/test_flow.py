"""Tests for the daily flow's quality gate — in-memory DuckDB, no Prefect run."""
import pytest

from pipeline.flow import run_quality_checks


@pytest.fixture
def db_with_one_story(in_memory_db):
    in_memory_db._conn.execute("INSERT INTO raw_stories (story_id, title, created_at) VALUES (1, 'A', now())")
    return in_memory_db


def test_quality_checks_fewer_rows_than_at_start_raises(db_with_one_story):
    with pytest.raises(ValueError, match="raw_stories lost rows"):
        run_quality_checks.fn(db_with_one_story, start_rows=2, new_stories_count=0)


def test_quality_checks_row_lost_while_others_added_raises(db_with_one_story):
    with pytest.raises(ValueError, match="raw_stories lost rows"):
        run_quality_checks.fn(db_with_one_story, start_rows=1, new_stories_count=1)
