"""
Document extraction adapter.

Primary backend: the local Docling project (``sales-nest-document-upload``), invoked in
its own environment via its local-file mode. It writes ``<stem>.document.json`` containing
``{document_json, markdown, pages, stats}`` which we read back. This keeps Docling's heavy
dependencies (PyTorch, layout models) out of the API process.

Fallback backend: lightweight pypdf / python-docx (``app.features.hatch_admin.doc_extract``),
so the pipeline works end-to-end before the Docling environment is provisioned.
"""

from __future__ import annotations

import json
import logging
import os
import re
import shlex
import subprocess
import tempfile
import zipfile
from dataclasses import dataclass, field
from datetime import datetime, timedelta, timezone
from pathlib import Path
from typing import Dict, List, Optional

from app.config import settings

logger = logging.getLogger(__name__)

# Formats Docling can handle that the basic backend cannot.
_DOCLING_ONLY_EXTENSIONS = {
    ".pptx",
    ".ppt",
    ".xlsx",
    ".html",
    ".htm",
    ".png",
    ".jpg",
    ".jpeg",
    ".tiff",
    ".tif",
    ".bmp",
    ".gif",
}
_BASIC_EXTENSIONS = {".pdf", ".docx"}
_OOXML_EXTENSIONS = {".docx", ".pptx", ".xlsx"}
# Metadata dates outside this window are treated as garbage (unset clocks, template defaults).
_MIN_PLAUSIBLE_DOCUMENT_DATE = datetime(1990, 1, 1, tzinfo=timezone.utc)


@dataclass
class ExtractedPage:
    page_no: int
    text: str


@dataclass
class ExtractedDocument:
    filename: str
    source_type: str = "document"
    backend: str = "basic"
    pages: List[ExtractedPage] = field(default_factory=list)
    markdown: str = ""
    num_pages: int = 0
    # The document's own date (file metadata), None when it can't be determined.
    document_date: Optional[datetime] = None

    @property
    def full_text(self) -> str:
        if self.markdown.strip():
            return self.markdown
        return "\n\n".join(p.text for p in self.pages if p.text.strip())

    @property
    def char_count(self) -> int:
        return len(self.full_text)


def docling_is_available() -> bool:
    """True when Docling-only formats (PPTX, XLSX, HTML, images) can be read here."""
    configured = (settings.ONBOARDING_RAG_EXTRACTION_BACKEND or "auto").lower()
    if configured == "basic":
        return False
    project_dir = (settings.DOCLING_PROJECT_DIR or "").strip()
    return bool(project_dir) and Path(project_dir).is_dir()


def requires_docling(filename: str) -> bool:
    return Path(filename).suffix.lower() in _DOCLING_ONLY_EXTENSIONS


def _plausible_date(dt: Optional[datetime]) -> Optional[datetime]:
    if dt is None:
        return None
    aware = dt if dt.tzinfo is not None else dt.replace(tzinfo=timezone.utc)
    if aware < _MIN_PLAUSIBLE_DOCUMENT_DATE:
        return None
    if aware > datetime.now(timezone.utc) + timedelta(days=1):
        return None
    return aware


def _pdf_metadata_date(path: Path) -> Optional[datetime]:
    try:
        from pypdf import PdfReader

        meta = PdfReader(path).metadata
    except Exception:  # noqa: BLE001
        return None
    if meta is None:
        return None
    for attr in ("modification_date", "creation_date"):
        try:
            value = getattr(meta, attr, None)
        except Exception:  # noqa: BLE001
            value = None
        found = _plausible_date(value)
        if found:
            return found
    return None


_CORE_DATE_RE = {
    "modified": re.compile(r"<dcterms:modified[^>]*>([^<]+)</dcterms:modified>"),
    "created": re.compile(r"<dcterms:created[^>]*>([^<]+)</dcterms:created>"),
}


