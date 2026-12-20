"""Tests for the daily flow's quality gate — in-memory DuckDB, no Prefect run."""
import pytest

from pipeline.flow import run_quality_checks
from storage.db import DERIVED_SQL


@pytest.fixture
def db_with_one_story(in_memory_db):
    in_memory_db.conn.execute(DERIVED_SQL)
    in_memory_db.conn.execute("INSERT INTO raw_stories (story_id, title, created_at) VALUES (1, 'A', now())")
    return in_memory_db


def test_quality_checks_no_new_stories_raises(db_with_one_story):
    with pytest.raises(ValueError, match="no new stories"):
        run_quality_checks.fn(db_with_one_story, new_stories_count=0)


def test_quality_checks_no_keyword_events_raises(db_with_one_story):
    with pytest.raises(ValueError, match="keyword_events is empty"):
        run_quality_checks.fn(db_with_one_story, new_stories_count=1)
