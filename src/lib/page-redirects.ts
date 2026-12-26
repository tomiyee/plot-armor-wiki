/** One `page_redirects` row with its chapter resolved to a sortable idx. */
export type PageRedirectRow = {
  /** Page that redirects. */
  pageId: number;
  /** Surviving page, or null when this row ends an earlier redirect. */
  targetPageId: number | null;
  /** `chapters.idx` from which the row applies. */
  chapterIdx: number;
};

/**
 * Picks the redirect in effect for each page at `cutoffIdx` (highest chapter
 * idx ≤ cutoff wins). Pages whose latest row has a null target are omitted.
 */
export function activeRedirectsAtIdx(
  rows: PageRedirectRow[],
  cutoffIdx: number,
): Map<number, number> {
  const latest = new Map<number, PageRedirectRow>();
  for (const row of rows) {
    if (row.chapterIdx > cutoffIdx) continue;
    const current = latest.get(row.pageId);
    if (!current || row.chapterIdx > current.chapterIdx) {
      latest.set(row.pageId, row);
    }
  }

  const redirects = new Map<number, number>();
  for (const [pageId, { targetPageId }] of latest) {
    if (targetPageId !== null) redirects.set(pageId, targetPageId);
  }
  return redirects;
}

/**
 * Collapses chains (A → B → C) so every page maps to its final target. Pages
 * that lead into a cycle are omitted: saving rejects cycles, but reordering
 * chapters afterwards can still create one, and it must not loop the browser.
 */
export function followRedirectChains(
  redirects: Map<number, number>,
): Map<number, number> {
  const resolved = new Map<number, number>();
  for (const [pageId, firstTarget] of redirects) {
    const seen = new Set([pageId]);
    let target = firstTarget;
    while (!seen.has(target)) {
      seen.add(target);
      const next = redirects.get(target);
      if (next === undefined) {
        resolved.set(pageId, target);
        break;
      }
      target = next;
    }
  }
  return resolved;
}

/**
 * Whether the redirects form a cycle at any chapter. Checks every chapter where
 * a row takes effect, since a cycle may exist only between two of them.
 */
export function hasRedirectCycle(rows: PageRedirectRow[]): boolean {
  return [...new Set(rows.map((r) => r.chapterIdx))].some((idx) => {
    const active = activeRedirectsAtIdx(rows, idx);
    return followRedirectChains(active).size < active.size;
  });
}
