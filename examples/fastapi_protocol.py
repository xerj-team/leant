#!/usr/bin/env python3
"""
LEANT HTTP Content-Negotiation Server & ASGI/FastAPI Middleware Example.

Usage:
  python3 examples/fastapi_protocol.py --self-test   # verifies Accept: text/vnd.leant vs application/json
  python3 examples/fastapi_protocol.py --serve 8787  # launches stdlib HTTP server
"""
from __future__ import annotations

import json
import pathlib
import sys
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from urllib.parse import parse_qs, urlparse

ROOT = pathlib.Path(__file__).resolve().parent.parent
sys.path.insert(0, str(ROOT / "sdk" / "py"))

from leant import LeantRecord, decode, encode, starlette_or_json_response

SAMPLE = json.loads((ROOT / "examples" / "api_payload_sample.json").read_text(encoding="utf-8"))


def build_records(query: str = "") -> list[LeantRecord]:
    q = query.strip().lower()
    recs: list[LeantRecord] = []
    for hit in SAMPLE["hits"]:
        if q and q not in hit["path"].lower() and q not in hit["body"].lower():
            continue
        recs.append(
            LeantRecord(
                loc=hit["path"],
                lines=hit.get("lines", []),
                kind=hit.get("kind", "fn"),
                score=hit.get("score"),
                weak=bool(hit.get("weak", False)),
                note=hit.get("note", ""),
                text=hit.get("body", ""),
            )
        )
    return recs


def render_http_response(accept_header: str | None, query_format: str | None, query: str = ""):
    recs = build_records(query)
    return starlette_or_json_response(
        recs,
        accept_header=accept_header,
        query_format=query_format,
        query=query or SAMPLE["query"],
        mode=f"api | {len(recs)} hits",
        ctx=SAMPLE["ctx"],
    )


def create_fastapi_route_example() -> str:
    """Reference snippet for integrating LEANT into FastAPI / Starlette."""
    return '''
from fastapi import FastAPI, Header, Query, Response
from leant import starlette_or_json_response

app = FastAPI()

@app.get("/v1/search")
async def search(
    q: str,
    accept: str | None = Header(default=None),
    format: str | None = Query(default=None),
):
    body, media_type, headers = starlette_or_json_response(
        run_search(q), accept_header=accept, query_format=format, query=q
    )
    return Response(content=body, media_type=media_type, headers=headers)
'''.strip()


class LeaneHandler(BaseHTTPRequestHandler):
    def do_GET(self):  # noqa: N802
        parsed = urlparse(self.path)
        if parsed.path != "/v1/search":
            self.send_error(404, "Try /v1/search?q=verify_jwt")
            return
        qs = parse_qs(parsed.query)
        q = (qs.get("q") or [""])[0]
        fmt = (qs.get("format") or [None])[0]
        body, media_type, headers = render_http_response(self.headers.get("Accept"), fmt, q)
        raw = body.encode("utf-8")
        self.send_response(200)
        self.send_header("Content-Type", media_type)
        self.send_header("Content-Length", str(len(raw)))
        for k, v in headers.items():
            self.send_header(k, v)
        self.end_headers()
        self.wfile.write(raw)

    def log_message(self, format: str, *args):  # noqa: A003
        return


def self_test() -> None:
    leant_body, leant_ct, headers = render_http_response("text/vnd.leant, application/json;q=0.5", None, "verify_jwt")
    json_body, json_ct, _ = render_http_response("application/json", None, "verify_jwt")
    miss_body, miss_ct, _ = render_http_response("text/vnd.leant", None, "no_such_symbol")

    assert leant_ct.startswith("text/vnd.leant"), leant_ct
    assert json_ct.startswith("application/json"), json_ct
    assert headers.get("Vary") == "Accept"
    assert miss_ct.startswith("text/vnd.leant")

    doc = decode(leant_body)
    miss_doc = decode(miss_body)
    assert len(doc.records) == 2, len(doc.records)
    assert miss_doc.abstentions and miss_doc.abstentions[0]["reason"] == "zero-hits", miss_doc.abstentions
    ratio = (1.0 - len(leant_body) / len(json_body)) * 100.0
    print(f"HTTP self-test OK: LEANT={len(leant_body)}B vs JSON={len(json_body)}B ({ratio:.1f}% smaller)")


if __name__ == "__main__":
    if "--serve" in sys.argv:
        idx = sys.argv.index("--serve")
        port = int(sys.argv[idx + 1]) if idx + 1 < len(sys.argv) else 8787
        print(f"Listening on http://127.0.0.1:{port}/v1/search?q=verify_jwt")
        ThreadingHTTPServer(("127.0.0.1", port), LeaneHandler).serve_forever()
    else:
        self_test()
