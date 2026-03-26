"""
SocialProfile → EmotionProfile (sentiment + emotion labels + Gemini VAD).
Sequential steps to control LLM cost.
"""

from __future__ import annotations

import logging
import re
from collections import Counter
from datetime import datetime
from typing import Any, Dict, List, Tuple

from app.config import settings
from app.models.emotion_profile_types import EmotionBucket, EmotionProfile
from app.models.social_profile import SocialProfile

from .gemini_vad import extract_vad_via_gemini

logger = logging.getLogger(__name__)

LABELS_7 = ["joy", "sadness", "anger", "fear", "surprise", "disgust", "neutral"]


def _collect_text_chunks(profile: SocialProfile) -> List[Tuple[str, float]]:
    """(text, recency_weight) — older chunks weighted 0.5."""
    chunks: List[Tuple[str, float]] = []
    w = 1.0
    for p in profile.linkedin.recent_posts:
        if p:
            chunks.append((p, w))
    for p in profile.facebook.posts:
        if p:
            chunks.append((p, w))
    for t in profile.twitter.tweets:
        if t:
            chunks.append((t, w))
    for c in profile.instagram.captions:
        if c:
            chunks.append((c, w))
    if profile.linkedin.about:
        chunks.append((profile.linkedin.about, 1.0))
    if profile.facebook.bio:
        chunks.append((profile.facebook.bio, 1.0))
    for s in profile.web.snippets:
        if s.text:
            chunks.append((s.text, 0.8))
    half = len(chunks) // 2
    for i in range(half):
        chunks[i] = (chunks[i][0], 0.5)
    return chunks


def _split_sentences(text: str) -> List[str]:
    parts = re.split(r"(?<=[.!?])\s+", text.strip())
    return [p.strip() for p in parts if len(p.strip()) > 10]


class SocialEmotionExtractor:
    async def extract(self, profile: SocialProfile) -> EmotionProfile:
        chunks = _collect_text_chunks(profile)
        combined = "\n".join(t for t, _ in chunks)[:50000]

        pos_w = neg_w = neu_w = 0.0
        w_sum = 0.0

        sentiment_pipe = None
        emotion_pipe = None
        try:
            from transformers import pipeline  # type: ignore

            try:
                sentiment_pipe = pipeline(
                    "sentiment-analysis",
                    model=settings.SENTIMENT_MODEL,
                    truncation=True,
                )
            except Exception:
                sentiment_pipe = pipeline(
                    "sentiment-analysis",
                    model=settings.SENTIMENT_MODEL_FALLBACK,
                    truncation=True,
                )
            try:
                emotion_pipe = pipeline(
                    "text-classification",
                    model=settings.EMOTION_MODEL,
                    truncation=True,
                    top_k=None,
                )
            except Exception as e:
                logger.warning("emotion.model_load_failed", extra={"error": str(e)})
                emotion_pipe = None
        except ImportError:
            logger.info("emotion.transformers_missing_using_defaults")

        for text, rw in chunks:
            for sent in _split_sentences(text)[:40]:
                w_sum += rw
                if sentiment_pipe:
                    try:
                        out = sentiment_pipe(sent[:512])[0]
                        lab = str(out.get("label", "")).upper()
                        sc = float(out.get("score", 0.33))
                        if "POS" in lab:
                            pos_w += sc * rw
                            neu_w += (1 - sc) * 0.5 * rw
                        elif "NEG" in lab:
                            neg_w += sc * rw
                            neu_w += (1 - sc) * 0.5 * rw
                        else:
                            neu_w += rw
                    except Exception:
                        neu_w += rw
                else:
                    neu_w += rw

        if w_sum < 1e-6:
            sp, sn, sz = 0.33, 0.33, 0.34
        else:
            sp = max(0.0, min(1.0, pos_w / w_sum))
            sn = max(0.0, min(1.0, neg_w / w_sum))
            sz = max(0.0, min(1.0, neu_w / w_sum))
        s_tot = sp + sn + sz + 1e-9
        sp, sn, sz = sp / s_tot, sn / s_tot, sz / s_tot

        emotion_counts: Counter = Counter()
        max_sents = settings.EMOTION_EXTRACTION_MAX_SENTENCES
        all_sents: List[str] = []
        for text, _ in chunks:
            all_sents.extend(_split_sentences(text))
        if len(all_sents) > max_sents:
            all_sents = all_sents[-max_sents:]

        if emotion_pipe:
            for sent in all_sents:
                try:
                    outs = emotion_pipe(sent[:512])
                    if isinstance(outs, list) and outs:
                        top = max(outs, key=lambda x: float(x.get("score", 0)))
                        lab = str(top.get("label", "neutral")).lower()
                        emotion_counts[lab] += 1
                except Exception:
                    emotion_counts["neutral"] += 1
        else:
            emotion_counts["neutral"] = max(1, len(all_sents))

        total_e = sum(emotion_counts.values()) or 1
        dist = {lab: emotion_counts.get(lab, 0) / total_e for lab in LABELS_7}

        v, a, d, _reason = await extract_vad_via_gemini(combined[:12000])

        dominant = max(dist, key=lambda k: dist[k])

        trajectory: List[EmotionBucket] = []
        if len(all_sents) > 30:
            third = len(all_sents) // 3
            buckets = [
                ("past", all_sents[:third]),
                ("mid", all_sents[third : 2 * third]),
                ("recent", all_sents[2 * third :]),
            ]
            for label, sents in buckets:
                if not sents:
                    continue
                sub_counter: Counter = Counter()
                if emotion_pipe:
                    for s in sents[:80]:
                        try:
                            outs = emotion_pipe(s[:512])
                            if isinstance(outs, list) and outs:
                                top = max(outs, key=lambda x: float(x.get("score", 0)))
                                sub_counter[str(top.get("label", "neutral")).lower()] += 1
                        except Exception:
                            sub_counter["neutral"] += 1
                else:
                    sub_counter["neutral"] = len(sents)
                st = sum(sub_counter.values()) or 1
                trajectory.append(
                    EmotionBucket(
                        label=label,
                        sentiment_positive=sp,
                        sentiment_negative=sn,
                        sentiment_neutral=sz,
                        joy=sub_counter.get("joy", 0) / st,
                        sadness=sub_counter.get("sadness", 0) / st,
                        anger=sub_counter.get("anger", 0) / st,
                        fear=sub_counter.get("fear", 0) / st,
                        surprise=sub_counter.get("surprise", 0) / st,
                        disgust=sub_counter.get("disgust", 0) / st,
                        neutral=sub_counter.get("neutral", 0) / st,
                    )
                )

        return EmotionProfile(
            lead_id=profile.lead_id,
            valence=v,
            arousal=a,
            dominance=d,
            joy=dist.get("joy", 0.0),
            sadness=dist.get("sadness", 0.0),
            anger=dist.get("anger", 0.0),
            fear=dist.get("fear", 0.0),
            surprise=dist.get("surprise", 0.0),
            disgust=dist.get("disgust", 0.0),
            neutral=dist.get("neutral", 0.0),
            sentiment_positive=sp,
            sentiment_negative=sn,
            sentiment_neutral=sz,
            dominant_emotion=dominant,
            emotion_trajectory=trajectory,
            computed_at=datetime.utcnow(),
        )
