import { findSimilarTitles } from "@/lib/similar-titles";
import type { ExistingPageOption } from "@/types";

export type DuplicateMatch = {
  /** Existing page that resembles the new one. */
  page: ExistingPageOption;
  /**
   * True when a name is the same apart from case, punctuation or a leading
   * article. Always false for pages beyond the cutoff: confirming the exact name
   * of an unread page would be a spoiler.
   */
  isExact: boolean;
};

const MATCH_LIMIT = 5;

/**
 * Returns existing pages that `name` may duplicate, likeliest first and each at
 * most once, however many of its titles match.
 *
 * Literal matches sort before other exact ones, so typing "Innkeeper" puts
 * "Innkeeper" ahead of "[Innkeeper]".
 */
export function findDuplicatePages(
  name: string,
  existingPages: ExistingPageOption[],
): DuplicateMatch[] {
  const literal = name.trim().toLowerCase();
  const candidates = existingPages.flatMap((page) =>
    page.matchTitles.map((title) => ({ page, title })),
  );
  const ranked = findSimilarTitles(name, candidates, (c) => c.title, {
    limit: Infinity,
  })
    .map(({ item, score }) => ({
      page: item.page,
      isExact: score === 1 && item.page.title !== null,
      rank: item.title.toLowerCase() === literal ? 2 : score,
    }))
    .sort((a, b) => b.rank - a.rank);

  const matches = new Map<number, DuplicateMatch>();
  for (const { page, isExact } of ranked) {
    if (matches.size === MATCH_LIMIT) break;
    if (!matches.has(page.id)) matches.set(page.id, { page, isExact });
  }
  return [...matches.values()];
}
