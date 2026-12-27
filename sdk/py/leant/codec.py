"""Core LeanT v1.0 wire encoder and streaming line parser."""
from __future__ import annotations

from dataclasses import dataclass, field
import math
import re
from typing import Any, Iterable, Iterator

_AUDIT_WITNESS_RE = re.compile(r"\b(by\s+(?:ast|schema|manual|test:\S+|proof:\S+|sorry)|sorry)\s*$")
_LINE_SPEC_RE = re.compile(r"^p?\d+(,\d+)*$")
_KNOWN_FLAGS = frozenset({"weak", "archived", "truncated", "cached"})


def _strip_ctrl(val: Any) -> str:
    return re.sub(r"[\x00-\x1f\x7f]+", " ", str("" if val is None else val)).strip()


def _split_dir(loc: str) -> str:
    idx = loc.rfind("/")
    return loc[: idx + 1] if idx > 0 else ""


@dataclass
class LeantRecord:
    loc: str
    lines: list[int] = field(default_factory=list)
    line_spec: str = ""
    resolved_loc: str = ""
    kind: str = ""
    score: float | None = None
    flags: list[str] = field(default_factory=list)
    weak: bool = False
    meta: dict[str, Any] = field(default_factory=dict)
    note: str = ""
    text: str = ""
    passage: list[str] = field(default_factory=list)
    line: int = 0


@dataclass
class LeantAudit:
    kind: str
    name: str
    body: str
    witness: str
    sorry: bool
    line: int


@dataclass
class LeantDocument:
    ctx: list[dict[str, Any]] = field(default_factory=list)
    summaries: list[str] = field(default_factory=list)
    records: list[LeantRecord] = field(default_factory=list)
    abstentions: list[dict[str, Any]] = field(default_factory=list)
    warnings: list[dict[str, Any]] = field(default_factory=list)
    modes: list[str] = field(default_factory=list)
    audits: list[LeantAudit] = field(default_factory=list)
    errors: list[str] = field(default_factory=list)


def no(query: str, reason: str = "zero-hits") -> str:
    q = _strip_ctrl(query).replace("\\", "\\\\").replace('"', '\\"')
    return f'no "{q}" : {_strip_ctrl(reason) or "zero-hits"}'


def weak(reason: str, path: str = "", fix: str = "") -> str:
    head = f"weak {_strip_ctrl(path)} : {_strip_ctrl(reason)}" if path else f"weak {_strip_ctrl(reason)}"
    return f"{head} | fix: {_strip_ctrl(fix)}" if fix else head


def encode(
    records: Iterable[LeantRecord | dict[str, Any]],
    *,
    query: str = "query",
    reason: str = "zero-hits",
    mode: str = "",
    ctx: dict[str, str] | None = None,
    weak_note: str = "",
    fix_cmd: str = "",
    factor_dirs: bool = True,
) -> str:
    items = list(records)
    if not items:
        lines = [no(query, reason)]
        if weak_note:
            lines.append(weak(weak_note, fix=fix_cmd))
        if mode:
            lines.append(f"mode {_strip_ctrl(mode)}")
        return "\n".join(lines)

    recs = [
        r if isinstance(r, LeantRecord) else LeantRecord(
            loc=str(r.get("loc") or r.get("path") or r.get("id") or f"item_{i + 1}"),
            lines=[int(x) for x in (r.get("lines") or [])],
            kind=str(r.get("kind") or ""),
            score=float(r["score"]) if isinstance(r.get("score"), (int, float)) else None,
            flags=[str(f) for f in (r.get("flags") or [])],
            weak=bool(r.get("weak")),
            meta=dict(r.get("meta") or {}),
            note=str(r.get("note") or ""),
            text=str(r.get("text") or ""),
        )
        for i, r in enumerate(items)
    ]

    out: list[str] = []
    if ctx:
        seen: set[str] = set()
        for k, v in ctx.items():
            d = k if k.endswith("/") else f"{k}/"
            if d not in seen:
                seen.add(d)
                out.append(f"ctx {_strip_ctrl(d)} : {_strip_ctrl(v)[:200]}")

    scores = [r.score for r in recs if r.score is not None]
    top = max(scores) if scores else 1.0
    dirs = [_split_dir(r.loc) for r in recs]
    active_dir = ""

    for i, r in enumerate(recs):
        d = dirs[i] if factor_dirs else ""
        next_same = i + 1 < len(dirs) and dirs[i + 1] == d
        prev_same = i > 0 and dirs[i - 1] == d
        if d and len(d) >= 3 and d != active_dir and (next_same or prev_same):
            out.append(f"in {d}")
            active_dir = d
        elif not d and active_dir:
            out.append("in .")
            active_dir = ""

        loc = r.loc[len(active_dir) :] if active_dir and r.loc.startswith(active_dir) else r.loc
        if r.lines:
            loc += ":" + ",".join(str(n) for n in r.lines)

        is_weak = bool(r.weak or (r.score is not None and top > 0 and r.score < 0.5 * top))
        flags = list(dict.fromkeys([*r.flags, *(["weak"] if is_weak else [])]))
        hdr = f"ok {loc}"
        if r.kind:
            hdr += f" : {_strip_ctrl(r.kind)}"
        if r.score is not None:
            hdr += f" #{r.score:.4g}" if abs(r.score) >= 1 else f" #{r.score:.2f}"
        for fl in flags:
            hdr += f" {_strip_ctrl(fl)}"

        notes = [f"{_strip_ctrl(mk)}={_strip_ctrl(mv)}" for mk, mv in r.meta.items() if mv not in (None, "")]
        if r.note:
            notes.append(_strip_ctrl(r.note))
        if notes:
            hdr += " | " + " ".join(notes)
        out.append(hdr)

        if r.text:
            raw_lines = r.text.replace("\r\n", "\n").split("\n")
            cap = max(1, math.ceil(len(raw_lines) / 4)) if is_weak else len(raw_lines)
            out.extend(" " + ln for ln in raw_lines[:cap])

    if weak_note:
        out.append(weak(weak_note, fix=fix_cmd))
    if mode:
        out.append(f"mode {_strip_ctrl(mode)}")
    return "\n".join(out)


