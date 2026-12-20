"""TechPulse dashboard: which tech names Hacker News talks about, week by week."""
import datetime
import functools
import logging
import os
import re
import shutil
import sys
import time
import urllib.request
from pathlib import Path

import altair as alt
import duckdb
import pandas as pd
import streamlit as st

sys.path.insert(0, str(Path(__file__).parent.parent))
from storage.db import DEFAULT_DB_PATH, DERIVED_SQL, SCHEMA_SQL
from transforms.taxonomy import KEYWORD_TO_CATEGORY, TAXONOMY

log = logging.getLogger(__name__)

DB_PATH = str(DEFAULT_DB_PATH)
REPO_URL = "https://github.com/radisahussein/hackernewspipeline"
NO_DATA = "There is no trend data to show yet: the database is missing or out of date."
CATEGORY_NAMES = ["All", *TAXONOMY]
CATEGORIES = pd.DataFrame(KEYWORD_TO_CATEGORY.items(), columns=["keyword", "category"])
PERIODS = {"3 months": 13, "6 months": 26, "1 year": 52, "All": None}
MEASURES = {"Stories per week": ("stories", "Stories per week"),
            "Hype score": ("hype", "Hype score (0-100, relative to each week)")}
HYPE_HELP = ("0.5 × stories + 0.3 × total points + 0.2 × total comments, each ranked 0-100 among all "
             "keywords that week.")
HOW_IT_WORKS = """
- **Stories** are Hacker News stories whose title names the keyword. A story can count for more than one keyword.
- **Hype score** is 0.5 × stories + 0.3 × total points + 0.2 × total comments, where each part is the keyword's rank from 0 to 100 among all keywords that week. It compares keywords within a week; it is not a count.
- **Unusual** means the keyword's share of the week's stories is more than 2 standard deviations above or below its average over the previous 12 weeks, weeks without stories included, and it had 5 or more stories this week or the week before.
- **Weeks** run Monday to Sunday, in UTC. *This week* shows the latest complete week; the trend chart also shows the current week so far as a hollow point.
"""


def _columns(con: duckdb.DuckDBPyConnection) -> set[tuple[str, str]]:
    return set(con.execute("SELECT table_name, column_name FROM information_schema.columns").fetchall())


@functools.cache
def _schema() -> set[tuple[str, str]]:
    with duckdb.connect() as con:
        con.execute(SCHEMA_SQL + DERIVED_SQL)
        return _columns(con)


def _usable(path: str) -> bool:
    """True when the file opens and holds every table and column the current schema defines."""
    try:
        with duckdb.connect(path, read_only=True) as con:
            return _schema() <= _columns(con)
    except duckdb.Error:
        return False


@st.cache_resource(ttl=3600, show_spinner="Downloading the latest data...")
def _download(url: str) -> None:
    """Replace the database with the published one if that one is usable. Cached for an hour,
    so a failed or unusable download is tried at most once an hour per process."""
    # A release page URL names the tag; the file sits under releases/download/<tag>/.
    url = re.sub(r"/releases/tag/([^/]+)$", r"/releases/download/\1/hn.duckdb", url)
    part = Path(DB_PATH).with_suffix(".download.duckdb")
    try:
        with urllib.request.urlopen(url, timeout=300) as response, open(part, "wb") as out:
            shutil.copyfileobj(response, out)
        if _usable(str(part)):
            # A rename never leaves a half-written file under the name readers open.
            os.replace(part, DB_PATH)
            st.cache_data.clear()
        else:
            log.warning("Downloaded database from %s lacks the current schema", url)
    except OSError as e:
        log.warning("Database download from %s failed: %s", url, e)
    finally:
        part.unlink(missing_ok=True)


def _db_ready() -> bool:
    """Refresh the database when it is missing, unreadable, on an old schema or a day old,
    if DUCKDB_DOWNLOAD_URL says where from; True when a usable database is in place."""
    url = os.getenv("DUCKDB_DOWNLOAD_URL")
    usable = _usable(DB_PATH)
    if url and not (usable and time.time() - os.path.getmtime(DB_PATH) < 86400):
        _download(url)
        usable = _usable(DB_PATH)
    return usable


def _connect() -> duckdb.DuckDBPyConnection:
    return duckdb.connect(DB_PATH, read_only=True)


def _query(sql: str, **params) -> pd.DataFrame:
    with _connect() as con:
        con.register("categories", CATEGORIES)
        return con.execute(sql, params).df()


@st.cache_data(ttl=3600)
def get_overview() -> dict:
    """Story count, first story, last update and the latest complete week."""
    return _query("""
        SELECT COUNT(*) AS stories, MIN(created_at) AS since, MAX(fetched_at) AS updated,
               (SELECT MAX(week_start) FROM keyword_velocity) AS week
        FROM raw_stories
    """).iloc[0].to_dict()


