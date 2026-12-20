"""Keyword detection over every stored story title."""
import logging

import pandas as pd

from storage.db import DuckDBStore
from transforms.detector import detect_keywords

log = logging.getLogger(__name__)


def run_keyword_pipeline(db: DuckDBStore) -> int:
    """Fill keyword_events with the keywords of every story title. Returns the number of events."""
    stories = db.conn.execute("SELECT story_id, title FROM raw_stories").fetchall()
    events = pd.DataFrame(
        [(story_id, kw) for story_id, title in stories for kw in detect_keywords(title)],
        columns=["story_id", "keyword"],
    )
    db.conn.execute("INSERT INTO keyword_events SELECT story_id, keyword FROM events")
    log.info("keyword_pipeline: %d stories, %d keyword events", len(stories), len(events))
    return len(events)
