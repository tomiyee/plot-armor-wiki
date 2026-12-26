const DELIMITER_ROW = /^\s*\|(?:\s*:?-+:?\s*\|){2}\s*$/;
// Two cells; `\|` inside a cell does not end it.
const TWO_CELL_ROW = /^\s*\|(?:\\.|[^|\\])*\|((?:\\.|[^|\\])*)\|\s*$/;
const PLACEHOLDER = /^(?:n\/a|unknown|[-–—]+)?$/i;

/**
 * Drops two-column infobox table rows whose value is empty or a placeholder
 * ("N/A", "Unknown", a dash), and returns `""` when no rows are left so callers
 * can skip the infobox entirely. A placeholder with a citation is kept, since
 * it is a sourced fact. For display only: editors must get the original markdown.
 *
 * @example
 * hidePlaceholderRows("| | |\n| --- | --- |\n| Age | 19 |\n| Family | N/A |");
 * // → "| | |\n| --- | --- |\n| Age | 19 |"
 */
export function hidePlaceholderRows(markdown: string): string {
  const out: string[] = [];
  let inBody = false;
  let removed = false;
  for (const line of markdown.split(/\r?\n/)) {
    const row = TWO_CELL_ROW.exec(line);
    if (!row) inBody = false;
    // The header row is legitimately empty, so only rows after the delimiter count.
    else if (!inBody) inBody = DELIMITER_ROW.test(line);
    else if (PLACEHOLDER.test(row[1].trim())) {
      removed = true;
      continue;
    }
    out.push(line);
  }
  if (!removed) return markdown;

  const rest = out.filter((line) => line.trim());
  const onlyHeaderLeft = rest.length === 2 && DELIMITER_ROW.test(rest[1]);
  return onlyHeaderLeft ? "" : out.join("\n");
}