def _ooxml_core_date(path: Path) -> Optional[datetime]:
    try:
        with zipfile.ZipFile(path) as zf:
            core = zf.read("docProps/core.xml").decode("utf-8", errors="ignore")
    except (KeyError, OSError, zipfile.BadZipFile):
        return None
    for key in ("modified", "created"):
        match = _CORE_DATE_RE[key].search(core)
        if not match:
            continue
        try:
            parsed = datetime.fromisoformat(match.group(1).strip().replace("Z", "+00:00"))
        except ValueError:
            continue
        found = _plausible_date(parsed)
        if found:
            return found
    return None


def read_document_date(path: str | Path) -> Optional[datetime]:
    """Last-modified (else created) date from the file's own metadata.

    Upload discards filesystem mtimes, so only embedded metadata is trusted.
    """
    p = Path(path)
    ext = p.suffix.lower()
    if ext == ".pdf":
        return _pdf_metadata_date(p)
    if ext in _OOXML_EXTENSIONS:
        return _ooxml_core_date(p)
    return None


def _resolve_backend(ext: str) -> str:
    configured = (settings.ONBOARDING_RAG_EXTRACTION_BACKEND or "auto").lower()
    if configured == "basic":
        return "basic"
    if configured == "docling":
        return "docling"
    # auto: prefer docling when it's configured & the file needs it or it's available.
    docling_ready = (
        bool(settings.DOCLING_PROJECT_DIR) and Path(settings.DOCLING_PROJECT_DIR).is_dir()
    )
    if ext in _DOCLING_ONLY_EXTENSIONS:
        return "docling"  # basic cannot handle these; try docling regardless
    if docling_ready:
        return "docling"
    return "basic"


def _scratch_dir() -> Path:
    base = settings.ONBOARDING_RAG_TEMP_DIR.strip() or tempfile.gettempdir()
    p = Path(base) / "onboarding_rag"
    p.mkdir(parents=True, exist_ok=True)
    return p


# ---------------------------------------------------------------------------
# Docling backend (subprocess against the local project)
# ---------------------------------------------------------------------------
def _extract_with_docling(path: Path) -> Optional[ExtractedDocument]:
    project_dir = settings.DOCLING_PROJECT_DIR.strip()
    if not project_dir or not Path(project_dir).is_dir():
        logger.warning("Docling backend requested but DOCLING_PROJECT_DIR is not set/valid")
        return None

    out_dir = _scratch_dir() / "docling_out"
    out_dir.mkdir(parents=True, exist_ok=True)

    env = dict(os.environ)
    env["LOCAL_INPUT_FILE"] = str(path)
    env["LOCAL_OUTPUT_DIR"] = str(out_dir)
    env["TEMP_DIR"] = str(_scratch_dir() / "docling_tmp")
    # Keep onboarding extraction fast: text + layout only, no VLM picture description.
    env.setdefault("PICTURE_DESCRIPTION_BACKEND", "local")
    env.setdefault("PDF_IMAGE_FALLBACK_ENABLED", "false")

    cmd = shlex.split(settings.DOCLING_RUN_COMMAND)
    try:
        proc = subprocess.run(
            cmd,
            cwd=project_dir,
            env=env,
            capture_output=True,
            text=True,
            timeout=settings.DOCLING_TIMEOUT_SECONDS,
        )
    except subprocess.TimeoutExpired:
        logger.error("Docling conversion timed out for %s", path.name)
        return None
    except FileNotFoundError:
        logger.error("Docling run command not found: %s", settings.DOCLING_RUN_COMMAND)
        return None

    if proc.returncode != 0:
        logger.error(
            "Docling conversion failed (%s): %s", proc.returncode, (proc.stderr or "")[:600]
        )
        return None

    stem = path.stem
    result_path = out_dir / f"{stem}.document.json"
    if not result_path.is_file():
        logger.error("Docling produced no result json at %s", result_path)
        return None

    try:
        data = json.loads(result_path.read_text(encoding="utf-8"))
    except (OSError, ValueError) as exc:
        logger.error("Could not read Docling result json: %s", exc)
        return None

    pages_raw = data.get("pages") or []
    pages = [
        ExtractedPage(page_no=int(p.get("page_no") or i + 1), text=str(p.get("text") or ""))
        for i, p in enumerate(pages_raw)
        if str(p.get("text") or "").strip()
    ]
    markdown = str(data.get("markdown") or "")
    num_pages = int((data.get("stats") or {}).get("num_pages") or len(pages) or 0)

    if not pages and markdown.strip():
        pages = [ExtractedPage(page_no=1, text=markdown)]

    return ExtractedDocument(
        filename=path.name,
        backend="docling",
        pages=pages,
        markdown=markdown,
        num_pages=num_pages or len(pages),
    )


