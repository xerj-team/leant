"""Converters between JSON / JSONL / CSV / YAML / XML / OpenAPI Schemas and LeanT v1.0."""
from __future__ import annotations

import csv
import io
import json
import re
from typing import Any

from .codec import LeantRecord, decode, encode, encode_table

_RESERVED = frozenset({
    "path", "file", "doc", "table", "id", "name",
    "line", "lines", "page", "kind", "type", "level",
    "score", "weak", "archived", "truncated", "cached",
    "flags", "content", "snippet", "text", "output", "msg", "body", "note",
})

_KIND_LABELS = {
    "fn": "function",
    "cls": "class",
    "struct": "struct",
    "call": "tool call",
    "hit": "match",
    "row": "row",
}

_EXT_LANG = {
    "rs": "rust", "py": "python", "js": "javascript", "mjs": "javascript", "cjs": "javascript",
    "ts": "typescript", "tsx": "tsx", "jsx": "jsx", "go": "go", "sql": "sql", "json": "json",
    "yaml": "yaml", "yml": "yaml", "toml": "toml", "sh": "bash", "bash": "bash", "md": "markdown",
    "html": "html", "css": "css",
}


def _to_record(item: Any, idx: int) -> LeantRecord:
    if not isinstance(item, dict):
        return LeantRecord(loc=f"item_{idx + 1}", note=str(item))
    loc = str(item.get("path") or item.get("file") or item.get("doc") or item.get("table") or item.get("id") or item.get("name") or f"item_{idx + 1}")
    lines: list[int] = []
    if isinstance(item.get("lines"), list):
        lines = [int(x) for x in item["lines"] if isinstance(x, (int, float))]
    elif item.get("line") is not None:
        lines = [int(item["line"])]
    elif item.get("page") is not None:
        loc = f"{loc}:p{item['page']}"
    meta = {k: v for k, v in item.items() if k not in _RESERVED and isinstance(v, (str, int, float, bool))}
    flags = [str(f) for f in (item.get("flags") or [])]
    for f in ("archived", "truncated", "cached"):
        if item.get(f):
            flags.append(f)
    text = item.get("content") or item.get("snippet") or item.get("text") or item.get("output") or item.get("msg") or item.get("body") or ""
    return LeantRecord(
        loc=loc,
        lines=lines,
        kind=str(item.get("kind") or item.get("type") or item.get("level") or ""),
        score=float(item["score"]) if isinstance(item.get("score"), (int, float)) else None,
        flags=flags,
        weak=bool(item.get("weak")),
        meta=meta,
        note=str(item.get("note") or ""),
        text=str(text) if text else "",
    )


def _extract_primary_array(obj: Any) -> list[Any] | None:
    if not isinstance(obj, dict):
        return None
    for key in ("hits", "results", "rows", "items", "events", "chunks", "failures", "records", "users", "orders", "products", "services", "data"):
        if isinstance(obj.get(key), list):
            return obj[key]
    obj_arrays = [v for v in obj.values() if isinstance(v, list) and v and all(isinstance(el, dict) for el in v)]
    return obj_arrays[0] if len(obj_arrays) == 1 else None


def _encode_general_object(obj: dict[str, Any], **opts: Any) -> str:
    recs: list[LeantRecord] = []

    def push_entry(prefix: str, key: str, val: Any) -> None:
        loc = f"{prefix}{key}" if prefix else str(key)
        if val is None or isinstance(val, (str, int, float, bool)):
            s = "null" if val is None else ("true" if val is True else ("false" if val is False else str(val)))
            if "\n" in s:
                recs.append(LeantRecord(loc=loc, text=s))
            else:
                recs.append(LeantRecord(loc=loc, note=s))
            return
        if isinstance(val, list):
            if all(v is None or not isinstance(v, (dict, list)) for v in val):
                recs.append(LeantRecord(loc=loc, note=", ".join(str(v) for v in val)))
            else:
                for idx, el in enumerate(val):
                    item_key = str(el.get("id") or el.get("name") or f"item_{idx + 1}") if isinstance(el, dict) else f"item_{idx + 1}"
                    push_entry(f"{loc}/", item_key, el)
            return
        if isinstance(val, dict):
            entries = list(val.items())
            all_flat = 0 < len(entries) <= 5 and all(
                v is None or isinstance(v, (int, float, bool)) or (isinstance(v, str) and "\n" not in v and " " not in v)
                for _, v in entries
            )
            if all_flat:
                meta = {k: ("null" if v is None else v) for k, v in entries}
                recs.append(LeantRecord(loc=loc, meta=meta))
                return
            next_prefix = loc if loc.endswith("/") else f"{loc}/"
            for k, v in entries:
                push_entry(next_prefix, str(k), v)

    for k, v in obj.items():
        if k == "ctx" and opts.get("ctx"):
            continue
        push_entry("", str(k), v)
    return encode(recs, **opts)


