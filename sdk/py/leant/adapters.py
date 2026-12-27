"""HTTP Accept negotiation, FastAPI/Starlette response helpers, and MCP adapters."""
from __future__ import annotations

import json
from typing import Any, Iterable

from .codec import LeantRecord, encode


def http_negotiate(accept_header: str | None = None, query_format: str | None = None) -> str:
    q = (query_format or "").strip().lower()
    if q in ("leant", "leane"):
        return "leant"
    if q == "json":
        return "json"
    acc = (accept_header or "").lower()
    if any(m in acc for m in ("text/vnd.leant", "application/leant", "text/vnd.leane", "application/leane")):
        return "leant"
    return "json"


def mcp_text_result(records: Iterable[LeantRecord | dict[str, Any]], **opts: Any) -> dict[str, Any]:
    return {
        "content": [{"type": "text", "text": encode(records, **opts)}],
        "_meta": {"format": "leant/1.0"},
    }


def openai_tool_result(tool_call_id: str, records: Iterable[LeantRecord | dict[str, Any]], **opts: Any) -> dict[str, Any]:
    return {"role": "tool", "tool_call_id": str(tool_call_id), "content": encode(records, **opts)}


def anthropic_tool_result(tool_use_id: str, records: Iterable[LeantRecord | dict[str, Any]], **opts: Any) -> dict[str, Any]:
    return {"type": "tool_result", "tool_use_id": str(tool_use_id), "content": encode(records, **opts)}


def starlette_or_json_response(
    records: Iterable[LeantRecord | dict[str, Any]],
    *,
    accept_header: str | None = None,
    query_format: str | None = None,
    **opts: Any,
) -> tuple[str, str, dict[str, str]]:
    """Return `(body, media_type, headers)` ready for FastAPI/Starlette/Flask/stdlib HTTP."""
    fmt = http_negotiate(accept_header, query_format)
    recs = list(records)
    if fmt == "leant":
        return encode(recs, **opts), "text/vnd.leant; charset=utf-8", {"Vary": "Accept"}
    body = json.dumps({
        "status": "ok" if recs else "empty",
        "results": [r.__dict__ if isinstance(r, LeantRecord) else r for r in recs],
    }, indent=2)
    return body, "application/json; charset=utf-8", {"Vary": "Accept"}