def encode_table(
    rows: Iterable[dict[str, Any]],
    *,
    summary: str | bool = True,
    mode: str = "",
    no_partition: bool = False,
    omit_mode: bool = True,
    query: str = "table",
    reason: str = "scope-empty",
) -> str:
    items = [dict(r) for r in rows if isinstance(r, dict)]
    if not items:
        return encode([], query=query, reason=reason, mode=mode)

    cols: list[str] = []
    seen: set[str] = set()
    for r in items:
        for k in r.keys():
            ks = str(k)
            if ks not in seen:
                seen.add(ks)
                cols.append(ks)

    def col_vals(k: str) -> list[str]:
        return ["" if r.get(k) is None else _strip_ctrl(r.get(k)) for r in items]

    part_col: str | None = None
    if len(items) >= 3 and not no_partition:
        best_gain = 0
        for k in cols[1:]:
            vs = col_vals(k)
            if any(v == "" or "/" in v for v in vs):
                continue
            runs = 1 + sum(1 for i in range(1, len(vs)) if vs[i] != vs[i - 1])
            if runs >= len(items) / 2:
                continue
            header_bytes, prev = 0, None
            for v in vs:
                if v != prev:
                    header_bytes += 4 + len(k) + len(v) + 1
                    prev = v
            cell_bytes = sum(len(v) + 1 for v in vs) + len(k) + 1
            gain = cell_bytes - header_bytes
            if gain > best_gain and gain > 4:
                best_gain = gain
                part_col = k

    active_cols = [c for c in cols if c != part_col]
    col_defaults: dict[str, str] = {}
    sum_bits: list[str] = []
    num_re = re.compile(r"^-?\d+(?:\.\d+)?$")

    for ci, k in enumerate(cols):
        vs = col_vals(k)
        non_empty = [v for v in vs if v != ""]
        counts: dict[str, int] = {}
        all_num = len(non_empty) == len(items) and len(items) > 0
        min_n, max_n = float("inf"), float("-inf")
        for v in non_empty:
            counts[v] = counts.get(v, 0) + 1
            if all_num and num_re.match(v):
                fn = float(v)
                min_n = min(min_n, fn)
                max_n = max(max_n, fn)
            else:
                all_num = False

        if ci > 0 and not all_num and 0 < len(counts) <= 3 and k != part_col:
            sum_bits.append(f"{k}=" + ",".join(f"{v}:{c}" for v, c in counts.items()))
        elif ci > 0 and all_num and min_n != max_n:
            lo = str(int(min_n)) if min_n.is_integer() else str(min_n)
            hi = str(int(max_n)) if max_n.is_integer() else str(max_n)
            sum_bits.append(f"{k}={lo}..{hi}")

        if ci > 0 and k != part_col and "=" not in k and len(non_empty) == len(items) and counts:
            best_v, best_c = max(counts.items(), key=lambda kv: kv[1])
            if best_c * 10 >= len(items) * 6 and len(best_v) >= 2 and best_c >= 2:
                col_defaults[k] = best_v

    out: list[str] = []
    if summary and len(items) >= 2:
        if isinstance(summary, str):
            out.append(f"sum {_strip_ctrl(summary)}")
        else:
            auto_sum = f"{len(items)} rows" + (" | " + " | ".join(sum_bits) if sum_bits else "")
            out.append(f"sum {auto_sum}")

    out.append("cols " + "\t".join(f"{k}={col_defaults[k]}" if k in col_defaults else k for k in active_cols))

    cur_part: str | None = None
    for r in items:
        if part_col is not None:
            pv = _strip_ctrl(r.get(part_col))
            if pv != cur_part:
                out.append(f"in {part_col}={pv}")
                cur_part = pv
        row_cells = []
        for k in active_cols:
            v = "" if r.get(k) is None else _strip_ctrl(r.get(k))
            row_cells.append("" if col_defaults.get(k) == v else v)
        out.append(" " + "\t".join(row_cells))

    if mode and not omit_mode:
        out.append(f"mode {_strip_ctrl(mode)}")
    return "\n".join(out)


