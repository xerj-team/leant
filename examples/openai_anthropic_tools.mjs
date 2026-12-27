#!/usr/bin/env node
/**
 * Runnable example: OpenAI / Anthropic / MCP tool schema + tool-call + tool-result conversions to LEANT.
 * Run: node examples/openai_anthropic_tools.mjs
 */
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import {
  schemaToLeantPrompt,
  toolCallToLeant,
  openaiToolResult,
  anthropicToolResult,
  formatPromptContract,
  toMarkdown,
  decode,
} from "../sdk/js/src/index.mjs";

const HERE = path.dirname(fileURLToPath(import.meta.url));
const TOOL_SCHEMA = JSON.parse(fs.readFileSync(path.join(HERE, "prompt_schema_sample.json"), "utf8"));
const SAMPLE = JSON.parse(fs.readFileSync(path.join(HERE, "api_payload_sample.json"), "utf8"));

// 1. Convert JSON Schema -> LEANT Tool Schema Prompt (-61% tokens)
const schemaPrompt = schemaToLeantPrompt(TOOL_SCHEMA, "code_search");

// 2. Convert incoming OpenAI tool_call -> LEANT single-line call frame
const incomingCall = {
  id: "call_9f2a",
  type: "function",
  function: { name: "code_search", arguments: JSON.stringify({ query: "verify_jwt", scope: "code", limit: 2 }) },
};
const callFrame = toolCallToLeant(incomingCall);

// 3. Wrap hits for OpenAI role="tool" AND Anthropic type="tool_result"
const records = SAMPLE.hits.slice(0, 2).map(h => ({
  loc: h.path,
  lines: h.lines,
  kind: h.kind,
  score: h.score,
  text: h.body,
}));
const oaiMsg = openaiToolResult(incomingCall.id, records, { ctx: SAMPLE.ctx, mode: "openai-tool | 2 hits" });
const antMsg = anthropicToolResult("toolu_01Xy", records, { ctx: SAMPLE.ctx, mode: "anthropic-tool | 2 hits" });

// 4. Build Lean-style prompt contract with formal req + witness
const promptContract = formatPromptContract({
  mode: "batch",
  role: "patch verifier",
  ctx: ["JWT verification uses EdDSA & PgPool revocation check"],
  files: [{ path: SAMPLE.hits[0].path, startLine: SAMPLE.hits[0].lines[0], text: SAMPLE.hits[0].body }],
  pitfalls: ["Never re-enable Algorithm::HS256 fallback"],
  task: "Verify blocklist check before claims return",
  witness: "by test:jwt_revocation",
});

const ast = decode(promptContract);
if (ast.errors.length || ast.audits.length !== 1 || ast.audits[0].witness !== "by test:jwt_revocation") {
  throw new Error(`Contract check failed: ${JSON.stringify(ast)}`);
}

console.log("=== 1. Compact Schema Prompt ===\n" + schemaPrompt);
console.log("\n=== 2. Tool Call Frame ===\n" + callFrame);
console.log("\n=== 3. OpenAI role=tool / Anthropic tool_result ===\n" + oaiMsg.content);
console.log("\n=== 4. Formal-Witness Prompt Contract ===\n" + promptContract);
console.log("\n=== 5. Markdown Render (toMarkdown) ===\n" + toMarkdown(promptContract));
console.log("\nOpenAI / Anthropic tool example OK:", { oaiRole: oaiMsg.role, antType: antMsg.type, audits: ast.audits.length });
