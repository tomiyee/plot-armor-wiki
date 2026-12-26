"use server";

import { getSerialBySlug } from "@/data/serials/queries";
import {
  getChapterBySerialAndIdx,
  getChapterCutoff,
  fetchChapterById,
  fetchChapterSynopsis,
  fetchVolumeById,
} from "@/data/chapters/queries";
import {
  fetchLivePageAtSlug,
  fetchPageById,
  fetchSerialPagesAtIdx,
  fetchPageContentAtIdx,
  fetchPageInfoboxAtIdx,
  resolvePageTitlesAtIdx,
  resolvePageRedirectsAtIdx,
} from "@/data/pages/queries";

export interface WikiLinkPreviewData {
  /** Title at the user's cutoff, or null when the page is hidden. */
  pageName: string | null;
  introChapterName: string | null;
  /** Whether the page is hidden due to the user's chapter cutoff. */
  hidden: boolean;
  /** Page body content. Empty string if none. */
  bodyContent: string;
  /** Floater image URL, or null. */
  floaterImageUrl: string | null;
  /** Merged infobox content, or empty string when absent. */
  infoboxContent: string;
  /**
   * slug → chapter-versioned title at the user's cutoff, for resolving [[slug]]
   * wiki links. Only includes pages visible at the cutoff.
   */
  pageTitles: Record<string, string>;
}

/**
 * Fetches a compact preview of a wiki page for use in hover cards.
 * Respects the user's chapter cutoff cookie - hidden pages return `hidden: true`
 * so the UI can display a spoiler-safe placeholder instead. A page that
 * redirects at the cutoff previews the surviving page, matching where the link goes.
 *
 * Returns `null` when the serial/page cannot be resolved (e.g. a wiki link
 * that points to a page that doesn't exist yet).
 *
 * @example
 * const preview = await getWikiLinkPreview("one-piece", "luffy");
 * if (preview?.hidden) { ... }
 */
export async function getWikiLinkPreview(
  serialSlug: string,
  pageSlug: string,
): Promise<WikiLinkPreviewData | null> {
  const serial = await getSerialBySlug(serialSlug);
  if (!serial) return null;

  const { cutoffIdx } = await getChapterCutoff(serial.id);

  // Deleted pages return null so wiki links pointing to them render as plain text.
  const linkedPage = await fetchLivePageAtSlug(serial.id, pageSlug);
  if (!linkedPage) return null;

  // Resolve intro chapter name (introChapterId is null for the home page).
  const linkedIntroChapter = linkedPage.introChapterId
    ? await fetchChapterById(linkedPage.introChapterId)
    : null;

  // Withhold the title too: it can be a spoiler in itself.
  if (linkedIntroChapter && linkedIntroChapter.idx > cutoffIdx) {
    return {
      pageName: null,
      introChapterName: `${serial.chapterType} ${linkedIntroChapter.displayName}`,
      hidden: true,
      bodyContent: "",
      floaterImageUrl: null,
      infoboxContent: "",
      pageTitles: {},
    };
  }

  const redirects = await resolvePageRedirectsAtIdx(serial.id, cutoffIdx);
  const survivingId = redirects.get(linkedPage.id);
  const survivingPage =
    survivingId !== undefined ? await fetchPageById(survivingId) : undefined;
  const page = survivingPage ?? linkedPage;

  const introChapterRow = !survivingPage
    ? linkedIntroChapter
    : survivingPage.introChapterId
      ? await fetchChapterById(survivingPage.introChapterId)
      : null;
  const introChapterName = introChapterRow
    ? `${serial.chapterType} ${introChapterRow.displayName}`
    : null;

  // Only pages visible at the cutoff, so hidden titles never reach the browser.
  const visiblePages = await fetchSerialPagesAtIdx(serial.id, cutoffIdx);
  const titleByPageId = await resolvePageTitlesAtIdx(
    visiblePages.map((p) => p.id),
    cutoffIdx,
  );
  const resolvedPageTitles: Record<string, string> = Object.fromEntries(
    visiblePages.map((p) => [p.slug, titleByPageId.get(p.id) ?? p.name]),
  );

  const [pageContent, infobox] = await Promise.all([
    fetchPageContentAtIdx(page.id, cutoffIdx),
    fetchPageInfoboxAtIdx(page.id, cutoffIdx),
  ]);

  return {
    pageName: titleByPageId.get(page.id) ?? page.name,
    introChapterName,
    hidden: false,
    bodyContent: pageContent.content,
    floaterImageUrl: infobox.imageUrl,
    infoboxContent: infobox.content,
    pageTitles: resolvedPageTitles,
  };
}

export interface ChapterLinkPreviewData {
  /** Full display name of the chapter (e.g. "Chapter 5"). */
  displayName: string;
  /** Volume this chapter belongs to (e.g. "Volume 1"). */
  volumeName: string;
  /** The chapter type label from the serial (e.g. "Chapter", "Episode"). */
  chapterType: string;
  /** First 200 characters of the chapter synopsis, or empty string. */
  synopsisSnippet: string;
  /** Whether the chapter is beyond the user's reading cutoff. */
  hidden: boolean;
}

/**
 * Fetches a compact preview for a chapter link (`/{serial}/chapter/{idx}`).
 * Respects the user's chapter cutoff - chapters beyond the cutoff return
 * `hidden: true` so the UI can show a spoiler-safe placeholder.
 *
 * Returns `null` when the serial or chapter cannot be resolved.
 *
 * @example
 * const preview = await getChapterLinkPreview("one-piece", 5);
 * if (preview?.hidden) { ... }
 */
export async function getChapterLinkPreview(
  serialSlug: string,
  chapterIdx: number,
): Promise<ChapterLinkPreviewData | null> {
  const serial = await getSerialBySlug(serialSlug);
  if (!serial) return null;

  const { cutoffIdx } = await getChapterCutoff(serial.id);

  const chapter = await getChapterBySerialAndIdx(serial.id, chapterIdx);
  if (!chapter) return null;

  const volume = await fetchVolumeById(chapter.volumeId);
  const hidden = chapter.idx > cutoffIdx;

  if (hidden) {
    return {
      displayName: chapter.displayName,
      volumeName: volume?.displayName ?? "",
      chapterType: serial.chapterType,
      synopsisSnippet: "",
      hidden: true,
    };
  }

  const synopsis = (await fetchChapterSynopsis(chapter.id)) ?? "";
  const synopsisSnippet =
    synopsis.length > 200 ? synopsis.slice(0, 200).trimEnd() + "…" : synopsis;

  return {
    displayName: chapter.displayName,
    volumeName: volume?.displayName ?? "",
    chapterType: serial.chapterType,
    synopsisSnippet,
    hidden: false,
  };
}