def from_json(payload: str | Any, **opts: Any) -> str:
    obj = json.loads(payload) if isinstance(payload, str) else payload
    items = obj if isinstance(obj, list) else _extract_primary_array(obj)
    if isinstance(obj, dict):
        if "ctx" not in opts and isinstance(obj.get("ctx"), dict):
            opts["ctx"] = obj["ctx"]
        if "mode" not in opts and (obj.get("mode") or obj.get("took_ms") is not None):
            parts = [str(obj.get("mode") or "api")]
            if obj.get("took_ms") is not None:
                parts.append(f"{obj['took_ms']}ms")
            opts["mode"] = " | ".join(parts)
        if "query" not in opts and obj.get("query"):
            opts["query"] = str(obj["query"])
        if "weak_note" not in opts and isinstance(obj.get("warnings"), list) and obj["warnings"]:
            opts["weak_note"] = "; ".join(str(w) for w in obj["warnings"])
    if items is None and isinstance(obj, dict):
        looks_like_single = any(k in obj for k in ("path", "file", "lines", "line", "body", "text", "snippet", "content"))
        if not looks_like_single:
            return _encode_general_object(obj, **opts)
    item_list = [x for x in (items if items is not None else [obj]) if x is not None]
    recs = [_to_record(x, i) for i, x in enumerate(item_list)]
    can_table = (
        not opts.pop("force_ok", False)
        and len(item_list) >= 3
        and all(
            isinstance(x, dict)
            and not isinstance(x.get("score"), (int, float))
            and not any(k in x for k in ("text", "body", "snippet", "content", "msg", "lines", "line", "path", "file"))
            for x in item_list
        )
    )
    if can_table:
        return encode_table(item_list, **opts)
    return encode(recs, **opts)


def to_json(wire: str) -> dict[str, Any]:
    doc = decode(wire)
    out: dict[str, Any] = {
        "format": "leant/1.0",
        "ctx": doc.ctx,
        **({"summaries": doc.summaries} if doc.summaries else {}),
        "records": [
            {
                "path": r.resolved_loc,
                **({"lines": r.lines} if r.lines else {}),
                **({"page": r.line_spec} if r.line_spec and not r.lines else {}),
                **({"kind": r.kind} if r.kind else {}),
                **({"score": r.score} if r.score is not None else {}),
                **({"flags": r.flags} if r.flags else {}),
                **({"attrs": r.meta} if r.meta else {}),
                **({"note": r.note} if r.note and not r.meta else {}),
                **({"text": r.text} if r.text else {}),
            }
            for r in doc.records
        ],
    }
    if doc.abstentions:
        out["abstentions"] = doc.abstentions
    if doc.warnings:
        out["warnings"] = doc.warnings
    if doc.audits:
        out["audits"] = [a.__dict__ for a in doc.audits]
    if doc.modes:
        out["mode"] = doc.modes[-1]
    if doc.errors:
        out["errors"] = doc.errors
    return out


def _detect_code_lang(loc: str) -> str:
    clean = re.sub(r":\d[\d,-]*$", "", str(loc or ""))
    if "." not in clean:
        return ""
    return _EXT_LANG.get(clean.rsplit(".", 1)[-1].lower(), "")


