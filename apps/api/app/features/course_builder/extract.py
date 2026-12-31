"""Extract text from uploaded files and fetched URLs."""

from __future__ import annotations

import csv
import io
import logging
import tempfile
from pathlib import Path
from typing import Optional, Tuple

import httpx

from app.features.hatch_admin.doc_extract import extract_text_from_docx, extract_text_from_pdf
from app.features.onboarding_rag.extraction import extract_document

logger = logging.getLogger(__name__)

MAX_UPLOAD_BYTES = 20 * 1024 * 1024
ALLOWED_SUFFIXES = {".txt", ".md", ".csv", ".pdf", ".docx"}


def extract_bytes(filename: str, content: bytes) -> str:
    suffix = Path(filename).suffix.lower()
    if suffix in {".txt", ".md"}:
        return content.decode("utf-8", errors="replace")
    if suffix == ".csv":
        decoded = content.decode("utf-8", errors="replace")
        reader = csv.reader(io.StringIO(decoded))
        return "\n".join(" | ".join(row) for row in reader)
    if suffix == ".pdf":
        return extract_text_from_pdf(content) or ""
    if suffix == ".docx":
        return extract_text_from_docx(content) or ""
    with tempfile.NamedTemporaryFile(suffix=suffix or ".txt", delete=True) as handle:
        handle.write(content)
        handle.flush()
        doc = extract_document(handle.name)
        return (doc.full_text if doc else "") or ""


def fetch_url_text(url: str, *, timeout: float = 15.0) -> Tuple[str, str]:
    headers = {"User-Agent": "SalesNestCourseBuilder/1.0"}
    with httpx.Client(timeout=timeout, follow_redirects=True, headers=headers) as client:
        response = client.get(url)
        response.raise_for_status()
        content_type = (response.headers.get("content-type") or "text/html").split(";")[0]
        body = response.content[:MAX_UPLOAD_BYTES]
    if "pdf" in content_type:
        text = extract_text_from_pdf(body) or ""
    else:
        raw = body.decode("utf-8", errors="replace")
        text = _strip_html(raw)
    return text, content_type


def _strip_html(raw: str) -> str:
    import re

    text = re.sub(r"(?is)<(script|style).*?>.*?</\1>", " ", raw)
    text = re.sub(r"(?is)<br\s*/?>", "\n", text)
    text = re.sub(r"(?is)</p>", "\n\n", text)
    text = re.sub(r"(?is)<[^>]+>", " ", text)
    text = re.sub(r"&nbsp;", " ", text)
    text = re.sub(r"&amp;", "&", text)
    text = re.sub(r"[ \t]+", " ", text)
    return re.sub(r"\n{3,}", "\n\n", text).strip()


def safe_filename(name: Optional[str]) -> str:
    value = (name or "upload.txt").replace("/", "_").replace("\\", "_")
    return value[:180]
