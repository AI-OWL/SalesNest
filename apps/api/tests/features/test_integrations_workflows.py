from datetime import datetime, timezone

from app.features.integrations import knowledge, search, workflows
from app.features.integrations.schemas import CallExtras
from app.features.revenue import schemas as s

LINES = [
    {"rep": True, "text": "What budget have you set aside?", "start_ms": 4000},
    {"rep": False, "text": "Globex is cheaper and we have ten thousand dollars", "start_ms": 9000},
]


def test_qa_keeps_only_supported_facts():
    out = CallExtras(
        competitors=["Globex", "Initech"],
        moments=[
            {"type": "miss", "label": "Price", "quote": "Globex is cheaper", "coaching_note": ""}
        ],
        crm_fields=[
            {"field": "budget", "value": "$10k", "evidence": "we have ten thousand dollars"},
            {"field": "next_steps", "value": "Sign", "evidence": "we will sign tomorrow"},
        ],
    )
    x = workflows.extras(out, LINES)
    assert x["competitors"] == ["Globex"] and x["moments"][0]["start_ms"] == 9000
    assert [f["field"] for f in x["crm_fields"]] == ["budget"]
    assert x["talk_ratio"] == 0.4
    r = {
        "evidence": {"discovery": {"quote": "budget have you set"}},
        "criteria": [{"evidence": "nope nope"}],
    }
    workflows.stamp_evidence(r, LINES)
    assert r["evidence"]["discovery"]["at_ms"] == 4000 and r["criteria"][0]["at_ms"] is None
    assert "crm_fields" in s.CallEvaluation.model_json_schema()["properties"]


def test_brief_blocks_link_to_rehearsal():
    m = {
        "title": "Sync",
        "start_time": datetime(2027, 1, 1, tzinfo=timezone.utc),
        "matched_deal_id": "d",
    }
    blocks = workflows.brief_blocks(
        m, {"summary": "Hi", "hard_questions": ["Why?"], "rehearsal_path": "/training?scenario=1"}
    )
    first = blocks[-1]["elements"][0]
    assert first["text"]["text"] == "Start Voice Rehearsal" and first["url"].endswith("scenario=1")


def test_document_access():
    acl = {
        "owner": "a",
        "sharing": "private",
        "emails": ["b@x.test"],
        "domains": ["y.test"],
        "teams": ["t"],
    }
    assert knowledge.permits(acl, "a", "a@x.test", set())
    assert not knowledge.permits(acl, "b", "b@x.test", {"t"})
    assert knowledge.permits({**acl, "sharing": "source"}, "b", "b@x.test", set())
    assert knowledge.permits({**acl, "sharing": "source"}, "c", "c@y.test", set())
    assert not knowledge.permits({**acl, "sharing": "source"}, "c", "c@z.test", set())
    assert knowledge.permits({**acl, "sharing": "team"}, "c", "", {"t"})
    assert not knowledge.permits({**acl, "sharing": "team"}, "c", "", {"u"})
    assert knowledge.permits({**acl, "sharing": "workspace"}, "c", "", set())


def test_cosine():
    assert search.cosine([1, 0], [1, 0]) == 1 and search.cosine([0, 0], [1, 0]) == 0