def _humanize_mode(raw: str) -> str:
    s = str(raw or "").strip()
    if s.startswith("schema | "):
        return f"Tool schema for {s[9:].strip()}"
    if s.startswith("tool_call | "):
        return f"Tool call for {s[12:].strip()}"
    return ", ".join(p.strip() for p in re.split(r"\s*\|\s*", s) if p.strip())


def _humanize_summary(raw: str) -> str:
    s = re.sub(r"(\d+(?:\.\d+)?)\.\.(\d+(?:\.\d+)?)", r"\1 to \2", str(raw or ""))
    return ", ".join(p.strip() for p in re.split(r"\s*\|\s*", s) if p.strip())


def _explain_witness_label(witness: str) -> str:
    w = str(witness or "").strip()
    if w in ("sorry", "by sorry"):
        return "unproved: sorry"
    if w == "by ast":
        return "verified by AST"
    if w == "by schema":
        return "verified by schema"
    if w == "by manual":
        return "manual check"
    if w.startswith("by test:"):
        return f'verified by test "{w[8:]}"'
    if w.startswith("by proof:"):
        return f'verified by proof "{w[9:]}"'
    return w or "missing witness"


def _clean_audit_predicate(audit: Any) -> str:
    s = str(audit.body or "")
    if " : " in s:
        s = s.split(" : ", 1)[1]
    if audit.witness:
        s = re.sub(rf"(?:\s*\|\s*)?{re.escape(audit.witness)}\s*$", "", s)
    return s.strip()


def _collect_ordered_cols(raw_lines: list[str]) -> list[str]:
    cols: list[str] = []
    part_cols: list[str] = []
    saw_cols = False
    for raw in raw_lines:
        if raw.startswith("cols ") and not saw_cols:
            saw_cols = True
            for tok in raw[5:].split("\t"):
                tok = tok.strip()
                if not tok:
                    continue
                name = tok.split("=", 1)[0]
                if name not in cols:
                    cols.append(name)
        elif saw_cols and raw.startswith("in "):
            arg = raw[3:].strip()
            if "=" in arg and not arg.endswith("/"):
                pk = arg.split("=", 1)[0]
                if pk not in part_cols:
                    part_cols.append(pk)
    if not cols:
        return []
    ordered: list[str] = []
    for c in [cols[0], *part_cols, *cols[1:]]:
        if c not in ordered:
            ordered.append(c)
    return ordered


def _order_row_pairs(attrs: dict[str, Any], ordered_cols: list[str]) -> list[tuple[str, Any]]:
    if not attrs:
        return []
    seen: set[str] = set()
    pairs: list[tuple[str, Any]] = []
    for col in ordered_cols:
        if col in attrs:
            pairs.append((col, attrs[col]))
            seen.add(col)
    for k, v in attrs.items():
        if k not in seen:
            pairs.append((k, v))
    return pairs


