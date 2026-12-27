export interface LeantRecord {
  loc: string;
  lines?: number[];
  kind?: string;
  score?: number;
  flags?: string[];
  weak?: boolean;
  meta?: Record<string, string | number | boolean>;
  note?: string;
  text?: string;
}

export interface EncodeOptions {
  query?: string;
  mode?: string;
  ctx?: Record<string, string>;
  reason?: string;
  weakNote?: string;
  fixCmd?: string;
  noNamespaceFactoring?: boolean;
}

export interface LeantAuditLine {
  kind: "req" | "inv" | "flow";
  name: string;
  body: string;
  witness: string;
  sorry: boolean;
  line: number;
}

export interface LeantDocument {
  ctx: Array<{ prefix: string; note: string; line: number }>;
  summaries: string[];
  records: Array<{
    loc: string;
    resolvedLoc: string;
    lineSpec?: string;
    lines: number[];
    kind?: string;
    score?: number;
    flags: string[];
    attrs: Record<string, string>;
    note?: string;
    passage: string[];
    line: number;
  }>;
  abstentions: Array<{ query: string; reason: string; line: number }>;
  warnings: Array<{ path?: string; reason: string; fix?: string; line: number }>;
  modes: string[];
  audits: LeantAuditLine[];
  errors: string[];
}

export function encode(records: LeantRecord[], opts?: EncodeOptions): string;
export function encodeTable(rows: Array<Record<string, unknown>>, opts?: EncodeOptions & {
  summary?: string | false;
  noPartitionFactoring?: boolean;
  omitMode?: boolean;
}): string;
export interface ToTextOptions {
  maxLinesPerRecord?: number;
}

export function decode(wire: string): LeantDocument;
export function parseStream(chunks: AsyncIterable<string> | Iterable<string>): AsyncGenerator<{ kind: string; raw: string; resolvedLoc?: string }>;
export function fromJson(input: string | unknown, opts?: EncodeOptions): string;
export function toJson(wire: string): unknown;
export function toText(wire: string, opts?: ToTextOptions): string;
export function toMarkdown(wire: string, opts?: ToTextOptions): string;
export function fromJsonl(jsonl: string, opts?: EncodeOptions): string;
export function fromCsv(csv: string, opts?: EncodeOptions & { idCol?: string }): string;
export function fromTsv(tsv: string, opts?: EncodeOptions): string;
export function fromYamlSimple(yaml: string, opts?: EncodeOptions): string;
export function fromXmlSimple(xml: string, opts?: EncodeOptions): string;
export function toolCallToLeant(callObj: Record<string, unknown>): string;
export function openaiToolResult(toolCallId: string, records: LeantRecord[], opts?: EncodeOptions): {
  role: "tool";
  tool_call_id: string;
  content: string;
};
export function anthropicToolResult(toolUseId: string, records: LeantRecord[], opts?: EncodeOptions): {
  type: "tool_result";
  tool_use_id: string;
  content: string;
};
export function schemaToLeantPrompt(schema: Record<string, unknown>, toolName?: string): string;
export function formatPromptContract(opts: {
  role?: string;
  mode?: string;
  ctx?: string[];
  pitfalls?: string[];
  task: string;
  witness?: string;
  files?: Array<{ path: string; startLine?: number; text: string }>;
}): string;
export function mcpTextResult(records: LeantRecord[], opts?: EncodeOptions): {
  content: Array<{ type: "text"; text: string }>;
  _meta: { format: "leant/1.0" };
};
export function httpNegotiate(acceptHeader: string | undefined | null, queryFormat?: string | null): "leant" | "json";
export function estimateTokens(text: string, mode?: "json" | "leant"): number;
export function sliceTruncationBenchmark(payload: string, wireFormat: "json" | "leant"): Array<{
  pct: number;
  bytes: number;
  valid: boolean;
  recoveredRecords: number;
}>;
