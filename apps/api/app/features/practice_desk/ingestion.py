"""Ingestion router: composer input -> listing link, facts, verification, brief, title.

Nothing here writes listing status. Status comes only from OpenHouseService.verify_listing_status,
which reads the MLS feed. A pasted link, typed note, or file is supporting input only.
"""

from __future__ import annotations

import logging
import re
from dataclasses import dataclass, field
from datetime import datetime, timezone
from typing import Any, Awaitable, Callable, Optional
from urllib.parse import urlparse
from uuid import UUID

from app.features.open_house.research import _fetch_page
from app.models.open_house import Listing, ListingFact

from . import ai
from .catalog import (
    FETCH_FAILED_MESSAGE,
    PLACEHOLDER_ADDRESS,
    UNREADABLE_INPUT_MESSAGE,
    next_session_status,
    verify_message,
)
from .extraction import GroundedFact, candidate_value, grounded_facts, normalize_address
from .sync import listing_eligible, sync_listing_sessions

logger = logging.getLogger(__name__)

_STEP_LABELS = {
    "read": "Reading your input",
    "classify": "Checking what the link is",
    "extract": "Pulling facts from the source",
    "verify": "Checking listing status with the MLS feed",
    "brief": "Writing the brief from the facts",
    "title": "Naming this session",
}


@dataclass
class SessionInput:
    input_type: str
    raw_input: str = ""
    attached_file_id: Optional[UUID] = None
    hinted_field_group: Optional[str] = None


@dataclass
class IngestPorts:
    fetch_page: Callable[[str], Awaitable[tuple[str, str]]] = _fetch_page
    classify: Callable[[str, str], Awaitable[ai.Classification]] = ai.classify_input_source
    extract: Callable[[str, Optional[str]], Awaitable[list[dict]]] = ai.extract_listing_facts
    title: Callable[[str], Awaitable[Optional[str]]] = ai.generate_session_title


@dataclass
class _Run:
    steps: list[dict] = field(default_factory=list)

    def set(self, key: str, status: str, detail: str = "") -> None:
        for step in self.steps:
            if step["key"] == key:
                step["status"] = status
                step["detail"] = detail
                return
        self.steps.append(
            {"key": key, "label": _STEP_LABELS[key], "status": status, "detail": detail}
        )


_URL = re.compile(r"https?://[^\s<>\"]+", re.IGNORECASE)


def _host(url: str) -> str:
    try:
        return (urlparse(url).hostname or "link").removeprefix("www.")
    except ValueError:
        return "link"


