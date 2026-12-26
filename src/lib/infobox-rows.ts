import { parseInfoboxFields } from "@/lib/infobox-fields";

const DELIMITER_ROW = /^\s*\|(?:\s*:?-+:?\s*\|){2}\s*$/;
// Two cells; `\|` inside a cell does not end it.
const TWO_CELL_ROW = /^\s*\|(?:\\.|[^|\\])*\|((?:\\.|[^|\\])*)\|\s*$/;
const BLANK_ROW = /^[\s|]*$/;
const PLACEHOLDER = /^(?:n\/a|unknown|[-–—]+)?$/i;

function isPlaceholder(value: string): boolean {
  return PLACEHOLDER.test(value.trim());
}

/**
 * Drops infobox rows whose value is empty or a placeholder ("N/A", "Unknown", a
 * dash), in both two-column tables and the Fields editor's label/value
 * paragraphs. Returns the input unchanged when nothing is dropped, and `""` when no rows are left so callers
 * can skip the infobox entirely. A placeholder with a citation is kept, since
 * it is a sourced fact. For display only: editors must get the original markdown.
 *
 * @example
 * hidePlaceholderRows("| | |\n| --- | --- |\n| Age | 19 |\n| Family | N/A |");
 * // → "| | |\n| --- | --- |\n| Age | 19 |"
 */
export function hidePlaceholderRows(markdown: string): string {
  return hidePlaceholderFields(markdown) ?? hidePlaceholderTableRows(markdown);
}

/** Returns `null` when the markdown is not made of label/value paragraphs. */
function hidePlaceholderFields(markdown: string): string | null {
  const fields = parseInfoboxFields(markdown);
  if (!fields) return null;
  if (!fields.some((field) => isPlaceholder(field.value))) return markdown;

  // Filter the original paragraphs instead of re-serializing the fields, which
  // would restyle the remaining inline `**Label:** value` rows.
  const blocks = markdown
    .replace(/\r\n/g, "\n")
    .split(/\n{2,}/)
    .map((block) => block.trim())
    .filter(Boolean);
  const kept: string[] = [];
  let start = 0;
  for (const { label, value } of fields) {
    const hasValueBlock = value !== "" && blocks[start] === `**${label}**`;
    const end = start + (hasValueBlock ? 2 : 1);
    if (!isPlaceholder(value)) kept.push(...blocks.slice(start, end));
    start = end;
  }
  return kept.join("\n\n");
}

function hidePlaceholderTableRows(markdown: string): string {
  const out: string[] = [];
  let inBody = false;
  let removed = false;
  for (const line of markdown.split(/\r?\n/)) {
    const row = TWO_CELL_ROW.exec(line);
    if (!row) inBody = false;
    // The header row is legitimately empty, so only rows after the delimiter count.
    else if (!inBody) inBody = DELIMITER_ROW.test(line);
    else if (isPlaceholder(row[1])) {
      removed = true;
      continue;
    }
    out.push(line);
  }
  if (!removed) return markdown;

  const rest = out.filter((line) => line.trim());
  const onlyBlankHeaderLeft =
    rest.length === 2 && BLANK_ROW.test(rest[0]) && DELIMITER_ROW.test(rest[1]);
  return onlyBlankHeaderLeft ? "" : out.join("\n");
}
