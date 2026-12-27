import json
import sys
from pathlib import Path
import unittest

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
from leant import (
    LeantRecord,
    anthropic_tool_result,
    decode,
    encode,
    format_prompt_contract,
    from_csv,
    from_json,
    from_jsonl,
    from_tsv,
    from_xml_simple,
    from_yaml_simple,
    http_negotiate,
    iter_parse,
    mcp_text_result,
    openai_tool_result,
    schema_to_prompt,
    slice_truncation_benchmark,
    starlette_or_json_response,
    to_json,
    to_markdown,
    to_text,
    tool_call_to_leant,
)


class LeantWireTests(unittest.TestCase):
    def test_encode_decode_and_weak_quartering(self):
        wire = encode([
            LeantRecord(loc="src/api/auth.py", lines=[14, 29], kind="fn", score=9.5, text="def verify():\n    return True"),
            LeantRecord(loc="src/api/old.py", lines=[3], kind="fn", score=2.0, text="a\nb\nc\nd\ne\nf"),
        ], mode="bm25")
        self.assertIn("in src/api/\n", wire)
        doc = decode(wire)
        self.assertEqual(doc.errors, [])
        self.assertEqual(doc.records[0].resolved_loc, "src/api/auth.py")
        self.assertEqual(len(doc.records[1].passage), 2)

    def test_stream_parser_and_truncation_survival(self):
        big = json.dumps({"hits": [{"path": f"pkg/m{i}.py", "line": i + 1, "content": f"def f{i}(): pass"} for i in range(10)]}, indent=2)
        wire = from_json(big)
        frames = list(iter_parse(wire[i : i + 5] for i in range(0, len(wire), 5)))
        self.assertTrue(any(f["kind"] == "ok" and f["resolved_loc"] == "pkg/m0.py" for f in frames))
        tbl_wire = from_csv("id,r,s\na,us,ok\nb,us,ok\nc,us,ok\nd,eu,bad\ne,eu,ok\nf,eu,ok\n")
        tbl_frames = list(iter_parse([tbl_wire[:18], tbl_wire[18:]]))
        self.assertEqual(sum(1 for f in tbl_frames if f["kind"] == "row"), 6)

        j_res = slice_truncation_benchmark(big, "json")
        l_res = slice_truncation_benchmark(wire, "leant")
        self.assertFalse(j_res[0]["valid"])
        self.assertTrue(l_res[0]["valid"])
        self.assertGreater(l_res[0]["recovered_records"], 0)

    def test_converters_and_prompt_contract(self):
        csv_text = "id,region,status,p99\nsvc1,us-east,healthy,14\nsvc2,us-east,healthy,17\nsvc3,us-east,healthy,18\nsvc4,eu-west,degraded,42\nsvc5,eu-west,healthy,19\nsvc6,eu-west,healthy,20\n"
        csv_wire = from_csv(csv_text)
        self.assertIn("sum 6 rows", csv_wire)
        self.assertIn("cols id\tstatus=healthy\tp99", csv_wire)
        self.assertIn("in region=us-east", csv_wire)
        decoded_csv = decode(csv_wire)
        self.assertEqual(decoded_csv.errors, [])
        self.assertEqual(len(decoded_csv.records), 6)
        self.assertEqual(decoded_csv.records[0].meta["status"], "healthy")
        self.assertEqual(decoded_csv.records[0].meta["region"], "us-east")
        self.assertEqual(decoded_csv.records[3].meta["status"], "degraded")
        self.assertEqual(len(decode(from_tsv(csv_text.replace(",", "\t"))).records), 6)
        yaml_wire = from_yaml_simple("- path: app/a.py\n  kind: fn\n- path: app/b.py\n  kind: cls\n")
        self.assertIn("in app/", yaml_wire)
        self.assertEqual(to_json(yaml_wire)["format"], "leant/1.0")
        self.assertEqual(len(to_json(yaml_wire)["records"]), 2)
        self.assertIn("ok a", from_jsonl('{"id":"a","msg":"x"}\n{"id":"b","msg":"y"}'))

        users_wire = from_json(json.dumps({
            "users": [
                {"id": "u_1", "name": "Alice", "role": "admin", "plan": "pro"},
                {"id": "u_2", "name": "Bob", "role": "member", "plan": "pro"},
                {"id": "u_3", "name": "Carol", "role": "member", "plan": "pro"},
            ]
        }))
        self.assertIn("sum 3 rows", users_wire)
        self.assertIn("in plan=pro", users_wire)

        schema_p = schema_to_prompt({"required": ["q"], "properties": {"q": {"type": "string"}}}, "search")
        self.assertIn("ok search.q : string required", schema_p)
        contract = format_prompt_contract("Fix hmac", pitfalls=["const-time"], files=[{"path": "a.py", "text": "x=1"}])
        self.assertIn("req task : Fix hmac", contract)

    def test_http_and_mcp(self):
        self.assertEqual(http_negotiate("text/vnd.leant"), "leant")
        self.assertEqual(http_negotiate("text/vnd.leane"), "leant")
        body, ctype, _ = starlette_or_json_response([{"loc": "x.py", "note": "ok"}], accept_header="text/vnd.leant")
        self.assertTrue(ctype.startswith("text/vnd.leant"))
        self.assertIn("ok x.py", body)
        self.assertEqual(mcp_text_result([])["_meta"]["format"], "leant/1.0")
        xml_wire = from_xml_simple('<search><hit path="src/a.rs" lines="10"><body>fn ok() {}</body></hit></search>')
        self.assertIn("ok src/a.rs:10", xml_wire)
        tc_wire = tool_call_to_leant({"id": "call_1", "function": {"name": "search", "arguments": '{"q":"jwt"}'}})
        self.assertIn("call_id=call_1 q=jwt", tc_wire)
        self.assertEqual(openai_tool_result("call_1", [{"loc": "a.rs"}])["role"], "tool")
        self.assertEqual(anthropic_tool_result("tu_1", [{"loc": "a.rs"}])["type"], "tool_result")

    def test_to_text_and_to_markdown(self):
        wire = "\n".join([
            "mode batch | 2 hits",
            "ctx src/auth/ : JWT verification",
            "in src/auth/",
            "ok jwt.rs:42-43 : fn #0.94",
            " 42\tpub fn verify_jwt() {}",
            " 43\tlet ok = true;",
            'no "verify_ecdsa" : zero-hits',
            "pitfall Never re-enable HS256",
            "req jwt_valid : check jti blocklist | by test:jwt_revocation",
            "flow refresh : rotate_token | sorry",
        ])
        txt = to_text(wire)
        self.assertIn("Mode: batch, 2 hits", txt)
        self.assertIn("src/auth/: JWT verification", txt)
        self.assertIn("1. src/auth/jwt.rs (lines 42 to 43, function, score 0.94)", txt)
        self.assertIn("line 42: pub fn verify_jwt() {}", txt)
        self.assertIn('No results for "verify_ecdsa" (reason: zero-hits)', txt)
        self.assertIn("Never re-enable HS256", txt)
        self.assertIn("Verification checks (1 verified, 1 unproved):", txt)
        self.assertIn('Requirement "jwt_valid": check jti blocklist (verified by test "jwt_revocation")', txt)
        self.assertIn('Flow "refresh": rotate_token (unproved: sorry)', txt)

        md = to_markdown(wire)
        self.assertIn("### Mode: batch, 2 hits", md)
        self.assertIn("#### 1. `src/auth/jwt.rs` (lines 42 to 43, function, score 0.94)", md)
        self.assertIn("```rust\npub fn verify_jwt() {}\nlet ok = true;\n```", md)
        self.assertIn('- [x] **Requirement** `jwt_valid`: check jti blocklist (*verified by test "jwt_revocation"*)', md)
        self.assertIn("- [ ] **Flow** `refresh`: rotate_token (*unproved: sorry*)", md)

        csv_wire = from_csv("id,region,status,p99_ms\nsvc_1,us-east,healthy,14\nsvc_2,us-east,healthy,17\nsvc_3,us-east,healthy,19\nsvc_4,eu-west,degraded,42\nsvc_5,eu-west,healthy,20\nsvc_6,eu-west,healthy,21")
        tbl_txt = to_text(csv_wire)
        self.assertIn("Rows (6):", tbl_txt)
        self.assertIn("1. svc_1 (region: us-east, status: healthy, p99_ms: 14)", tbl_txt)
        self.assertIn("4. svc_4 (region: eu-west, status: degraded, p99_ms: 42)", tbl_txt)
        tbl_md = to_markdown(csv_wire)
        self.assertIn("> **Summary:** 6 rows", tbl_md)
        self.assertIn("| id | region | status | p99_ms |", tbl_md)
        self.assertIn("| svc_4 | eu-west | degraded | 42 |", tbl_md)

        call_txt = to_text(tool_call_to_leant({"id": "call_1", "function": {"name": "code_search", "arguments": '{"query":"jwt","limit":4}'}}))
        self.assertIn('Call tool "code_search" (call id: call_1) with query: jwt, limit: 4', call_txt)

        sch_wire = schema_to_prompt({"required": ["query"], "properties": {"query": {"type": "string", "description": "Search term"}}}, "code_search")
        sch_txt = to_text(sch_wire)
        self.assertIn("Mode: Tool schema for code_search", sch_txt)
        self.assertIn('Parameter "code_search.query" (string, required): Search term', sch_txt)
        sch_md = to_markdown(sch_wire)
        self.assertIn("| Parameter | Type | Required | Description |", sch_md)
        self.assertIn("| `code_search.query` | `string` | yes | Search term |", sch_md)


if __name__ == "__main__":
    unittest.main()
