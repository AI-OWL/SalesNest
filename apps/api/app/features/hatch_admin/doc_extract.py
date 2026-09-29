"""
Extract text from company documents (PDF, DOCX) for Company Information context.
"""

import io
import logging
from typing import Optional

logger = logging.getLogger(__name__)

ALLOWED_CONTENT_TYPES = {
    "application/pdf",
    "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
}
ALLOWED_EXTENSIONS = {".pdf", ".docx"}
MAX_FILE_SIZE_BYTES = 10 * 1024 * 1024  # 10 MB


def extract_text_from_pdf(content: bytes) -> Optional[str]:
    """Extract text from PDF bytes."""
    try:
        from pypdf import PdfReader

        reader = PdfReader(io.BytesIO(content))
        parts = []
        for page in reader.pages:
            text = page.extract_text()
            if text:
                parts.append(text)
        return "\n\n".join(parts).strip() or None
    except Exception as e:
        logger.warning("PDF extraction failed: %s", e)
        return None


def extract_text_from_docx(content: bytes) -> Optional[str]:
    """Extract text from DOCX bytes."""
    try:
        from docx import Document

        doc = Document(io.BytesIO(content))
        parts = [p.text for p in doc.paragraphs if p.text.strip()]
        return "\n\n".join(parts).strip() or None
    except Exception as e:
        logger.warning("DOCX extraction failed: %s", e)
        return None


def extract_text(filename: str, content: bytes, content_type: str) -> Optional[str]:
    """
    Extract plain text from uploaded file. Supports PDF and DOCX.
    Returns None if unsupported type or extraction fails.
    """
    if len(content) > MAX_FILE_SIZE_BYTES:
        logger.warning("File too large: %s bytes", len(content))
        return None
    lower = filename.lower()
    if lower.endswith(".pdf") or content_type == "application/pdf":
        return extract_text_from_pdf(content)
    if (
        lower.endswith(".docx")
        or content_type == "application/vnd.openxmlformats-officedocument.wordprocessingml.document"
    ):
        return extract_text_from_docx(content)
    return None
