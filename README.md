<div align="center">

<h1>LeanT (Extended Lean)</h1>

<p><strong>A JSON-like API, table, schema, and proof wire protocol built from Lean 4 syntax so AI models read and write structured data with up to 14.8x fewer tokens, 0.0% BPE escape drift, and deterministic Human Text + Markdown output.</strong></p>

<p>
  <a href="https://leant.org/"><img src="https://img.shields.io/badge/Website-leant.org-386ee0?style=flat-square" alt="Website"></a>
  <a href="https://leant.org/playground"><img src="https://img.shields.io/badge/Playground-Interactive_Live_Diff-1d4ed8?style=flat-square" alt="Interactive Playground"></a>
  <a href="https://leant.org/benchmarks"><img src="https://img.shields.io/badge/Benchmarks-14.8x_Wire_%7C_6.8x_SQL-14532d?style=flat-square" alt="Benchmarks"></a>
  <a href="https://pypi.org/project/leant/"><img src="https://img.shields.io/pypi/v/leant?style=flat-square&color=386ee0&label=PyPI" alt="PyPI leant"></a>
  <a href="https://crates.io/crates/leant"><img src="https://img.shields.io/crates/v/leant?style=flat-square&color=14532d&label=crates.io" alt="crates.io leant"></a>
  <a href="https://pkg.go.dev/github.com/xerj-team/leant/sdk/go"><img src="https://img.shields.io/badge/Go-v1.0.0-00ADD8?style=flat-square&logo=go&logoColor=white" alt="Go Module"></a>
  <a href="https://leant.org/spec"><img src="https://img.shields.io/badge/MIME-text%2Fvnd.leant-0369a1?style=flat-square" alt="MIME type"></a>
  <a href="LICENSE"><img src="https://img.shields.io/badge/License-Apache_2.0-475569?style=flat-square" alt="Apache 2.0 License"></a>
</p>

<p>
  <a href="#why-leant">Why LeanT</a> &middot;
  <a href="#5-unique-differentiators">5 Differentiators</a> &middot;
  <a href="#figures--benchmarks">Figures &amp; Benchmarks</a> &middot;
  <a href="#what-leant-adds-on-top-of-lean-4">What LeanT Adds</a> &middot;
  <a href="#zero-dependency-sdks--cli">SDKs &amp; CLI</a> &middot;
  <a href="#runnable-examples--tests">Examples &amp; Tests</a> &middot;
  <a href="https://leant.org/spec">Formal Spec</a>
</p>

<br>

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="assets/hero-dark.svg">
  <img alt="Meet LeanT: split comparison showing 395 JSON wire tokens vs 196 LeanT tokens, 0.0% BPE escape drift, and headline KPI metrics" src="assets/hero-light.svg" width="100%">
</picture>

</div>

<br>

