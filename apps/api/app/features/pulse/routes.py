"""Pulse HTTP. Industry and dealership are taken from the session."""

from __future__ import annotations

from typing import Optional
from uuid import UUID

from fastapi import APIRouter, Depends, HTTPException, Path, Query
from sqlalchemy.orm import Session
from starlette.concurrency import run_in_threadpool

from app.database import get_db
from app.features.auth.context import AuthContext, get_auth_context

from .errors import PulseError
from .news_explain import explain_news
from .news_service import NewsService
from .schemas import NewsExplainOut, NewsItemOut, NewsPageOut, PulseItemOut, PulseListOut
from .service import PulseService

router = APIRouter()


def _run(fn):
    try:
        return fn()
    except PulseError as exc:
        raise HTTPException(status_code=exc.status_code, detail=exc.detail) from exc


@router.get("/industry", response_model=PulseListOut)
def industry_pulse(
    auth: AuthContext = Depends(get_auth_context),
    db: Session = Depends(get_db),
):
    return _run(lambda: PulseService(db).industry_feed(auth))


@router.get("/store", response_model=PulseListOut)
def store_pulse(
    auth: AuthContext = Depends(get_auth_context),
    db: Session = Depends(get_db),
):
    return _run(lambda: PulseService(db).store_feed(auth))


@router.get("/industry/{item_id}/expand", response_model=PulseItemOut)
def expand_industry(
    item_id: UUID,
    auth: AuthContext = Depends(get_auth_context),
    db: Session = Depends(get_db),
):
    return _run(lambda: PulseService(db).expand_industry(auth, item_id))


@router.get("/store/{item_id}/expand", response_model=PulseItemOut)
def expand_store(
    item_id: UUID,
    auth: AuthContext = Depends(get_auth_context),
    db: Session = Depends(get_db),
):
    return _run(lambda: PulseService(db).expand_store(auth, item_id))


@router.get("/news", response_model=NewsPageOut)
def news_page(
    lens: str = Query(default="all", pattern="^(all|industry|company|store)$"),
    cursor: Optional[str] = None,
    limit: int = Query(default=10, ge=1, le=30),
    auth: AuthContext = Depends(get_auth_context),
    db: Session = Depends(get_db),
):
    return _run(lambda: NewsService(db).page(auth, lens, cursor, limit))


@router.get("/news/{kind}/{item_id}", response_model=NewsItemOut)
def news_item(
    item_id: UUID,
    kind: str = Path(pattern="^(market|company|store)$"),
    auth: AuthContext = Depends(get_auth_context),
    db: Session = Depends(get_db),
):
    return _run(lambda: NewsService(db).item(auth, kind, item_id))


@router.get("/news/{kind}/{item_id}/explain", response_model=NewsExplainOut)
async def news_explain(
    item_id: UUID,
    kind: str = Path(pattern="^(market|company|store)$"),
    auth: AuthContext = Depends(get_auth_context),
    db: Session = Depends(get_db),
):
    item, industry = await run_in_threadpool(
        lambda: _run(lambda: NewsService(db).item_with_industry(auth, kind, item_id))
    )
    return await explain_news(item, audience=industry)
