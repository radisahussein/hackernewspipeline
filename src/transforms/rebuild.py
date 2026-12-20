"""Rebuild every derived table from raw_stories."""
from storage.db import DERIVED_SQL, DuckDBStore
from transforms.hype_score import compute_hype_scores
from transforms.keyword_pipeline import run_keyword_pipeline
from transforms.velocity import compute_velocity
from transforms.weekly_agg import run_weekly_aggregation


def rebuild(db: DuckDBStore) -> None:
    """Replace keyword_events, weekly_mentions and keyword_velocity in one transaction,
    so a failure leaves the previous tables in place and raw_stories is only read."""
    db.conn.begin()
    try:
        db.conn.execute(DERIVED_SQL)
        run_keyword_pipeline(db)
        run_weekly_aggregation(db)
        weeks = db.conn.execute("SELECT DISTINCT week_start FROM weekly_mentions ORDER BY 1").fetchall()
        # Velocity reads the hype scores of earlier weeks, so weeks go in order.
        for (week,) in weeks:
            compute_hype_scores(db, week)
            compute_velocity(db, week)
        db.conn.commit()
    except BaseException:
        db.conn.rollback()
        raise