def _inspect_item(r: LeantRecord, raw_lines: list[str], max_lines: int | None) -> dict[str, Any]:
    raw_line = raw_lines[r.line - 1] if 0 < r.line <= len(raw_lines) else ""
    if r.kind == "call":
        fn_name = r.resolved_loc[5:] if r.resolved_loc.startswith("tool.") else r.resolved_loc
        call_id = (r.meta or {}).get("call_id", "")
        args = [(k, v) for k, v in (r.meta or {}).items() if k != "call_id"]
        return {"item_type": "call", "fn_name": fn_name, "call_id": call_id, "args": args, "note": r.note or ""}

    req_m = re.match(r"^ok\s+\S+\s*:\s*([A-Za-z0-9_|]+)\s+(required|optional)\b", raw_line)
    if req_m:
        ty, req_tag = req_m.groups()
        return {"item_type": "param", "loc": r.resolved_loc, "param_type": ty, "required": req_tag == "required", "note": r.note or ""}

    quals: list[str] = []
    display_loc = r.resolved_loc
    range_m = re.match(r"^ok\s+\S+:(\d+)-(\d+)\b", raw_line)
    if range_m:
        rng = f"{range_m.group(1)}-{range_m.group(2)}"
        if display_loc.endswith(f":{rng}"):
            display_loc = display_loc[: -(len(rng) + 1)]
        quals.append(f"lines {range_m.group(1)} to {range_m.group(2)}")
    elif r.lines:
        quals.append(f"line {r.lines[0]}" if len(r.lines) == 1 else "lines " + ", ".join(str(n) for n in r.lines))
    elif r.line_spec:
        quals.append(f"section {r.line_spec}")
    if r.kind:
        quals.append(_KIND_LABELS.get(r.kind, r.kind))
    if r.score is not None:
        quals.append(f"score {r.score:g}")
    if "weak" in (r.flags or []):
        quals.append("low relevance match")
    for fl in r.flags or []:
        if fl != "weak":
            quals.append(fl)

    all_lines: list[tuple[str | None, str]] = []
    for ln in r.passage or []:
        lm = re.match(r"^(\d+)\t(.*)$", ln)
        all_lines.append((lm.group(1), lm.group(2)) if lm else (None, ln))
    limit = max_lines if (max_lines and max_lines > 0) else len(all_lines)
    return {
        "item_type": "record",
        "display_loc": display_loc,
        "quals": quals,
        "attrs": list((r.meta or {}).items()),
        "note": r.note or "",
        "lines": all_lines[:limit],
        "truncated_count": max(0, len(all_lines) - limit),
    }


def _parse_wire_view(wire: str, max_lines_per_record: int | None) -> tuple[Any, list[str], list[LeantRecord], list[dict[str, Any]]] | None:
    src = "" if wire is None else str(wire)
    if not src.strip():
        return None
    doc = decode(src)
    raw_lines = src.replace("\r\n", "\n").split("\n")
    ordered_cols = _collect_ordered_cols(raw_lines)
    row_recs = [r for r in doc.records if r.kind == "row"]
    item_recs = [_inspect_item(r, raw_lines, max_lines_per_record) for r in doc.records if r.kind != "row"]
    return doc, ordered_cols, row_recs, item_recs


