# leant

Zero-dependency Rust crate for **LeanT** (*Extended Lean*): an API and data protocol built on Lean 4 syntax for **AI APIs, MCP Tool Calls, SQL/CSV Tables, Verified Prompts & Deterministic Human/Markdown Output**.

* Homepage & Playground: [leant.org](https://leant.org/)
* Benchmarks & Spec: [leant.org/benchmarks](https://leant.org/benchmarks), [leant.org/spec](https://leant.org/spec)
* Repository: [github.com/xerj-team/leant](https://github.com/xerj-team/leant)

## Install

```bash
cargo add leant
```

Or add to `Cargo.toml`:

```toml
[dependencies]
leant = "1.0.0"
```

## Features
* Zero external crate dependencies (pure Rust `std`)
* Wire encoder, streaming parser, and human/Markdown serializers: `encode`, `decode`, `to_text`, `to_markdown`, `Record`, `Document`, directory hoisting (`in dir/`), weak quartering, and `sorry` / `by` audit extraction
* CSV wire converter (`from_csv`) with `sum`, `cols=default`, and `in col=val` partition hoisting
* HTTP content negotiation (`prefers_leant` for `Accept: text/vnd.leant`) and formal prompt contracts (`prompt_contract`)
