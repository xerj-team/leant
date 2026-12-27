# Prompt Engineering with LeanT

Most prompt engineering still packages code, schemas, rules, and context inside JSON objects, Markdown triple-fences, or XML tags (`<file>`, `<rules>`, `<schema>`). LeanT replaces those verbose wrappers with flat line frames that tokenize cleanly and survive truncation.

## The LeanT Prompt Contract Pattern

```text
mode batch | edit once, compile once, verify invariants
ctx src/auth/ : JWT EdDSA verification & revocation blocklist
ok jwt.rs:42-45 : fn #0.94
 42	pub fn verify_jwt(token: &str, key: &DecodingKey) -> Result<Claims, AuthErr> {
 43	    let mut val = Validation::new(Algorithm::EdDSA);
 44	    decode::<Claims>(token, key, &val).map(|d| d.claims)
 45	}
pitfall Never re-enable Algorithm::HS256 fallback in Validation::new
req task : Enforce jti blocklist check before returning Claims | by test:jwt_revocation
inv alg_eddsa : Validation::new uses Algorithm::EdDSA | by ast
```

### Why LLMs Follow LeanT Prompts More Reliably

1. **Zero closing brackets or XML tags**: models spend attention on program semantics instead of tracking nested punctuation across 10,000 tokens.
2. **Column-1 line anchors (` 42\t`)**: exact line numbers sit directly beside each source statement, eliminating off-by-one patch edits.
3. **Explicit trust boundaries (`#0.94`, `weak`)**: lower-scoring context stays clearly marked instead of blending silently with primary files.
4. **Compact tool schemas (`schema2prompt`)**: flatten nested OpenAI/MCP JSON Schemas into 1 line per parameter (`-61.0%` tokens).
5. **Deterministic human & Markdown expansion (`toText`, `toMarkdown`)**: turn any wire contract into readable prose or GFM checklists (`- [x]` / `- [ ]`) with zero LLM calls.

## Programmatic Generation

JavaScript:
```js
import { formatPromptContract, schemaToLeantPrompt, toMarkdown, toText } from "@xerj/leant";
```

Python:
```python
from leant import format_prompt_contract, schema_to_prompt, to_markdown, to_text
```
