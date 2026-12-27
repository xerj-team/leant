# leant (Go SDK)

Zero-dependency Go module for **LeanT** (*Extended Lean*): an API and data protocol built on Lean 4 syntax for **AI APIs, MCP Tool Calls, SQL/CSV Tables & Deterministic Human/Markdown Output**.

```bash
go get github.com/xerj-team/leant/sdk/go@v1.0.0
```

* Core encoder & streaming scanner: `Encode`, `DecodeReader`, `Record`, `Document`, directory hoisting (`in dir/`) and weak quartering
* Deterministic human & Markdown serializers: `ToText` (plain English) and `ToMarkdown` (GFM tables, fenced code blocks & task checklists)
* CSV converter & HTTP negotiation: `FromCSV`, `NegotiateHTTP` (`Accept: text/vnd.leant`)

Docs & Playground: https://leant.org/
Source: https://github.com/xerj-team/leant
