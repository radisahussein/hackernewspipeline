"""Tests for keyword detection — explicit false positive cases required."""
import pytest

from storage.db import DERIVED_SQL, DuckDBStore
from transforms.detector import detect_keywords
from transforms.keyword_pipeline import run_keyword_pipeline
from transforms.taxonomy import KEYWORD_TO_CATEGORY


# --- Rust ---

def test_detect_rust_in_plain_title():
    assert "Rust" in detect_keywords("Rust is memory safe")


def test_detect_rust_false_positive_rusty():
    assert "Rust" not in detect_keywords("Getting rusty at piano")


def test_detect_rust_false_positive_rusty_pipes():
    assert "Rust" not in detect_keywords("rusty old pipes in my basement")


# --- Go ---

def test_detect_go_in_plain_title():
    assert "Go" in detect_keywords("Go 1.22 released with new features")


def test_detect_go_not_matched_in_going():
    assert "Go" not in detect_keywords("Going to use a new approach")


def test_detect_go_not_matched_go_to():
    assert "Go" not in detect_keywords("We need to go to the store")


def test_detect_go_not_matched_go_ahead():
    assert "Go" not in detect_keywords("Go ahead and submit your PR")


def test_detect_go_not_matched_go_back():
    assert "Go" not in detect_keywords("Go back and read the docs first")


# --- Next.js ---

def test_detect_nextjs_in_title():
    assert "Next.js" in detect_keywords("Next.js 14 released with server actions")


def test_detect_nextjs_not_matched_next():
    # "Next" alone should not match "Next.js"
    result = detect_keywords("The next version is coming soon")
    assert "Next.js" not in result


# --- Python ---

def test_detect_python_in_title():
    assert "Python" in detect_keywords("Python 3.12 performance improvements")


# --- TypeScript ---

def test_detect_typescript_in_title():
    assert "TypeScript" in detect_keywords("TypeScript 5.4 adds new infer features")


# --- Docker ---

def test_detect_docker_in_title():
    assert "Docker" in detect_keywords("Docker Desktop 4.26 released")


# --- Titles only: a link's host and path are not mentions (most GitHub events came from github.com links) ---

def test_keyword_pipeline_keyword_only_in_url_gives_no_event():
    with DuckDBStore(db_path=":memory:") as db:
        db.conn.execute(DERIVED_SQL)
        db.conn.execute(
            "INSERT INTO raw_stories (story_id, title, url) VALUES "
            "(47293415, 'Warn about PyPy being unmaintained', 'https://github.com/astral-sh/uv/pull/17643')"
        )
        run_keyword_pipeline(db)
        assert db.row_count("keyword_events") == 0


# --- Symbols: C++, C# and F# end in a non-word character ---

def test_detect_cpp_before_space_gives_cpp():
    assert detect_keywords("C++ is great") == ["C++"]


def test_detect_cpp_with_standard_version_gives_cpp():
    assert detect_keywords("Reflection for C++26") == ["C++"]


def test_detect_csharp_in_title_gives_csharp():
    assert detect_keywords("C# for games") == ["C#"]


def test_detect_fsharp_in_title_gives_fsharp():
    assert detect_keywords("F# in production") == ["F#"]


# --- Case: a keyword spelled with a capital keeps its first letter's case ---

def test_detect_go_not_matched_lowercase_go_wrong():
    assert "Go" not in detect_keywords("What could go wrong")


def test_detect_react_not_matched_lowercase_verb():
    assert "React" not in detect_keywords("How to react to feedback")


def test_detect_react_not_matched_react_agent_pattern():
    assert "React" not in detect_keywords("A 300 LoC ReAct loop")


def test_detect_lora_not_matched_lora_radio():
    assert "LoRA" not in detect_keywords("Offline LoRa mesh")


def test_detect_neon_not_matched_arm_neon():
    assert "Neon" not in detect_keywords("Checking whether an ARM NEON register is zero")


def test_detect_solid_not_matched_solid_principles():
    assert "Solid" not in detect_keywords("The SOLID Principles illustrated using Clojure code examples [video]")


def test_detect_jax_other_capitalisation_gives_jax():
    assert detect_keywords("Getting started with Jax") == ["JAX"]


