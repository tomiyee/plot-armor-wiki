import { getSerialVolumesAndChapters } from "@/data/chapters/queries";
import {
  fetchActiveParentIdsAtIdx,
  fetchRevealedTitlesAtIdx,
  getSerialPages,
  resolvePageRedirectsAtIdx,
} from "@/data/pages/queries";
import type { ExistingPageOption, NewPageFormData } from "@/types";

/**
 * Fetches all data needed to render the new-page creation form for a given
 * serial, as seen by a reader at `readingChapterId`.
 *
 * Pages beyond the cutoff are included, because they can still be duplicates,
 * but with a null `title` and no parents. A page that redirects at the cutoff is
 * replaced by its surviving page, which can then be matched by either name.
 */
export async function getNewPageFormData(
  serialId: number,
  readingChapterId: number | null,
): Promise<NewPageFormData> {
  const { volumeList, chapterList } =
    await getSerialVolumesAndChapters(serialId);
  const chapterById = new Map(chapterList.map((c) => [c.id, c]));
  const cutoffIdx =
    readingChapterId !== null
      ? (chapterById.get(readingChapterId)?.idx ?? 0)
      : 0;

  const [pages, titlesById, parentIdsById, redirects] = await Promise.all([
    getSerialPages(serialId),
    fetchRevealedTitlesAtIdx(serialId, cutoffIdx),
    fetchActiveParentIdsAtIdx(serialId, cutoffIdx),
    resolvePageRedirectsAtIdx(serialId, cutoffIdx),
  ]);

  const visiblePages = pages.filter(
    (p) =>
      p.introChapterId === null ||
      (chapterById.get(p.introChapterId)?.idx ?? Infinity) <= cutoffIdx,
  );
  const currentTitleById = new Map(
    visiblePages.map((p) => [p.id, titlesById.get(p.id)?.[0] ?? p.name]),
  );

  const matchTitlesById = new Map<number, string[]>();
  for (const page of visiblePages) {
    const survivingId = redirects.get(page.id) ?? page.id;
    matchTitlesById.set(survivingId, [
      ...(matchTitlesById.get(survivingId) ?? []),
      ...(titlesById.get(page.id) ?? []),
      page.name,
    ]);
  }

  const existingPages = pages
    .filter((p) => !redirects.has(p.id))
    .map((p): ExistingPageOption => {
      const title = currentTitleById.get(p.id) ?? null;
      const parentIds = new Set(
        (parentIdsById.get(p.id) ?? []).map((id) => redirects.get(id) ?? id),
      );
      return {
        id: p.id,
        slug: p.slug,
        title,
        matchTitles: [...new Set(matchTitlesById.get(p.id) ?? [p.name])],
        parentTitles:
          title === null
            ? []
            : [...parentIds].flatMap((id) => currentTitleById.get(id) ?? []),
        introChapterId: p.introChapterId,
        introChapterName:
          p.introChapterId !== null
            ? (chapterById.get(p.introChapterId)?.displayName ?? null)
            : null,
      };
    })
    .sort((a, b) => (a.title ?? "").localeCompare(b.title ?? ""));

  return { volumeList, chapterList, existingPages };
}
