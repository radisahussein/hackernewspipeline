import asyncio
import time
from typing import Any

import httpx

BASE_URL = "https://hn.algolia.com/api/v1/search_by_date"
MAX_RETRIES = 3
WINDOW_SECONDS = 6 * 3600
# Algolia serves at most 1,000 hits per query; a window below that fits in one page of 1,000.
HIT_CAP = 1000


async def _fetch_page(client: httpx.AsyncClient, start_ts: int, end_ts: int) -> dict[str, Any]:
    params = {
        "tags": "story",
        "numericFilters": f"created_at_i>={start_ts},created_at_i<{end_ts}",
        "hitsPerPage": HIT_CAP,
    }
    delay = 1.0
    for attempt in range(MAX_RETRIES):
        last_try = attempt == MAX_RETRIES - 1
        try:
            resp = await client.get(BASE_URL, params=params, timeout=30.0)
        except httpx.TransportError:
            # A timeout or dropped connection is retried here: letting it escape restarts the
            # whole fetch, which for a refetch of months is hundreds of requests.
            if last_try:
                raise
        else:
            if resp.status_code != 429 and resp.status_code < 500:
                resp.raise_for_status()
                return resp.json()
            if last_try:
                resp.raise_for_status()
        await asyncio.sleep(delay)
        delay *= 2
    raise RuntimeError("unreachable")


def _parse_story(hit: dict[str, Any]) -> dict[str, Any] | None:
    story_id = hit.get("objectID")
    title = hit.get("title")
    if not story_id or not title:
        return None
    try:
        story_id = int(story_id)
    except (TypeError, ValueError):
        return None
    return {
        "story_id": story_id,
        "title": title,
        "url": hit.get("url"),
        "score": hit.get("points") or 0,
        "num_comments": hit.get("num_comments") or 0,
        "created_at": hit.get("created_at"),
    }


async def _fetch_window(client: httpx.AsyncClient, start_ts: int, end_ts: int) -> list[dict[str, Any]]:
    data = await _fetch_page(client, start_ts, end_ts)
    if data.get("nbHits", 0) >= HIT_CAP:
        mid = (start_ts + end_ts) // 2
        return await _fetch_window(client, start_ts, mid) + await _fetch_window(client, mid, end_ts)
    return [story for hit in data.get("hits", []) if (story := _parse_story(hit))]


async def fetch_stories(start_ts: int, end_ts: int | None = None) -> list[dict[str, Any]]:
    """Fetch stories created in [start_ts, end_ts), default now, in UTC windows of 6 hours or less.

    A window that reaches Algolia's hit cap is halved until every half fits, so no story is cut off.
    """
    end_ts = end_ts or int(time.time())
    stories: list[dict[str, Any]] = []
    async with httpx.AsyncClient() as client:
        for window_start in range(start_ts, end_ts, WINDOW_SECONDS):
            stories += await _fetch_window(client, window_start, min(window_start + WINDOW_SECONDS, end_ts))
    return stories
