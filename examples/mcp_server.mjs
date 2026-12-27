#!/usr/bin/env node
/**
 * Zero-dependency MCP stdio tool server emitting LEANT/1.0 responses (with optional JSON fallback).
 * Usage:
 *   node examples/mcp_server.mjs            # listens on stdin/stdout JSON-RPC 2.0 lines
 *   node examples/mcp_server.mjs --self-test # runs offline end-to-end protocol smoke check
 */
import fs from "node:fs";
import path from "node:path";
import readline from "node:readline";
import { fileURLToPath } from "node:url";
import { decode, encode, mcpTextResult, schemaToLeantPrompt } from "../sdk/js/src/index.mjs";

const HERE = path.dirname(fileURLToPath(import.meta.url));
const SAMPLE = JSON.parse(fs.readFileSync(path.join(HERE, "api_payload_sample.json"), "utf8"));
const TOOL_SCHEMA = JSON.parse(fs.readFileSync(path.join(HERE, "prompt_schema_sample.json"), "utf8"));

const TOOLS = [
  {
    name: "code_search",
    // Put compact LEANT schema hint directly in the tool prompt description too:
    description: schemaToLeantPrompt(TOOL_SCHEMA, "code_search"),
    inputSchema: TOOL_SCHEMA,
  },
];

export function handleRpc(req) {
  const { id, method, params = {} } = req || {};
  if (method === "initialize") {
    return {
      jsonrpc: "2.0",
      id,
      result: {
        protocolVersion: "2024-11-05",
        capabilities: { tools: {} },
        serverInfo: { name: "leant-mcp-example", version: "1.0.0" },
      },
    };
  }
  if (method === "tools/list") {
    return { jsonrpc: "2.0", id, result: { tools: TOOLS } };
  }
  if (method === "tools/call" && params.name === "code_search") {
    const args = params.arguments || {};
    const q = String(args.query || "").toLowerCase();
    const limit = Number(args.limit ?? 8);
    const matches = SAMPLE.hits
      .filter(h => !q || h.path.toLowerCase().includes(q) || h.body.toLowerCase().includes(q))
      .slice(0, limit)
      .map(h => ({
        loc: h.path,
        lines: h.lines,
        kind: h.kind,
        score: h.score,
        weak: h.weak,
        note: h.note,
        text: h.body,
      }));

    if (args.format === "json") {
      return {
        jsonrpc: "2.0",
        id,
        result: {
          content: [{ type: "text", text: JSON.stringify({ query: args.query, hits: matches }) }],
          _meta: { format: "application/json" },
        },
      };
    }

    const res = mcpTextResult(matches, {
      query: args.query || SAMPLE.query,
      mode: `mcp | ${matches.length} hits`,
      ctx: SAMPLE.ctx,
      weakNote: matches.some(m => m.weak) ? "tail hits <50% top score" : undefined,
      fixCmd: `code_search "${args.query || SAMPLE.query}" scope=code`,
    });
    return { jsonrpc: "2.0", id, result: res };
  }
  return {
    jsonrpc: "2.0",
    id,
    error: { code: -32601, message: `Unknown method: ${method}` },
  };
}

if (process.argv.includes("--self-test")) {
  const init = handleRpc({ jsonrpc: "2.0", id: 1, method: "initialize" });
  const list = handleRpc({ jsonrpc: "2.0", id: 2, method: "tools/list" });
  const hitCall = handleRpc({
    jsonrpc: "2.0",
    id: 3,
    method: "tools/call",
    params: { name: "code_search", arguments: { query: "verify_jwt", limit: 4 } },
  });
  const missCall = handleRpc({
    jsonrpc: "2.0",
    id: 4,
    method: "tools/call",
    params: { name: "code_search", arguments: { query: "nonexistent_symbol_xyz" } },
  });
  const wire = hitCall.result.content[0].text;
  const parsed = decode(wire);
  const missWire = missCall.result.content[0].text;
  const missParsed = decode(missWire);
  if (!init.result.serverInfo.name || list.result.tools.length !== 1) throw new Error("MCP handshake failed");
  if (parsed.records.length !== 2 || missParsed.abstentions[0]?.reason !== "zero-hits") {
    throw new Error(`Unexpected decode result: records=${parsed.records.length} abs=${JSON.stringify(missParsed.abstentions)}`);
  }
  console.log("MCP self-test OK");
  console.log("records:", parsed.records.length, "abstention:", missParsed.abstentions[0].reason, "wire_bytes:", wire.length);
  console.log("--- wire preview ---");
  console.log(wire.split("\n").slice(0, 12).join("\n"));
} else {
  const rl = readline.createInterface({ input: process.stdin, crlfDelay: Infinity });
  rl.on("line", line => {
    if (!line.trim()) return;
    try {
      const resp = handleRpc(JSON.parse(line));
      process.stdout.write(JSON.stringify(resp) + "\n");
    } catch (err) {
      process.stdout.write(JSON.stringify({ jsonrpc: "2.0", id: null, error: { code: -32700, message: err.message } }) + "\n");
    }
  });
}