@st.cache_data(ttl=3600)
def get_unusual(week: datetime.date, category: str) -> pd.DataFrame:
    """Up to 5 flagged keywords of the week, most unusual first, each with its top story."""
    return _query("""
        WITH week_stories AS (
            SELECT ke.keyword, rs.story_id, rs.title, rs.score, rs.num_comments, rs.created_at
            FROM keyword_events ke JOIN raw_stories rs USING (story_id)
            WHERE date_trunc('week', rs.created_at) = $week
        )
        SELECT keyword, category, wm.mention_count AS stories, kv.baseline_mentions,
               s.story_id, s.title, s.score, s.num_comments, s.created_at
        FROM keyword_velocity kv
        JOIN weekly_mentions wm USING (keyword, week_start)
        JOIN categories USING (keyword)
        LEFT JOIN week_stories s USING (keyword)
        WHERE week_start = $week AND (is_trending OR is_crashing) AND $category IN ('All', category)
        -- One story per keyword before the limit, so one keyword's stories cannot push out another.
        QUALIFY row_number() OVER (PARTITION BY keyword ORDER BY s.score DESC NULLS LAST, s.story_id) = 1
        ORDER BY abs(kv.z_score) DESC
        LIMIT 5
    """, week=week, category=category)


@st.cache_data(ttl=3600)
def get_movers(week: datetime.date, category: str) -> pd.DataFrame:
    """Up to 6 risers and 6 fallers by change in stories vs the week before. Keywords with
    fewer than 5 stories in both weeks are left out."""
    return _query("""
        SELECT keyword, change, mention_count AS stories, mention_count - change AS previous,
               printf('%+d (%d → %d)', change, previous, stories) AS label
        FROM keyword_velocity
        JOIN weekly_mentions USING (keyword, week_start)
        JOIN categories USING (keyword)
        WHERE week_start = $week AND $category IN ('All', category)
          AND change <> 0 AND GREATEST(mention_count, mention_count - change) >= 5
        QUALIFY row_number() OVER (PARTITION BY change > 0 ORDER BY abs(change) DESC, keyword) <= 6
        ORDER BY change DESC, keyword
    """, week=week, category=category)


@st.cache_data(ttl=3600)
def get_week_table(week: datetime.date, category: str) -> pd.DataFrame:
    """Every keyword's stories, change and hype for the week, with its last 12 weeks of stories."""
    return _query("""
        WITH recent AS (
            SELECT keyword, list(mention_count ORDER BY week_start) AS trend
            FROM weekly_mentions
            WHERE week_start BETWEEN $week - INTERVAL 77 DAY AND $week
            GROUP BY keyword
        )
        SELECT keyword, category, mention_count AS stories, change, trend, hype_score AS hype
        FROM weekly_mentions
        JOIN keyword_velocity USING (keyword, week_start)
        JOIN recent USING (keyword)
        JOIN categories USING (keyword)
        WHERE week_start = $week AND $category IN ('All', category)
        ORDER BY stories DESC, keyword
    """, week=week, category=category)


@st.cache_data(ttl=3600)
def get_keywords(category: str) -> list[str]:
    """The category's keywords, most stories in the last 26 weeks first."""
    return _query("""
        SELECT keyword
        FROM weekly_mentions JOIN categories USING (keyword)
        WHERE $category IN ('All', category)
          AND week_start > (SELECT MAX(week_start) FROM weekly_mentions) - INTERVAL 182 DAY
        GROUP BY keyword
        ORDER BY SUM(mention_count) DESC, keyword
    """, category=category)["keyword"].tolist()


@st.cache_data(ttl=3600)
def get_trend(keywords: tuple[str, ...], since: datetime.date) -> pd.DataFrame:
    """Stories and hype per keyword for every week from `since`, weeks without stories included.
    The newest week is still in progress."""
    return _query("""
        SELECT week_start, keyword, mention_count AS stories, hype_score AS hype
        FROM weekly_mentions
        WHERE list_contains($keywords, keyword) AND week_start >= $since
        ORDER BY week_start, keyword
    """, keywords=list(keywords), since=since)


@st.cache_data(ttl=3600)
def get_top_stories(keywords: tuple[str, ...], since: datetime.date) -> pd.DataFrame:
    """The 10 stories with most points since `since` that name any of the keywords."""
    return _query("""
        SELECT story_id, title, score, num_comments, created_at,
               string_agg(keyword, ', ' ORDER BY keyword) AS keywords
        FROM keyword_events JOIN raw_stories USING (story_id)
        WHERE list_contains($keywords, keyword) AND created_at >= $since
        GROUP BY ALL
        ORDER BY score DESC, story_id
        LIMIT 10
    """, keywords=list(keywords), since=since)