# ---------------------------------------------------------------------------
# Basic backend (pypdf / python-docx) — reuses the existing extractor
# ---------------------------------------------------------------------------
def _extract_with_basic(path: Path) -> Optional[ExtractedDocument]:
    from app.features.hatch_admin.doc_extract import extract_text_from_docx, extract_text_from_pdf

    ext = path.suffix.lower()
    try:
        content = path.read_bytes()
    except OSError as exc:
        logger.error("Could not read %s: %s", path.name, exc)
        return None

    if ext == ".pdf":
        # Per-page extraction so chunks keep page citations.
        try:
            from pypdf import PdfReader

            reader = PdfReader(path)
            pages: List[ExtractedPage] = []
            for i, page in enumerate(reader.pages):
                txt = (page.extract_text() or "").strip()
                if txt:
                    pages.append(ExtractedPage(page_no=i + 1, text=txt))
            if pages:
                return ExtractedDocument(
                    filename=path.name, backend="basic", pages=pages, num_pages=len(pages)
                )
        except Exception as exc:  # noqa: BLE001
            logger.warning("pypdf per-page extraction failed, falling back to flat text: %s", exc)
        text = extract_text_from_pdf(content)
    elif ext == ".docx":
        text = extract_text_from_docx(content)
    else:
        logger.warning("Basic backend cannot handle %s", ext)
        return None

    if not text or not text.strip():
        return None
    return ExtractedDocument(
        filename=path.name,
        backend="basic",
        pages=[ExtractedPage(page_no=1, text=text.strip())],
        num_pages=1,
    )


def extract_document(path: str | Path) -> Optional[ExtractedDocument]:
    """Extract a single file using the configured backend, with graceful fallback."""
    p = Path(path)
    if not p.is_file():
        logger.error("extract_document: not a file: %s", p)
        return None

    ext = p.suffix.lower()
    backend = _resolve_backend(ext)

    if backend == "docling":
        doc = _extract_with_docling(p)
        if not (doc and doc.pages) and ext in _BASIC_EXTENSIONS:
            logger.warning("Docling failed for %s; falling back to basic backend", p.name)
            doc = _extract_with_basic(p)
    else:
        doc = _extract_with_basic(p)

    if doc is not None:
        doc.document_date = read_document_date(p)
    return doc


def text_to_document(
    filename: str,
    text: str,
    source_type: str = "note",
    document_date: Optional[datetime] = None,
) -> ExtractedDocument:
    """Wrap pasted notes / pre-scraped site text as a single-page document for the corpus."""
    clean = (text or "").strip()
    return ExtractedDocument(
        filename=filename,
        source_type=source_type,
        backend="text",
        pages=[ExtractedPage(page_no=1, text=clean)] if clean else [],
        num_pages=1 if clean else 0,
        document_date=document_date,
    )


def approx_token_count(text: str) -> int:
    """Cheap token estimate (~4 chars/token) for tier routing."""
    return max(0, len(text) // 4)


def supported_extension(filename: str) -> bool:
    ext = Path(filename).suffix.lower()
    return ext in (_BASIC_EXTENSIONS | _DOCLING_ONLY_EXTENSIONS)


def extension_backends() -> Dict[str, str]:
    return {
        "basic": ",".join(sorted(_BASIC_EXTENSIONS)),
        "docling": ",".join(sorted(_DOCLING_ONLY_EXTENSIONS)),
    }
