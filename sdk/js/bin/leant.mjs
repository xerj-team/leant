#!/usr/bin/env node
import fs from "node:fs";
import {
  fromJson, toJson, toText, toMarkdown, fromJsonl, fromCsv, fromTsv, fromYamlSimple, fromXmlSimple,
  schemaToLeantPrompt, decode, estimateTokens, sliceTruncationBenchmark,
} from "../src/index.mjs";

const [cmd, file, extra] = process.argv.slice(2);
if (!cmd || cmd === "-h" || cmd === "--help") {
  console.log(`leant CLI v1.0.0 (@xerj/leant)
Usage:
  leant json2leant [file|-]     Convert JSON response array/object to LEANT
  leant leant2json [file|-]     Decode LEANT stream to JSON AST
  leant leant2text [file|-]     Deterministically render LEANT to plain human-readable text
  leant leant2md [file|-]       Deterministically render LEANT to GitHub-Flavored Markdown
  leant jsonl2leant [file|-]    Convert NDJSON/JSONL to LEANT
  leant csv2leant [file|-]      Convert CSV table to LEANT (with summary + cols + partition hoisting)
  leant tsv2leant [file|-]      Convert TSV table to LEANT
  leant yaml2leant [file|-]     Convert list YAML to LEANT
  leant xml2leant [file|-]      Convert XML hits/rows/files to LEANT
  leant schema2prompt [file|-] [name] Compile JSON Schema / OpenAPI tool params to LEANT prompt
  leant lint [file|-]           Validate LEANT syntax and sorry witnesses
  leant bench [file|-]          Measure wire tokens and 25/50/75% truncation recovery`);
  process.exit(0);
}

const input = fs.readFileSync(file && file !== "-" ? file : 0, "utf8");

switch (cmd) {
  case "json2leant":
    console.log(fromJson(input));
    break;
  case "leant2json":
    console.log(JSON.stringify(toJson(input), null, 2));
    break;
  case "leant2text":
    console.log(toText(input));
    break;
  case "leant2md":
    console.log(toMarkdown(input));
    break;
  case "jsonl2leant":
    console.log(fromJsonl(input));
    break;
  case "csv2leant":
    console.log(fromCsv(input));
    break;
  case "tsv2leant":
    console.log(fromTsv(input));
    break;
  case "yaml2leant":
    console.log(fromYamlSimple(input));
    break;
  case "xml2leant":
    console.log(fromXmlSimple(input));
    break;
  case "schema2prompt":
    console.log(schemaToLeantPrompt(JSON.parse(input), extra || "tool"));
    break;
  case "lint": {
    const doc = decode(input);
    console.log(JSON.stringify({ ok: doc.errors.length === 0, summary: { records: doc.records.length, audits: doc.audits.length, errors: doc.errors } }, null, 2));
    process.exit(doc.errors.length ? 1 : 0);
  }
  case "bench": {
    const leantOut = fromJson(input);
    const jt = estimateTokens(input, "json");
    const lt = estimateTokens(leantOut, "leant");
    const pct = Math.round((1 - lt / Math.max(1, jt)) * 1000) / 10;
    console.log(JSON.stringify({
      jsonBytes: input.length, leantBytes: leantOut.length,
      jsonEstTokens: jt, leantEstTokens: lt, tokenSavingsPct: pct,
      jsonTruncation: sliceTruncationBenchmark(input, "json"),
      leantTruncation: sliceTruncationBenchmark(leantOut, "leant"),
    }, null, 2));
    break;
  }
  default:
    console.error(`Unknown command: ${cmd}`);
    process.exit(2);
}
