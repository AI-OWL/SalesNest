"""Map transcript speakers to sales rep vs others."""

from __future__ import annotations

import re
from typing import Any, Dict, List, Optional, Set

_REP_ALIASES = frozenset({"rep", "user", "sales rep", "salesrep", "sales_rep", "agent"})
_CLIENT_ALIASES = frozenset(
    {"client", "customer", "prospect", "buyer", "guest", "participant", "unknown"}
)


def _norm(value: Optional[str]) -> str:
    return re.sub(r"\s+", " ", str(value or "").strip().lower())


def _name_tokens(name: str) -> Set[str]:
    parts = [p for p in re.split(r"[\s@._-]+", _norm(name)) if len(p) >= 2]
    return set(parts)


def infer_rep_speaker_labels(
    transcript: List[dict],
    *,
    rep_name: Optional[str] = None,
) -> List[str]:
    labels: Set[str] = set(_REP_ALIASES)
    if rep_name:
        labels.add(_norm(rep_name))
        labels.update(_name_tokens(rep_name))
    for chunk in transcript:
        speaker = _norm(chunk.get("speaker"))
        if speaker in _REP_ALIASES:
            labels.add(speaker)
    return sorted(labels)


def is_rep_speaker(
    speaker: Optional[str],
    *,
    rep_name: Optional[str] = None,
    rep_speaker_labels: Optional[List[str]] = None,
) -> bool:
    s = _norm(speaker)
    if not s:
        return False
    if s in _REP_ALIASES:
        return True
    labels = {_norm(x) for x in (rep_speaker_labels or []) if x}
    labels.update(_REP_ALIASES)
    if rep_name:
        rep_norm = _norm(rep_name)
        labels.add(rep_norm)
        labels.update(_name_tokens(rep_name))
        if s == rep_norm or rep_norm in s or s in rep_norm:
            return True
        rep_tokens = _name_tokens(rep_name)
        speaker_tokens = _name_tokens(s)
        if rep_tokens and speaker_tokens and rep_tokens & speaker_tokens:
            return True
    if s in labels:
        return True
    for label in labels:
        if label and (label in s or s in label):
            return True
    return False


def is_client_speaker(
    speaker: Optional[str],
    *,
    rep_name: Optional[str] = None,
    rep_speaker_labels: Optional[List[str]] = None,
) -> bool:
    s = _norm(speaker)
    if not s:
        return False
    if is_rep_speaker(speaker, rep_name=rep_name, rep_speaker_labels=rep_speaker_labels):
        return False
    if s in _CLIENT_ALIASES:
        return True
    return bool(s and s not in {"bot", "ai insights agent", "recall"})


def unique_speakers(transcript: List[dict]) -> List[str]:
    seen: List[str] = []
    for chunk in transcript:
        speaker = str(chunk.get("speaker") or "").strip()
        if speaker and speaker not in seen:
            seen.append(speaker)
    return seen


def tag_transcript_roles(
    transcript: List[dict],
    *,
    rep_name: Optional[str] = None,
    rep_speaker_labels: Optional[List[str]] = None,
) -> List[dict]:
    tagged: List[dict] = []
    for chunk in transcript:
        row = dict(chunk)
        speaker = row.get("speaker")
        if is_rep_speaker(
            str(speaker or ""),
            rep_name=rep_name,
            rep_speaker_labels=rep_speaker_labels,
        ):
            row["speaker_role"] = "rep"
        elif is_client_speaker(
            str(speaker or ""),
            rep_name=rep_name,
            rep_speaker_labels=rep_speaker_labels,
        ):
            row["speaker_role"] = "client"
        else:
            row["speaker_role"] = "other"
        tagged.append(row)
    return tagged
