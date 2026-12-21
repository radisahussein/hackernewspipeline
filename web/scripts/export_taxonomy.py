"""Write web/data/categories.json from the keyword taxonomy, which lives in Python.

The site cannot import it at build time, so the file is committed and a test keeps it in sync.
Run: uv run python web/scripts/export_taxonomy.py
"""
import json
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).parents[2] / "src"))
from transforms.taxonomy import TAXONOMY  # noqa: E402

OUT = Path(__file__).parents[1] / "data" / "categories.json"


def taxonomy_json() -> str:
    return json.dumps({"categories": TAXONOMY}, indent=1, ensure_ascii=False) + "\n"


if __name__ == "__main__":
    OUT.write_text(taxonomy_json())
