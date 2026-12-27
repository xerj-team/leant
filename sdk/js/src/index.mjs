/**
 * leant v1.0.0: Zero-dependency LeanT (Extended Lean) encoder, streaming parser, deterministic toText & toMarkdown converters,
 * HTTP/MCP adapters, and multi-format translators (JSON, JSONL, CSV, YAML, XML, OpenAPI Schema -> Prompt).
 * License: Apache-2.0
 */

const RESERVED_KEYS = new Set([
  "path", "file", "doc", "table", "id", "name",
  "line", "lines", "page", "kind", "type", "level",
  "score", "weak", "archived", "truncated", "cached",
  "flags", "content", "snippet", "text", "output", "msg", "body", "note",
]);

function stripCtrl(s) {
  return String(s ?? "").replace(/[\x00-\x1f\x7f]+/g, " ").trim();
}

function splitDir(loc) {
  const s = String(loc || "");
  const idx = s.lastIndexOf("/");
  return idx > 0 ? s.slice(0, idx + 1) : "";
}

function parseLinesSpec(spec) {
  if (!spec) return [];
  const nums = [];
  for (const part of String(spec).split(",")) {
    const clean = part.trim().replace(/^p/i, "");
    const n = Number(clean);
    if (Number.isInteger(n) && n >= 0) nums.push(n);
  }
  return nums;
}

