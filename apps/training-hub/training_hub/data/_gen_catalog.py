"""Regenerate scenario_catalog.json from catalog_rows.py.

Run from repo root:
  python apps/training-hub/training_hub/data/_gen_catalog.py

Or from backend/:
  python -m training_hub.data._gen_catalog
"""

from __future__ import annotations

import json
import sys
from pathlib import Path


def main() -> None:
    backend = Path(__file__).resolve().parents[2]
    if str(backend) not in sys.path:
        sys.path.insert(0, str(backend))
    from training_hub.data.catalog_rows import all_rows

    out = Path(__file__).with_name("scenario_catalog.json")
    rows = all_rows()
    out.write_text(json.dumps(rows, indent=2, ensure_ascii=False) + "\n", encoding="utf-8")
    print(f"Wrote {len(rows)} scenarios to {out}")


if __name__ == "__main__":
    main()
