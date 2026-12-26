"use server";

import { getSerialBySlug } from "@/data/serials/queries";
import { getChapterCutoff } from "@/data/chapters/queries";
import { searchPagesByNameAtIdx, resolvePageTitlesAtIdx } from "@/data/pages/queries";

export interface PageSearchResult {
  /** DB primary key. */
  id: number;
  /** Display name used as the search label. */
  name: string;
  /** URL slug for navigation to /{serial}/{slug}. */
  slug: string;
  /**
   * Former title, or title of a page merged into this one, that matched the
   * query. Absent when `name` itself matched.
   */
  previousTitle?: string;
}

/**
 * Returns up to 20 wiki pages in the given serial whose canonical name, or
 * any title revealed by the user's chapter cutoff, matches `query`
 * (case-insensitive substring). Pages that redirect resolve to the surviving page.
 *
 * Returns an empty array when `query` is blank so the caller can skip the
 * round-trip entirely on an empty search box.
 *
 * Pages whose intro chapter is beyond the cutoff are excluded — same spoiler
 * rule used by page rendering.
 *
 * @example
 * const results = await searchPages("my-serial", "luf");
 */
export async function searchPages(
  serialSlug: string,
  query: string,
): Promise<PageSearchResult[]> {
  if (!query.trim()) return [];

  const serial = await getSerialBySlug(serialSlug);
  if (!serial) return [];

  const { cutoffIdx } = await getChapterCutoff(serial.id);

  const rawPages = await searchPagesByNameAtIdx(serial.id, cutoffIdx, query);
  if (rawPages.length === 0) return [];

  const pageIds = rawPages.map((p) => p.id);
  const titleByPageId = await resolvePageTitlesAtIdx(pageIds, cutoffIdx);

  return rawPages.map((p) => {
    // Fall back to pages.name for pages without any pageTitles entry yet.
    const name = titleByPageId.get(p.id) ?? p.name;
    const nameMatched = p.matchedTitles.includes(name);
    return {
      id: p.id,
      name,
      slug: p.slug,
      previousTitle: nameMatched ? undefined : p.matchedTitles[0],
    };
  });
}