**LeanT** (*Extended Lean*, `text/vnd.leant`) extends familiar [Lean 4](https://lean-lang.org/) scoping and proof gates into a universal wire protocol for APIs, tables, schemas, and prompts. Every record stands independently on its own line, arbitrary mid-stream cuts preserve completed items cleanly, and built-in deterministic serializers render any LeanT payload as readable plain English (`toText` / `leant2text`) or GitHub-Flavored Markdown (`toMarkdown` / `leant2md`) at zero LLM cost.

<br>

<table>
  <thead>
    <tr>
      <th align="left" width="25%">14.8x Wire Tokens (<code>o200k</code>)</th>
      <th align="left" width="25%">0.0% Context &amp; BPE Drift</th>
      <th align="left" width="25%">0 LLM Human &amp; Markdown Views</th>
      <th align="left" width="25%">4.1x Agent Tokens (<code>rflx</code>)</th>
    </tr>
  </thead>
  <tbody>
    <tr>
      <td><strong>13,350 &rarr; 901</strong> tokens on 10-query polyglot code search (<strong>-93.3%</strong>); locator wire hits <strong>293</strong> tokens (<strong>-97.8%</strong>).</td>
      <td><strong>0 / 61</strong> identifier BPE boundary splits across 4 tokenizers vs <strong>47.5%</strong> (<strong>29 / 61</strong>) corrupted by JSON <code>\n</code>.</td>
      <td>Deterministic <code>toText</code> plain English and <code>toMarkdown</code> GFM tables, fenced code blocks, and <code>[x]/[ ]</code> audit tasks.</td>
      <td><strong>675.7k &rarr; 164.7k</strong> tokens (<strong>-75.6%</strong>) with <strong>8/8</strong> pass and <strong>96.1s &rarr; 38.2s</strong> agent solve speedups in <code>rflx v4.7.0</code>.</td>
    </tr>
  </tbody>
</table>

<hr>

<h2 id="why-leant">Why LeanT</h2>

When JSON carries source code, SQL result sets, or agent tool schemas inside an LLM context window, three costs compound simultaneously:

1. **Structural repetition:** Nested objects repeat path strings, column names, and schema wrappers on every single element (`"path"`, `"lines"`, `"status": "healthy"` repeated 12x).
2. **Escape-sequence BPE corruption:** Escaping newlines as literal `\n` and quotes as `\"` forces subword tokenizers (`o200k`, `cl100k`, `Qwen2.5`) to split function names and code identifiers across unnatural token boundaries (`47.5%` split rate across 61 tested identifiers).
3. **All-or-nothing fragility:** Cutting a JSON or XML payload mid-stream at `25%`, `50%`, or `75%` produces unclosed braces/tags (`0 / 4` valid records recovered). LeanT emits independent lines behind scope headers, recovering `1/4`, `2/4`, and `3/4` records automatically.

<hr>

<h2 id="5-unique-differentiators">5 Unique Differentiators</h2>

<table>
  <thead>
    <tr>
      <th align="left" width="20%">01 &middot; Tokens &amp; Speed</th>
      <th align="left" width="20%">02 &middot; Zero BPE Drift</th>
      <th align="left" width="20%">03 &middot; Human &amp; Markdown</th>
      <th align="left" width="20%">04 &middot; Stream Survival</th>
      <th align="left" width="20%">05 &middot; Proof Gates</th>
    </tr>
  </thead>
  <tbody>
    <tr>
      <td>Hoists paths via <code>ctx</code> + <code>in dir/</code> and removes JSON bloat.<br><br><strong>14.8x</strong> polyglot tok<br><code>96.1s &rarr; 38.2s</code></td>
      <td>No <code>\n</code> or <code>\"</code> glue corrupting identifiers in long context.<br><br><strong>0.0%</strong> split rate<br><code>0/61 vs 29/61 JSON</code></td>
      <td>Deterministic <code>toText</code> English and <code>toMarkdown</code> GFM output.<br><br><strong>0 LLM calls</strong><br><code>Tables + code fences</code></td>
      <td>Line-independent frames stay parseable mid-transfer.<br><br><strong>3/4</strong> at 75% cut<br><code>0/4 on JSON</code></td>
      <td>Lints <code>req</code>, <code>inv</code>, <code>flow</code> claims against <code>by</code> witnesses or flags <code>sorry</code>.<br><br><strong>4/4</strong> catches vs <strong>0/4</strong><br><code>-21.6% wire tok</code></td>
    </tr>
  </tbody>
</table>

### Quick Side-by-Side Preview

```text
# 1. Code search + verified audit contract (0 escapes, 196 estTok vs 395 JSON)
ctx src/auth/ : JWT EdDSA verification & revocation blocklist
in src/auth/
ok jwt.rs:42,43,44 : fn #0.94
 pub fn verify_jwt(tok: &str, key: &DecodingKey) -> Result<Claims, AuthErr> {
     let val = Validation::new(Algorithm::EdDSA);
     decode::<Claims>(token, key, &val).map(|d| d.claims)
 }
pitfall Never re-enable Algorithm::HS256 fallback in Validation::new
req task : Enforce jti blocklist check before returning Claims | by test:jwt_revocation
no "verify_ecdsa" : zero-hits
```

```text
# 2. Tabular SQL / CSV telemetry (68 estTok vs 465 JSON / 134 TOON / 88 TSV)
sum 12 rows | status=healthy:11,degraded:1 | p99_ms=14..47 | rps=1200..2465
cols id	status=healthy	p99_ms	rps
in region=us-east-1
 svc_1		14	1200
 svc_2		17	1315
in region=eu-central-1
 svc_10	degraded	41	2235
```

<details>
<summary><strong>Click to inspect Tool Schema wire (-61.0% tokens) &amp; deterministic <code>toText</code> / <code>toMarkdown</code> outputs</strong></summary>

#### Tool Schema + Function Call Payload (`83` vs `213` JSON Schema tokens)

```text
mode schema | code_search
ctx code_search/ : Search workspace symbols and source files
ok code_search.query : string required | Symbol or regex
ok code_search.scope : string required | enum=code|tests|docs|all default="code"
ok code_search.limit : integer optional | default=8

ok tool.code_search : call | call_id=call_9f2a query=verify_jwt scope=code
mode tool_call | code_search
```

#### Deterministic `toText` (`leant2text`) Output on Code + Contract Payload

```text
Context:
  1. src/auth/: JWT EdDSA verification & revocation blocklist

Items (1):
  1. src/auth/jwt.rs (lines 42, 43, 44, function, score 0.94)
     pub fn verify_jwt(tok: &str, key: &DecodingKey) -> Result<Claims, AuthErr> {
     let val = Validation::new(Algorithm::EdDSA);
     decode::<Claims>(token, key, &val).map(|d| d.claims)
     }

Missing results:
  1. No results for "verify_ecdsa" (reason: zero-hits)

Warnings & Constraints:
  1. Never re-enable Algorithm::HS256 fallback in Validation::new

Verification checks (1 verified, 0 unproved):
  1. Requirement "task": Enforce jti blocklist check before returning Claims (verified by test "jwt_revocation")
```

#### Deterministic `toMarkdown` (`leant2md`) Output on Code + Contract Payload

````markdown
### Context
- `src/auth/`: JWT EdDSA verification & revocation blocklist

### Items (1)

#### 1. `src/auth/jwt.rs` (lines 42, 43, 44, function, score 0.94)

```rust
pub fn verify_jwt(tok: &str, key: &DecodingKey) -> Result<Claims, AuthErr> {
let val = Validation::new(Algorithm::EdDSA);
decode::<Claims>(token, key, &val).map(|d| d.claims)
}
```

### Verification Checks (1 verified, 0 unproved)

- [x] **Requirement** `task`: Enforce jti blocklist check before returning Claims (*verified by test "jwt_revocation"*)
````

</details>

<hr>

<h2 id="figures--benchmarks">Figures &amp; Benchmarks</h2>

<div align="center">
<picture>
  <source media="(prefers-color-scheme: dark)" srcset="assets/bench-workloads-dark.svg">
  <img alt="Format Showdown comparing LeanT v1.0 against JSON, XML, Markdown, TOON, CSV, and TSV across 4 workloads" src="assets/bench-workloads-light.svg" width="100%">
</picture>
</div>

<br>

### Format Showdown (`node examples/format_showdown.mjs`)

| Workload | Format | Bytes | Est. Tokens | vs Baseline | `\n` Escapes | Stream Survival / Note |
| :--- | :--- | ---: | ---: | ---: | ---: | :--- |
| **Code Search API (4 hits)** | Pretty JSON | 1,376 B | 395 | baseline | 4 | `0 / 4` records at 75% cut |
| Code Search API (4 hits) | Compact JSON | 1,034 B | 395 | 0.0% | 4 | `0 / 4` records at 75% cut |
| Code Search API (4 hits) | JSONL | 844 B | 329 | -16.7% | 4 | Escaped strings |
| Code Search API (4 hits) | XML | 947 B | 294 | -25.6% | 0 | Unclosed closing tags on cut |
| Code Search API (4 hits) | Markdown | 782 B | 227 | -42.5% | 0 | Repeats directory prefixes |
| Code Search API (4 hits) | YAML | 922 B | 211 | -46.6% | 0 | Indentation state sensitive |
| **Code Search API (4 hits)** | **LeanT v1.0** | **817 B** | **196** | **-50.4%** | **0** | **`3 / 4` intact at 75% cut** |
| **SQL Telemetry (12 rows)** | Pretty JSON | 1,392 B | 465 | baseline | 0 | `0 / 12` rows at 75% cut |
| SQL Telemetry (12 rows) | TOON | 468 B | 134 | -71.2% | 0 | Repeats `region` and `status` 12x |
| SQL Telemetry (12 rows) | TSON | 441 B | 130 | -72.0% | 0 | No summary or partition hoisting |
| SQL Telemetry (12 rows) | CSV | 433 B | 129 | -72.3% | 0 | Comma escaping, no summary |
| SQL Telemetry (12 rows) | TSV | 433 B | 88 | -81.1% | 0 | No top stats or modal defaults |
| **SQL Telemetry (12 rows)** | **LeanT (`sum+cols+in`)** | **355 B** | **68** | **-85.4%** | **0** | **Summary + modal defaults + hoisted** |
| **OpenAI Tool Schema** | Pretty JSON Schema | 949 B | 213 | baseline | 0 | Nested object & `properties` bloat |
| **OpenAI Tool Schema** | **LeanT Schema Prompt** | **516 B** | **83** | **-61.0%** | **0** | **1 flat parameter line per field** |
| **Prompt File Contract** | XML Prompt | 876 B | 213 | baseline | 0 | No line anchors or witnesses |
| **Prompt File Contract** | **LeanT Contract** | **730 B** | **152** | **-28.6%** | **0** | **Line anchored (`42\t`) + witness** |

<br>

<div align="center">
<picture>
  <source media="(prefers-color-scheme: dark)" srcset="assets/bench-arena-dark.svg">
  <img alt="XERJ rc107 real tokenizer and truncation resilience study alongside rflx v4.7.0 multi-harness coding agent arena benchmarks" src="assets/bench-arena-light.svg" width="100%">
</picture>
</div>

<br>

<details>
<summary><strong>Click for full <code>XERJ rc107</code>, midstream truncation, and <code>rflx v4.7.0</code> arena tables</strong></summary>

#### XERJ `rc107` Real Tokenizer & Resilience Study

| Experiment | Baseline | LeanT v1.0 | Compression | Verified Outcome |
| :--- | ---: | ---: | ---: | :--- |
| 10-Query Polyglot Code Search (`o200k`) | 13,350 tok | **901 tok** | **14.8x (-93.3%)** | 97.8% locator savings at 293 tok |
| 16x10 Multi-Language Release Gate | 5,785 tok | **686 tok** | **8.4x (-88.1%)** | 16 / 16 passing |
| Escaped Newline Split (61 IDs, 4 tokenizers) | 47.5% (29/61) | **0.0% (0/61)** | **0 splits** | Zero BPE boundary corruption |
| 6-Task Security Audit Head to Head | 1,214 wire / 8,162 out | **952 wire / 6,704 out** | **-21.6% wire / -17.9% out** | 4 vs 5 turns, **4/4 vs 0/4** `sorry` catches |

#### Midstream Byte Truncation Survival (4-Hit Code Search Payload)

| Byte Cut | Pretty JSON Valid | JSON Intact Records | LeanT Valid | LeanT Intact Records |
| ---: | :--- | ---: | :--- | ---: |
| 25% | `false` (`344 B`) | 0 / 4 | `true` (`204 B`) | **1 / 4** |
| 50% | `false` (`688 B`) | 0 / 4 | `true` (`408 B`) | **2 / 4** |
| 75% | `false` (`1,032 B`) | 0 / 4 | `true` (`612 B`) | **3 / 4** |
| 100% | `true` (`1,376 B`) | 4 / 4 | `true` (`817 B`) | **4 / 4** |

#### `rflx v4.7.0` Multi-Harness Live Coding Agent Arena

| Harness & Suite | Baseline Tokens | LeanT + `rflx` Tokens | Delta | Pass Rate | Throughput / Notes |
| :--- | ---: | ---: | :--- | :--- | :--- |
| **RFLX Native: Starter 3** | 217,124 | **48,187** | **-77.8%** | 3/3 &rarr; 3/3 | +92.5% solves/min |
| **RFLX Native: Multi-file Domains (8)** | 675,735 | **164,738** | **-75.6%** | 7/8 &rarr; **8/8** | **+152.7%** solves/min |
| **RFLX Native: Final 4-Task Verify** | 342,953 | **81,186** | **-76.3%** | 4/4 &rarr; 4/4 | 96.1s &rarr; 38.2s (+151.6%/min) |
| Antigravity: Starter 3 | 246,799 | **112,240** | **-54.5%** | 3/3 &rarr; 3/3 | Verified cross harness |
| Antigravity: Final 4-Task Verify | 284,354 | **190,594** | **-33.0%** | 3/4 &rarr; 3/4 | Verified cross harness |
| OpenCode: Final 4-Task Verify | 412,002 | **298,259** | **-27.6%** | 2/4 &rarr; **3/4** | `microblog` -82.9%, `log_policy` -25.9% |
| Codex: Final 4-Task Verify | 185,805 | **149,902** | **-19.3%** | 2/4 &rarr; 2/4 | `scheduler` -37.4%, `log_policy` -24.6% |

</details>

### Reproduce Locally in 10 Seconds

```bash
git clone https://github.com/xerj-team/leant.git && cd leant
node examples/format_showdown.mjs
```

<hr>

<h2 id="what-leant-adds-on-top-of-lean-4">What LeanT Adds on Top of Lean 4</h2>

<div align="center">
<picture>
  <source media="(prefers-color-scheme: dark)" srcset="assets/architecture-dark.svg">
  <img alt="Six LeanT v1.0 layers built on Lean 4 plus deterministic toText and toMarkdown serialization" src="assets/architecture-light.svg" width="100%">
</picture>
</div>

<br>

LeanT extends Lean 4 scoping, typed signatures, and `by <witness>` / `sorry` proof annotations with six clean wire, transport, and serialization upgrades:

<table>
  <thead>
    <tr>
      <th align="left" width="50%">01 &middot; <code>ctx</code>, <code>in dir/</code>, <code>ok</code>, <code>no</code>, <code>weak</code> (Code &amp; RAG)</th>
      <th align="left" width="50%">02 &middot; <code>sum</code>, <code>cols=default</code>, <code>in col=val</code> (Tables)</th>
    </tr>
  </thead>
  <tbody>
    <tr>
      <td><code>ctx dir/ : role</code> documents folder meaning once; <code>in dir/</code> hoists repeating paths; <code>ok file:lines : kind #score</code> keeps lines verbatim behind 1 space (0.0% BPE split); <code>no</code> makes zero hits explicit; <code>weak</code> flags tail noise (&lt;50% top score).</td>
      <td><code>sum</code> anchors row counts, category frequencies, and numeric bounds on line 1; <code>cols c1\tc2=default</code> drops modal values so matching cells remain blank; <code>in col=val</code> factors partition keys per group.</td>
    </tr>
  </tbody>
  <thead>
    <tr>
      <th align="left" width="50%">03 &middot; <code>mode</code>, <code>ok tool.arg</code>, <code>ok tool : call</code> (Schemas)</th>
      <th align="left" width="50%">04 &middot; <code> 42\t</code>, <code>pitfall</code>, <code>req/inv/flow</code>, <code>#</code> (Audits)</th>
    </tr>
  </thead>
  <tbody>
    <tr>
      <td><code>mode schema | tool_call | api</code> sets envelope framing; <code>ok tool.arg : type required | ...</code> flattens nested JSON Schema trees onto 1 line per parameter; <code>ok tool.fn : call</code> encodes invocations on a single line.</td>
      <td><code> 42\tcode</code> anchors exact line numbers; <code>pitfall</code> pins guardrails in context; <code>req</code> / <code>inv</code> / <code>flow</code> cite <code>by ast</code>, <code>by schema</code>, <code>by test:&lt;name&gt;</code>, or explicit <code>sorry</code>; <code>#</code> at column 1 adds lint-ignored comments.</td>
    </tr>
  </tbody>
  <thead>
    <tr>
      <th align="left" width="50%">05 &middot; <code>text/vnd.leant</code> + Format Translators</th>
      <th align="left" width="50%">06 &middot; <code>toText</code>, <code>toMarkdown</code>, <code>toJson</code> (Output)</th>
    </tr>
  </thead>
  <tbody>
    <tr>
      <td>HTTP <code>Accept: text/vnd.leant</code> negotiation serves browsers JSON and AI agents compact wire, alongside chunked streaming decoders and JSON/JSONL/CSV/TSV/YAML/XML translators.</td>
      <td>Deterministic zero-LLM serialization converts compact wire back into structured JSON, plain-English prose (<code>toText</code>), or GitHub-Flavored Markdown tables, fenced code blocks, and checklists (<code>toMarkdown</code>).</td>
    </tr>
  </tbody>
</table>

| When to Use LeanT | When to Keep JSON / Parquet / Protobuf |
| :--- | :--- |
| Payloads read or emitted by LLMs: code search APIs, MCP tools, OpenAI/Anthropic schemas, SQL/CSV summaries, system prompts, and agent audits requiring `toText` or `toMarkdown` rendering. | Machine-to-machine microservices with zero LLM consumer, static web asset bundles, columnar analytics files (Parquet), or binary RPC schemas (Protobuf). |

<hr>

<h2 id="zero-dependency-sdks--cli">Zero-Dependency SDKs &amp; CLI</h2>

Every SDK implements the identical `LeanT v1.0` wire grammar, streaming recovery parser, format converters, and deterministic `toText` + `toMarkdown` serializers with zero third-party dependencies.

<table>
  <thead>
    <tr>
      <th align="left">Language / Crate</th>
      <th align="left">Install</th>
      <th align="left">Runtimes &amp; Capabilities</th>
      <th align="left">Source</th>
    </tr>
  </thead>
  <tbody>
    <tr>
      <td><strong>Python (&ge;3.10)</strong><br><code>leant</code></td>
      <td><code>pip install leant</code> (<a href="https://pypi.org/project/leant/">PyPI</a>)</td>
      <td>Linux, macOS, Windows, FastAPI, Starlette, Flask; <code>iter_parse</code>, <code>to_text</code>, <code>to_markdown</code>, <code>starlette_or_json_response</code>, <code>leant</code> CLI</td>
      <td><a href="sdk/py/leant/codec.py">codec.py</a> &middot; <a href="sdk/py/leant/cli.py">cli.py</a></td>
    </tr>
    <tr>
      <td><strong>Rust</strong><br><code>leant</code></td>
      <td><code>cargo add leant</code> (<a href="https://crates.io/crates/leant">crates.io</a>)</td>
      <td>Pure Rust <code>std</code> &amp; <code>wasm32</code> (empty <code>[dependencies]</code>); <code>encode</code>, <code>decode</code>, <code>to_text</code>, <code>to_markdown</code>, <code>from_csv</code>, <code>prefers_leant</code></td>
      <td><a href="sdk/rs/src/lib.rs">lib.rs</a> &middot; <a href="sdk/rs/Cargo.toml">Cargo.toml</a></td>
    </tr>
    <tr>
      <td><strong>Go (1.21+)</strong><br><code>sdk/go</code></td>
      <td><code>go get github.com/xerj-team/leant/sdk/go@v1.0.0</code> (<a href="https://pkg.go.dev/github.com/xerj-team/leant/sdk/go@v1.0.0">pkg.go.dev</a>)</td>
      <td>Pure Go stdlib; <code>Encode</code>, <code>DecodeReader</code>, <code>ToText</code>, <code>ToMarkdown</code>, <code>FromCSV</code>, <code>NegotiateHTTP</code></td>
      <td><a href="sdk/go/leant.go">leant.go</a> &middot; <a href="sdk/go/go.mod">go.mod</a></td>
    </tr>
    <tr>
      <td><strong>JavaScript / TypeScript</strong><br><code>@xerj/leant</code></td>
      <td><code>npm install https://leant.org/dist/leant-js-1.0.0.tar.gz</code> (npm registry publish pending 2FA)</td>
      <td>Node &ge;18, Deno, Bun, browsers, Edge Workers; JSON/CSV/YAML/XML converters, <code>toText</code>, <code>toMarkdown</code>, CLI</td>
      <td><a href="sdk/js/src/index.mjs">index.mjs</a> &middot; <a href="sdk/js/src/index.d.ts">index.d.ts</a></td>
    </tr>
  </tbody>
</table>

<details>
<summary><strong>Click for copy-paste SDK snippets (JS/TS, Python, Rust, Go) &amp; unified converter matrix</strong></summary>

#### JavaScript / TypeScript (`@xerj/leant`)

```js
import { fromJson, fromCsv, toText, toMarkdown, schemaToLeantPrompt } from "@xerj/leant";

const wire = fromJson(apiPayload);
console.log(toText(wire));      // plain English (0 LLM cost)
console.log(toMarkdown(wire));  // GFM table, fenced code, checklists
const sqlWire = fromCsv(csvString);
const schemaWire = schemaToLeantPrompt(toolSchema, "code_search");
```

#### Python / FastAPI (`leant`)

```python
from leant import LeantRecord, encode, to_markdown, to_text, starlette_or_json_response

records = [LeantRecord(loc="src/auth/jwt.rs", lines=[42], kind="fn", score=0.94, text="pub fn verify_jwt() {}")]
wire = encode(records, ctx={"src/auth/": "JWT EdDSA verification"})
print(to_text(wire))
print(to_markdown(wire))

body, media_type, headers = starlette_or_json_response(
    records, accept_header=request.headers.get("accept")
)
```

#### Rust (`leant`)

```rust
use leant::{Record, encode, decode, to_markdown, to_text};

let recs = [Record {
    loc: "src/auth/jwt.rs",
    lines: &[42, 43],
    kind: Some("fn"),
    score: Some(0.94),
    weak: false,
    note: None,
    text: Some("pub fn verify_jwt(tok: &str) -> Result<Claims, Err> { Ok(claims) }"),
    ..Record::new("")
}];
let wire = encode(&recs, "verify_jwt", "zero-hits", Some("api"));
assert_eq!(decode(&wire).records[0].resolved_loc, "src/auth/jwt.rs");
println!("{}", to_text(&wire));
println!("{}", to_markdown(&wire));
```

#### Go (`github.com/xerj-team/leant/sdk/go@v1.0.0`)

```go
package main

import (
	"fmt"
	"github.com/xerj-team/leant/sdk/go"
)

func main() {
	sc := 0.94
	wire := leant.Encode([]leant.Record{{
		Loc: "src/auth/jwt.go", Lines: []int{42}, Kind: "fn", Score: &sc,
		Text: "func VerifyJWT() bool { return true }",
	}}, "verify_jwt", "zero-hits", "api")
	fmt.Println(leant.ToText(wire))
	fmt.Println(leant.ToMarkdown(wire))
}
```

#### Unified Converter & CLI Matrix

| Operation | JS (`@xerj/leant`) | Python (`leant`) | CLI (`leant` / `leant.mjs`) |
| :--- | :--- | :--- | :--- |
| JSON API &harr; LeanT | `fromJson` / `toJson` | `from_json` / `to_json` | `json2leant` / `leant2json` |
| LeanT &rarr; Human Text | `toText` | `to_text` | `leant2text` |
| LeanT &rarr; Markdown (GFM) | `toMarkdown` | `to_markdown` | `leant2md` |
| JSONL &rarr; LeanT | `fromJsonl` | `from_jsonl` | `jsonl2leant` |
| CSV / TSV &rarr; LeanT | `fromCsv` / `fromTsv` | `from_csv` / `from_tsv` | `csv2leant` / `tsv2leant` |
| YAML / XML &rarr; LeanT | `fromYamlSimple` / `fromXmlSimple` | `from_yaml_simple` / `from_xml_simple` | `yaml2leant` / `xml2leant` |
| Tool Schema &rarr; Prompt | `schemaToLeantPrompt` | `schema_to_prompt` | `schema2prompt` |
| HTTP Negotiation | `httpNegotiate` | `http_negotiate`, `starlette_or_json_response` | n/a |
| Validator &amp; Stream Slicer | `decode`, `sliceTruncationBenchmark` | `decode`, `slice_truncation_benchmark` | `lint`, `bench` |

</details>

<hr>

## HTTP Negotiation (`Accept: text/vnd.leant`)

Serve humans/legacy callers JSON and AI agents LeanT from one endpoint:

```http
GET /v1/search?q=verify_jwt HTTP/1.1
Accept: text/vnd.leant, application/json;q=0.5

HTTP/1.1 200 OK
Content-Type: text/vnd.leant; charset=utf-8
Vary: Accept
```

<hr>

<h2 id="runnable-examples--tests">Runnable Examples &amp; Tests</h2>

| Artifact | Purpose | Run Command |
| :--- | :--- | :--- |
| [format_showdown.mjs](examples/format_showdown.mjs) | Full 4-workload comparison + 25% to 100% truncation checks | `node examples/format_showdown.mjs` |
| [mcp_server.mjs](examples/mcp_server.mjs) | Optional stdio wrapper returning LeanT data inside text fields | `node examples/mcp_server.mjs --self-test` |
| [mcp_client_config.json](examples/mcp_client_config.json) | Sample client configuration for wrapping stdio tools | Config template |
| [openai_anthropic_tools.mjs](examples/openai_anthropic_tools.mjs) | Tool schema compression, OpenAI/Anthropic adapters, and Markdown render | `node examples/openai_anthropic_tools.mjs` |
| [fastapi_protocol.py](examples/fastapi_protocol.py) | FastAPI/Starlette `Accept: text/vnd.leant` route + self-test | `python3 examples/fastapi_protocol.py --self-test` |
| [prompt_engineering.md](examples/prompt_engineering.md) | File-grounded prompt contracts and `by` / `sorry` audits | Reference guide |
| [dist/SHA256SUMS](dist/SHA256SUMS) | SHA-256 verified release archives (`1.0.0`) | `(cd dist && sha256sum -c SHA256SUMS)` |

### Run All SDK Test Suites

```bash
node --test sdk/js/test/leant.test.mjs
python3 -m unittest discover -s sdk/py/tests -v
cargo test --manifest-path sdk/rs/Cargo.toml --offline
(cd sdk/go && go test -v ./...)
```

<hr>

## Repository Layout

| Directory / File | Contents |
| :--- | :--- |
| [`assets/`](assets/) | Light and dark SVG banners, benchmark charts, and architecture diagrams |
| [`sdk/js/`](sdk/js/) | Zero-dependency JavaScript / TypeScript SDK and Node CLI (`@xerj/leant`) |
| [`sdk/py/`](sdk/py/) | Zero-dependency Python 3.10+ SDK, FastAPI/Starlette helpers, and CLI (`leant`) |
| [`sdk/rs/`](sdk/rs/) | Pure Rust `std` crate and `wasm32`-compatible encoder/decoder/explainer (`leant`) |
| [`sdk/go/`](sdk/go/) | Go stdlib package (`github.com/xerj-team/leant/sdk/go@v1.0.0`) |
| [`examples/`](examples/) | Interactive &amp; CLI examples (Format Showdown, FastAPI negotiation, OpenAI/Anthropic tools) |
| [`dist/`](dist/) | Signed tarballs (`leant-{js,py,rs,go,examples}-1.0.0.tar.gz`) and `SHA256SUMS` |
| [`spec.html`](spec.html) | Web specification published at [https://leant.org/spec](https://leant.org/spec) |

<br>

Built by **XERJ** on syntax concepts from [Lean 4](https://lean-lang.org/) &middot; Licensed under [Apache-2.0](LICENSE) &middot; Live Site &amp; Playground at **[https://leant.org/](https://leant.org/)**
