"""The site's committed category list must match the taxonomy the pipeline detects with."""
import importlib.util
from pathlib import Path

SCRIPT = Path(__file__).parents[2] / "web" / "scripts" / "export_taxonomy.py"
COMMITTED = SCRIPT.parent.parent / "data" / "categories.json"


def test_categories_json_matches_taxonomy():
    spec = importlib.util.spec_from_file_location("export_taxonomy", SCRIPT)
    module = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(module)
    assert COMMITTED.read_text() == module.taxonomy_json()
