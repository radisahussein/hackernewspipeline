"""Week-over-week change and z-score anomaly flags: weekly_mentions → keyword_velocity."""
import logging

from storage.db import DuckDBStore

log = logging.getLogger(__name__)


def compute_velocity(db: DuckDBStore) -> int:
    """Fill keyword_velocity for every complete week that has 12 weeks before it.
    Returns the number of rows written."""
    # weekly_mentions has a row for every keyword and week, so 12 rows back are 12 calendar weeks.
    db.conn.execute("""
        INSERT INTO keyword_velocity
        WITH stats AS (
            SELECT keyword, week_start, mention_count, share,
                   LAG(mention_count) OVER k AS previous_mentions,
                   AVG(share) OVER b AS baseline_share,
                   STDDEV_SAMP(share) OVER b AS baseline_share_std,
                   AVG(mention_count) OVER b AS baseline_mentions,
                   COUNT(*) OVER b AS baseline_weeks
            FROM weekly_mentions
            WINDOW k AS (PARTITION BY keyword ORDER BY week_start),
                   b AS (k ROWS BETWEEN 12 PRECEDING AND 1 PRECEDING)
        ),
        scored AS (
            SELECT *,
                   (share - baseline_share) / NULLIF(baseline_share_std, 0) AS z_score,
                   GREATEST(mention_count, previous_mentions) >= 5 AS enough_stories
            FROM stats
            -- The newest week is still in progress.
            WHERE baseline_weeks = 12 AND week_start < (SELECT MAX(week_start) FROM weekly_mentions)
        )
        SELECT keyword, week_start, mention_count - previous_mentions,
               baseline_share, baseline_share_std, baseline_mentions, z_score,
               enough_stories AND COALESCE(z_score > 2, false),
               enough_stories AND COALESCE(z_score < -2, false)
        FROM scored
    """)
    count = db.row_count("keyword_velocity")
    log.info("velocity: rows=%d", count)
    return count
