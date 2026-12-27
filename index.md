---
title: Meet LeanT: Extended Lean as API & Data Protocol (Up to 14.8x Fewer Tokens)
description: LeanT (Extended Lean) is a line-based text data format for AI with semantic context, line-1 summaries, explicit by/sorry witness annotations, deterministic toText and toMarkdown views, up to 14.8x fewer tokens, and 0.0% BPE escape drift.
canonical: https://leant.org/
updated: 2026-12-26
---

# Meet LeanT (`text/vnd.leant`): Extended Lean as API & Data Protocol for AI

**LeanT** (**Extended Lean**) is a JSON-like line-based text protocol for data that AI models read and write: API responses, SQL tables, streaming logs, tool schemas, and prompts. It keeps JSON structure with far fewer tokens using Lean 4 scoping (`ctx`, `in`), dataset summaries (`sum`, `cols`), unescaped payloads behind one space, explicit `by` / `sorry` witness annotations, and deterministic `toText` / `toMarkdown` serializers, cutting 10-query polyglot search wires **14.8x** (`13,350 -> 901`), SQL tables **6.8x** (`68 vs 465`), tool schemas **2.6x** (`83 vs 213`), and coding agent tokens **4.1x** (`+152.7%` solves/min) at **0.0%** BPE escape drift.

## Dedicated Pages
* Overview & 5 Unique Differentiators: `https://leant.org/`
* Benchmarks (Showdown, XERJ rc107, rflx v4.7.0 Arena): `https://leant.org/benchmarks`
* Live Converter (`LeanT`, `Human Text`, `Markdown`, `JSON`): `https://leant.org/playground`
* Cross-Platform SDKs (PyPI, crates.io, Go, JS/TS, CLI) & README: `https://leant.org/sdks`
* Interactive Data Protocol Examples: `https://leant.org/examples`
* Formal Line Grammar & Witness Spec: `https://leant.org/spec`

## What LeanT Adds on Top of Lean 4
LeanT adds six clean data, transport, and deterministic serialization layers on top of Lean 4 scoping, typed signatures, and `by` / `sorry` proof gates:
1. **Code, Search & RAG Wire (`ctx`, `in`, `ok`, `no`, `weak`)**: `ctx dir/ : role` states module semantics once; `in dir/` hoists repeating paths; `ok file:lines : kind #score` keeps lines unescaped behind one space (`0.0%` BPE escape drift); `no` makes zero hits explicit; `weak` marks low-scoring tail hits.
2. **SQL, CSV & Telemetry Tables (`sum`, `cols=default`, `in col=val`)**: Line-1 `sum` declares row counts, category counts, and numeric bounds; `cols` hoists modal defaults (`status=healthy`) so matching cells stay empty; `in col=val` hoists repeating partition keys (**6.8x** fewer tokens than JSON, `-49.3%` vs TOON, `-47.3%` vs CSV, `-22.7%` vs TSV).
3. **MCP Schemas & Tool Calls (`mode`, flat `ok tool.arg`)**: Replaces nested JSON Schema trees (`-61.0%` tokens) with 1-line-per-parameter `ok` specs and flat `tool` call frames.
4. **Prompts & Explicit Audits (` 42\t`, `pitfall`, `req`/`inv`/`flow` + `by`/`sorry`)**: Adds execution `mode` directives, column-1 line anchors (` 42\t`), `pitfall` guardrails (`-28.6%` vs XML), and lintable `by test:...` / `by ast` / `sorry` annotations (`4/4` unproven catches vs `0/4`).
5. **HTTP Content Negotiation & Streaming Converters (`text/vnd.leant`, `fromJson` / `fromCsv` / `fromYaml`)**: Single endpoint serves JSON to browsers and compact LeanT to AI clients while parsing arbitrarily truncated streams (`3/4` intact at `75%` cut).
6. **Deterministic Human Text & Markdown (`toText`, `toMarkdown`, `toJson`)**: Renders compact wire locally with zero LLM calls as clean plain English prose (`toText`) or GFM tables, fenced code blocks, and `- [x]`/`- [ ]` task checklists (`toMarkdown`).

## Format Showdown Summary (`node examples/format_showdown.mjs`)
* **Code Search API (4 hits)**: Pretty JSON `1,376 B / 395 estTok` -> LeanT `817 B (-40.6%) / 196 estTok (-50.4%)`, `0` escapes vs `4`, `3/4` vs `0/4` intact at 75% cut.
* **SQL Telemetry (12 rows)**: Pretty JSON `1,392 B / 465 estTok` -> TOON `134 estTok` -> TSON `130 estTok` -> CSV `129 estTok` -> TSV `88 estTok` -> LeanT (`sum`+`cols`+`in`) `355 B (-74.5%) / 68 estTok (-85.4%)`.
* **OpenAI/MCP Tool Schema**: Pretty JSON Schema `949 B / 213 estTok` -> LeanT Schema Prompt `516 B (-45.6%) / 83 estTok (-61.0%)`.
* **Prompt Contract vs XML**: XML `876 B / 213 estTok` -> LeanT Contract `730 B (-16.7%) / 152 estTok (-28.6%)`.

## Verified Benchmark Suites
* **XERJ `rc107`**: 10-query polyglot (`o200k`) `13,350 -> 901` tokens (**-93.3%**); 16x10 gate `5,785 -> 686` (**-88.1%**, `16/16`); BPE newline split `47.5% -> 0.0%` (`0/61`); 6-task security H2H `-21.6%` wire / `-17.9%` out / `4 vs 5` turns / `4/4 vs 0/4` `sorry` catches.
* **`rflx v4.7.0` Tomography Arena**: RFLX Native Starter 3 `-77.8%` (`217,124 -> 48,187`), 8-task Domains `-75.6%` (`675,735 -> 164,738`, `7/8 -> 8/8`, `+152.7%` solves/min), 4-task Verify `-76.3%` (`342,953 -> 81,186`, `4/4`, `+151.6%`, `96.1s -> 38.2s`); Antigravity `-54.5%` / `-33.0%`; OpenCode `-27.6%`; Codex `-19.3%`.

## SDKs & Bundles (`/dist/`)
* Repository: `https://github.com/xerj-team/leant`
* PyPI (`pip install leant`), crates.io (`cargo add leant`), Go (`go get github.com/xerj-team/leant/sdk/go@v1.0.0`), JS (`npm install https://leant.org/dist/leant-js-1.0.0.tar.gz`)
* Tarballs + `SHA256SUMS`: `/dist/leant-{js,py,rs,go,examples}-1.0.0.tar.gz`
