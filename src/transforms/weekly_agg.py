"""Weekly rollup: keyword_events + raw_stories → weekly_mentions, with the hype score."""
import logging

from storage.db import DuckDBStore

log = logging.getLogger(__name__)


def run_weekly_aggregation(db: DuckDBStore) -> int:
    """Fill weekly_mentions with a row for every keyword and every week, zeros included, from the
    first full week to the newest one. Returns the number of rows written."""
    db.conn.execute("""
        INSERT INTO weekly_mentions
            (keyword, week_start, mention_count, share, total_points, total_comments, hype_score)
        WITH weeks AS (
            SELECT g.week_start::DATE AS week_start, COUNT(rs.story_id) AS stories
            -- +6 days: the first week is the first that starts on or after the first story's day.
            FROM (SELECT date_trunc('week', MIN(created_at)::DATE + 6) AS first_week,
                         date_trunc('week', MAX(created_at)) AS last_week
                  FROM raw_stories) b,
                 generate_series(b.first_week, b.last_week, INTERVAL 7 DAY) g(week_start)
            LEFT JOIN raw_stories rs ON date_trunc('week', rs.created_at) = g.week_start
            GROUP BY 1
        ),
        mentions AS (
            SELECT ke.keyword, date_trunc('week', rs.created_at)::DATE AS week_start,
                   COUNT(*) AS mention_count,
                   SUM(rs.score) AS total_points,
                   SUM(rs.num_comments) AS total_comments
            FROM keyword_events ke
            JOIN raw_stories rs USING (story_id)
            GROUP BY ALL
        ),
        grid AS (
            SELECT k.keyword, w.week_start, w.stories,
                   COALESCE(m.mention_count, 0) AS mention_count,
                   COALESCE(m.total_points, 0) AS total_points,
                   COALESCE(m.total_comments, 0) AS total_comments
            FROM (SELECT DISTINCT keyword FROM keyword_events) k
            CROSS JOIN weeks w
            LEFT JOIN mentions m USING (keyword, week_start)
        )
        SELECT keyword, week_start, mention_count,
               mention_count / NULLIF(stories, 0),
               total_points, total_comments,
               -- Percent ranks, not min-max: one outlier keyword or one viral story cannot set the scale.
               100 * (0.5 * PERCENT_RANK() OVER (w ORDER BY mention_count)
                    + 0.3 * PERCENT_RANK() OVER (w ORDER BY total_points)
                    + 0.2 * PERCENT_RANK() OVER (w ORDER BY total_comments))
        FROM grid
        WINDOW w AS (PARTITION BY week_start)
    """)
    count = db.row_count("weekly_mentions")
    log.info("weekly_agg: rows=%d", count)
    return count
