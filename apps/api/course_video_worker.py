#!/usr/bin/env python3
"""Container entrypoint for the course-video SQS worker.

``python -m app.features.course_video.worker`` fails with
ModuleNotFoundError when PYTHONPATH does not put /app first. This script
always inserts its own directory first, then starts the worker.
"""

from __future__ import annotations

import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent
if str(ROOT) not in sys.path:
    sys.path.insert(0, str(ROOT))

from app.features.course_video.worker import main  # noqa: E402

if __name__ == "__main__":
    main()
