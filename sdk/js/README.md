# @xerj/leant (JavaScript / TypeScript SDK)

Zero-dependency JavaScript/TypeScript implementation of **LeanT** (*Extended Lean*) for **AI API Protocols, Tool Calls, SQL/CSV Tables, Verified Prompts & Deterministic Human/Markdown Output** across Node >=18, Deno, Bun, browsers, and Edge Workers.

```bash
npm install https://leant.org/dist/leant-js-1.0.0.tar.gz
```

*(Package `@xerj/leant`)*

Run CLI conversions directly:

```bash
cat api_response.json | node node_modules/@xerj/leant/bin/leant.mjs json2leant -
```

* Protocol & streaming parser: `encode`, `encodeTable` (`sum` + `cols` + `in col=val`), `decode`, `parseStream`
* Deterministic human & Markdown serializers: `toText` (plain English) and `toMarkdown` (GFM tables, fenced code blocks & task checklists)
* Format converters: `fromJson`, `toJson`, `fromJsonl`, `fromCsv`, `fromTsv`, `fromYamlSimple`, `fromXmlSimple`, `schemaToLeantPrompt`, `toolCallToLeant`, `formatPromptContract`
* Adapters & CLI: `mcpTextResult`, `openaiToolResult`, `anthropicToolResult`, `httpNegotiate` (`text/vnd.leant`), CLI `leant {json2leant,leant2json,leant2text,leant2md,csv2leant,tsv2leant,schema2prompt,lint,bench}`

Docs & Playground: https://leant.org/
Source: https://github.com/xerj-team/leant
