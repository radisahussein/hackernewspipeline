"""Weekly rollup: keyword_events + raw_stories → weekly_mentions."""
import logging

from storage.db import DuckDBStore

log = logging.getLogger(__name__)


def run_weekly_aggregation(db: DuckDBStore) -> int:
    """Fill weekly_mentions for every week, keyed by the Monday that starts the ISO week.
    Returns the number of rows written."""
    db.conn.execute("""
        INSERT INTO weekly_mentions
            (keyword, week_start, mention_count, weighted_score, avg_comments)
        SELECT
            ke.keyword,
            date_trunc('week', rs.created_at)::DATE     AS week_start,
            COUNT(*)                                     AS mention_count,
            CAST(SUM(rs.score) AS DOUBLE) / COUNT(*)    AS weighted_score,
            AVG(rs.num_comments)                         AS avg_comments
        FROM keyword_events ke
        JOIN raw_stories rs USING (story_id)
        GROUP BY ke.keyword, week_start
    """)
    count = db.row_count("weekly_mentions")
    log.info("weekly_agg: rows=%d", count)
    return count
