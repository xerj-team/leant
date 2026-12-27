# leant

Zero-dependency Python SDK for **LeanT** (*Extended Lean*): an API and data protocol built on Lean 4 syntax for **AI APIs, MCP Tool Calls, SQL/CSV Tables, Verified Prompts & Deterministic Human/Markdown Output**.

* Homepage & Playground: [leant.org](https://leant.org/)
* Benchmarks & Spec: [leant.org/benchmarks](https://leant.org/benchmarks), [leant.org/spec](https://leant.org/spec)
* Repository: [github.com/xerj-team/leant](https://github.com/xerj-team/leant)

## Install

```bash
pip install leant
```

## Features
* Protocol & streaming parser: `encode`, `encode_table` (`sum` + `cols` + `in col=val`), `decode`, `iter_parse`
* Deterministic human & Markdown serializers: `to_text` (plain English) and `to_markdown` (GFM tables, fenced code blocks & task checklists)
* Bidirectional converters: `from_json`, `to_json`, `from_jsonl`, `from_csv`, `from_tsv`, `from_yaml_simple`, `from_xml_simple`, `schema_to_prompt`, `tool_call_to_leant`, `format_prompt_contract`
* HTTP & Tool adapters: `starlette_or_json_response` (`Accept: text/vnd.leant`), `http_negotiate`, `mcp_text_result`, `openai_tool_result`, `anthropic_tool_result`
* Built-in CLI (`leant leant2text`, `leant leant2md`, `leant --help` or `python3 -m leant --help`)