def to_text(wire: str, *, max_lines_per_record: int | None = None) -> str:
    """Deterministically format any LeanT wire payload into plain human-readable English text."""
    view = _parse_wire_view(wire, max_lines_per_record)
    if view is None:
        return ""
    doc, ordered_cols, row_recs, item_recs = view
    sections: list[str] = []

    if doc.modes:
        sections.append("Mode: " + ", ".join(_humanize_mode(m) for m in doc.modes))
    if doc.ctx:
        sections.append("Context:\n" + "\n".join(f"  {i}. {c['prefix']}: {c['note']}" for i, c in enumerate(doc.ctx, 1)))
    if doc.summaries:
        if len(doc.summaries) == 1:
            sections.append(f"Summary: {_humanize_summary(doc.summaries[0])}")
        else:
            sections.append("Summaries:\n" + "\n".join(f"  {i}. {_humanize_summary(s)}" for i, s in enumerate(doc.summaries, 1)))

    if row_recs:
        row_lines: list[str] = []
        for idx, r in enumerate(row_recs, 1):
            pairs = _order_row_pairs(r.meta or {}, ordered_cols)
            if not pairs:
                row_lines.append(f"  {idx}. {r.resolved_loc}")
            else:
                primary_key, primary_val = next(((k, v) for k, v in pairs if str(v) == r.resolved_loc), pairs[0])
                rest = ", ".join(f"{k}: {v}" for k, v in pairs if k != primary_key)
                row_lines.append(f"  {idx}. {primary_val}" + (f" ({rest})" if rest else ""))
        sections.append(f"Rows ({len(row_recs)}):\n" + "\n".join(row_lines))

    if item_recs:
        item_lines: list[str] = []
        for idx, it in enumerate(item_recs, 1):
            if it["item_type"] == "call":
                arg_txt = ", ".join(f"{k}: {v}" for k, v in it["args"]) if it["args"] else (it["note"] or "no arguments")
                id_txt = f" (call id: {it['call_id']})" if it["call_id"] else ""
                item_lines.append(f'  {idx}. Call tool "{it["fn_name"]}"{id_txt} with {arg_txt}')
                continue
            if it["item_type"] == "param":
                req_str = "required" if it["required"] else "optional"
                note_sfx = f": {it['note']}" if it["note"] else ""
                item_lines.append(f'  {idx}. Parameter "{it["loc"]}" ({it["param_type"]}, {req_str}){note_sfx}')
                continue
            qual_txt = f" ({', '.join(it['quals'])})" if it["quals"] else ""
            attr_sfx = f" [{', '.join(f'{k}: {v}' for k, v in it['attrs'])}]" if it["attrs"] else ""
            note_txt = f": {it['note']}" if it["note"] else ""
            entry = f"  {idx}. {it['display_loc']}{qual_txt}{attr_sfx}{note_txt}"
            if it["lines"]:
                body_lines = [f"     line {ln}: {code}" if ln else f"     {code}" for ln, code in it["lines"]]
                if it["truncated_count"] > 0:
                    body_lines.append(f"     ... (+{it['truncated_count']} more lines)")
                entry += "\n" + "\n".join(body_lines)
            item_lines.append(entry)
        sections.append(f"Items ({len(item_recs)}):\n" + "\n".join(item_lines))

    if doc.abstentions:
        sections.append(
            "Missing results:\n"
            + "\n".join(f'  {i}. No results for "{a["query"]}" (reason: {a["reason"]})' for i, a in enumerate(doc.abstentions, 1))
        )
    if doc.warnings:
        warn_lines = []
        for i, w in enumerate(doc.warnings, 1):
            prefix = f"Warning on {w['path']}: " if w.get("path") else ""
            fix_txt = f" (recommended fix: {w['fix']})" if w.get("fix") else ""
            warn_lines.append(f"  {i}. {prefix}{w['reason']}{fix_txt}")
        sections.append("Warnings & Constraints:\n" + "\n".join(warn_lines))
    if doc.audits:
        label_map = {"req": "Requirement", "inv": "Invariant", "flow": "Flow"}
        verified = sum(1 for a in doc.audits if not a.sorry)
        unproved = len(doc.audits) - verified
        audit_lines = []
        for i, a in enumerate(doc.audits, 1):
            kind_lbl = label_map.get(a.kind, a.kind)
            pred = _clean_audit_predicate(a)
            pred_txt = f": {pred}" if pred else ""
            audit_lines.append(f'  {i}. {kind_lbl} "{a.name}"{pred_txt} ({_explain_witness_label(a.witness)})')
        sections.append(f"Verification checks ({verified} verified, {unproved} unproved):\n" + "\n".join(audit_lines))
    if doc.errors:
        sections.append("Parse errors:\n" + "\n".join(f"  {i}. {e}" for i, e in enumerate(doc.errors, 1)))
    return "\n\n".join(sections)


def _md_cell(val: Any) -> str:
    return str("" if val is None else val).replace("|", "\\|").replace("\n", " ")