def test_detect_gitlab_other_capitalisation_gives_gitlab():
    assert detect_keywords("Gitlab 18.4 released") == ["GitLab"]


def test_detect_lowercase_keyword_capitalised_gives_keyword():
    assert detect_keywords("Uv: Unified Python Packaging") == ["Python", "uv"]


def test_detect_r_not_matched_at_end_of_title():
    assert "R" not in detect_keywords("Frozen 2 should be Rated R")


# --- Title Case phrases that name something else, each seen in 10 or more stories ---

@pytest.mark.parametrize("title, keyword", [
    ("Pokémon Go Death Tracker", "Go"),
    ("Lenovo Officially Announces the Legion Go S Handheld with SteamOS", "Go"),
    ("When to Let Go of a Dream (2011)", "Go"),
    ("The Tao Te Ching: The Ancient Case for Letting Go", "Go"),
    ("If You Could Go Faster Than Light, Time Wouldn't Run Backward at All", "Go"),
    ("OpenAI CTO: 'Some Creative Jobs Will Go Away'", "Go"),
    ("How Far Would You Go to Learn from Werner Herzog?", "Go"),
    ("I Tried to Be the Government. It Did Not Go Well", "Go"),
    ("Theory vs. Practice: Why Technical Interviews Go Wrong", "Go"),
    ("Elroy Air to Go Public", "Go"),
    ("To Get Good, Go After the Metagame", "Go"),
    ("AMD GPUs Go Brrr", "Go"),
    ("Iconiq, Go-To Wealth Adviser for Tech's Elite, Is Putting Billions into AI", "Go"),
    ("How Big Is Taylor Swift?", "Swift"),
    ("Jonathan Swift, Microfinance Pioneer", "Swift"),
    ("The Cursor Developer Habits Report Spring 2026", "Spring"),
    ("Unitree Robot Dance at Spring Festival [video]", "Spring"),
    ("A Crystal Ball for Evolution", "Crystal"),
    ("How London's Crystal Palace was built quickly (2024)", "Crystal"),
    ("Franz Kafka was a great procrastinator (2013)", "Kafka"),
    ("Fedora Asahi Remix 41 is now available", "Remix"),
    ("Claude Shannon's randomness-guessing machine", "Claude"),
    ("Five Years of the Gemini Protocol", "Gemini"),
    ("What's new in Gemini 4 Neon", "Neon"),
    ("UV chip kills bacteria and preserves food", "uv"),
])
def test_detect_phrase_naming_something_else_not_matched(title, keyword):
    assert keyword not in detect_keywords(title)


def test_detect_guarded_phrase_other_keyword_kept():
    assert detect_keywords("What's new in Gemini 4 Neon") == ["Gemini"]


# --- Taxonomy: AI model makers are listed once, under AI/ML ---

@pytest.mark.parametrize("keyword", ["Mistral", "Hugging Face"])
def test_category_ai_model_maker_is_ai_ml(keyword):
    assert KEYWORD_TO_CATEGORY[keyword] == "AI/ML"


# --- Multiple keywords ---

def test_detect_multiple_keywords_in_one_title():
    result = detect_keywords("Building a FastAPI backend with Docker and PostgreSQL")
    assert "FastAPI" in result
    assert "Docker" in result


def test_detect_returns_deduplicated_list():
    # Same keyword mentioned twice in title
    result = detect_keywords("Rust and Rust toolchain updates in Rust 2024")
    assert result.count("Rust") == 1


# --- Edge cases ---

def test_detect_empty_title_returns_empty():
    assert detect_keywords("") == []


def test_detect_unrelated_title_returns_empty():
    result = detect_keywords("My cat learned to open doors today")
    assert result == []


@pytest.mark.parametrize("title, keyword", [
    ("Fast groq-hosted LLMs vs. browser responsiveness", "LLM"),
    ("How Transformers work", "transformer"),
    ("Why diffusion models are slow", "diffusion model"),
    ("Text embedding explained", "embedding"),
])
def test_detect_keywords_plural_or_singular_form_matches(title, keyword):
    assert keyword in detect_keywords(title)


def test_detect_keywords_title_case_plural_verb_does_not_match():
    assert "React" not in detect_keywords("Everyone Reacts to the news")
