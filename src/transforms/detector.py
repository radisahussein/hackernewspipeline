"""Keyword detection from story titles."""
from transforms.taxonomy import NOT_KEYWORDS, PATTERNS


def detect_keywords(title: str) -> list[str]:
    """Return the sorted keywords a story title mentions."""
    text = NOT_KEYWORDS.sub(" ", title)
    return sorted(kw for kw, pattern in PATTERNS.items() if pattern.search(text))
