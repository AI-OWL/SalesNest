"""Plain-text PDF for a saved call or practice analysis."""

from __future__ import annotations

from typing import Any, Iterable


def build_analysis_pdf(
    *,
    title: str,
    customer: str,
    scores: dict[str, Any],
    strengths: Iterable[str],
    improvements: Iterable[str],
    next_steps: Iterable[str],
    what_happened: str,
    coaching: Iterable[dict[str, Any]],
    objections: Iterable[dict[str, Any]],
    transcript_lines: Iterable[str],
) -> bytes:
    sections: list[tuple[str, list[str]]] = [
        ("Call", [title or "Call analysis", f"Customer: {customer or 'Customer'}"]),
        (
            "Scores",
            [
                f"Overall: {_num(scores.get('overall'))}",
                f"Tonality: {_num(scores.get('tonality'))}",
                f"Pacing: {_num(scores.get('pacing'))}",
                f"Objection handling: {_num(scores.get('objection_handling'))}",
                f"Talk listen balance: {_num(scores.get('talk_listen_ratio'))}",
            ],
        ),
        ("What happened", _paragraphs(what_happened) or ["The written recap is not ready yet."]),
        ("What landed", _lines(strengths) or ["None listed."]),
        ("What to change", _lines(improvements) or ["None listed."]),
        ("Next steps", _lines(next_steps) or ["None listed."]),
        ("What to say instead", _coaching_lines(coaching) or ["No line rewrites yet."]),
        ("Objections", _objection_lines(objections) or ["No objections listed."]),
        ("Transcript", list(transcript_lines) or ["No transcript saved."]),
    ]
    wrapped: list[str] = []
    for heading, body in sections:
        wrapped.append("")
        wrapped.append(heading.upper())
        for line in body:
            wrapped.extend(_wrap(line, 92))
    return _render_pdf([line for line in wrapped if line is not None])


def _num(value: Any) -> str:
    try:
        return str(int(round(float(value))))
    except (TypeError, ValueError):
        return "—"


def _lines(items: Iterable[str]) -> list[str]:
    out: list[str] = []
    for item in items:
        text = str(item or "").strip()
        if text:
            out.append(f"- {text}")
    return out


def _paragraphs(text: str) -> list[str]:
    clean = " ".join(str(text or "").split())
    return [clean] if clean else []


def _coaching_lines(items: Iterable[dict[str, Any]]) -> list[str]:
    out: list[str] = []
    for item in items:
        said = str(item.get("user_said") or "").strip()
        wrong = str(item.get("what_was_wrong") or "").strip()
        better = str(item.get("better_approach") or "").strip()
        if not said and not better:
            continue
        out.append(f"Said: {said}")
        if wrong:
            out.append(f"What happened: {wrong}")
        if better:
            out.append(f"Should have said: {better}")
        out.append("")
    return out


def _objection_lines(items: Iterable[dict[str, Any]]) -> list[str]:
    out: list[str] = []
    for item in items:
        objection = str(item.get("objection") or "").strip()
        if not objection:
            continue
        response = str(item.get("rep_response") or "").strip()
        better = str(item.get("better_response") or "").strip()
        out.append(f"Customer: {objection}")
        if response:
            out.append(f"Rep: {response}")
        if better:
            out.append(f"Should have said: {better}")
        out.append("")
    return out


def _wrap(text: str, width: int) -> list[str]:
    words = str(text).split()
    if not words:
        return [""]
    lines: list[str] = []
    current = words[0]
    for word in words[1:]:
        if len(current) + 1 + len(word) <= width:
            current = f"{current} {word}"
        else:
            lines.append(current)
            current = word
    lines.append(current)
    return lines


def _render_pdf(lines: list[str]) -> bytes:
    """Multi-page Helvetica PDF. Characters outside WinAnsi are dropped."""
    page_size = 46
    pages = [lines[i : i + page_size] for i in range(0, max(len(lines), 1), page_size)] or [[]]
    objects: list[bytes] = []

    def add(body: bytes) -> int:
        objects.append(body)
        return len(objects)

    font_id = add(b"<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>")
    content_ids: list[int] = []
    for page_lines in pages:
        content_ids.append(add(_page_stream(page_lines)))
    page_ids: list[int] = []
    for content_id in content_ids:
        page_ids.append(
            add(
                (
                    f"<< /Type /Page /Parent 0 0 R /MediaBox [0 0 612 792] "
                    f"/Resources << /Font << /F1 {font_id} 0 R >> >> "
                    f"/Contents {content_id} 0 R >>"
                ).encode("ascii")
            )
        )
    kids = " ".join(f"{page_id} 0 R" for page_id in page_ids)
    pages_id = add(f"<< /Type /Pages /Count {len(page_ids)} /Kids [{kids}] >>".encode("ascii"))
    for index, page_id in enumerate(page_ids):
        objects[page_id - 1] = objects[page_id - 1].replace(
            b"/Parent 0 0 R", f"/Parent {pages_id} 0 R".encode("ascii")
        )
    catalog_id = add(f"<< /Type /Catalog /Pages {pages_id} 0 R >>".encode("ascii"))

    out = bytearray(b"%PDF-1.4\n")
    offsets = [0]
    for number, body in enumerate(objects, start=1):
        offsets.append(len(out))
        out.extend(f"{number} 0 obj\n".encode("ascii"))
        out.extend(body)
        out.extend(b"\nendobj\n")
    xref = len(out)
    out.extend(f"xref\n0 {len(objects) + 1}\n".encode("ascii"))
    out.extend(b"0000000000 65535 f \n")
    for offset in offsets[1:]:
        out.extend(f"{offset:010d} 00000 n \n".encode("ascii"))
    out.extend(
        (
            f"trailer << /Size {len(objects) + 1} /Root {catalog_id} 0 R >>\n"
            f"startxref\n{xref}\n%%EOF"
        ).encode("ascii")
    )
    return bytes(out)


def _page_stream(lines: list[str]) -> bytes:
    commands = ["BT", "/F1 11 Tf", "54 750 Td", "14 TL"]
    for line in lines:
        commands.append(f"({_pdf_escape(line)}) Tj")
        commands.append("T*")
    commands.append("ET")
    stream = "\n".join(commands).encode("latin-1", errors="replace")
    return (
        b"<< /Length "
        + str(len(stream)).encode("ascii")
        + b" >>\nstream\n"
        + stream
        + b"\nendstream"
    )


def _pdf_escape(text: str) -> str:
    safe = text.replace("\\", "\\\\").replace("(", "\\(").replace(")", "\\)")
    return "".join(ch if 32 <= ord(ch) <= 126 else " " for ch in safe)