def _day(value) -> str:
    return f"{value.day} {value:%b %Y}"


def _n(count: int, one: str, many: str) -> str:
    return f"{count:,} {one if count == 1 else many}"


def _md(text: str) -> str:
    """Escape Markdown, so a title shows as written ($ would otherwise start a formula)."""
    return re.sub(r"([!-/:-@\[-`{-~])", r"\\\1", text)


def _story(row) -> str:
    url = f"https://news.ycombinator.com/item?id={int(row.story_id)}"
    meta = (f"{_n(int(row.score), 'point', 'points')} · {_n(int(row.num_comments), 'comment', 'comments')}"
            f" · {_day(row.created_at)}")
    return f"[{_md(row.title)}]({url})  \n:gray[{meta}]"


def _colour_slots(previous: dict[str, int], selected: list[str], size: int) -> dict[str, int]:
    """Give each selected keyword a palette slot it keeps while it stays selected, so adding
    or removing a keyword never repaints the others."""
    slots = {k: s for k, s in previous.items() if k in selected}
    for keyword in selected:
        if keyword not in slots:
            slots[keyword] = min(set(range(size)) - set(slots.values()))
    return slots


def _unusual(week, category: str) -> None:
    st.subheader("Unusual this week", anchor=False)
    st.caption("Keywords with far more or far fewer stories than in a typical week.")
    rows = get_unusual(week, category)
    if rows.empty:
        st.write("Nothing unusual this week: every keyword is within its normal range.")
    for row in rows.itertuples():
        typical = f"about {row.baseline_mentions:.0f}" if row.baseline_mentions >= 1 else "fewer than 1"
        with st.container(border=True):
            st.markdown(f"**{row.keyword}** :gray-badge[{row.category}]  \n"
                        f"{_n(row.stories, 'story', 'stories')} this week vs {typical} in a typical week")
            if not pd.isna(row.story_id):
                st.markdown(_story(row))


def _bars(df: pd.DataFrame) -> alt.LayerChart:
    span = 1.6 * df["change"].abs().max()
    domain = [-span if (df["change"] < 0).any() else 0, span if (df["change"] > 0).any() else 0]
    base = alt.Chart(df).encode(
        y=alt.Y("keyword:N", sort=df["keyword"].tolist(), title=None),
        x=alt.X("change:Q", title="Change in stories vs last week", scale=alt.Scale(domain=domain)),
        tooltip=[alt.Tooltip("keyword:N", title="Keyword"), alt.Tooltip("label:N", title="Change")],
    )
    up, down = st.get_option("theme.greenColor"), st.get_option("theme.redColor")
    bars = base.mark_bar(cornerRadiusEnd=4, size=18).encode(
        color=alt.when(alt.datum.change > 0).then(alt.value(up)).otherwise(alt.value(down)))
    text = st.get_option("theme.textColor")
    rises = base.transform_filter("datum.change > 0").mark_text(align="left", dx=6, fontSize=12, color=text)
    falls = base.transform_filter("datum.change < 0").mark_text(align="right", dx=-6, fontSize=12, color=text)
    return (bars + rises.encode(text="label:N") + falls.encode(text="label:N")).properties(height=alt.Step(28))


def _movers(week, category: str) -> None:
    st.subheader("Biggest movers", anchor=False)
    st.caption("Change in stories vs last week. Keywords with fewer than 5 stories in both weeks are left out.")
    df = get_movers(week, category)
    if df.empty:
        st.write("No keyword with 5 or more stories changed this week.")
        return
    top = df.loc[df["change"].abs().idxmax()]
    rose = top.change > 0
    st.markdown(f"**{top.keyword} {'rose' if rose else 'fell'} most:** "
                f"{_n(top.stories, 'story', 'stories')}, {'up' if rose else 'down'} from {top.previous}.")
    st.altair_chart(_bars(df), alt="Bar chart of the change in stories vs last week for each keyword listed.")


def _week_table(week, category: str) -> None:
    df = get_week_table(week, category)
    with st.expander(f"All {len(df)} keywords this week"):
        st.dataframe(df, hide_index=True, column_config={
            "keyword": st.column_config.TextColumn("Keyword", pinned=True),
            "category": "Category",
            "stories": st.column_config.NumberColumn("Stories"),
            "change": st.column_config.NumberColumn("Change vs last week", format="%+d"),
            "trend": st.column_config.LineChartColumn("12-week trend", y_min=0),
            "hype": st.column_config.ProgressColumn(
                "Hype", min_value=0, max_value=100, format="%.0f", help=HYPE_HELP),
        })


def _this_week(week, category: str) -> None:
    left, right = st.columns(2, gap="large")
    with left:
        _unusual(week, category)
    with right:
        _movers(week, category)
    _week_table(week, category)