export function encode(records, opts = {}) {
  const items = Array.isArray(records) ? records : [];
  if (!items.length) {
    const q = stripCtrl(opts.query ?? "query").replace(/\\/g, "\\\\").replace(/"/g, '\\"');
    const reason = stripCtrl(opts.reason ?? "zero-hits") || "zero-hits";
    const lines = [`no "${q}" : ${reason}`];
    if (opts.weakNote) {
      lines.push(`weak ${stripCtrl(opts.weakNote)}${opts.fixCmd ? " | fix: " + stripCtrl(opts.fixCmd) : ""}`);
    }
    if (opts.mode) lines.push(`mode ${stripCtrl(opts.mode)}`);
    return lines.join("\n");
  }

  const out = [];
  if (opts.ctx && typeof opts.ctx === "object") {
    const seen = new Set();
    for (const [k, v] of Object.entries(opts.ctx)) {
      const dir = k.endsWith("/") ? k : `${k}/`;
      if (seen.has(dir)) continue;
      seen.add(dir);
      out.push(`ctx ${stripCtrl(dir)} : ${stripCtrl(v).slice(0, 200)}`);
    }
  }

  const scored = items.map(r => (typeof r.score === "number" ? r.score : null)).filter(v => v !== null);
  const topScore = scored.length ? Math.max(...scored) : 1;
  const dirs = items.map(r => splitDir(r.loc));
  let activeDir = "";

  for (let i = 0; i < items.length; i++) {
    const r = items[i];
    const d = opts.noNamespaceFactoring ? "" : dirs[i];
    const nextSame = i + 1 < dirs.length && dirs[i + 1] === d;
    const prevSame = i > 0 && dirs[i - 1] === d;
    if (d && d.length >= 3 && d !== activeDir && (nextSame || prevSame)) {
      out.push(`in ${d}`);
      activeDir = d;
    } else if (!d && activeDir) {
      out.push("in .");
      activeDir = "";
    }

    let loc = String(r.loc || `item_${i + 1}`);
    if (activeDir && loc.startsWith(activeDir)) loc = loc.slice(activeDir.length);
    if (r.lines?.length) loc += `:${r.lines.join(",")}`;

    const isWeak = Boolean(r.weak || (typeof r.score === "number" && topScore > 0 && r.score < 0.5 * topScore));
    const flagSet = new Set(Array.isArray(r.flags) ? r.flags : []);
    if (isWeak) flagSet.add("weak");

    let hdr = `ok ${loc}`;
    if (r.kind) hdr += ` : ${stripCtrl(r.kind)}`;
    if (typeof r.score === "number") hdr += ` #${Number(r.score.toFixed(4))}`;
    for (const f of flagSet) hdr += ` ${stripCtrl(f)}`;

    const noteBits = [];
    if (r.meta && typeof r.meta === "object") {
      for (const [mk, mv] of Object.entries(r.meta)) {
        if (mv !== undefined && mv !== null && mv !== "") {
          noteBits.push(`${stripCtrl(mk)}=${stripCtrl(mv)}`);
        }
      }
    }
    if (r.note) noteBits.push(stripCtrl(r.note));
    if (noteBits.length) hdr += ` | ${noteBits.join(" ")}`;
    out.push(hdr);

    const rawBody = typeof r.text === "string" ? r.text : (typeof r.body === "string" ? r.body : null);
    if (rawBody !== null && rawBody.length > 0) {
      const rawLines = rawBody.replace(/\r\n/g, "\n").split("\n");
      const cap = isWeak ? Math.max(1, Math.ceil(rawLines.length / 4)) : rawLines.length;
      for (let j = 0; j < cap; j++) out.push(" " + rawLines[j]);
    }
  }

  if (opts.weakNote) {
    out.push(`weak ${stripCtrl(opts.weakNote)}${opts.fixCmd ? " | fix: " + stripCtrl(opts.fixCmd) : ""}`);
  }
  if (opts.mode) out.push(`mode ${stripCtrl(opts.mode)}`);
  return out.join("\n");
}

export function encodeTable(rows, opts = {}) {
  const list = (Array.isArray(rows) ? rows : []).filter(r => r && typeof r === "object");
  if (!list.length) return encode([], { query: opts.query || "table", reason: "scope-empty", ...opts });

  const colSet = [];
  const seenCols = new Set();
  for (const r of list) {
    for (const k of Object.keys(r)) {
      if (!seenCols.has(k)) { seenCols.add(k); colSet.push(k); }
    }
  }
  const vals = k => list.map(r => (r[k] === undefined || r[k] === null ? "" : stripCtrl(r[k])));

  // Pick at most 1 non-primary partition column with adjacent runs where hoisting saves net bytes
  let partCol = null;
  let partRuns = 0;
  if (list.length >= 3 && opts.noPartitionFactoring !== true) {
    let bestGain = 0;
    for (let ci = 1; ci < colSet.length; ci++) {
      const k = colSet[ci];
      const vs = vals(k);
      if (vs.some(v => v === "" || v.includes("/"))) continue;
      let runs = 1;
      for (let i = 1; i < vs.length; i++) if (vs[i] !== vs[i - 1]) runs++;
      if (runs >= list.length / 2) continue;
      const savedBytes = vs.reduce((a, v) => a + v.length + 1, 0) - (runs * (k.length + 5 + vs.reduce((m, v) => Math.max(m, v.length), 0) * 0.7)) - (k.length + 1);
      // Simple exact length delta estimate: sum of cell lengths - runs * ("in k=val\n".length)
      let headerBytes = 0;
      let prev = null;
      for (const v of vs) {
        if (v !== prev) { headerBytes += 4 + k.length + v.length + 1; prev = v; }
      }
      const cellBytes = vs.reduce((a, v) => a + v.length + 1, 0) + k.length + 1;
      const gain = cellBytes - headerBytes;
      if (gain > bestGain && gain > 4) { bestGain = gain; partCol = k; partRuns = runs; }
    }
  }

  const activeCols = colSet.filter(c => c !== partCol);
  const colDefaults = new Map();
  const sumBits = [];

  for (let ci = 0; ci < colSet.length; ci++) {
    const k = colSet[ci];
    const vs = vals(k);
    const nonEmpty = vs.filter(v => v !== "");
    const counts = new Map();
    let allNum = nonEmpty.length === list.length && list.length > 0;
    let minN = Infinity, maxN = -Infinity;
    for (const v of nonEmpty) {
      counts.set(v, (counts.get(v) || 0) + 1);
      const num = Number(v);
      if (allNum && !Number.isNaN(num) && /^-?\d+(?:\.\d+)?$/.test(v)) {
        if (num < minN) minN = num;
        if (num > maxN) maxN = num;
      } else {
        allNum = false;
      }
    }

    if (ci > 0 && !allNum && counts.size > 0 && counts.size <= 3 && k !== partCol) {
      sumBits.push(`${k}=${[...counts.entries()].map(([v, c]) => `${v}:${c}`).join(",")}`);
    } else if (ci > 0 && allNum && minN !== maxN) {
      sumBits.push(`${k}=${minN}..${maxN}`);
    }

    // Default hoisting in cols header (k=modeVal) strictly when 100% non-empty and >=60% share mode
    if (ci > 0 && k !== partCol && !k.includes("=") && nonEmpty.length === list.length) {
      let bestV = null, bestC = 0;
      for (const [v, c] of counts.entries()) if (c > bestC) { bestC = c; bestV = v; }
      if (bestV && bestC * 10 >= list.length * 6 && bestV.length >= 2 && bestC >= 2) {
        colDefaults.set(k, bestV);
      }
    }
  }

  const out = [];
  if (opts.summary !== false && list.length >= 2) {
    const customSum = typeof opts.summary === "string" ? stripCtrl(opts.summary) : "";
    const autoSum = `${list.length} rows${sumBits.length ? " | " + sumBits.join(" | ") : ""}`;
    out.push(`sum ${customSum || autoSum}`);
  }
  out.push("cols " + activeCols.map(k => (colDefaults.has(k) ? `${k}=${colDefaults.get(k)}` : k)).join("\t"));

  let curPartVal = null;
  for (const r of list) {
    if (partCol) {
      const pv = stripCtrl(r[partCol]);
      if (pv !== curPartVal) {
        out.push(`in ${partCol}=${pv}`);
        curPartVal = pv;
      }
    }
    const cells = activeCols.map(k => {
      const raw = r[k];
      if (raw === undefined || raw === null) return "";
      const v = typeof raw === "object" ? stripCtrl(JSON.stringify(raw)) : stripCtrl(raw);
      return colDefaults.get(k) === v ? "" : v;
    });
    out.push(" " + cells.join("\t"));
  }
  if (opts.mode && !opts.omitMode) out.push(`mode ${stripCtrl(opts.mode)}`);
  return out.join("\n");
}

export function decode(wire) {
  const doc = { ctx: [], summaries: [], records: [], abstentions: [], warnings: [], modes: [], audits: [], errors: [] };
  let activeDir = "";
  let activeCols = null;
  let activePart = null;
  let current = null;
  const rawLines = String(wire ?? "").replace(/\r\n/g, "\n").split("\n");

  for (let idx = 0; idx < rawLines.length; idx++) {
    const raw = rawLines[idx];
    const lineNo = idx + 1;
    if (raw === "" || raw.startsWith("#")) continue;

    if (raw[0] === " ") {
      if (current) {
        current.passage.push(raw.slice(1));
        continue;
      }
      if (activeCols) {
        const parts = raw.slice(1).split("\t");
        const attrs = {};
        if (activePart) attrs[activePart.col] = activePart.val;
        for (let ci = 0; ci < activeCols.length; ci++) {
          const col = activeCols[ci];
          const val = parts[ci] !== undefined && parts[ci] !== "" ? parts[ci] : (col.defaultVal ?? "");
          if (val !== "") attrs[col.name] = val;
        }
        const loc = attrs[activeCols[0].name] || `row_${doc.records.length + 1}`;
        doc.records.push({
          loc, resolvedLoc: loc, lineSpec: undefined, lines: [],
          kind: "row", score: undefined, flags: [], attrs, note: undefined, passage: [], line: lineNo,
        });
        continue;
      }
      doc.errors.push(`L${lineNo}: verbatim passage line without preceding 'ok' or 'cols' frame`);
      continue;
    }

    current = null;
    if (raw.startsWith("ctx ")) {
      activeCols = null; activePart = null;
      const sep = raw.indexOf(" : ", 4);
      if (sep < 0) doc.errors.push(`L${lineNo}: malformed ctx line`);
      else doc.ctx.push({ prefix: raw.slice(4, sep), note: raw.slice(sep + 3), line: lineNo });
    } else if (raw.startsWith("sum ")) {
      doc.summaries.push(raw.slice(4).trim());
    } else if (raw.startsWith("cols ")) {
      activePart = null;
      const cols = raw.slice(5).split("\t").map(c => c.trim()).filter(Boolean);
      activeCols = cols.map(c => {
        const eq = c.indexOf("=");
        return eq > 0 ? { name: c.slice(0, eq), defaultVal: c.slice(eq + 1) } : { name: c, defaultVal: undefined };
      });
    } else if (raw.startsWith("in ")) {
      const arg = raw.slice(3).trim();
      const eq = arg.indexOf("=");
      if (activeCols && eq > 0 && !arg.endsWith("/")) {
        activePart = { col: arg.slice(0, eq), val: arg.slice(eq + 1) };
      } else {
        activeCols = null; activePart = null;
        activeDir = arg === "." ? "" : (arg.endsWith("/") ? arg : `${arg}/`);
      }
    } else if (raw.startsWith("ok ")) {
      activeCols = null; activePart = null;
      let body = raw.slice(3);
      let note;
      const bar = body.indexOf(" | ");
      if (bar >= 0) {
        note = body.slice(bar + 3).trim();
        body = body.slice(0, bar);
      }
      const tokens = body.trim().split(/\s+/);
      const locSpec = tokens.shift() || "";
      const colonIdx = locSpec.lastIndexOf(":");
      let locPart = locSpec;
      let lineSpec;
      let lines = [];
      if (colonIdx > 0 && /^p?\d+(,\d+)*$/.test(locSpec.slice(colonIdx + 1))) {
        locPart = locSpec.slice(0, colonIdx);
        lineSpec = locSpec.slice(colonIdx + 1);
        lines = parseLinesSpec(lineSpec);
      }
      const resolvedLoc = locPart.includes("/") || !activeDir ? locPart : activeDir + locPart;

      let kind;
      let score;
      const flags = [];
      for (let t = 0; t < tokens.length; t++) {
        const tok = tokens[t];
        if (tok === ":" && t + 1 < tokens.length) {
          kind = tokens[++t];
        } else if (tok.startsWith("#") && !Number.isNaN(Number(tok.slice(1)))) {
          score = Number(tok.slice(1));
        } else if (["weak", "archived", "truncated", "cached"].includes(tok)) {
          flags.push(tok);
        }
      }
      const attrs = {};
      if (note) {
        for (const piece of note.split(/\s+/)) {
          const eq = piece.indexOf("=");
          if (eq > 0) attrs[piece.slice(0, eq)] = piece.slice(eq + 1);
        }
      }
      current = {
        loc: locPart, resolvedLoc, lineSpec, lines, kind, score, flags, attrs, note, passage: [], line: lineNo,
      };
      doc.records.push(current);
    } else if (raw.startsWith("no ")) {
      const m = raw.match(/^no "((?:[^"\\]|\\.)*)"\s*:\s*(.+)$/);
      if (!m) doc.errors.push(`L${lineNo}: malformed no abstention`);
      else doc.abstentions.push({ query: m[1].replace(/\\"/g, '"').replace(/\\\\/g, "\\"), reason: m[2].trim(), line: lineNo });
    } else if (raw.startsWith("weak ")) {
      let rest = raw.slice(5).trim();
      let fix;
      const fIdx = rest.indexOf(" | fix: ");
      if (fIdx >= 0) {
        fix = rest.slice(fIdx + 8).trim();
        rest = rest.slice(0, fIdx).trim();
      }
      const cIdx = rest.indexOf(" : ");
      if (cIdx >= 0) doc.warnings.push({ path: rest.slice(0, cIdx).trim(), reason: rest.slice(cIdx + 3).trim(), fix, line: lineNo });
      else doc.warnings.push({ reason: rest, fix, line: lineNo });
    } else if (raw.startsWith("mode ")) {
      doc.modes.push(raw.slice(5).trim());
    } else if (/^(req|inv|flow)\s+/.test(raw)) {
      const sp = raw.search(/\s+/);
      const kind = raw.slice(0, sp);
      const rest = raw.slice(sp).trim();
      const wm = rest.match(/\b(by\s+(?:ast|schema|manual|test:\S+|proof:\S+|sorry)|sorry)\s*$/);
      if (!wm) doc.errors.push(`L${lineNo}: audit proposition missing valid witness`);
      const witness = wm ? wm[1] : "MISSING";
      const nameEnd = rest.indexOf(" : ");
      const name = nameEnd > 0 ? rest.slice(0, nameEnd).trim() : rest;
      doc.audits.push({ kind, name, body: rest, witness, sorry: /sorry$/.test(witness), line: lineNo });
    } else if (raw.startsWith("pitfall ")) {
      doc.warnings.push({ reason: raw.slice(8).trim(), line: lineNo });
    } else {
      doc.errors.push(`L${lineNo}: unknown frame '${raw.slice(0, 20)}'`);
    }
  }
  return doc;
}

export async function* parseStream(chunks) {
  let buf = "";
  let activeDir = "";
  let activeCols = null;
  let lastOk = null;
  for await (const chunk of chunks) {
    buf += String(chunk);
    let nl;
    while ((nl = buf.indexOf("\n")) >= 0) {
      const line = buf.slice(0, nl).replace(/\r$/, "");
      buf = buf.slice(nl + 1);
      if (!line || line.startsWith("#")) continue;
      if (line.startsWith("cols ")) {
        lastOk = null;
        activeCols = line.slice(5).split("\t").map(c => c.trim()).filter(Boolean);
        yield { kind: "cols", raw: line };
      } else if (line.startsWith("in ")) {
        const d = line.slice(3).trim();
        if (activeCols && d.includes("=") && !d.endsWith("/")) {
          yield { kind: "in", raw: line };
        } else {
          activeCols = null;
          activeDir = d === "." ? "" : (d.endsWith("/") ? d : `${d}/`);
          yield { kind: "in", raw: line };
        }
      } else if (line.startsWith("ok ")) {
        activeCols = null;
        const first = line.slice(3).trim().split(/\s+/)[0].split(":")[0];
        lastOk = first.includes("/") || !activeDir ? first : activeDir + first;
        yield { kind: "ok", raw: line, resolvedLoc: lastOk };
      } else if (line[0] === " ") {
        if (lastOk) yield { kind: "passage", raw: line.slice(1), resolvedLoc: lastOk };
        else if (activeCols) yield { kind: "row", raw: line.slice(1), resolvedLoc: line.slice(1).split("\t", 1)[0] || undefined };
        else yield { kind: "passage", raw: line.slice(1) };
      } else {
        lastOk = null;
        yield { kind: line.split(/\s+/, 1)[0], raw: line };
      }
    }
  }
  if (buf.trim() && !buf.startsWith("#")) {
    const line = buf.replace(/\r$/, "");
    const kind = line[0] === " " ? (lastOk ? "passage" : (activeCols ? "row" : "passage")) : line.split(/\s+/, 1)[0];
    yield { kind, raw: line[0] === " " ? line.slice(1) : line, resolvedLoc: lastOk || undefined };
  }
}

function itemToRecord(it, idx) {
  if (typeof it !== "object" || it === null) {
    return { loc: `item_${idx + 1}`, note: String(it) };
  }
  const rawLoc = it.path ?? it.file ?? it.doc ?? it.table ?? it.id ?? it.name ?? `item_${idx + 1}`;
  let lines;
  if (Array.isArray(it.lines)) lines = it.lines.map(Number).filter(Number.isFinite);
  else if (it.line !== undefined) lines = [Number(it.line)];
  else if (it.page !== undefined) return buildRecord(it, `${rawLoc}:p${it.page}`, undefined);
  return buildRecord(it, String(rawLoc), lines);
}

function buildRecord(it, loc, lines) {
  const meta = {};
  for (const [k, v] of Object.entries(it)) {
    if (RESERVED_KEYS.has(k)) continue;
    if (typeof v === "string" || typeof v === "number" || typeof v === "boolean") meta[k] = v;
  }
  const text = it.content ?? it.snippet ?? it.text ?? it.output ?? it.msg ?? it.body;
  const kind = it.kind ?? it.type ?? it.level;
  const flags = Array.isArray(it.flags) ? [...it.flags] : [];
  for (const f of ["archived", "truncated", "cached"]) if (it[f]) flags.push(f);
  return {
    loc,
    lines,
    kind: kind ? String(kind) : undefined,
    score: typeof it.score === "number" ? it.score : undefined,
    weak: Boolean(it.weak),
    flags,
    meta: Object.keys(meta).length ? meta : undefined,
    note: typeof it.note === "string" ? it.note : undefined,
    text: typeof text === "string" ? text : undefined,
  };
}

function extractPrimaryArray(obj) {
  if (!obj || typeof obj !== "object" || Array.isArray(obj)) return null;
  for (const key of ["hits", "results", "rows", "items", "events", "chunks", "failures", "records", "users", "orders", "products", "services", "data"]) {
    if (Array.isArray(obj[key])) return obj[key];
  }
  const objArrays = Object.values(obj).filter(v => Array.isArray(v) && v.length && v.every(el => el && typeof el === "object"));
  return objArrays.length === 1 ? objArrays[0] : null;
}

function encodeGeneralObject(obj, opts = {}) {
  const recs = [];
  function pushEntry(prefix, key, val) {
    const loc = prefix ? `${prefix}${key}` : String(key);
    if (val === null || val === undefined || typeof val === "string" || typeof val === "number" || typeof val === "boolean") {
      const s = val === undefined ? "null" : String(val);
      if (s.includes("\n")) recs.push({ loc, text: s });
      else recs.push({ loc, note: s });
      return;
    }
    if (Array.isArray(val)) {
      if (val.every(v => v === null || typeof v !== "object")) {
        recs.push({ loc, note: val.map(v => String(v)).join(", ") });
      } else {
        val.forEach((el, idx) => pushEntry(`${loc}/`, String(el?.id || el?.name || `item_${idx + 1}`), el));
      }
      return;
    }
    const entries = Object.entries(val);
    const allFlatScalar = entries.length > 0 && entries.length <= 5 && entries.every(([, v]) => (
      v === null || v === undefined || typeof v === "number" || typeof v === "boolean"
      || (typeof v === "string" && !v.includes("\n") && !v.includes(" "))
    ));
    if (allFlatScalar) {
      const meta = {};
      for (const [k, v] of entries) if (v !== undefined) meta[k] = v === null ? "null" : v;
      recs.push({ loc, meta });
      return;
    }
    const nextPrefix = loc.endsWith("/") ? loc : `${loc}/`;
    for (const [k, v] of entries) pushEntry(nextPrefix, k, v);
  }
  for (const [k, v] of Object.entries(obj)) {
    if (k === "ctx" && opts.ctx) continue;
    pushEntry("", k, v);
  }
  return encode(recs, opts);
}

export function fromJson(input, opts = {}) {
  const obj = typeof input === "string" ? JSON.parse(input) : input;
  const extracted = extractPrimaryArray(obj);
  const items = Array.isArray(obj) ? obj : extracted;
  const derivedOpts = { ...opts };
  if (!derivedOpts.ctx && obj && typeof obj === "object" && !Array.isArray(obj) && obj.ctx && typeof obj.ctx === "object" && !Array.isArray(obj.ctx)) {
    derivedOpts.ctx = obj.ctx;
  }
  if (!derivedOpts.mode && typeof obj === "object" && obj && !Array.isArray(obj)) {
    if (obj.mode || obj.took_ms !== undefined) {
      derivedOpts.mode = [obj.mode || "api", obj.took_ms !== undefined ? `${obj.took_ms}ms` : ""].filter(Boolean).join(" | ");
    }
    if (!derivedOpts.query && obj.query) derivedOpts.query = String(obj.query);
    if (!derivedOpts.weakNote && Array.isArray(obj.warnings) && obj.warnings.length) {
      derivedOpts.weakNote = obj.warnings.join("; ");
    }
  }
  if (!items && obj && typeof obj === "object" && !Array.isArray(obj)) {
    const looksLikeSingleRecord = Boolean(obj.path || obj.file || obj.lines || obj.line || obj.body || obj.text || obj.snippet || obj.content);
    if (!looksLikeSingleRecord) return encodeGeneralObject(obj, derivedOpts);
  }
  const list = (items || [obj]).filter(Boolean);
  const records = list.map(itemToRecord);
  const canTable = !opts.forceOk && list.length >= 3 && list.every(it =>
    it && typeof it === "object" && !Array.isArray(it)
    && typeof it.score !== "number"
    && !it.text && !it.body && !it.snippet && !it.content && !it.msg
    && !it.lines && !it.line && !it.path && !it.file
  );
  if (canTable) return encodeTable(list, { omitMode: true, ...derivedOpts });
  return encode(records, derivedOpts);
}

export function toJson(wire) {
  const doc = decode(wire);
  return {
    format: "leant/1.0",
    ctx: doc.ctx,
    ...(doc.summaries?.length ? { summaries: doc.summaries } : {}),
    records: doc.records.map(r => ({
      path: r.resolvedLoc,
      ...(r.lines.length ? { lines: r.lines } : {}),
      ...(r.lineSpec && !r.lines.length ? { page: r.lineSpec } : {}),
      ...(r.kind ? { kind: r.kind } : {}),
      ...(r.score !== undefined ? { score: r.score } : {}),
      ...(r.flags.length ? { flags: r.flags } : {}),
      ...(Object.keys(r.attrs).length ? { attrs: r.attrs } : {}),
      ...(r.note && !Object.keys(r.attrs).length ? { note: r.note } : {}),
      ...(r.passage.length ? { text: r.passage.join("\n") } : {}),
    })),
    ...(doc.abstentions.length ? { abstentions: doc.abstentions } : {}),
    ...(doc.warnings.length ? { warnings: doc.warnings } : {}),
    ...(doc.audits.length ? { audits: doc.audits } : {}),
    ...(doc.modes.length ? { mode: doc.modes[doc.modes.length - 1] } : {}),
    ...(doc.errors.length ? { errors: doc.errors } : {}),
  };
}

const KIND_LABELS = {
  fn: "function",
  cls: "class",
  struct: "struct",
  call: "tool call",
  hit: "match",
  row: "row",
};

const EXT_LANG = {
  rs: "rust", py: "python", js: "javascript", mjs: "javascript", cjs: "javascript",
  ts: "typescript", tsx: "tsx", jsx: "jsx", go: "go", sql: "sql", json: "json",
  yaml: "yaml", yml: "yaml", toml: "toml", sh: "bash", bash: "bash", md: "markdown",
  html: "html", css: "css",
};

function detectCodeLang(loc) {
  const clean = String(loc || "").replace(/:\d[\d,-]*$/, "");
  const dot = clean.lastIndexOf(".");
  if (dot < 0) return "";
  return EXT_LANG[clean.slice(dot + 1).toLowerCase()] || "";
}

function humanizeMode(raw) {
  const s = String(raw || "").trim();
  if (s.startsWith("schema | ")) return `Tool schema for ${s.slice(9).trim()}`;
  if (s.startsWith("tool_call | ")) return `Tool call for ${s.slice(12).trim()}`;
  return s.split(/\s*\|\s*/).map(p => p.trim()).filter(Boolean).join(", ");
}

function humanizeSummary(raw) {
  return String(raw || "")
    .replace(/(\d+(?:\.\d+)?)\.\.(\d+(?:\.\d+)?)/g, "$1 to $2")
    .split(/\s*\|\s*/)
    .map(p => p.trim())
    .filter(Boolean)
    .join(", ");
}

function explainWitnessLabel(witness) {
  const w = String(witness || "").trim();
  if (w === "sorry" || w === "by sorry") return "unproved: sorry";
  if (w === "by ast") return "verified by AST";
  if (w === "by schema") return "verified by schema";
  if (w === "by manual") return "manual check";
  if (w.startsWith("by test:")) return `verified by test "${w.slice(8)}"`;
  if (w.startsWith("by proof:")) return `verified by proof "${w.slice(9)}"`;
  return w || "missing witness";
}

function cleanAuditPredicate(audit) {
  let s = String(audit.body || "");
  const colonIdx = s.indexOf(" : ");
  if (colonIdx >= 0) s = s.slice(colonIdx + 3);
  if (audit.witness) {
    const escaped = audit.witness.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    s = s.replace(new RegExp(`(?:\\s*\\|\\s*)?${escaped}\\s*$`), "");
  }
  return s.trim();
}

function collectOrderedCols(rawLines) {
  const cols = [];
  const partCols = [];
  let sawCols = false;
  for (const raw of rawLines) {
    if (raw.startsWith("cols ") && !sawCols) {
      sawCols = true;
      for (const tok of raw.slice(5).split("\t").map(s => s.trim()).filter(Boolean)) {
        const name = tok.includes("=") ? tok.slice(0, tok.indexOf("=")) : tok;
        if (!cols.includes(name)) cols.push(name);
      }
    } else if (sawCols && raw.startsWith("in ")) {
      const arg = raw.slice(3).trim();
      const eq = arg.indexOf("=");
      if (eq > 0 && !arg.endsWith("/")) {
        const pk = arg.slice(0, eq);
        if (!partCols.includes(pk)) partCols.push(pk);
      }
    }
  }
  if (!cols.length) return [];
  const ordered = [cols[0], ...partCols, ...cols.slice(1)];
  return [...new Set(ordered)];
}

function orderRowPairs(attrs, orderedCols) {
  const entries = Object.entries(attrs || {});
  if (!entries.length) return [];
  const seen = new Set();
  const pairs = [];
  for (const col of orderedCols) {
    if (Object.prototype.hasOwnProperty.call(attrs, col)) {
      pairs.push([col, attrs[col]]);
      seen.add(col);
    }
  }
  for (const [k, v] of entries) {
    if (!seen.has(k)) pairs.push([k, v]);
  }
  return pairs;
}

function inspectItem(r, rawLines, maxLines) {
  const rawLine = rawLines[(r.line || 1) - 1] || "";
  if (r.kind === "call") {
    const fnName = r.resolvedLoc.startsWith("tool.") ? r.resolvedLoc.slice(5) : r.resolvedLoc;
    const callId = r.attrs?.call_id || "";
    const args = Object.entries(r.attrs || {}).filter(([k]) => k !== "call_id");
    return { itemType: "call", fnName, callId, args, note: r.note || "" };
  }
  const reqMatch = rawLine.match(/^ok\s+\S+\s*:\s*([A-Za-z0-9_|]+)\s+(required|optional)\b/);
  if (reqMatch) {
    return { itemType: "param", loc: r.resolvedLoc, paramType: reqMatch[1], required: reqMatch[2] === "required", note: r.note || "" };
  }
  const quals = [];
  let displayLoc = r.resolvedLoc;
  const rangeMatch = rawLine.match(/^ok\s+\S+:(\d+)-(\d+)\b/);
  if (rangeMatch) {
    const rng = `${rangeMatch[1]}-${rangeMatch[2]}`;
    if (displayLoc.endsWith(`:${rng}`)) displayLoc = displayLoc.slice(0, -(rng.length + 1));
    quals.push(`lines ${rangeMatch[1]} to ${rangeMatch[2]}`);
  } else if (r.lines?.length) {
    quals.push(r.lines.length === 1 ? `line ${r.lines[0]}` : `lines ${r.lines.join(", ")}`);
  } else if (r.lineSpec) {
    quals.push(`section ${r.lineSpec}`);
  }
  if (r.kind) quals.push(KIND_LABELS[r.kind] || r.kind);
  if (r.score !== undefined) quals.push(`score ${r.score}`);
  if (r.flags?.includes("weak")) quals.push("low relevance match");
  for (const f of r.flags || []) if (f !== "weak") quals.push(f);

  const allLines = (r.passage || []).map(ln => {
    const lm = ln.match(/^(\d+)\t(.*)$/);
    return lm ? { lineNum: lm[1], code: lm[2] } : { lineNum: null, code: ln };
  });
  const truncatedCount = Math.max(0, allLines.length - maxLines);
  return {
    itemType: "record",
    displayLoc,
    quals,
    attrs: Object.entries(r.attrs || {}),
    note: r.note || "",
    lines: allLines.slice(0, maxLines),
    truncatedCount,
  };
}

function parseWireView(wire, opts = {}) {
  const src = String(wire ?? "");
  if (!src.trim()) return null;
  const doc = decode(src);
  const rawLines = src.replace(/\r\n/g, "\n").split("\n");
  const maxLines = typeof opts.maxLinesPerRecord === "number" && opts.maxLinesPerRecord > 0
    ? opts.maxLinesPerRecord
    : Infinity;
  const orderedCols = collectOrderedCols(rawLines);
  const rowRecs = doc.records.filter(r => r.kind === "row");
  const itemRecs = doc.records.filter(r => r.kind !== "row").map(r => inspectItem(r, rawLines, maxLines));
  return { doc, orderedCols, rowRecs, itemRecs };
}

/** Deterministically format any LeanT wire payload into plain human-readable English text. */
export function toText(wire, opts = {}) {
  const view = parseWireView(wire, opts);
  if (!view) return "";
  const { doc, orderedCols, rowRecs, itemRecs } = view;
  const sections = [];

  if (doc.modes.length) {
    sections.push(`Mode: ${doc.modes.map(humanizeMode).join(", ")}`);
  }
  if (doc.ctx.length) {
    sections.push("Context:\n" + doc.ctx.map((c, i) => `  ${i + 1}. ${c.prefix}: ${c.note}`).join("\n"));
  }
  if (doc.summaries.length) {
    if (doc.summaries.length === 1) sections.push(`Summary: ${humanizeSummary(doc.summaries[0])}`);
    else sections.push("Summaries:\n" + doc.summaries.map((s, i) => `  ${i + 1}. ${humanizeSummary(s)}`).join("\n"));
  }
  if (rowRecs.length) {
    const rowLines = rowRecs.map((r, i) => {
      const pairs = orderRowPairs(r.attrs, orderedCols);
      if (!pairs.length) return `  ${i + 1}. ${r.resolvedLoc}`;
      const primary = pairs.find(([, v]) => String(v) === r.resolvedLoc) || pairs[0];
      const rest = pairs.filter(([k]) => k !== primary[0]).map(([k, v]) => `${k}: ${v}`).join(", ");
      return `  ${i + 1}. ${primary[1]}${rest ? ` (${rest})` : ""}`;
    });
    sections.push(`Rows (${rowRecs.length}):\n${rowLines.join("\n")}`);
  }
  if (itemRecs.length) {
    const itemLines = itemRecs.map((it, i) => {
      if (it.itemType === "call") {
        const argTxt = it.args.length ? it.args.map(([k, v]) => `${k}: ${v}`).join(", ") : (it.note || "no arguments");
        return `  ${i + 1}. Call tool "${it.fnName}"${it.callId ? ` (call id: ${it.callId})` : ""} with ${argTxt}`;
      }
      if (it.itemType === "param") {
        return `  ${i + 1}. Parameter "${it.loc}" (${it.paramType}, ${it.required ? "required" : "optional"})${it.note ? `: ${it.note}` : ""}`;
      }
      const attrSuffix = it.attrs.length ? ` [${it.attrs.map(([k, v]) => `${k}: ${v}`).join(", ")}]` : "";
      const qualTxt = it.quals.length ? ` (${it.quals.join(", ")})` : "";
      let line = `  ${i + 1}. ${it.displayLoc}${qualTxt}${attrSuffix}${it.note ? `: ${it.note}` : ""}`;
      if (it.lines.length) {
        const body = it.lines.map(ln => ln.lineNum ? `     line ${ln.lineNum}: ${ln.code}` : `     ${ln.code}`);
        if (it.truncatedCount > 0) body.push(`     ... (+${it.truncatedCount} more lines)`);
        line += "\n" + body.join("\n");
      }
      return line;
    });
    sections.push(`Items (${itemRecs.length}):\n${itemLines.join("\n")}`);
  }
  if (doc.abstentions.length) {
    sections.push("Missing results:\n" + doc.abstentions.map((a, i) => `  ${i + 1}. No results for "${a.query}" (reason: ${a.reason})`).join("\n"));
  }
  if (doc.warnings.length) {
    sections.push("Warnings & Constraints:\n" + doc.warnings.map((w, i) => {
      const prefix = w.path ? `Warning on ${w.path}: ` : "";
      return `  ${i + 1}. ${prefix}${w.reason}${w.fix ? ` (recommended fix: ${w.fix})` : ""}`;
    }).join("\n"));
  }
  if (doc.audits.length) {
    const labelMap = { req: "Requirement", inv: "Invariant", flow: "Flow" };
    const verified = doc.audits.filter(a => !a.sorry).length;
    const unproved = doc.audits.length - verified;
    const lines = doc.audits.map((a, i) => {
      const kindLbl = labelMap[a.kind] || a.kind;
      const pred = cleanAuditPredicate(a);
      return `  ${i + 1}. ${kindLbl} "${a.name}"${pred ? `: ${pred}` : ""} (${explainWitnessLabel(a.witness)})`;
    });
    sections.push(`Verification checks (${verified} verified, ${unproved} unproved):\n${lines.join("\n")}`);
  }
  if (doc.errors.length) {
    sections.push("Parse errors:\n" + doc.errors.map((e, i) => `  ${i + 1}. ${e}`).join("\n"));
  }
  return sections.join("\n\n");
}

function mdCell(val) {
  return String(val ?? "").replace(/\|/g, "\\|").replace(/\n/g, " ");
}

/** Deterministically format any LeanT wire payload into structured GitHub-Flavored Markdown. */
export function toMarkdown(wire, opts = {}) {
  const view = parseWireView(wire, opts);
  if (!view) return "";
  const { doc, orderedCols, rowRecs, itemRecs } = view;
  const sections = [];

  if (doc.modes.length) {
    sections.push(`### Mode: ${doc.modes.map(humanizeMode).join(", ")}`);
  }
  if (doc.ctx.length) {
    sections.push("### Context\n" + doc.ctx.map(c => `- \`${c.prefix}\`: ${c.note}`).join("\n"));
  }
  if (doc.summaries.length) {
    if (doc.summaries.length === 1) sections.push(`> **Summary:** ${humanizeSummary(doc.summaries[0])}`);
    else sections.push("### Summaries\n" + doc.summaries.map(s => `- ${humanizeSummary(s)}`).join("\n"));
  }
  if (rowRecs.length) {
    const colSet = [...orderedCols];
    for (const r of rowRecs) {
      for (const k of Object.keys(r.attrs || {})) if (!colSet.includes(k)) colSet.push(k);
    }
    if (colSet.length) {
      const hdr = `| ${colSet.map(mdCell).join(" | ")} |`;
      const sep = `| ${colSet.map(() => "---").join(" | ")} |`;
      const rowsMd = rowRecs.map(r => `| ${colSet.map(c => mdCell(r.attrs?.[c] ?? "")).join(" | ")} |`);
      sections.push(`### Rows (${rowRecs.length})\n\n${hdr}\n${sep}\n${rowsMd.join("\n")}`);
    } else {
      sections.push(`### Rows (${rowRecs.length})\n` + rowRecs.map((r, i) => `${i + 1}. \`${r.resolvedLoc}\``).join("\n"));
    }
  }
  if (itemRecs.length) {
    const allParams = itemRecs.every(it => it.itemType === "param");
    if (allParams) {
      const hdr = "| Parameter | Type | Required | Description |";
      const sep = "| --- | --- | --- | --- |";
      const rowsMd = itemRecs.map(it => `| \`${mdCell(it.loc)}\` | \`${mdCell(it.paramType)}\` | ${it.required ? "yes" : "no"} | ${mdCell(it.note)} |`);
      sections.push(`### Tool Schema Parameters (${itemRecs.length})\n\n${hdr}\n${sep}\n${rowsMd.join("\n")}`);
    } else {
      const blocks = itemRecs.map((it, i) => {
        if (it.itemType === "call") {
          const argTxt = it.args.length ? it.args.map(([k, v]) => `\`${k}=${v}\``).join(", ") : (it.note || "*no arguments*");
          return `- **Tool Call** \`${it.fnName}\`${it.callId ? ` (\`${it.callId}\`)` : ""}: ${argTxt}`;
        }
        if (it.itemType === "param") {
          return `- **Parameter** \`${it.loc}\` (\`${it.paramType}\`, ${it.required ? "required" : "optional"})${it.note ? `: ${it.note}` : ""}`;
        }
        const qualTxt = it.quals.length ? ` (${it.quals.join(", ")})` : "";
        const linesOut = [`#### ${i + 1}. \`${it.displayLoc}\`${qualTxt}`];
        if (it.note) linesOut.push(it.note);
        if (it.attrs.length) linesOut.push(it.attrs.map(([k, v]) => `- **${k}**: \`${v}\``).join("\n"));
        if (it.lines.length) {
          const lang = detectCodeLang(it.displayLoc);
          const codeBody = it.lines.map(ln => ln.code).join("\n");
          const truncNote = it.truncatedCount > 0 ? `\n// ... (+${it.truncatedCount} more lines)` : "";
          linesOut.push("```" + lang + "\n" + codeBody + truncNote + "\n```");
        }
        return linesOut.join("\n\n");
      });
      sections.push(`### Items (${itemRecs.length})\n\n${blocks.join("\n\n")}`);
    }
  }
  if (doc.abstentions.length) {
    sections.push("### Missing Results\n" + doc.abstentions.map(a => `- No results for \`"${a.query}"\` (reason: \`${a.reason}\`)`).join("\n"));
  }
  if (doc.warnings.length) {
    sections.push("### Warnings & Constraints\n" + doc.warnings.map(w => {
      const prefix = w.path ? `\`${w.path}\`: ` : "";
      const fix = w.fix ? ` **Fix:** \`${w.fix}\`` : "";
      return `> **Warning:** ${prefix}${w.reason}${fix}`;
    }).join("\n\n"));
  }
  if (doc.audits.length) {
    const labelMap = { req: "Requirement", inv: "Invariant", flow: "Flow" };
    const verified = doc.audits.filter(a => !a.sorry).length;
    const unproved = doc.audits.length - verified;
    const lines = doc.audits.map(a => {
      const box = a.sorry ? "[ ]" : "[x]";
      const kindLbl = labelMap[a.kind] || a.kind;
      const pred = cleanAuditPredicate(a);
      const wit = explainWitnessLabel(a.witness);
      return `- ${box} **${kindLbl}** \`${a.name}\`${pred ? `: ${pred}` : ""} (*${wit}*)`;
    });
    sections.push(`### Verification Checks (${verified} verified, ${unproved} unproved)\n\n${lines.join("\n")}`);
  }
  if (doc.errors.length) {
    sections.push("### Parse Errors\n" + doc.errors.map(e => `- ${e}`).join("\n"));
  }
  return sections.join("\n\n");
}

export function fromJsonl(jsonl, opts = {}) {
  const items = String(jsonl).split(/\r?\n/).map(s => s.trim()).filter(Boolean).map(l => JSON.parse(l));
  return fromJson(items, opts);
}

function parseCsvRow(line) {
  const out = [];
  let cur = "", inQ = false;
  for (let i = 0; i < line.length; i++) {
    const ch = line[i];
    if (inQ) {
      if (ch === '"' && line[i + 1] === '"') { cur += '"'; i++; }
      else if (ch === '"') inQ = false;
      else cur += ch;
    } else if (ch === '"') inQ = true;
    else if (ch === ",") { out.push(cur); cur = ""; }
    else cur += ch;
  }
  out.push(cur);
  return out;
}

export function fromCsv(csv, opts = {}) {
  const rows = String(csv).trim().split(/\r?\n/).filter(Boolean).map(parseCsvRow);
  if (rows.length < 2) return encode([], { query: opts.query || "csv", reason: "scope-empty", ...opts });
  const headers = rows[0].map(h => h.trim());
  const objs = rows.slice(1).map((cols, idx) => {
    const obj = {};
    headers.forEach((h, cIdx) => {
      if (cols[cIdx] !== undefined && cols[cIdx] !== "") obj[h] = cols[cIdx];
    });
    if (!Object.keys(obj).length) obj[headers[0] || "id"] = `row_${idx + 1}`;
    return obj;
  });
  return encodeTable(objs, { omitMode: true, ...opts });
}

export function fromTsv(tsv, opts = {}) {
  const rows = String(tsv).trim().split(/\r?\n/).filter(Boolean).map(ln => ln.split("\t"));
  if (rows.length < 2) return encode([], { query: opts.query || "tsv", reason: "scope-empty", ...opts });
  const headers = rows[0].map(h => h.trim());
  const objs = rows.slice(1).map((cols, idx) => {
    const obj = {};
    headers.forEach((h, cIdx) => {
      if (cols[cIdx] !== undefined && cols[cIdx] !== "") obj[h] = cols[cIdx];
    });
    if (!Object.keys(obj).length) obj[headers[0] || "id"] = `row_${idx + 1}`;
    return obj;
  });
  return encodeTable(objs, { omitMode: true, ...opts });
}

export function fromYamlSimple(yaml, opts = {}) {
  const items = [];
  let cur = null;
  for (const raw of String(yaml).split(/\r?\n/)) {
    const line = raw.replace(/\s+#.*$/, "");
    if (!line.trim()) continue;
    if (/^\s*-\s+/.test(line)) {
      if (cur) items.push(cur);
      cur = {};
      const rest = line.replace(/^\s*-\s+/, "");
      const col = rest.indexOf(":");
      if (col > 0) cur[rest.slice(0, col).trim()] = rest.slice(col + 1).trim().replace(/^["']|["']$/g, "");
    } else if (cur && /^\s+\S+:/.test(line)) {
      const col = line.indexOf(":");
      cur[line.slice(0, col).trim()] = line.slice(col + 1).trim().replace(/^["']|["']$/g, "");
    }
  }
  if (cur) items.push(cur);
  return fromJson(items, { mode: opts.mode || `yaml | ${items.length} items`, ...opts });
}

export function schemaToLeantPrompt(schema, toolName = "tool") {
  const props = schema?.properties || {};
  const required = new Set(Array.isArray(schema?.required) ? schema.required : []);
  const lines = [`mode schema | ${toolName}`];
  if (schema?.description) lines.push(`ctx ${toolName}/ : ${stripCtrl(schema.description).slice(0, 200)}`);
  for (const [k, def] of Object.entries(props)) {
    const ty = Array.isArray(def?.type) ? def.type.join("|") : (def?.type || "any");
    const reqTag = required.has(k) ? "required" : "optional";
    const extras = [];
    if (Array.isArray(def?.enum)) extras.push(`enum=${def.enum.join("|")}`);
    if (def?.default !== undefined) extras.push(`default=${JSON.stringify(def.default)}`);
    if (def?.description) extras.push(stripCtrl(def.description));
    lines.push(`ok ${toolName}.${k} : ${ty} ${reqTag}${extras.length ? " | " + extras.join(" ") : ""}`);
  }
  return lines.join("\n");
}

export function fromXmlSimple(xml, opts = {}) {
  const src = String(xml ?? "").trim();
  if (!src) return encode([], { query: opts.query || "xml", reason: "scope-empty", ...opts });
  const unescXml = s => s.replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&quot;/g, '"').replace(/&apos;/g, "'").replace(/&amp;/g, "&");
  const parseAttrs = raw => {
    const m = {};
    raw.replace(/([A-Za-z_][\w:.-]*)\s*=\s*"([^"]*)"/g, (_, k, v) => { m[k] = unescXml(v); });
    raw.replace(/([A-Za-z_][\w:.-]*)\s*=\s*'([^']*)'/g, (_, k, v) => { m[k] = unescXml(v); });
    return m;
  };
  const recs = [];
  const rowRe = /<(hit|item|row|record|file|entry|doc)\b([^>]*)(?:\/>|>([\s\S]*?)<\/\1>)/gi;
  let match;
  while ((match = rowRe.exec(src)) !== null) {
    const attrs = parseAttrs(match[2] || "");
    const inner = match[3] || "";
    const obj = { ...attrs };
    let body = "";
    const bodyRe = /<(body|snippet|text|content|msg|code)\b[^>]*>([\s\S]*?)<\/\1>/i;
    const bm = inner.match(bodyRe);
    if (bm) body = unescXml(bm[2].replace(/^\n+|\n+$/g, ""));
    inner.replace(/<([A-Za-z_][\w:.-]*)\b[^>]*>([^<]*)<\/\1>/g, (_, k, v) => {
      if (!/^(body|snippet|text|content|msg|code)$/i.test(k)) obj[k] = unescXml(v.trim());
    });
    if (body) obj.text = body;
    else if (!Object.keys(obj).length && inner.trim()) obj.text = unescXml(inner.trim());
    if (typeof obj.score === "string" && !Number.isNaN(Number(obj.score))) obj.score = Number(obj.score);
    if (typeof obj.lines === "string") obj.lines = parseLinesSpec(obj.lines);
    if (typeof obj.line === "string" && Number.isInteger(Number(obj.line))) obj.line = Number(obj.line);
    recs.push(itemToRecord(obj, recs.length));
  }
  return encode(recs, { query: opts.query || "xml", mode: opts.mode || `xml | ${recs.length} items`, ...opts });
}

export function toolCallToLeant(callObj) {
  if (!callObj || typeof callObj !== "object") return encode([], { query: "tool_call", reason: "scope-empty" });
  const fnObj = callObj.function && typeof callObj.function === "object" ? callObj.function : callObj;
  const name = stripCtrl(fnObj.name || "tool");
  const rawArgs = typeof fnObj.arguments === "string"
    ? (() => { try { return JSON.parse(fnObj.arguments); } catch { return { raw: fnObj.arguments }; } })()
    : (fnObj.input || fnObj.arguments || {});
  const meta = {};
  if (callObj.id) meta.call_id = stripCtrl(callObj.id);
  for (const [k, v] of Object.entries(rawArgs || {})) {
    meta[k] = typeof v === "object" ? JSON.stringify(v) : v;
  }
  return encode([{ loc: `tool.${name}`, kind: "call", meta }], { mode: `tool_call | ${name}` });
}

export function openaiToolResult(toolCallId, records, opts = {}) {
  return {
    role: "tool",
    tool_call_id: String(toolCallId),
    content: encode(records, opts),
  };
}

export function anthropicToolResult(toolUseId, records, opts = {}) {
  return {
    type: "tool_result",
    tool_use_id: String(toolUseId),
    content: encode(records, opts),
  };
}

export function formatPromptContract({ role, mode = "batch", ctx = [], pitfalls = [], task, witness = "by manual", files = [] }) {
  const out = [`mode ${mode}${role ? " | " + stripCtrl(role) : ""}`];
  ctx.forEach(c => out.push(`ctx scope/ : ${stripCtrl(c).slice(0, 200)}`));
  for (const f of files) {
    const raw = f.text.replace(/\r\n/g, "\n").split("\n");
    const start = f.startLine ?? 1;
    out.push(`ok ${f.path}:${start}-${start + raw.length - 1}`);
    raw.forEach((ln, idx) => out.push(` ${start + idx}\t${ln}`));
  }
  pitfalls.forEach(p => out.push(`pitfall ${stripCtrl(p)}`));
  out.push(`req task : ${stripCtrl(task)} | ${stripCtrl(witness)}`);
  return out.join("\n");
}

export function mcpTextResult(records, opts = {}) {
  return {
    content: [{ type: "text", text: encode(records, opts) }],
    _meta: { format: "leant/1.0" },
  };
}

export function httpNegotiate(acceptHeader, queryFormat) {
  const q = String(queryFormat || "").toLowerCase();
  if (q === "leant" || q === "leane") return "leant";
  if (q === "json") return "json";
  const a = String(acceptHeader || "").toLowerCase();
  if (a.includes("text/vnd.leant") || a.includes("application/leant") || a.includes("text/vnd.leane") || a.includes("application/leane")) return "leant";
  return "json";
}

export function estimateTokens(text, mode = "leant") {
  const s = String(text ?? "");
  if (!s.trim()) return 0;
  const parts = s.match(/[A-Za-z_][A-Za-z0-9_]*|\d+|\\n|\\"|[^\sA-Za-z0-9_]/g) || [];
  return Math.max(1, Math.round(parts.length * (mode === "json" ? 0.92 : 0.78)));
}

export function sliceTruncationBenchmark(payload, wireFormat) {
  const src = String(payload || "");
  return [25, 50, 75, 100].map(pct => {
    const bytes = Math.max(1, Math.floor((src.length * pct) / 100));
    const slice = src.slice(0, bytes);
    if (wireFormat === "json") {
      try {
        const parsed = JSON.parse(slice);
        const arr = Array.isArray(parsed) ? parsed : (parsed.hits || parsed.records || parsed.rows || [parsed]);
        return { pct, bytes, valid: true, recoveredRecords: arr.length };
      } catch {
        return { pct, bytes, valid: false, recoveredRecords: 0 };
      }
    }
    const complete = pct === 100 ? slice : slice.slice(0, Math.max(0, slice.lastIndexOf("\n")));
    const doc = decode(complete);
    return { pct, bytes, valid: doc.errors.length === 0, recoveredRecords: doc.records.length };
  });
}