def to_markdown(wire: str, *, max_lines_per_record: int | None = None) -> str:
    """Deterministically format any LeanT wire payload into structured GitHub-Flavored Markdown."""
    view = _parse_wire_view(wire, max_lines_per_record)
    if view is None:
        return ""
    doc, ordered_cols, row_recs, item_recs = view
    sections: list[str] = []

    if doc.modes:
        sections.append("### Mode: " + ", ".join(_humanize_mode(m) for m in doc.modes))
    if doc.ctx:
        sections.append("### Context\n" + "\n".join(f"- `{c['prefix']}`: {c['note']}" for c in doc.ctx))
    if doc.summaries:
        if len(doc.summaries) == 1:
            sections.append(f"> **Summary:** {_humanize_summary(doc.summaries[0])}")
        else:
            sections.append("### Summaries\n" + "\n".join(f"- {_humanize_summary(s)}" for s in doc.summaries))

    if row_recs:
        col_set = list(ordered_cols)
        for r in row_recs:
            for k in (r.meta or {}):
                if k not in col_set:
                    col_set.append(k)
        if col_set:
            hdr = "| " + " | ".join(_md_cell(c) for c in col_set) + " |"
            sep = "| " + " | ".join("---" for _ in col_set) + " |"
            rows_md = ["| " + " | ".join(_md_cell((r.meta or {}).get(c, "")) for c in col_set) + " |" for r in row_recs]
            sections.append(f"### Rows ({len(row_recs)})\n\n{hdr}\n{sep}\n" + "\n".join(rows_md))
        else:
            sections.append(f"### Rows ({len(row_recs)})\n" + "\n".join(f"{i}. `{r.resolved_loc}`" for i, r in enumerate(row_recs, 1)))

    if item_recs:
        if all(it["item_type"] == "param" for it in item_recs):
            hdr = "| Parameter | Type | Required | Description |"
            sep = "| --- | --- | --- | --- |"
            rows_md = [
                f"| `{_md_cell(it['loc'])}` | `{_md_cell(it['param_type'])}` | {'yes' if it['required'] else 'no'} | {_md_cell(it['note'])} |"
                for it in item_recs
            ]
            sections.append(f"### Tool Schema Parameters ({len(item_recs)})\n\n{hdr}\n{sep}\n" + "\n".join(rows_md))
        else:
            blocks: list[str] = []
            for idx, it in enumerate(item_recs, 1):
                if it["item_type"] == "call":
                    arg_txt = ", ".join(f"`{k}={v}`" for k, v in it["args"]) if it["args"] else (it["note"] or "*no arguments*")
                    id_txt = f" (`{it['call_id']}`)" if it["call_id"] else ""
                    blocks.append(f"- **Tool Call** `{it['fn_name']}`{id_txt}: {arg_txt}")
                elif it["item_type"] == "param":
                    req_str = "required" if it["required"] else "optional"
                    note_sfx = f": {it['note']}" if it["note"] else ""
                    blocks.append(f"- **Parameter** `{it['loc']}` (`{it['param_type']}`, {req_str}){note_sfx}")
                else:
                    qual_txt = f" ({', '.join(it['quals'])})" if it["quals"] else ""
                    lines_out = [f"#### {idx}. `{it['display_loc']}`{qual_txt}"]
                    if it["note"]:
                        lines_out.append(it["note"])
                    if it["attrs"]:
                        lines_out.append("\n".join(f"- **{k}**: `{v}`" for k, v in it["attrs"]))
                    if it["lines"]:
                        lang = _detect_code_lang(it["display_loc"])
                        code_body = "\n".join(code for _, code in it["lines"])
                        if it["truncated_count"] > 0:
                            code_body += f"\n// ... (+{it['truncated_count']} more lines)"
                        lines_out.append(f"```{lang}\n{code_body}\n```")
                    blocks.append("\n\n".join(lines_out))
            sections.append(f"### Items ({len(item_recs)})\n\n" + "\n\n".join(blocks))

    if doc.abstentions:
        sections.append("### Missing Results\n" + "\n".join(f'- No results for `"{a["query"]}"` (reason: `{a["reason"]}`)' for a in doc.abstentions))
    if doc.warnings:
        warn_md: list[str] = []
        for w in doc.warnings:
            prefix = f"`{w['path']}`: " if w.get("path") else ""
            fix = f" **Fix:** `{w['fix']}`" if w.get("fix") else ""
            warn_md.append(f"> **Warning:** {prefix}{w['reason']}{fix}")
        sections.append("### Warnings & Constraints\n" + "\n\n".join(warn_md))
    if doc.audits:
        label_map = {"req": "Requirement", "inv": "Invariant", "flow": "Flow"}
        verified = sum(1 for a in doc.audits if not a.sorry)
        unproved = len(doc.audits) - verified
        audit_lines = []
        for a in doc.audits:
            box = "[ ]" if a.sorry else "[x]"
            kind_lbl = label_map.get(a.kind, a.kind)
            pred = _clean_audit_predicate(a)
            pred_txt = f": {pred}" if pred else ""
            audit_lines.append(f"- {box} **{kind_lbl}** `{a.name}`{pred_txt} (*{_explain_witness_label(a.witness)}*)")
        sections.append(f"### Verification Checks ({verified} verified, {unproved} unproved)\n\n" + "\n".join(audit_lines))
    if doc.errors:
        sections.append("### Parse Errors\n" + "\n".join(f"- {e}" for e in doc.errors))
    return "\n\n".join(sections)