def _lines(df: pd.DataFrame, selected: list[str], field: str, title: str) -> alt.LayerChart:
    palette = st.get_option("theme.chartCategoricalColors")
    slots = _colour_slots(st.session_state.get("slots", {}), selected, len(palette))
    st.session_state.slots = slots
    current = df["week_start"].max()
    df = df.assign(
        in_progress=df["week_start"] == current,
        week=[f"{_day(w)}{' (in progress)' if w == current else ''}" for w in df["week_start"]],
    )
    base = alt.Chart(df).encode(
        # Month ticks: week ticks would fall on Sundays, a day before each Monday-to-Sunday week.
        x=alt.X("week_start:T", title=None, axis=alt.Axis(format="%b %Y", tickCount="month", labelAngle=0)),
        y=alt.Y(f"{field}:Q", title=title, axis=alt.Axis(tickMinStep=1)),
        color=alt.Color("keyword:N", legend=alt.Legend(orient="top", title=None), scale=alt.Scale(
            domain=selected, range=[palette[slots[k]] for k in selected])),
        tooltip=[alt.Tooltip("week:N", title="Week of"), alt.Tooltip("keyword:N", title="Keyword"),
                 alt.Tooltip("stories:Q", title="Stories"), alt.Tooltip("hype:Q", title="Hype", format=".0f")],
    )
    lines = base.transform_filter("!datum.in_progress").mark_line(strokeWidth=2)
    hover = base.mark_point(size=90, opacity=0)
    partial = base.transform_filter("datum.in_progress").mark_point(filled=False, size=60, strokeWidth=2)
    note = alt.Chart(pd.DataFrame({"week_start": [current]})).mark_text(
        text="in progress", align="right", baseline="top", dx=4, color=st.get_option("theme.textColor"),
    ).encode(x="week_start:T", y=alt.value(0))
    return (lines + partial + hover + note).properties(height=360)


def _trends(week, category: str) -> None:
    keywords = get_keywords(category)
    key = f"keywords-{category}"
    pick, period_col, measure_col = st.columns([3, 2, 2], vertical_alignment="bottom")
    selected = pick.multiselect("Keywords", keywords, default=keywords[:4], key=key,
                                max_selections=len(st.get_option("theme.chartCategoricalColors")))
    period = period_col.segmented_control("Period", list(PERIODS), default="6 months", required=True)
    measure = measure_col.segmented_control("Measure", list(MEASURES), default="Stories per week", required=True)
    if not selected:
        st.info("Pick one or more keywords to see their weekly trend.")
        st.button("Reset", on_click=st.session_state.pop, args=(key, None))
        return
    weeks = PERIODS[period]
    since = week - datetime.timedelta(weeks=weeks - 2) if weeks else datetime.date.min
    df = get_trend(tuple(selected), since)
    field, title = MEASURES[measure]
    st.altair_chart(_lines(df, selected, field, title),
                    alt=f"Line chart of {title.lower()} for {', '.join(selected)}, one line per keyword.")
    with st.expander("Numbers behind this chart"):
        table = df.assign(week_start=df["week_start"].dt.date)
        st.dataframe(table.pivot(index="week_start", columns="keyword", values=field)[selected])
    st.subheader("Top stories", anchor=False)
    st.caption(f"Most points in this period, for {', '.join(selected)}.")
    for row in get_top_stories(tuple(selected), since).itertuples():
        st.markdown(f"{_story(row)} · :gray[{row.keywords}]")


def _header(overview: dict) -> str:
    """Draw the provenance, week line and category pills; return the chosen category."""
    st.caption(
        f"{overview['stories']:,} stories since {_day(overview['since'])} · updated daily · "
        f"last update {_day(overview['updated'])}, {overview['updated']:%H:%M} UTC · "
        f"[Code on GitHub]({REPO_URL})")
    st.markdown(f"**Week of {_day(overview['week'])}** · the latest complete week, Monday to Sunday")
    return st.pills("Category", CATEGORY_NAMES, default="All", required=True)


def main() -> None:
    st.set_page_config(page_title="TechPulse · Hacker News tech trends", page_icon=":material/radar:",
                       layout="wide")
    st.title("TechPulse", anchor=False)
    st.markdown("Which languages, tools and AI names Hacker News is talking about, week by week.")
    overview = get_overview() if _db_ready() else None
    if overview is None or pd.isna(overview["week"]):
        st.info(NO_DATA)
        return
    category = _header(overview)
    week = overview["week"].date()
    this_week, trends = st.tabs(["This week", "Trends"])
    with this_week:
        _this_week(week, category)
    with trends:
        _trends(week, category)
    with st.expander("How the numbers work"):
        st.markdown(HOW_IT_WORKS)


if __name__ == "__main__":
    main()
