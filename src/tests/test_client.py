"""Tests for HNClient — all HTTP mocked, never hits real API."""
import re
from unittest.mock import AsyncMock, MagicMock, patch

import httpx
import pytest

from ingestion.client import fetch_stories, _parse_story


def _make_response(hits: list, nb_hits: int | None = None, status: int = 200) -> MagicMock:
    resp = MagicMock(spec=httpx.Response)
    resp.status_code = status
    resp.json.return_value = {"hits": hits, "nbHits": len(hits) if nb_hits is None else nb_hits}
    resp.raise_for_status = MagicMock()
    if status >= 400:
        resp.raise_for_status.side_effect = httpx.HTTPStatusError(
            "error", request=MagicMock(), response=resp
        )
    return resp


def _make_hit(
    object_id: str = "1",
    title: str = "Test story",
    created_at: str = "2024-01-15T10:00:00.000Z",
    points: int = 10,
    num_comments: int = 5,
    url: str = "https://example.com",
) -> dict:
    return {
        "objectID": object_id,
        "title": title,
        "created_at": created_at,
        "points": points,
        "num_comments": num_comments,
        "url": url,
    }


# --- _parse_story unit tests ---

def test_parse_story_valid_hit_returns_dict():
    hit = _make_hit(object_id="42", title="Rust 2.0 released")
    result = _parse_story(hit)
    assert result is not None
    assert result["story_id"] == 42
    assert result["title"] == "Rust 2.0 released"
    assert result["score"] == 10
    assert result["num_comments"] == 5


def test_parse_story_missing_title_returns_none():
    hit = _make_hit()
    hit["title"] = None
    assert _parse_story(hit) is None


def test_parse_story_missing_id_returns_none():
    hit = _make_hit()
    hit["objectID"] = None
    assert _parse_story(hit) is None


def test_parse_story_non_integer_id_returns_none():
    hit = _make_hit()
    hit["objectID"] = "not-a-number"
    assert _parse_story(hit) is None


def test_parse_story_null_score_defaults_to_zero():
    hit = _make_hit()
    hit["points"] = None
    result = _parse_story(hit)
    assert result is not None
    assert result["score"] == 0


# --- fetch_stories integration tests (mocked HTTP) ---

@pytest.fixture
def mock_get():
    with patch("httpx.AsyncClient") as mock_client_cls:
        mock_client = AsyncMock()
        mock_client_cls.return_value.__aenter__.return_value = mock_client
        yield mock_client.get


def _requested_windows(mock_get) -> list[tuple[int, int]]:
    """(start, end) of each request, read from its half-open created_at_i filter."""
    filters = [call.kwargs["params"]["numericFilters"] for call in mock_get.call_args_list]
    return [
        tuple(map(int, re.fullmatch(r"created_at_i>=(\d+),created_at_i<(\d+)", f).groups()))
        for f in filters
    ]


async def test_fetch_stories_single_window_returns_stories(mock_get):
    mock_get.return_value = _make_response([_make_hit(object_id=str(i)) for i in range(3)])
    result = await fetch_stories(0, 3600)
    assert [s["story_id"] for s in result] == [0, 1, 2]


async def test_fetch_stories_retries_on_429(mock_get):
    mock_get.side_effect = [_make_response([], status=429), _make_response([_make_hit()])]
    with patch("asyncio.sleep", new_callable=AsyncMock):
        result = await fetch_stories(0, 3600)
    assert len(result) == 1


# A read timeout on a real refetch since 18 May 2026 crashed the whole fetch on its first try.
async def test_fetch_stories_retries_on_read_timeout(mock_get):
    mock_get.side_effect = [httpx.ReadTimeout("timed out"), _make_response([_make_hit()])]
    with patch("asyncio.sleep", new_callable=AsyncMock):
        result = await fetch_stories(0, 3600)
    assert len(result) == 1


async def test_fetch_stories_skips_hits_with_missing_title(mock_get):
    hits = [_make_hit(object_id="1", title="Valid story"), {**_make_hit(object_id="2"), "title": None}]
    mock_get.return_value = _make_response(hits)
    result = await fetch_stories(0, 3600)
    assert [s["story_id"] for s in result] == [1]


async def test_fetch_stories_windows_share_boundaries_up_to_now(mock_get):
    mock_get.return_value = _make_response([])
    with patch("ingestion.client.time.time", return_value=15 * 3600):
        await fetch_stories(0)
    assert _requested_windows(mock_get) == [(0, 21600), (21600, 43200), (43200, 54000)]


async def test_fetch_stories_capped_window_is_split_into_halves(mock_get):
    mock_get.side_effect = [
        _make_response([_make_hit(object_id="99")], nb_hits=1000),
        _make_response([_make_hit(object_id="1")]),
        _make_response([_make_hit(object_id="2")]),
    ]
    await fetch_stories(0, 3600)
    assert _requested_windows(mock_get) == [(0, 3600), (0, 1800), (1800, 3600)]


async def test_fetch_stories_capped_window_returns_only_both_halves(mock_get):
    mock_get.side_effect = [
        _make_response([_make_hit(object_id="99")], nb_hits=1500),
        _make_response([_make_hit(object_id="1")]),
        _make_response([_make_hit(object_id="2")]),
    ]
    result = await fetch_stories(0, 3600)
    assert [s["story_id"] for s in result] == [1, 2]
