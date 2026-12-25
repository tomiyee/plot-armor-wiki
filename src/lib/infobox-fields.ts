/** One label/value row of a page infobox. */
export type InfoboxField = {
  /** Field label, rendered bold (e.g. `"Species"`). */
  label: string;
  /** Field value, a single line of markdown (may contain `[[wiki links]]`). */
  value: string;
};

const LABEL_BLOCK = /^\*\*([^*\n]+?)\*\*$/;
const INLINE_FIELD = /^\*\*([^*\n]+?):?\*\*:?\s+(\S.*)$/;

function normalize(markdown: string): string {
  return markdown.replace(/\r\n/g, "\n").trim();
}

/**
 * Serializes rows back to the infobox markdown convention: a bold label
 * paragraph followed by a value paragraph. Empty rows are dropped.
 */
export function serializeInfoboxFields(fields: InfoboxField[]): string {
  const blocks: string[] = [];
  for (const { label, value } of fields) {
    const l = label.trim();
    const v = value.trim();
    if (!l && !v) continue;
    const name = l || "Untitled";
    // A bold-only value paragraph would re-parse as another label; keep it on
    // the label's line (`**Label:** value`), which parses unambiguously.
    if (LABEL_BLOCK.test(v)) blocks.push(`**${name}:** ${v}`);
    else blocks.push(`**${name}**`, ...(v ? [v] : []));
  }
  return blocks.join("\n\n");
}

/**
 * Parses infobox markdown into label/value rows so it can be edited as a form.
 * Accepts `**Label**` + value paragraphs and inline `**Label:** value` lines.
 * Returns `null` when the markdown holds anything else (lists, multi-paragraph
 * values, free text), or when re-serializing would change it, so the caller can
 * fall back to the raw markdown editor without silently rewriting content.
 *
 * @example
 * parseInfoboxFields("**Species**\n\nHuman"); // [{ label: "Species", value: "Human" }]
 * parseInfoboxFields("- a list");            // null
 */
export function parseInfoboxFields(markdown: string): InfoboxField[] | null {
  const text = normalize(markdown);
  if (!text) return [];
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

  // Inline rows are converted to the block style on save; that's an intended
  // normalization. Otherwise insist on an exact round-trip.
  if (!usedInline && serializeInfoboxFields(fields) !== text) return null;
  return fields;
}

const TABLE_SEPARATOR = /^\|?\s*:?-+:?\s*(\|\s*:?-+:?\s*)*\|?$/;

function cleanLabel(raw: string): string {
  return raw
    .trim()
    .replace(/^\*\*(.*)\*\*$/, "$1")
    .replace(/:$/, "")
    .trim();
}

/**
 * Best-effort extraction of label/value rows for search. Unlike
 * `parseInfoboxFields` (which must round-trip for editing), this also reads
 * two-column tables and multi-paragraph values, and skips text it can't
 * attribute to a label instead of giving up.
 *
 * @example
 * extractInfoboxFields("| | |\n| --- | --- |\n| Species | Human |");
 * // [{ label: "Species", value: "Human" }]
 */
export function extractInfoboxFields(markdown: string): InfoboxField[] {
  const fields: InfoboxField[] = [];
  let current: InfoboxField | null = null;

  for (const rawLine of normalize(markdown).split("\n")) {
    const line = rawLine.trim();
    if (!line) continue;

    if (line.startsWith("|")) {
      current = null;
      if (TABLE_SEPARATOR.test(line)) continue;
      const [label = "", ...values] = line
        .replace(/^\|/, "")
        .replace(/(?<!\\)\|$/, "")
        .split(/(?<!\\)\|/)
        .map((cell) => cell.replace(/\\\|/g, "|").trim());
      const name = cleanLabel(label);
      if (name) fields.push({ label: name, value: values.join(" ").trim() });
      continue;
    }

    const labelMatch = LABEL_BLOCK.exec(line);
    const inlineMatch = labelMatch ? null : INLINE_FIELD.exec(line);
    if (labelMatch || inlineMatch) {
      current = {
        label: cleanLabel((labelMatch ?? inlineMatch)![1]),
        value: inlineMatch?.[2] ?? "",
      };
      fields.push(current);
    } else if (current) {
      current.value = current.value ? `${current.value}\n${line}` : line;
    }
  }
  return fields;
}
