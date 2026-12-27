#!/usr/bin/env node
/**
 * Reproducible Format Showdown: Pretty JSON vs Compact JSON vs JSONL vs YAML vs XML vs CSV vs Markdown vs LEANT.
 * Runs completely offline across 4 real AI workloads (API Code Search, API SQL Rows, OpenAPI Schema Prompt, Prompt Contract).
 */
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import {
  encode,
  estimateTokens,
  schemaToLeantPrompt,
  formatPromptContract,
  fromCsv,
  sliceTruncationBenchmark,
} from "../sdk/js/src/index.mjs";

const HERE = path.dirname(fileURLToPath(import.meta.url));
const SAMPLE = JSON.parse(fs.readFileSync(path.join(HERE, "api_payload_sample.json"), "utf8"));
const TOOL_SCHEMA = JSON.parse(fs.readFileSync(path.join(HERE, "prompt_schema_sample.json"), "utf8"));

function escXml(s) {
  return String(s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
}

function countEscapes(text) {
  return (text.match(/\\n|\\"|\\t|\\u00/g) || []).length;
}

// 1. Workload A: Multi-file Code Search API Payload
const codePrettyJson = JSON.stringify(SAMPLE, null, 2);
const codeCompactJson = JSON.stringify(SAMPLE);
const codeJsonl = SAMPLE.hits.map(h => JSON.stringify(h)).join("\n");
const codeYaml = [
  `query: ${SAMPLE.query}`,
  `mode: "${SAMPLE.mode}"`,
  "hits:",
  ...SAMPLE.hits.flatMap(h => [
    `  - path: ${h.path}`,
    `    lines: [${h.lines.join(", ")}]`,
    `    kind: ${h.kind}`,
    `    score: ${h.score}`,
    "    body: |",
    ...h.body.split("\n").map(l => `      ${l}`),
  ]),
].join("\n");
const codeXml = [
  `<search query="${escXml(SAMPLE.query)}" mode="${escXml(SAMPLE.mode)}">`,
  ...SAMPLE.hits.map(h => `  <hit path="${escXml(h.path)}" lines="${h.lines.join(",")}" kind="${h.kind}" score="${h.score}"><body>${escXml(h.body)}</body></hit>`),
  "</search>",
].join("\n");
const codeMarkdown = [
  `### Search: \`${SAMPLE.query}\` (${SAMPLE.mode})`,
  ...SAMPLE.hits.flatMap(h => [
    `\n#### \`${h.path}\` lines ${h.lines.join(",")} (${h.kind}, score=${h.score})`,
    "```rust",
    h.body,
    "```",
  ]),
].join("\n");
const codeLeane = encode(
  SAMPLE.hits.map(h => ({
    loc: h.path,
    lines: h.lines,
    kind: h.kind,
    score: h.score,
    weak: h.weak,
    note: h.note,
    text: h.body,
  })),
  { query: SAMPLE.query, ctx: SAMPLE.ctx, weakNote: "tail hits <50% top score" }
);

// 2. Workload B: Tabular API / SQL Rows (12 service telemetry rows)
const sqlRows = Array.from({ length: 12 }, (_, i) => ({
  id: `svc_${i + 1}`,
  region: i < 6 ? "us-east-1" : "eu-central-1",
  status: i === 9 ? "degraded" : "healthy",
  p99_ms: 14 + i * 3,
  rps: 1200 + i * 115,
}));
const sqlPrettyJson = JSON.stringify(sqlRows, null, 2);
const sqlCompactJson = JSON.stringify(sqlRows);
const sqlToon = "rows[12]{id,region,status,p99_ms,rps}:\n" + sqlRows.map(r => `  ${r.id},${r.region},${r.status},${r.p99_ms},${r.rps}`).join("\n");
const sqlTson = "@schema id,region,status,p99_ms,rps\n" + sqlRows.map(r => `${r.id}|${r.region}|${r.status}|${r.p99_ms}|${r.rps}`).join("\n");
const sqlCsv = [
  "id,region,status,p99_ms,rps",
  ...sqlRows.map(r => `${r.id},${r.region},${r.status},${r.p99_ms},${r.rps}`),
].join("\n");
const sqlTsv = [
  "id\tregion\tstatus\tp99_ms\trps",
  ...sqlRows.map(r => `${r.id}\t${r.region}\t${r.status}\t${r.p99_ms}\t${r.rps}`),
].join("\n");
const sqlLeane = fromCsv(sqlCsv);

// 3. Workload C: OpenAI / MCP Tool Definition Prompt
const schemaJsonPretty = JSON.stringify({ name: "code_search", parameters: TOOL_SCHEMA }, null, 2);
const schemaJsonCompact = JSON.stringify({ name: "code_search", parameters: TOOL_SCHEMA });
const schemaLeant = schemaToLeantPrompt(TOOL_SCHEMA, "code_search");

// 4. Workload D: Prompt Engineering File-Grounded Context Contract
const promptXml = [
  "<prompt>",
  "  <mode>batch: edit once, compile once, verify invariants</mode>",
  ...Object.entries(SAMPLE.ctx).map(([k, v]) => `  <context dir="${k}">${v}</context>`),
  ...SAMPLE.hits.slice(0, 2).map(h => `  <file path="${h.path}" start="${h.lines[0]}">\n${escXml(h.body)}\n  </file>`),
  "  <pitfall>Never re-enable Algorithm::HS256 fallback in Validation::new</pitfall>",
  "  <task>Enforce jti blocklist check before returning Claims</task>",
  "</prompt>",
].join("\n");
const promptLeane = formatPromptContract({
  role: "edit once, compile once, verify invariants",
  mode: "batch",
  ctx: Object.values(SAMPLE.ctx),
  files: SAMPLE.hits.slice(0, 2).map(h => ({ path: h.path, startLine: h.lines[0], text: h.body })),
  pitfalls: ["Never re-enable Algorithm::HS256 fallback in Validation::new"],
  task: "Enforce jti blocklist check before returning Claims",
});

function summarize(name, format, text, baselineBytes, baselineTok) {
  const bytes = Buffer.byteLength(text, "utf8");
  const tok = estimateTokens(text, format.includes("JSON") ? "json" : "leant");
  const escapes = countEscapes(text);
  const vsBytes = baselineBytes ? (((bytes - baselineBytes) / baselineBytes) * 100).toFixed(1) + "%" : "base";
  const vsTok = baselineTok ? (((tok - baselineTok) / baselineTok) * 100).toFixed(1) + "%" : "base";
  return { name, format, bytes, vsBytes, estTokens: tok, vsTok, escapes };
}

const codeBaseB = Buffer.byteLength(codePrettyJson, "utf8");
const codeBaseT = estimateTokens(codePrettyJson, "json");
const sqlBaseB = Buffer.byteLength(sqlPrettyJson, "utf8");
const sqlBaseT = estimateTokens(sqlPrettyJson, "json");
const schBaseB = Buffer.byteLength(schemaJsonPretty, "utf8");
const schBaseT = estimateTokens(schemaJsonPretty, "json");
const prmBaseB = Buffer.byteLength(promptXml, "utf8");
const prmBaseT = estimateTokens(promptXml, "leant");

const rows = [
  summarize("Code API", "Pretty JSON", codePrettyJson, codeBaseB, codeBaseT),
  summarize("Code API", "Compact JSON", codeCompactJson, codeBaseB, codeBaseT),
  summarize("Code API", "JSONL", codeJsonl, codeBaseB, codeBaseT),
  summarize("Code API", "YAML", codeYaml, codeBaseB, codeBaseT),
  summarize("Code API", "XML", codeXml, codeBaseB, codeBaseT),
  summarize("Code API", "Markdown", codeMarkdown, codeBaseB, codeBaseT),
  summarize("Code API", "LeanT v1.0", codeLeane, codeBaseB, codeBaseT),
  summarize("SQL Rows (12)", "Pretty JSON", sqlPrettyJson, sqlBaseB, sqlBaseT),
  summarize("SQL Rows (12)", "Compact JSON", sqlCompactJson, sqlBaseB, sqlBaseT),
  summarize("SQL Rows (12)", "TOON", sqlToon, sqlBaseB, sqlBaseT),
  summarize("SQL Rows (12)", "TSON", sqlTson, sqlBaseB, sqlBaseT),
  summarize("SQL Rows (12)", "CSV", sqlCsv, sqlBaseB, sqlBaseT),
  summarize("SQL Rows (12)", "TSV", sqlTsv, sqlBaseB, sqlBaseT),
  summarize("SQL Rows (12)", "LEANT (sum+cols+in)", sqlLeane, sqlBaseB, sqlBaseT),
  summarize("Tool Schema", "Pretty JSON Schema", schemaJsonPretty, schBaseB, schBaseT),
  summarize("Tool Schema", "Compact JSON Schema", schemaJsonCompact, schBaseB, schBaseT),
  summarize("Tool Schema", "LEANT Schema Prompt", schemaLeant, schBaseB, schBaseT),
  summarize("Prompt Ctx", "XML Prompt", promptXml, prmBaseB, prmBaseT),
  summarize("Prompt Ctx", "LEANT Contract", promptLeane, prmBaseB, prmBaseT),
];

console.table(rows);
console.log("\n=== Truncation Survival (Code Search API Payload) ===");
console.log("JSON  slices:", sliceTruncationBenchmark(codePrettyJson, "json"));
console.log("LEANT slices:", sliceTruncationBenchmark(codeLeane, "leant"));
