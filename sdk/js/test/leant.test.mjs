import test from "node:test";
import assert from "node:assert/strict";
import {
  encode, decode, parseStream, fromJson, toJson, toText, toMarkdown, fromCsv, fromTsv,
  fromJsonl, fromYamlSimple, fromXmlSimple, schemaToLeantPrompt, toolCallToLeant,
  formatPromptContract, openaiToolResult, anthropicToolResult, mcpTextResult,
  httpNegotiate, sliceTruncationBenchmark,
} from "../src/index.mjs";

test("encode and decode directory factoring + weak quartering", () => {
  const wire = encode([
    { loc: "services/billing/webhook.rs", lines: [14, 29], kind: "fn", score: 9.8, text: "pub fn verify() {\n  return true;\n}" },
    { loc: "services/billing/stripe_old.rs", lines: [5], kind: "fn", score: 1.9, text: "a\nb\nc\nd\ne\nf\ng\nh" },
  ], { query: "webhook", mode: "bm25 | 0.9ms", weakNote: "score below 50%", fixCmd: "rg webhook" });
  assert.match(wire, /^in services\/billing\/$/m);
  assert.match(wire, /^ok webhook\.rs:14,29 : fn #9\.8$/m);
  assert.match(wire, /\n pub fn verify\(\) \{/);
  const doc = decode(wire);
  assert.equal(doc.errors.length, 0);
  assert.equal(doc.records.length, 2);
  assert.equal(doc.records[0].resolvedLoc, "services/billing/webhook.rs");
  assert.equal(doc.records[1].passage.length, 2);
  assert.equal(doc.warnings[0].fix, "rg webhook");
});

test("stream parser and truncation survival", async () => {
  const sample = { hits: Array.from({ length: 12 }, (_, i) => ({ path: `src/mod_${i}.py`, line: i + 1, score: 10 - i * 0.5, text: `def fn_${i}():\n    return ${i}` })) };
  const rawJson = JSON.stringify(sample, null, 2);
  const wire = fromJson(rawJson);
  const frames = [];
  const chunks = [];
  for (let i = 0; i < wire.length; i += 17) chunks.push(wire.slice(i, i + 17));
  for await (const frame of parseStream(chunks)) frames.push(frame);
  assert.ok(frames.some(f => f.kind === "ok" && f.resolvedLoc === "src/mod_0.py"));

  const jBench = sliceTruncationBenchmark(rawJson, "json");
  const lBench = sliceTruncationBenchmark(wire, "leant");
  assert.equal(jBench[0].valid, false);
  assert.equal(lBench[0].valid, true);
  assert.ok(lBench[1].recoveredRecords > 0);
});

test("csv, tsv, jsonl, yaml, xml and schema prompt conversions", () => {
  const csv = "id,region,status,p99\nsvc_1,us-east,healthy,14\nsvc_2,us-east,healthy,17\nsvc_3,us-east,healthy,19\nsvc_4,eu-west,degraded,42\nsvc_5,eu-west,healthy,20\nsvc_6,eu-west,healthy,21\n";
  const csvWire = fromCsv(csv);
  assert.match(csvWire, /^sum 6 rows/m);
  assert.match(csvWire, /^cols id\tstatus=healthy\tp99/m);
  assert.match(csvWire, /^in region=us-east/m);
  const decodedCsv = decode(csvWire);
  assert.equal(decodedCsv.errors.length, 0);
  assert.equal(decodedCsv.records.length, 6);
  assert.equal(decodedCsv.records[0].attrs.status, "healthy");
  assert.equal(decodedCsv.records[0].attrs.region, "us-east");
  assert.equal(decodedCsv.records[3].attrs.status, "degraded");
  assert.equal(decodedCsv.records[3].attrs.region, "eu-west");

  assert.equal(decode(fromTsv(csv.replace(/,/g, "\t"))).records.length, 6);
  const yaml = fromYamlSimple("- path: src/a.go\n  kind: fn\n- path: src/b.go\n  kind: struct\n");
  assert.match(yaml, /in src\//);
  const j = toJson(yaml);
  assert.equal(j.format, "leant/1.0");
  assert.equal(j.records.length, 2);

  const schemaPrompt = schemaToLeantPrompt({
    required: ["query"],
    properties: { query: { type: "string", description: "Search term" }, limit: { type: "integer", default: 8 } },
  }, "code_search");
  assert.match(schemaPrompt, /ok code_search\.query : string required \| Search term/);
});

test("http negotiation, mcp wrapper, and prompt contracts", () => {
  assert.equal(httpNegotiate("text/vnd.leant, application/json;q=0.5"), "leant");
  assert.equal(httpNegotiate("text/vnd.leane, application/json;q=0.5"), "leant");
  assert.equal(httpNegotiate("application/json"), "json");
  const mcp = mcpTextResult([], { query: "ghost" });
  assert.equal(mcp._meta.format, "leant/1.0");
  assert.match(mcp.content[0].text, /^no "ghost" : zero-hits$/m);

  const xmlWire = fromXmlSimple('<hits><hit path="src/app.py" line="7"><body>return 42</body></hit></hits>');
  assert.match(xmlWire, /^ok src\/app\.py:7$/m);
  const callWire = toolCallToLeant({ id: "call_1", function: { name: "search", arguments: '{"q":"jwt","limit":5}' } });
  assert.match(callWire, /ok tool\.search : call \| call_id=call_1 q=jwt limit=5/);
  assert.equal(openaiToolResult("call_1", [{ loc: "src/app.py", text: "x" }]).role, "tool");
  assert.equal(anthropicToolResult("toolu_1", [{ loc: "src/app.py", text: "x" }]).type, "tool_result");

  const contract = formatPromptContract({
    role: "auditor",
    pitfalls: ["Never skip constant-time check"],
    task: "Verify signature",
    witness: "by test:hmac_const",
    files: [{ path: "auth.rs", startLine: 10, text: "fn verify() {}" }],
  });
  const doc = decode(contract);
  assert.equal(doc.audits.length, 1);
  assert.equal(doc.audits[0].sorry, false);
});

test("toText produces clear human-readable English and toMarkdown produces structured GFM", () => {
  const wire = [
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
  ].join("\n");

  const txt = toText(wire);
  assert.match(txt, /Mode: batch, 2 hits/);
  assert.match(txt, /src\/auth\/: JWT verification/);
  assert.match(txt, /1\. src\/auth\/jwt\.rs \(lines 42 to 43, function, score 0\.94\)/);
  assert.match(txt, /line 42: pub fn verify_jwt\(\) \{\}/);
  assert.match(txt, /No results for "verify_ecdsa" \(reason: zero-hits\)/);
  assert.match(txt, /Never re-enable HS256/);
  assert.match(txt, /Verification checks \(1 verified, 1 unproved\):/);
  assert.match(txt, /Requirement "jwt_valid": check jti blocklist \(verified by test "jwt_revocation"\)/);
  assert.match(txt, /Flow "refresh": rotate_token \(unproved: sorry\)/);

  const md = toMarkdown(wire);
  assert.match(md, /### Mode: batch, 2 hits/);
  assert.match(md, /#### 1\. `src\/auth\/jwt\.rs` \(lines 42 to 43, function, score 0\.94\)/);
  assert.match(md, /```rust\npub fn verify_jwt\(\) \{\}\nlet ok = true;\n```/);
  assert.match(md, /- \[x\] \*\*Requirement\*\* `jwt_valid`: check jti blocklist \(\*verified by test "jwt_revocation"\*\)/);
  assert.match(md, /- \[ \] \*\*Flow\*\* `refresh`: rotate_token \(\*unproved: sorry\*\)/);

  const tblWire = fromCsv("id,region,status,p99_ms\nsvc_1,us-east,healthy,14\nsvc_2,us-east,healthy,17\nsvc_3,us-east,healthy,19\nsvc_4,eu-west,degraded,42\nsvc_5,eu-west,healthy,20\nsvc_6,eu-west,healthy,21");
  const tblTxt = toText(tblWire);
  assert.match(tblTxt, /Summary: 6 rows/);
  assert.match(tblTxt, /Rows \(6\):/);
  assert.match(tblTxt, /1\. svc_1 \(region: us-east, status: healthy, p99_ms: 14\)/);
  assert.match(tblTxt, /4\. svc_4 \(region: eu-west, status: degraded, p99_ms: 42\)/);

  const tblMd = toMarkdown(tblWire);
  assert.match(tblMd, /> \*\*Summary:\*\* 6 rows/);
  assert.match(tblMd, /\| id \| region \| status \| p99_ms \|/);
  assert.match(tblMd, /\| svc_4 \| eu-west \| degraded \| 42 \|/);

  const callTxt = toText(toolCallToLeant({ id: "call_1", function: { name: "code_search", arguments: '{"query":"jwt","limit":4}' } }));
  assert.match(callTxt, /Call tool "code_search" \(call id: call_1\) with query: jwt, limit: 4/);

  const schWire = schemaToLeantPrompt({ required: ["query"], properties: { query: { type: "string", description: "Search term" } } }, "code_search");
  const schTxt = toText(schWire);
  assert.match(schTxt, /Mode: Tool schema for code_search/);
  assert.match(schTxt, /Parameter "code_search\.query" \(string, required\): Search term/);
  const schMd = toMarkdown(schWire);
  assert.match(schMd, /\| Parameter \| Type \| Required \| Description \|/);
  assert.match(schMd, /\| `code_search\.query` \| `string` \| yes \| Search term \|/);
});

test("fromJson preserves arbitrary user objects and generic named arrays cleanly", () => {
  const usersWire = fromJson(JSON.stringify({
    users: [
      { id: "u_1", name: "Alice", role: "admin", plan: "pro" },
      { id: "u_2", name: "Bob", role: "member", plan: "pro" },
      { id: "u_3", name: "Carol", role: "member", plan: "pro" },
    ],
  }));
  assert.match(usersWire, /^sum 3 rows/m);
  assert.match(usersWire, /^cols id\tname\trole=member/m);
  assert.match(usersWire, /^in plan=pro/m);

  const cfgWire = fromJson(JSON.stringify({
    service: "billing",
    limits: { rpm: 1200, burst: 50 },
    tags: ["payments", "pci"],
  }));
  const decoded = decode(cfgWire);
  assert.equal(decoded.errors.length, 0);
  assert.ok(decoded.records.some(r => r.resolvedLoc === "service" && r.note === "billing"));
  assert.ok(decoded.records.some(r => r.resolvedLoc === "limits" && r.attrs.rpm === "1200"));
  assert.ok(decoded.records.some(r => r.resolvedLoc === "tags" && r.note === "payments, pci"));
});
