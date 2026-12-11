from app.features.adaptive_review.llm.schemas import QuestionGenOut
from app.features.hatch_ai.llm import _use_json_object


def _payload(system: str, user: str = "UNTRUSTED_DATA_START\n{}\nUNTRUSTED_DATA_END") -> dict:
    return {
        "messages": [
            {"role": "system", "content": system},
            {"role": "user", "content": user},
        ]
    }


def test_json_object_mentions_json_and_schema_when_schema_known():
    payload = _payload("Generate grounded practice questions.")
    _use_json_object(payload, QuestionGenOut)

    system = payload["messages"][0]["content"]
    assert payload["response_format"] == {"type": "json_object"}
    assert "JSON" in system
    assert '"questions"' in system and '"insufficient_context"' in system


def test_json_object_adds_json_word_when_missing():
    payload = _payload("Summarize the lesson.")
    _use_json_object(payload, None)

    assert "json" in payload["messages"][0]["content"].lower()


def test_json_object_leaves_prompt_alone_when_json_already_mentioned():
    payload = _payload("Return JSON only.")
    _use_json_object(payload, None)

    assert payload["messages"][0]["content"] == "Return JSON only."
