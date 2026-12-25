/**
 * Lowercased comparison key: punctuation dropped, "Chapter" prefix removed,
 * "Part"/"Pt" unified. The part number stays, so "Pt. 2" never matches "Pt. 1".
 */
function chapterKey(s: string): string {
  return s
    .toLowerCase()
    .replace(/[^\p{L}\p{N}]+/gu, " ")
    .replace(/\bpart\b/g, "pt")
    .trim()
    .replace(/^chapter /, "");
}

/** Finds the chapter whose name equals the captured title, or else the URL's last segment. */
export function matchChapter<C extends { displayName: string }>(
  chapters: C[],
  capture: { title: string; url: string },
): C | undefined {
  const segment = capture.url.split(/[?#]/)[0].split("/").filter(Boolean).at(-1) ?? "";
  for (const key of [chapterKey(capture.title), chapterKey(segment)]) {
    const hits = key ? chapters.filter((c) => chapterKey(c.displayName) === key) : [];
    if (hits.length === 1) return hits[0];
  }
  return undefined;
}