def from_jsonl(jsonl: str, **opts: Any) -> str:
    items = [json.loads(line) for line in jsonl.splitlines() if line.strip()]
    return from_json(items, **opts)


def from_csv(csv_text: str, *, id_col: str | None = None, **opts: Any) -> str:
    reader = csv.DictReader(io.StringIO(csv_text.strip()))
    objs: list[dict[str, Any]] = []
    for row in reader:
        if id_col and id_col in row:
            reordered = {id_col: row[id_col], **{k: v for k, v in row.items() if k != id_col}}
            objs.append(reordered)
        else:
            objs.append(dict(row))
    if not objs:
        return encode([], query=opts.get("query", "csv"), reason="scope-empty")
    return encode_table(objs, **opts)


def from_tsv(tsv_text: str, **opts: Any) -> str:
    lines = [ln for ln in tsv_text.replace("\r\n", "\n").split("\n") if ln.strip()]
    if len(lines) < 2:
        return encode([], query=opts.get("query", "tsv"), reason="scope-empty")
    headers = [h.strip() for h in lines[0].split("\t")]
    objs = []
    for ln in lines[1:]:
        cols = ln.split("\t")
        objs.append({h: cols[i] if i < len(cols) else "" for i, h in enumerate(headers)})
    return encode_table(objs, **opts)


def from_yaml_simple(yaml_text: str, **opts: Any) -> str:
    items: list[dict[str, str]] = []
    cur: dict[str, str] | None = None
    for raw in yaml_text.splitlines():
        line = re.sub(r"\s+#.*$", "", raw)
        if not line.strip():
            continue
        if re.match(r"^\s*-\s+", line):
            if cur is not None:
                items.append(cur)
            cur = {}
            rest = re.sub(r"^\s*-\s+", "", line)
            if ":" in rest:
                k, v = rest.split(":", 1)
                cur[k.strip()] = v.strip().strip("\"'")
        elif cur is not None and re.match(r"^\s+\S+:", line):
            k, v = line.split(":", 1)
            cur[k.strip()] = v.strip().strip("\"'")
    if cur is not None:
        items.append(cur)
    opts.setdefault("mode", f"yaml | {len(items)} items")
    return from_json(items, **opts)


def schema_to_prompt(schema: dict[str, Any], tool_name: str = "tool") -> str:
    props = schema.get("properties") or {}
    req = set(schema.get("required") or [])
    out = [f"mode schema | {tool_name}"]
    if schema.get("description"):
        out.append(f"ctx {tool_name}/ : {str(schema['description']).strip()[:200]}")
    for k, spec in props.items():
        ty = "|".join(spec["type"]) if isinstance(spec.get("type"), list) else str(spec.get("type") or "any")
        tag = "required" if k in req else "optional"
        extras: list[str] = []
        if spec.get("enum"):
            extras.append("enum=" + "|".join(str(v) for v in spec["enum"]))
        if "default" in spec:
            extras.append("default=" + json.dumps(spec["default"]))
        if spec.get("description"):
            extras.append(str(spec["description"]).strip())
        out.append(f"ok {tool_name}.{k} : {ty} {tag}" + (" | " + " ".join(extras) if extras else ""))
    return "\n".join(out)


