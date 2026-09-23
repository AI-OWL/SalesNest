"""Isolated SQLAlchemy Base for platform ops models (shared Postgres tables)."""

from __future__ import annotations

from sqlalchemy.orm import DeclarativeBase


class Base(DeclarativeBase):
    pass