def decode(wire: str) -> LeantDocument:
    doc = LeantDocument()
    active_dir = ""
    active_cols: list[tuple[str, str | None]] | None = None
    active_part: tuple[str, str] | None = None
    current: LeantRecord | None = None

    for idx, raw in enumerate(wire.replace("\r\n", "\n").split("\n"), 1):
        if not raw or raw.startswith("#"):
            continue
        if raw.startswith(" "):
            if current is not None:
                current.passage.append(raw[1:])
                continue
            if active_cols is not None:
                parts = raw[1:].split("\t")
                attrs: dict[str, Any] = {}
                if active_part is not None:
                    attrs[active_part[0]] = active_part[1]
                for ci, (cname, cdef) in enumerate(active_cols):
                    val = parts[ci] if ci < len(parts) and parts[ci] != "" else (cdef if cdef is not None else "")
                    if val != "":
                        attrs[cname] = val
                loc = str(attrs.get(active_cols[0][0]) or f"row_{len(doc.records) + 1}")
                doc.records.append(LeantRecord(loc=loc, resolved_loc=loc, kind="row", meta=attrs, line=idx))
                continue
            doc.errors.append(f"L{idx}: orphan verbatim line without preceding 'ok' or 'cols'")
            continue

        current = None
        if raw.startswith("ctx "):
            active_cols = None
            active_part = None
            sep = raw.find(" : ", 4)
            if sep < 0:
                doc.errors.append(f"L{idx}: malformed ctx line")
            else:
                doc.ctx.append({"prefix": raw[4:sep], "note": raw[sep + 3 :], "line": idx})
        elif raw.startswith("sum "):
            doc.summaries.append(raw[4:].strip())
        elif raw.startswith("cols "):
            active_part = None
            raw_cols = [c.strip() for c in raw[5:].split("\t") if c.strip()]
            active_cols = []
            for c in raw_cols:
                if "=" in c:
                    cn, cd = c.split("=", 1)
                    active_cols.append((cn, cd))
                else:
                    active_cols.append((c, None))
        elif raw.startswith("in "):
            arg = raw[3:].strip()
            if active_cols is not None and "=" in arg and not arg.endswith("/"):
                pk, pv = arg.split("=", 1)
                active_part = (pk, pv)
            else:
                active_cols = None
                active_part = None
                active_dir = "" if arg == "." else (arg if arg.endswith("/") else f"{arg}/")
        elif raw.startswith("ok "):
            active_cols = None
            active_part = None
            body = raw[3:]
            note = ""
            if " | " in body:
                body, note = body.split(" | ", 1)
                note = note.strip()
            parts = body.strip().split()
            loc_tok = parts.pop(0) if parts else ""
            loc_only, line_spec, nums = loc_tok, "", []
            if ":" in loc_tok:
                head, tail = loc_tok.rsplit(":", 1)
                if _LINE_SPEC_RE.match(tail):
                    loc_only, line_spec = head, tail
                    nums = [int(p[1:] if p.startswith(("p", "P")) else p) for p in tail.split(",")]
            resolved = loc_only if ("/" in loc_only or not active_dir) else active_dir + loc_only

            kind, score, flags = "", None, []
            it = iter(parts)
            for tok in it:
                if tok == ":":
                    kind = next(it, "")
                elif tok.startswith("#"):
                    try:
                        score = float(tok[1:])
                    except ValueError:
                        pass
                elif tok in _KNOWN_FLAGS:
                    flags.append(tok)

            attrs = {}
            if note:
                for p in note.split():
                    if "=" in p:
                        ak, av = p.split("=", 1)
                        attrs[ak] = av

            current = LeantRecord(
                loc=loc_only,
                lines=nums,
                line_spec=line_spec,
                resolved_loc=resolved,
                kind=kind,
                score=score,
                flags=flags,
                weak="weak" in flags,
                meta=attrs,
                note=note,
                line=idx,
            )
            doc.records.append(current)
        elif raw.startswith("no "):
            m = re.match(r'^no "((?:[^"\\]|\\.)*)"\s*:\s*(.+)$', raw)
            if not m:
                doc.errors.append(f"L{idx}: malformed abstention")
            else:
                q = m.group(1).replace('\\"', '"').replace("\\\\", "\\")
                doc.abstentions.append({"query": q, "reason": m.group(2).strip(), "line": idx})
        elif raw.startswith("weak "):
            rest = raw[5:].strip()
            fix = ""
            if " | fix: " in rest:
                rest, fix = rest.split(" | fix: ", 1)
            if " : " in rest:
                p, rsn = rest.split(" : ", 1)
                doc.warnings.append({"path": p.strip(), "reason": rsn.strip(), "fix": fix.strip(), "line": idx})
            else:
                doc.warnings.append({"reason": rest.strip(), "fix": fix.strip(), "line": idx})
        elif raw.startswith("mode "):
            doc.modes.append(raw[5:].strip())
        elif raw.startswith(("req ", "inv ", "flow ")):
            kind_tok, rest = raw.split(None, 1)
            m = _AUDIT_WITNESS_RE.search(rest)
            if not m:
                doc.errors.append(f"L{idx}: audit line missing valid witness")
            witness = m.group(1) if m else "MISSING"
            name = rest.split(" : ", 1)[0].strip() if " : " in rest else rest
            doc.audits.append(LeantAudit(kind=kind_tok, name=name, body=rest, witness=witness, sorry=witness.endswith("sorry"), line=idx))
        elif raw.startswith("pitfall "):
            doc.warnings.append({"reason": raw[8:].strip(), "line": idx})
        else:
            doc.errors.append(f"L{idx}: unknown frame {raw[:20]!r}")

    for rec in doc.records:
        if rec.passage:
            rec.text = "\n".join(rec.passage)
    return doc


