"""Workspace ingestion / watch prompts."""

from __future__ import annotations

from app.prompts.loader import render_prompt


def render_google_drive_chunk_prompt(
    *,
    file_name: str,
    chunk_index: int,
    chunk_total: int | str,
    content_text: str,
) -> str:
    return render_prompt(
        "workspace/google_drive_chunk.j2",
        {
            "file_name": file_name,
            "chunk_index": chunk_index,
            "chunk_total": chunk_total,
            "content_text": content_text,
        },
    )
