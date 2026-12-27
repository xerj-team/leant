# LeanT v1.0 Runnable Examples

LeanT formats API payloads, tables, tool schemas, and prompt contracts cleanly, and converts deterministically back into readable plain English (`toText`) or GitHub-Flavored Markdown (`toMarkdown`).

| Example | Purpose | Run |
| :--- | :--- | :--- |
| [format_showdown.mjs](format_showdown.mjs) | Offline showdown across Pretty JSON, Compact JSON, JSONL, YAML, XML, Markdown, TOON, TSON, CSV, TSV vs LeanT | `node examples/format_showdown.mjs` |
| [mcp_server.mjs](mcp_server.mjs) | Stdio tool wrapper returning LeanT wire payloads inside text results | `node examples/mcp_server.mjs --self-test` |
| [mcp_client_config.json](mcp_client_config.json) | Sample client configuration invoking the stdio wrapper | Client config |
| [openai_anthropic_tools.mjs](openai_anthropic_tools.mjs) | Converts OpenAI/Anthropic schemas, tool calls, tool results, contracts, and Markdown output | `node examples/openai_anthropic_tools.mjs` |
| [fastapi_protocol.py](fastapi_protocol.py) | HTTP `Accept: text/vnd.leant` vs `application/json` content-negotiation server + ASGI helper | `python3 examples/fastapi_protocol.py --self-test` |
| [prompt_engineering.md](prompt_engineering.md) | Prompt-engineering patterns replacing JSON/XML wrappers with LeanT contracts | Read & adapt |
| [api_payload_sample.json](api_payload_sample.json) | Multi-file API payload fixture used across examples | Data fixture |
| [prompt_schema_sample.json](prompt_schema_sample.json) | Canonical OpenAI/MCP tool JSON Schema for `schema2prompt` conversion | Data fixture |