def iter_parse(chunks: Iterable[str]) -> Iterator[dict[str, str]]:
    """Streaming chunk-safe line parser for LLM tool streams and HTTP responses."""
    buf = ""
    active_dir = ""
    active_cols: list[str] | None = None
    last_loc = ""
    for chunk in chunks:
        buf += chunk
        while "\n" in buf:
            line, buf = buf.split("\n", 1)
            line = line.rstrip("\r")
            if not line or line.startswith("#"):
                continue
            if line.startswith("cols "):
                last_loc = ""
                active_cols = [c.strip() for c in line[5:].split("\t") if c.strip()]
                yield {"kind": "cols", "raw": line}
            elif line.startswith("in "):
                d = line[3:].strip()
                if active_cols is not None and "=" in d and not d.endswith("/"):
                    yield {"kind": "in", "raw": line}
                else:
                    active_cols = None
                    active_dir = "" if d == "." else (d if d.endswith("/") else f"{d}/")
                    yield {"kind": "in", "raw": line}
            elif line.startswith("ok "):
                active_cols = None
                loc = line[3:].strip().split(None, 1)[0].split(":", 1)[0]
                last_loc = loc if ("/" in loc or not active_dir) else active_dir + loc
                yield {"kind": "ok", "raw": line, "resolved_loc": last_loc}
            elif line.startswith(" "):
                if last_loc:
                    yield {"kind": "passage", "raw": line[1:], "resolved_loc": last_loc}
                elif active_cols is not None:
                    row_loc = line[1:].split("\t", 1)[0]
                    yield {"kind": "row", "raw": line[1:], "resolved_loc": row_loc}
                else:
                    yield {"kind": "passage", "raw": line[1:], "resolved_loc": ""}
            else:
                last_loc = ""
                yield {"kind": line.split(None, 1)[0], "raw": line}
    if buf.strip() and not buf.startswith("#"):
        tail = buf.rstrip("\r")
        kind = ("passage" if last_loc else ("row" if active_cols is not None else "passage")) if tail.startswith(" ") else tail.split(None, 1)[0]
        yield {"kind": kind, "raw": tail[1:] if tail.startswith(" ") else tail, "resolved_loc": last_loc}