class IngestionRouter:
    def __init__(
        self,
        store: Any,
        open_house: Any,
        ports: IngestPorts | None = None,
        notify_stale: Callable[[Any, Any], Callable[[Any], None]] | None = None,
    ):
        self.store = store
        self.open_house = open_house
        self.ports = ports or IngestPorts()
        self.notify_stale = notify_stale

    async def run(self, session_id: UUID, payload: SessionInput) -> None:
        session = self.store.session(session_id)
        if session is None:
            return
        prior_status = session.status
        run = _Run()
        session.status = "verifying" if prior_status in ("draft", "verifying") else prior_status
        self._save(session, run, error=None)
        try:
            await self._route(session, payload, run, prior_status)
        except Exception:
            logger.exception("practice desk ingestion failed session=%s", session_id)
            self.store.rollback()
            session = self.store.session(session_id)
            if session is None:
                return
            self._fail(session, run, prior_status, UNREADABLE_INPUT_MESSAGE)

    async def _route(self, session, payload: SessionInput, run: _Run, prior_status: str) -> None:
        if payload.input_type == "url":
            await self._from_url(session, payload, run, prior_status)
        elif payload.input_type == "text":
            text = (payload.raw_input or "").strip()
            run.set("read", "done", "Used the words you typed.")
            await self._from_text(
                session,
                text,
                payload.hinted_field_group,
                run,
                source="agent_note",
                label="Your note",
            )
        elif payload.input_type == "file_ref":
            row = self.store.file(payload.attached_file_id) if payload.attached_file_id else None
            if row is None or row.owner_id != session.owner_id:
                run.set("read", "failed", "That file is no longer available.")
                self._fail(
                    session, run, prior_status, "Couldn't read that file — try uploading it again."
                )
                return
            run.set("read", "done", f"Read {row.file_name}.")
            await self._from_text(
                session,
                row.text_content,
                payload.hinted_field_group,
                run,
                source="agent_upload",
                label=row.file_name,
            )
        else:
            self._fail(session, run, prior_status, "That input type is not supported.")

    async def _from_url(self, session, payload: SessionInput, run: _Run, prior_status: str) -> None:
        raw = (payload.raw_input or "").strip()
        match = _URL.search(raw)
        url = match.group(0).rstrip(".,)") if match else raw
        note = (raw[: match.start()] + " " + raw[match.end() :]).strip() if match else ""
        run.set("read", "running", "Opening the page.")
        self._save(session, run)
        page_text, page_detail = await self.ports.fetch_page(url)
        if not page_text:
            run.set("read", "failed", page_detail)
            self._fail(session, run, prior_status, FETCH_FAILED_MESSAGE)
            return
        run.set("read", "done", page_detail)
        run.set("classify", "running")
        self._save(session, run)
        classification = await self.ports.classify(url, page_text)
        host = _host(url)
        self.store.add_message(
            session.id,
            "system_stage_result",
            "facts",
            {
                "kind": "classification",
                "url": url,
                "is_listing_link": classification.is_listing_link,
                "source_kind": classification.source_kind,
                "reason": classification.reason,
                "decided_by": classification.decided_by,
            },
        )
        note_facts: list[GroundedFact] = []
        if len(note) >= 12:
            hint = payload.hinted_field_group
            note_facts = grounded_facts(
                await self.ports.extract(note, hint), note, source_label="Your note", hint=hint
            )
        if classification.is_listing_link:
            run.set(
                "classify",
                "done",
                f"Listing page on {host}. Supporting input only, not proof of status.",
            )
            await self._from_text(
                session,
                page_text,
                payload.hinted_field_group,
                run,
                source="agent_note",
                label=f"Listing page · {host}",
                extra=note_facts,
            )
            return
        run.set("classify", "done", f"{host} is not a listing page. Saved as a supporting note.")
        await self._supporting_text(session, page_text, host, run, extra=note_facts)

    async def _from_text(
        self,
        session,
        text: str,
        hint: Optional[str],
        run: _Run,
        *,
        source: str,
        label: str,
        extra: list[GroundedFact] | None = None,
    ) -> None:
        run.set("extract", "running")
        self._save(session, run)
        candidates = await self.ports.extract(text, hint)
        facts = grounded_facts(candidates, text, source_label=label, hint=hint)
        notes = extra or []
        listing = self._link_listing(session, facts + notes)
        written = self._write_facts(listing, facts, source=source, uploaded_by=session.owner_id)
        written += self._write_facts(
            listing, notes, source="agent_note", uploaded_by=session.owner_id
        )
        run.set("extract", "done", f"{written} fact{'s' if written != 1 else ''} found in {label}.")
        self.store.add_message(
            session.id,
            "system_stage_result",
            "facts",
            {"kind": "facts", "source": label, "keys": [fact.field_key for fact in facts]},
        )
        self._save(session, run)
        await self._finish(session, listing, run)

    async def _supporting_text(
        self, session, text: str, host: str, run: _Run, *, extra: list[GroundedFact] | None = None
    ) -> None:
        """Not a listing page. Stored as an internal agent note; never mapped onto listing fields."""
        listing = self._link_listing(session, extra or [])
        self._write_facts(listing, extra or [], source="agent_note", uploaded_by=session.owner_id)
        key = ("supporting_" + re.sub(r"[^a-z0-9]+", "_", host.lower()).strip("_"))[:48]
        self._write_facts(
            listing,
            [GroundedFact("agent_notes", key, text[:400], f"Supporting page · {host}")],
            source="agent_note",
            uploaded_by=session.owner_id,
            visibility="internal_only",
        )
        run.set(
            "extract", "skipped", "Not a listing page, so no listing fields were filled from it."
        )
        self._save(session, run)
        await self._finish(session, listing, run)

    async def _finish(self, session, listing: Listing, run: _Run) -> None:
        run.set("verify", "running")
        self._save(session, run)
        result = await self.open_house.verify_listing_status(listing, checkpoint="upload")
        message = verify_message(listing.status, result.eligible, result.reason)
        run.set("verify", "done", message or "Active and authorized on the MLS feed.")
        self.store.add_message(
            session.id,
            "system_stage_result",
            "verify",
            {
                "status": listing.status,
                "eligible": result.eligible,
                "reason": result.reason,
                "message": message,
                "verified_at": result.verified_at.isoformat() if result.verified_at else None,
            },
        )
        run.set("brief", "running")
        self._save(session, run)
        brief = await self.open_house.refresh_brief(listing, fresh=result.eligible)
        run.set("brief", "done", f"Brief version {getattr(brief, 'version', 1)}.")
        await self._auto_title(session, listing, run)
        base = "draft" if session.status == "verifying" else session.status
        session.status = next_session_status(base, eligible=result.eligible)
        others = [
            row for row in self.store.sessions_for_listing(listing.id) if row.id != session.id
        ]
        on_stale = self.notify_stale(self.store, listing) if self.notify_stale else None
        sync_listing_sessions(others, listing, on_stale=on_stale)
        self._save(session, run, error=None)

    async def _auto_title(self, session, listing: Listing, run: _Run) -> None:
        if session.title_source == "user":
            run.set("title", "skipped", "Kept your title.")
            return
        rows = self.store.facts(listing.id)
        summary = "\n".join(
            f"{row.field_key}: {row.field_value}"
            for row in rows
            if row.field_value
            and row.source != "not_verified"
            and row.visibility == "brief_visible"
        )
        title = await self.ports.title(summary)
        fallback = listing.address if listing.address != PLACEHOLDER_ADDRESS else None
        chosen = (title or fallback or session.title or "Untitled session")[:80]
        current = self.store.session(session.id)
        if current is not None and current.title_source == "user":
            run.set("title", "skipped", "Kept your title.")
            return
        session.title = chosen
        run.set("title", "done", chosen)

    def _link_listing(self, session, facts: list[GroundedFact]) -> Listing:
        if session.linked_domain_entity_id:
            existing = self.store.listing(session.linked_domain_entity_id)
            if existing is not None:
                return existing
        address = candidate_value(facts, "address")
        mls_id = candidate_value(facts, "mls_id")
        key = normalize_address(address)
        listing = None
        if key or mls_id:
            self.store.lock_listing_key(session.org_id, mls_id or key)
            listing = self.store.match_listing(session.org_id, mls_id=mls_id, address_key=key)
        if listing is None:
            listing = Listing(
                org_id=session.org_id,
                created_by=session.owner_id,
                address=(address or PLACEHOLDER_ADDRESS)[:240],
                mls_id=mls_id,
                feed_source=None,
                status="unknown",
                open_house_authorized=False,
                verification_source="mls_feed",
                address_key=key,
            )
            self.store.add(listing)
        elif mls_id and not listing.mls_id:
            listing.mls_id = mls_id
        session.linked_domain_entity_id = listing.id
        return listing

    def _write_facts(
        self,
        listing: Listing,
        facts: list[GroundedFact],
        *,
        source: str,
        uploaded_by: UUID,
        visibility: str = "brief_visible",
    ) -> int:
        """Agent facts never overwrite a value the MLS feed supplied."""
        written = 0
        for fact in facts:
            existing = self.store.fact_by_key(listing.id, fact.field_key)
            if (
                existing is not None
                and existing.source == "mls_feed"
                and (existing.field_value or "").strip()
            ):
                continue
            if existing is None:
                self.store.add(
                    ListingFact(
                        listing_id=listing.id,
                        field_group=fact.field_group,
                        field_key=fact.field_key,
                        field_value=fact.value,
                        source=source,
                        source_detail=fact.source_detail,
                        uploaded_by=uploaded_by,
                        visibility=visibility,
                        verified_at=None,
                    )
                )
            else:
                existing.field_group = fact.field_group
                existing.field_value = fact.value
                existing.source = source
                existing.source_detail = fact.source_detail
                existing.uploaded_by = uploaded_by
                existing.visibility = visibility
                existing.verified_at = None
            written += 1
        return written

    def _fail(self, session, run: _Run, prior_status: str, message: str) -> None:
        """A failed input never advances the session. A linked session falls back to its listing's state."""
        listing = (
            self.store.listing(session.linked_domain_entity_id)
            if session.linked_domain_entity_id
            else None
        )
        if listing is None:
            session.status = "draft"
        elif prior_status not in ("draft", "verifying"):
            session.status = prior_status
        else:
            session.status = next_session_status("draft", eligible=listing_eligible(listing))
        for step in run.steps:
            if step["status"] == "running":
                step["status"] = "failed"
        self._save(session, run, error=message)

    def _save(self, session, run: _Run, error: Optional[str] | object = ...) -> None:
        state = dict(session.ingest_state or {})
        state["steps"] = [dict(step) for step in run.steps]
        state["updated_at"] = datetime.now(timezone.utc).isoformat()
        if error is not ...:
            state["error"] = error
        state["running"] = session.status == "verifying"
        session.ingest_state = state
        session.status_detail = state.get("error")
        session.updated_at = datetime.now(timezone.utc)
        self.store.commit()
