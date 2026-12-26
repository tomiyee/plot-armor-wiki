import { formatCellList } from "./cell-lists";

/** One label/value row of a page infobox. */
export type InfoboxField = {
  /** Field label as inline markdown, usually plain text (e.g. `"Species"`). */
  label: string;
  /**
   * Field value, a single line of markdown (may contain `[[wiki links]]` or a
   * `{{list:…}}`). Pipes are unescaped here; table escaping is added on save.
   */
  value: string;
};

const TABLE_HEAD = ["| | |", "| --- | --- |"];

function normalize(markdown: string): string {
  return markdown.replace(/\r\n?/g, "\n").trim();
}

// ── Table cells ───────────────────────────────────────────────────────────────

/** Escapes bare `|`, stepping over existing `\x` pairs so `\|` isn't doubled. */
function escapePipes(s: string): string {
  return s.replace(/\\.|\|/g, (m) => (m === "|" ? "\\|" : m));
}

function unescapePipes(s: string): string {
  return s.replace(/\\(.)/g, (m, c: string) => (c === "|" ? "|" : m));
}

/**
 * Splits a `| a | b |` line on its unescaped pipes. Returns null when the line
 * has no leading pipe.
 */
function splitRow(line: string): string[] | null {
  const row = line.trim();
  if (!row.startsWith("|")) return null;
  const cells = [""];
  for (const [token] of row.slice(1).matchAll(/\\.|[^]/g)) {
    if (token === "|") cells.push("");
    else cells[cells.length - 1] += token;
  }
  // The closing pipe is optional in GFM; when present it leaves an empty tail.
  if (cells.length > 1 && cells[cells.length - 1] === "") cells.pop();
  return cells.map((c) => c.trim());
}

/**
 * A cell holds only inline markdown, but the value editor parses its text as a
 * document, where a leading `-`, `#`, `1.` etc. would start a block (a cell of
 * just `-` would open as an empty bullet). Escape it so it stays literal.
 */
function escapeBlockStart(s: string): string {
  return s
    .replace(/^(?=(?:[-+*]|#{1,6})(?:\s|$)|>|([-*_])(?:\s*\1){2,}$)/, "\\")
    .replace(/^(\d{1,9})([.)])(?=\s|$)/, "$1\\$2");
}

/**
 * The reverse mismatch: a value may arrive as a block (typing `- ` in the value
 * editor starts a list), whose marker would show literally in a cell. Drop the
 * marker, and turn multiple lines into a cell list since cells are single-line.
 */
function valueToCell(value: string): string {
  const lines = value
    .split("\n")
    .map((l) => l.trim().replace(/^(?:[-*+]|#{1,6}|>)\s+/, ""))
    .filter(Boolean);
  return lines.length > 1 ? formatCellList(lines) : escapePipes(lines[0] ?? "");
}

/**
 * Parses a headerless two-column table. Returns null for anything the form
 * would lose: a real header row, extra columns, column alignment, or text
 * around the table.
 */
function parseTable(text: string): InfoboxField[] | null {
  const rows = text.split("\n").map(splitRow);
  const [header, delimiter, ...body] = rows;
  if (header?.length !== 2 || header.some(Boolean)) return null;
  if (delimiter?.length !== 2 || !delimiter.every((c) => /^-+$/.test(c))) {
    return null;
  }

  const fields: InfoboxField[] = [];
  for (const cells of body) {
    if (!cells || cells.length > 2) return null;
    const [label, value = ""] = cells;
    if (!label && !value) continue;
    fields.push({
      label: unescapePipes(label),
      value: escapeBlockStart(unescapePipes(value)),
    });
  }
  return fields;
}

// ── Legacy bold pairs ─────────────────────────────────────────────────────────
// Read-only support for infoboxes not yet converted by the
// `2026-10-18-infobox-bold-pairs-to-table` text migration.

const LABEL_BLOCK = /^\*\*([^*\n]+?)\*\*$/;
const INLINE_FIELD = /^\*\*([^*\n]+?):?\*\*:?\s+(\S.*)$/;

/** Accepts `**Label**` + value paragraphs and inline `**Label:** value` lines. */
function parseBoldPairs(text: string): InfoboxField[] | null {
  const blocks = text.split(/\n{2,}/).map((b) => b.trim());
  const fields: InfoboxField[] = [];
  let usedInline = false;

  for (let i = 0; i < blocks.length; i++) {
    const block = blocks[i];
    const labelMatch = LABEL_BLOCK.exec(block);
    if (labelMatch) {
      const next = blocks[i + 1];
      const hasValue =
        next !== undefined && !LABEL_BLOCK.exec(next) && !next.includes("\n");
      fields.push({ label: labelMatch[1], value: hasValue ? next : "" });
      if (hasValue) i++;
      continue;
    }
    const inlineMatch = INLINE_FIELD.exec(block);
    if (inlineMatch && !block.includes("\n")) {
      fields.push({ label: inlineMatch[1], value: inlineMatch[2] });
      usedInline = true;
      continue;
    }
    return null;
  }

  // Without inline rows, insist that the rows account for the exact source.
  const rebuilt = fields
    .flatMap(({ label, value }) => [`**${label}**`, ...(value ? [value] : [])])
    .join("\n\n");
  return usedInline || rebuilt === text ? fields : null;
}

// ── Public API ────────────────────────────────────────────────────────────────

/**
 * Serializes rows to the infobox markdown convention: a two-column GFM table
 * with an empty header row, which `MarkdownRenderer` hides. Empty rows are
 * dropped, and no rows at all gives `""` so the infobox counts as empty.
 *
 * @example
 * serializeInfoboxFields([{ label: "Species", value: "[[page:human|Human]]" }]);
 * // "| | |\n| --- | --- |\n| Species | [[page:human\\|Human]] |\n"
 */
export function serializeInfoboxFields(fields: InfoboxField[]): string {
  const rows = fields
    .map(({ label, value }) => [escapePipes(label.trim()), valueToCell(value)])
    .filter(([label, value]) => label || value)
    .map(([label, value]) => `| ${label} | ${value} |`);
  if (rows.length === 0) return "";
  // The trailing newline matches the text migration's output, so undoing an
  // edit to a migrated infobox leaves no spurious difference.
  return [...TABLE_HEAD, ...rows].join("\n") + "\n";
}

/**
 * Parses infobox markdown into label/value rows so it can be edited as a form.
 * Accepts the table format and, until all content is migrated, the older bold
 * pairs; both are saved as a table. Returns `null` for anything else (free
 * text, lists, other tables), so the caller can fall back to the raw markdown
 * editor without silently dropping content.
 *
 * @example
 * parseInfoboxFields("| | |\n| --- | --- |\n| Species | Human |");
 * // [{ label: "Species", value: "Human" }]
 * parseInfoboxFields("**Species**\n\nHuman"); // same rows
 * parseInfoboxFields("- a list");            // null
 */
export function parseInfoboxFields(markdown: string): InfoboxField[] | null {
  const text = normalize(markdown);
  if (!text) return [];
  return text.startsWith("|") ? parseTable(text) : parseBoldPairs(text);
}