def from_xml_simple(xml_text: str, **opts: Any) -> str:
    import html
    import xml.etree.ElementTree as ET

    src = str(xml_text or "").strip()
    if not src:
        return encode([], query=opts.get("query", "xml"), reason="scope-empty")
    root = ET.fromstring(src)
    targets = ("hit", "item", "row", "record", "file", "entry", "doc")
    nodes = [el for el in root.iter() if el.tag.lower() in targets]
    if not nodes:
        nodes = list(root)
    recs: list[LeantRecord] = []
    for el in nodes:
        obj: dict[str, Any] = dict(el.attrib)
        body = ""
        for ch in el:
            tag = ch.tag.lower()
            val = html.unescape((ch.text or "").strip())
            if tag in ("body", "snippet", "text", "content", "msg", "code"):
                body = html.unescape((ch.text or "").strip("\r\n"))
            elif val:
                obj[ch.tag] = val
        if body:
            obj["text"] = body
        elif not obj and (el.text or "").strip():
            obj["text"] = html.unescape((el.text or "").strip())
        if isinstance(obj.get("score"), str):
            try:
                obj["score"] = float(obj["score"])
            except ValueError:
                pass
        if isinstance(obj.get("lines"), str):
            obj["lines"] = [int(p) for p in obj["lines"].split(",") if p.strip().isdigit()]
        recs.append(_to_record(obj, len(recs)))
    mode = opts.pop("mode", f"xml | {len(recs)} items")
    return encode(recs, mode=mode, **opts)


def tool_call_to_leant(call_obj: dict[str, Any]) -> str:
    fn_obj = call_obj.get("function") if isinstance(call_obj.get("function"), dict) else call_obj
    name = str(fn_obj.get("name") or "tool").strip()
    raw_args = fn_obj.get("arguments") if "arguments" in fn_obj else fn_obj.get("input", {})
    if isinstance(raw_args, str):
        try:
            raw_args = json.loads(raw_args)
        except Exception:
            raw_args = {"raw": raw_args}
    meta: dict[str, Any] = {}
    if call_obj.get("id"):
        meta["call_id"] = str(call_obj["id"]).strip()
    if isinstance(raw_args, dict):
        for k, v in raw_args.items():
            meta[k] = json.dumps(v) if isinstance(v, (dict, list)) else v
    return encode([LeantRecord(loc=f"tool.{name}", kind="call", meta=meta)], mode=f"tool_call | {name}")


def format_prompt_contract(
    task: str,
    *,
    mode: str = "batch",
    role: str = "",
    ctx: list[str] | None = None,
    pitfalls: list[str] | None = None,
    witness: str = "by manual",
    files: list[dict[str, Any]] | None = None,
) -> str:
    out = [f"mode {mode}" + (f" | {role}" if role else "")]
    for c in ctx or []:
        out.append(f"ctx scope/ : {c.strip()[:200]}")
    for f in files or []:
        raw_lines = str(f.get("text") or "").replace("\r\n", "\n").split("\n")
        start = int(f.get("start_line") or 1)
        out.append(f"ok {f['path']}:{start}-{start + len(raw_lines) - 1}")
        out.extend(f" {start + i}\t{ln}" for i, ln in enumerate(raw_lines))
    for p in pitfalls or []:
        out.append(f"pitfall {p.strip()}")
    out.append(f"req task : {task.strip()} | {witness.strip()}")
    return "\n".join(out)


def estimate_tokens(text: str, mode: str = "leant") -> int:
    if not text.strip():
        return 0
    parts = re.findall(r'[A-Za-z_][A-Za-z0-9_]*|\d+|\\n|\\"|[^\sA-Za-z0-9_]', text)
    return max(1, round(len(parts) * (0.92 if mode == "json" else 0.78)))


def slice_truncation_benchmark(payload: str, wire_format: str) -> list[dict[str, Any]]:
    results = []
    for pct in (25, 50, 75, 100):
        n = max(1, len(payload) * pct // 100)
        sl = payload[:n]
        if wire_format == "json":
            try:
                parsed = json.loads(sl)
                arr = parsed if isinstance(parsed, list) else (parsed.get("hits") or parsed.get("records") or [parsed])
                results.append({"pct": pct, "bytes": n, "valid": True, "recovered_records": len(arr)})
            except Exception:
                results.append({"pct": pct, "bytes": n, "valid": False, "recovered_records": 0})
        else:
            complete = sl if pct == 100 else (sl[: sl.rfind("\n")] if "\n" in sl else "")
            doc = decode(complete)
            results.append({"pct": pct, "bytes": n, "valid": len(doc.errors) == 0, "recovered_records": len(doc.records)})
    return results
