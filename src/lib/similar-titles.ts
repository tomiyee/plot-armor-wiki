/**
 * Lowercases, strips punctuation/diacritics and leading articles so
 * "The One-Piece!" ≈ "one piece". Keeps letters of every script, so non-Latin
 * titles remain comparable.
 */
export function normalizeTitle(title: string): string {
  return title
    .normalize("NFKD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/[^\p{L}\p{M}\p{N}]+/gu, " ")
    .trim()
    .replace(/^(the|a|an) /, "");
}

function bigrams(s: string): Set<string> {
  const compact = s.replace(/ /g, "");
  const out = new Set<string>();
  for (let i = 0; i < compact.length - 1; i++) out.add(compact.slice(i, i + 2));
  return out;
}

/**
 * Scores how likely two titles refer to the same subject, from 0 to 1.
 * Combines exact/substring checks with a Dice coefficient over character
 * bigrams so typos and partial titles ("Wandering Inn" vs "The Wandering Inn")
 * still match.
 */
export function titleSimilarity(a: string, b: string): number {
  const na = normalizeTitle(a);
  const nb = normalizeTitle(b);
  if (!na || !nb) return 0;
  if (na === nb) return 1;
  if (na.length >= 3 && nb.length >= 3 && (na.includes(nb) || nb.includes(na)))
    return 0.85;
  const ba = bigrams(na);
  const bb = bigrams(nb);
  if (ba.size === 0 || bb.size === 0) return 0;
  let overlap = 0;
  for (const g of ba) if (bb.has(g)) overlap++;
  return (2 * overlap) / (ba.size + bb.size);
}

/**
 * Returns the items whose title resembles `query`, best match first.
 * Used by the new-wiki and new-page forms to warn about likely duplicates.
 *
 * @example
 * findSimilarTitles("one pice", serials, (s) => s.title); // [{ item: onePiece, score: 0.8 }]
 */
export function findSimilarTitles<T>(
  query: string,
  items: T[],
  getTitle: (item: T) => string,
  options: { threshold?: number; limit?: number } = {},
): { item: T; score: number }[] {
  const { threshold = 0.5, limit = 3 } = options;
  if (normalizeTitle(query).length < 2) return [];
  return items
    .map((item) => ({ item, score: titleSimilarity(query, getTitle(item)) }))
    .filter((m) => m.score >= threshold)
    .sort((x, y) => y.score - x.score)
    .slice(0, limit);
}
