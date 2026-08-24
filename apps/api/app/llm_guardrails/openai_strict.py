"""Turn a Pydantic model into OpenAI `json_schema` + `strict: true`.

OpenAI will refuse to return JSON that does not match this schema.
"""

from __future__ import annotations

from typing import Any, Type

from pydantic import BaseModel

# Keywords OpenAI strict mode often rejects. Heuristics cover these instead.
_STRIP = {
    "title",
    "default",
    "examples",
    "deprecated",
    "minLength",
    "maxLength",
    "minItems",
    "maxItems",
    "minimum",
    "maximum",
    "exclusiveMinimum",
    "exclusiveMaximum",
    "pattern",
}


def to_openai_strict_schema(model: Type[BaseModel]) -> dict[str, Any]:
    try:
        from openai.lib._pydantic import to_strict_json_schema  # type: ignore

        return to_strict_json_schema(model)
    except Exception:
        return _make_strict(model.model_json_schema())


def openai_response_format(model: Type[BaseModel], *, name: str) -> dict[str, Any]:
    return {
        "type": "json_schema",
        "json_schema": {
            "name": name,
            "strict": True,
            "schema": to_openai_strict_schema(model),
        },
    }


def _make_strict(node: Any) -> Any:
    if not isinstance(node, dict):
        return node
    out = {k: v for k, v in node.items() if k not in _STRIP}
    if "properties" in out and isinstance(out["properties"], dict):
        out["properties"] = {k: _make_strict(v) for k, v in out["properties"].items()}
        out["additionalProperties"] = False
        out["required"] = list(out["properties"].keys())
        out["type"] = "object"
    if "items" in out:
        out["items"] = _make_strict(out["items"])
    if "$defs" in out and isinstance(out["$defs"], dict):
        out["$defs"] = {k: _make_strict(v) for k, v in out["$defs"].items()}
    if "definitions" in out and isinstance(out["definitions"], dict):
        out["definitions"] = {k: _make_strict(v) for k, v in out["definitions"].items()}
    if "anyOf" in out and isinstance(out["anyOf"], list):
        out["anyOf"] = [_make_strict(x) for x in out["anyOf"]]
    if "prefixItems" in out and isinstance(out["prefixItems"], list):
        out["prefixItems"] = [_make_strict(x) for x in out["prefixItems"]]
    return out
