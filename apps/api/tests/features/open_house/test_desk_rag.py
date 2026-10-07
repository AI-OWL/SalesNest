"""Desk file memory: scoped per rep, retrieved per turn, never the whole file."""

import asyncio
from types import SimpleNamespace

import pytest

from app.features.open_house import desk_rag
from app.features.open_house.desk_rag import (
    DeskFileError,
    Passage,
    format_passages,
    keyword_rank,
    scope_key,
)


def test_scope_key_is_per_user_and_scope():
    assert scope_key("u1", "chat", "abc-123") == "desk:u1:chat:abc-123"
    assert scope_key("u1", "library", "abc") != scope_key("u2", "library", "abc")


@pytest.mark.parametrize(
    "kind,scope_id", [("folder", "abc"), ("chat", ""), ("chat", "x:y"), ("chat", "a" * 65)]
)
def test_scope_key_rejects_bad_input(kind, scope_id):
    with pytest.raises(DeskFileError):
        scope_key("u1", kind, scope_id)


def test_keyword_rank_prefers_passages_that_cover_the_question():
    passages = [
        Passage("flyer.pdf", "Open house on Saturday from 1 to 4.", 0),
        Passage("flyer.pdf", "HOA fee is $310 per month and covers water.", 0),
        Passage("notes.txt", "Seller replaced the roof in 2021.", 0),
    ]
    ranked = keyword_rank("What is the HOA fee?", passages, top_k=2)
    assert ranked[0].text.startswith("HOA fee")


def test_keyword_rank_falls_back_to_the_start_of_the_file():
    passages = [Passage("a.txt", f"part {n}", 0) for n in range(10)]
    assert [p.text for p in keyword_rank("zzz unrelated", passages)] == [
        "part 0",
        "part 1",
        "part 2",
    ]


def test_format_passages_respects_budget_and_dedupes():
    passages = [
        Passage("a.pdf", "x" * 600, 1),
        Passage("a.pdf", "x" * 600, 0.9),
        Passage("b.pdf", "y" * 600, 0.8),
    ]
    block, files = format_passages(passages, budget=1000)
    assert len(block) <= 1000 + 10
    assert block.count("x" * 600) == 1
    assert files == ["a.pdf", "b.pdf"]


def test_retrieve_merges_chat_and_library_scopes(monkeypatch):
    calls = {"search": []}

    def fake_all_chunks(key, limit=80, organization_id=None):
        if key.endswith(":chat:c1"):
            return [
                SimpleNamespace(
                    filename="chat.pdf", content_text="Chat file says the price is $410,000."
                )
            ]
        if key.endswith(":library:l1"):
            return [SimpleNamespace(filename="lib.pdf", content_text="Library says HOA is $310.")]
        return []

    def fake_search(key, vector, top_k, organization_id=None):
        calls["search"].append(key)
        rows = fake_all_chunks(key)
        return [
            SimpleNamespace(filename=r.filename, content_text=r.content_text, distance=0.2)
            for r in rows
        ]

    async def fake_embed(_text):
        return [0.1, 0.2]

    monkeypatch.setattr("app.features.onboarding_rag.vector_store.all_chunks", fake_all_chunks)
    monkeypatch.setattr("app.features.onboarding_rag.vector_store.search", fake_search)
    monkeypatch.setattr("app.features.onboarding_rag.embeddings.embed_query", fake_embed)

    block, files = asyncio.run(
        desk_rag.retrieve("u1", None, [("chat", "c1"), ("library", "l1")], "price and HOA")
    )
    assert "$410,000" in block and "$310" in block
    assert set(files) == {"chat.pdf", "lib.pdf"}
    assert calls["search"] == ["desk:u1:chat:c1", "desk:u1:library:l1"]


def test_retrieve_uses_keywords_when_embeddings_are_down(monkeypatch):
    def fake_all_chunks(key, limit=80, organization_id=None):
        return [
            SimpleNamespace(filename="f.txt", content_text="Parking is street only."),
            SimpleNamespace(filename="f.txt", content_text="The roof was replaced in 2021."),
        ]

    async def broken_embed(_text):
        raise RuntimeError("no key")

    monkeypatch.setattr("app.features.onboarding_rag.vector_store.all_chunks", fake_all_chunks)
    monkeypatch.setattr("app.features.onboarding_rag.embeddings.embed_query", broken_embed)

    block, _files = asyncio.run(
        desk_rag.retrieve("u1", None, [("chat", "c1")], "when was the roof replaced")
    )
    assert "roof was replaced" in block
    assert "Parking" not in block


def test_retrieve_is_empty_without_files(monkeypatch):
    monkeypatch.setattr("app.features.onboarding_rag.vector_store.all_chunks", lambda *a, **k: [])
    assert asyncio.run(desk_rag.retrieve("u1", None, [("chat", "c1")], "anything")) == ("", [])
    assert asyncio.run(desk_rag.retrieve("u1", None, [("chat", "")], "anything")) == ("", [])
