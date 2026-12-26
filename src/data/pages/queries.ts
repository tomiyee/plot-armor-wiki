import { cache } from "react";
import { db } from "@/db/index";
import {
  chapters,
  pages,
  pageTitles,
  pageRelationships,
  pageRedirects,
  pageContentRevisions,
  pageInfoboxContentRevisions,
  serials,
  volumes,
} from "@/db/schema";
import {
  and,
  asc,
  desc,
  eq,
  exists,
  ilike,
  inArray,
  isNotNull,
  isNull,
  lte,
  max,
  min,
  or,
  sql,
} from "drizzle-orm";
import { alias } from "drizzle-orm/pg-core";
import {
  activeRedirectsAtIdx,
  followRedirectChains,
} from "@/lib/page-redirects";
import type {
  PageStub,
  SerialPageStub,
  ParentPageStub,
  WikiPageRow,
  DeletedPageStub,
  PageContentAtIdx,
  PageInfoboxAtIdx,
  ChildPageStub,
  PageTitleEntry,
  PageRedirectEntry,
  PageTitlesAtIdx,
  ChapterDisplayInfo,
  SitemapPageStub,
} from "@/types";

/** PostgreSQL INT4 max — use as cutoffIdx to mean "no chapter cutoff". */
export const PG_INT_MAX = 2_147_483_647;

/**
 * Resolves chapter-versioned display titles for a set of pages at a given reading position.
 *
 * Returns the pageTitles entry whose chapter has the highest idx ≤ cutoffIdx —
 * the name the reader should see at their current position. Pages with no
 * pageTitles row at or before the cutoff are omitted; callers fall back to
 * pages.name.
 */
export async function resolvePageTitlesAtIdx(
  pageIds: number[],
  cutoffIdx: number,
): Promise<Map<number, string>> {
  if (pageIds.length === 0) return new Map();

  const maxIdxSq = db
    .select({
      pageId: pageTitles.pageId,
      maxIdx: max(chapters.idx).as("max_idx"),
    })
    .from(pageTitles)
    .innerJoin(chapters, eq(pageTitles.chapterId, chapters.id))
    .where(
      and(inArray(pageTitles.pageId, pageIds), lte(chapters.idx, cutoffIdx)),
    )
    .groupBy(pageTitles.pageId)
    .as("page_title_max_idx_sq");

  const rows = await db
    .select({ pageId: pageTitles.pageId, title: pageTitles.title })
    .from(pageTitles)
    .innerJoin(chapters, eq(pageTitles.chapterId, chapters.id))
    .innerJoin(
      maxIdxSq,
      and(
        eq(pageTitles.pageId, maxIdxSq.pageId),
        eq(chapters.idx, maxIdxSq.maxIdx),
      ),
    );

  return new Map(rows.map((r) => [r.pageId, r.title]));
}

/**
 * Maps each page that redirects at `cutoffIdx` to the page readers should see
 * instead, with chains (A → B → C) already followed. Pages that don't redirect
 * are absent.
 *
 * Only redirects at or before the cutoff are considered, so a future reveal
 * never influences the result. A redirect whose target is deleted or not yet
 * introduced is ignored, leaving its page readable in its own right.
 *
 * Wrapped in `React.cache()` because the serial layout and the nested page
 * both need it within one request.
 *
 * @example
 * const redirects = await resolvePageRedirectsAtIdx(serial.id, cutoffIdx);
 * const survivingId = redirects.get(page.id) ?? page.id;
 */
export const resolvePageRedirectsAtIdx = cache(
  async function resolvePageRedirectsAtIdx(
    serialId: number,
    cutoffIdx: number,
  ): Promise<Map<number, number>> {
    const rows = await db
      .select({
        pageId: pageRedirects.pageId,
        targetPageId: pageRedirects.targetPageId,
        chapterIdx: chapters.idx,
      })
      .from(pageRedirects)
      .innerJoin(pages, eq(pageRedirects.pageId, pages.id))
      .innerJoin(chapters, eq(pageRedirects.chapterId, chapters.id))
      .where(and(eq(pages.serialId, serialId), lte(chapters.idx, cutoffIdx)));

    const active = activeRedirectsAtIdx(rows, cutoffIdx);
    if (active.size === 0) return active;

    const availableTargets = await db
      .select({ id: pages.id })
      .from(pages)
      .leftJoin(chapters, eq(pages.introChapterId, chapters.id))
      .where(
        and(
          inArray(pages.id, [...active.values()]),
          isNull(pages.deletedAt),
          or(isNull(pages.introChapterId), lte(chapters.idx, cutoffIdx)),
        ),
      );
    const availableIds = new Set(availableTargets.map((p) => p.id));

    return followRedirectChains(
      new Map([...active].filter(([, target]) => availableIds.has(target))),
    );
  },
);

/**
 * Returns a page's own redirect rows up to `cutoffIdx`, ordered by chapter idx,
 * for the admin "Same as…" panel. Target titles are not resolved here.
 */
export async function fetchPageRedirectEntriesAtIdx(
  pageId: number,
  cutoffIdx: number,
): Promise<Omit<PageRedirectEntry, "targetTitle">[]> {
  const rows = await db
    .select({
      chapterId: pageRedirects.chapterId,
      targetPageId: pageRedirects.targetPageId,
      chapterDisplayName: chapters.displayName,
      volumeName: volumes.displayName,
    })
    .from(pageRedirects)
    .innerJoin(chapters, eq(pageRedirects.chapterId, chapters.id))
    .innerJoin(volumes, eq(chapters.volumeId, volumes.id))
    .where(and(eq(pageRedirects.pageId, pageId), lte(chapters.idx, cutoffIdx)))
    .orderBy(asc(chapters.idx));

  return rows.map((r) => ({
    chapterId: r.chapterId,
    chapterLabel: `${r.volumeName} - ${r.chapterDisplayName}`,
    targetPageId: r.targetPageId,
  }));
}

/**
 * Returns the set of page IDs (from `pageIds`) that have at least one active
 * child relationship at `cutoffIdx` — i.e. pages that should render a folder
 * icon rather than a document icon in the sub-pages list.
 *
 * Uses the max-idx pattern: the latest `pageRelationships` revision per
 * (parent, child) pair at or before `cutoffIdx` must have `isActive = true`.
 *
 * Children in `redirectedIds` don't count, since sub-page lists leave them out.
 */
export async function resolveHasChildrenSet(
  pageIds: number[],
  cutoffIdx: number,
  redirectedIds: ReadonlySet<number> = new Set(),
): Promise<Set<number>> {
  if (pageIds.length === 0) return new Set();

  const grandchildRelMaxIdxSq = db
    .select({
      parentPageId: pageRelationships.parentPageId,
      childPageId: pageRelationships.childPageId,
      maxIdx: max(chapters.idx).as("max_idx"),
    })
    .from(pageRelationships)
    .innerJoin(chapters, eq(pageRelationships.chapterId, chapters.id))
    .where(
      and(
        inArray(pageRelationships.parentPageId, pageIds),
        lte(chapters.idx, cutoffIdx),
      ),
    )
    .groupBy(pageRelationships.parentPageId, pageRelationships.childPageId)
    .as("grandchild_rel_max_idx_sq");

  const rows = await db
    .select({
      parentPageId: pageRelationships.parentPageId,
      childPageId: pageRelationships.childPageId,
    })
    .from(pageRelationships)
    .innerJoin(chapters, eq(pageRelationships.chapterId, chapters.id))
    .innerJoin(
      grandchildRelMaxIdxSq,
      and(
        eq(pageRelationships.parentPageId, grandchildRelMaxIdxSq.parentPageId),
        eq(pageRelationships.childPageId, grandchildRelMaxIdxSq.childPageId),
        eq(chapters.idx, grandchildRelMaxIdxSq.maxIdx),
      ),
    )
    .where(
      and(
        inArray(pageRelationships.parentPageId, pageIds),
        eq(pageRelationships.isActive, true),
      ),
    );

  return new Set(
    rows
      .filter((r) => !redirectedIds.has(r.childPageId))
      .map((r) => r.parentPageId),
  );
}

/**
 * Returns the Drizzle subquery for the highest `chapters.idx` ≤ `cutoffIdx`
 * at which a body-content revision exists for `pageId`. Callers join this to
 * `pageContentRevisions` + `chapters` to obtain the chapter-versioned body at
 * the reader's cutoff. Since a page now has a single body field, this
 * resolves to at most one row (unlike the old per-section grouped subquery).
 *
 * Returns a subquery object — callers must await their own `db.select(…).from(…)
 * .innerJoin(sq, …)` call. This keeps the helper composable with different
 * outer SELECT projections.
 *
 * @example
 * const sq = pageContentMaxIdxSq(pageId, cutoffIdx);
 * const [row] = await db
 *   .select({ content: pageContentRevisions.content })
 *   .from(pageContentRevisions)
 *   .innerJoin(chapters, eq(pageContentRevisions.chapterId, chapters.id))
 *   .innerJoin(sq, eq(chapters.idx, sq.maxIdx))
 *   .where(eq(pageContentRevisions.pageId, pageId));
 */
export function pageContentMaxIdxSq(pageId: number, cutoffIdx: number) {
  return db
    .select({ maxIdx: max(chapters.idx).as("max_idx") })
    .from(pageContentRevisions)
    .innerJoin(chapters, eq(pageContentRevisions.chapterId, chapters.id))
    .where(
      and(eq(pageContentRevisions.pageId, pageId), lte(chapters.idx, cutoffIdx)),
    )
    .as("page_content_max_idx_sq");
}

/**
 * Returns the Drizzle subquery for the highest `chapters.idx` ≤ `cutoffIdx`
 * at which an infobox revision exists for `pageId`. Callers join this to
 * `pageInfoboxContentRevisions` + `chapters` to get chapter-versioned infobox
 * content + image at the reader's cutoff.
 *
 * Returns a subquery object — callers must await their own query.
 *
 * @example
 * const sq = pageInfoboxMaxIdxSq(pageId, cutoffIdx);
 * const [row] = await db
 *   .select({ content: pageInfoboxContentRevisions.content })
 *   .from(pageInfoboxContentRevisions)
 *   .innerJoin(chapters, eq(pageInfoboxContentRevisions.chapterId, chapters.id))
 *   .innerJoin(sq, eq(chapters.idx, sq.maxIdx))
 *   .where(eq(pageInfoboxContentRevisions.pageId, pageId));
 */
export function pageInfoboxMaxIdxSq(pageId: number, cutoffIdx: number) {
  return db
    .select({ maxIdx: max(chapters.idx).as("max_idx") })
    .from(pageInfoboxContentRevisions)
    .innerJoin(chapters, eq(pageInfoboxContentRevisions.chapterId, chapters.id))
    .where(
      and(
        eq(pageInfoboxContentRevisions.pageId, pageId),
        lte(chapters.idx, cutoffIdx),
      ),
    )
    .as("page_infobox_max_idx_sq");
}

/**
 * Returns the Drizzle subquery that, for each child of `parentPageId`, finds
 * the highest `chapters.idx` ≤ `cutoffIdx` at which a relationship revision
 * exists. Callers join this to `pageRelationships` + `chapters` to obtain the
 * latest active/inactive state per child at the reader's cutoff.
 *
 * Pass `PG_INT_MAX` as `cutoffIdx` to get the latest state across all chapters
 * (no cutoff), as used in the navbar where spoiler filtering is not applied.
 *
 * @example
 * const sq = childRelMaxIdxSq(homePage.id, cutoffIdx);
 * const rows = await db
 *   .select({ id: pages.id, isActive: pageRelationships.isActive })
 *   .from(pageRelationships)
 *   .innerJoin(pages, eq(pageRelationships.childPageId, pages.id))
 *   .innerJoin(chapters, eq(pageRelationships.chapterId, chapters.id))
 *   .innerJoin(sq, and(eq(pageRelationships.childPageId, sq.childPageId), eq(chapters.idx, sq.maxIdx)))
 *   .where(eq(pageRelationships.parentPageId, homePage.id));
 */
export function childRelMaxIdxSq(parentPageId: number, cutoffIdx: number) {
  return db
    .select({
      childPageId: pageRelationships.childPageId,
      maxIdx: max(chapters.idx).as("max_idx"),
    })
    .from(pageRelationships)
    .innerJoin(chapters, eq(pageRelationships.chapterId, chapters.id))
    .where(
      and(
        eq(pageRelationships.parentPageId, parentPageId),
        lte(chapters.idx, cutoffIdx),
      ),
    )
    .groupBy(pageRelationships.childPageId)
    .as("rel_max_idx_sq");
}

/**
 * Returns all live (non-deleted) pages in the serial visible at `cutoffIdx`: pages
 * with no intro chapter (home page) are always included; others must have been
 * introduced at or before `cutoffIdx`.
 *
 * Does NOT resolve chapter-versioned titles — call `resolvePageTitlesAtIdx`
 * on the returned IDs and fall back to `name` when no title row exists.
 *
 * Includes pages that redirect at the cutoff, because the result also supplies
 * wiki-link display titles. Callers that list pages or offer them in a picker
 * must drop those using `resolvePageRedirectsAtIdx`.
 */
export async function fetchSerialPagesAtIdx(
  serialId: number,
  cutoffIdx: number,
): Promise<(PageStub & { introIdx: number | null; isHomePage: boolean })[]> {
  return db
    .select({
      id: pages.id,
      name: pages.name,
      slug: pages.slug,
      isHomePage: pages.isHomePage,
      introIdx: chapters.idx,
    })
    .from(pages)
    .leftJoin(chapters, eq(pages.introChapterId, chapters.id))
    .where(
      and(
        eq(pages.serialId, serialId),
        isNull(pages.deletedAt),
        or(isNull(pages.introChapterId), lte(chapters.idx, cutoffIdx)),
      ),
    )
    .orderBy(asc(pages.name));
}

/**
 * Returns the active parent pages for `pageId` at `cutoffIdx`: finds the
 * latest `pageRelationships` revision per parent at or before `cutoffIdx`
 * and keeps only those with `isActive = true`.
 *
 * Does NOT resolve chapter-versioned titles — call `resolvePageTitlesAtIdx`
 * on the returned IDs and fall back to `name` when no title row exists.
 */
export async function fetchActiveParentPagesAtIdx(
  pageId: number,
  cutoffIdx: number,
): Promise<ParentPageStub[]> {
  const parentRelMaxIdxSq = db
    .select({
      parentPageId: pageRelationships.parentPageId,
      maxIdx: max(chapters.idx).as("max_idx"),
    })
    .from(pageRelationships)
    .innerJoin(chapters, eq(pageRelationships.chapterId, chapters.id))
    .where(
      and(
        eq(pageRelationships.childPageId, pageId),
        lte(chapters.idx, cutoffIdx),
      ),
    )
    .groupBy(pageRelationships.parentPageId)
    .as("parent_rel_max_idx_sq");

  return db
    .select({
      id: pages.id,
      name: pages.name,
      slug: pages.slug,
      isHomePage: pages.isHomePage,
    })
    .from(pageRelationships)
    .innerJoin(pages, eq(pageRelationships.parentPageId, pages.id))
    .innerJoin(chapters, eq(pageRelationships.chapterId, chapters.id))
    .innerJoin(
      parentRelMaxIdxSq,
      and(
        eq(pageRelationships.parentPageId, parentRelMaxIdxSq.parentPageId),
        eq(chapters.idx, parentRelMaxIdxSq.maxIdx),
      ),
    )
    .where(
      and(
        eq(pageRelationships.childPageId, pageId),
        eq(pageRelationships.isActive, true),
      ),
    );
}

/**
 * Fetches a wiki page by serial id + slug. Returns `undefined` when no page
 * matches, so callers can call `notFound()` immediately.
 *
 * Wrapped in `React.cache()` so `generateMetadata` and the page share one query.
 */
export const fetchPageAtSlug = cache(async function fetchPageAtSlug(
  serialId: number,
  slug: string,
): Promise<WikiPageRow | undefined> {
  const [row] = await db
    .select()
    .from(pages)
    .where(and(eq(pages.serialId, serialId), eq(pages.slug, slug)))
    .limit(1);
  return row;
});

/** Fetches a wiki page by primary key. Applies no spoiler or deletion filter. */
export async function fetchPageById(
  pageId: number,
): Promise<WikiPageRow | undefined> {
  const [row] = await db
    .select()
    .from(pages)
    .where(eq(pages.id, pageId))
    .limit(1);
  return row;
}

/**
 * Fetches the home page row for a serial. Returns `null` when the serial has no
 * home page yet (edge case during serial initialisation).
 */
export async function fetchSerialHomePage(
  serialId: number,
): Promise<WikiPageRow | null> {
  const [row] = await db
    .select()
    .from(pages)
    .where(and(eq(pages.serialId, serialId), eq(pages.isHomePage, true)))
    .limit(1);
  return row ?? null;
}

/**
 * Returns all soft-deleted pages for a serial, ordered newest deletion first.
 * Only call this after confirming the caller is an admin — this function has no
 * auth check itself.
 */
export async function fetchDeletedPages(
  serialId: number,
): Promise<DeletedPageStub[]> {
  const rows = await db
    .select({
      id: pages.id,
      name: pages.name,
      slug: pages.slug,
      deletedAt: pages.deletedAt,
      deletionReason: pages.deletionReason,
    })
    .from(pages)
    .where(and(eq(pages.serialId, serialId), isNotNull(pages.deletedAt)))
    .orderBy(desc(pages.deletedAt));
  return rows.map((r) => ({ ...r, deletedAt: r.deletedAt! }));
}

/**
 * Fetches a page's merged body content at `cutoffIdx` - the highest-idx
 * revision at or before the reader's cutoff, or an empty result when no
 * revision exists yet.
 */
export async function fetchPageContentAtIdx(
  pageId: number,
  cutoffIdx: number,
): Promise<PageContentAtIdx> {
  const maxIdxSq = pageContentMaxIdxSq(pageId, cutoffIdx);

  const [row] = await db
    .select({ content: pageContentRevisions.content, chapterIdx: chapters.idx })
    .from(pageContentRevisions)
    .innerJoin(chapters, eq(pageContentRevisions.chapterId, chapters.id))
    .innerJoin(maxIdxSq, eq(chapters.idx, maxIdxSq.maxIdx))
    .where(eq(pageContentRevisions.pageId, pageId))
    .limit(1);

  return {
    content: row?.content ?? "",
    lastUpdatedChapterIdx: row?.chapterIdx ?? null,
  };
}

/**
 * Returns the lowest chapter idx at which a page has a non-blank body, or null
 * when it has none. Ignores the reader's cutoff, so the result can be a spoiler:
 * fetch it for admins only, and don't name a chapter past their cutoff.
 */
export async function fetchFirstContentChapterIdx(
  pageId: number,
): Promise<number | null> {
  const [row] = await db
    .select({ firstIdx: min(chapters.idx) })
    .from(pageContentRevisions)
    .innerJoin(chapters, eq(pageContentRevisions.chapterId, chapters.id))
    .where(
      and(
        eq(pageContentRevisions.pageId, pageId),
        sql`trim(${pageContentRevisions.content}) <> ''`,
      ),
    );
  return row?.firstIdx ?? null;
}

/**
 * Fetches a page's merged infobox content + image at `cutoffIdx`. "Has an
 * infobox" is derived, not stored: callers should check
 * `lastUpdatedChapterIdx !== null` rather than any structural flag - a
 * revision only exists when the page had non-empty infobox content or an
 * image at some point at or before the cutoff.
 */
export async function fetchPageInfoboxAtIdx(
  pageId: number,
  cutoffIdx: number,
): Promise<PageInfoboxAtIdx> {
  const maxIdxSq = pageInfoboxMaxIdxSq(pageId, cutoffIdx);

  const [row] = await db
    .select({
      content: pageInfoboxContentRevisions.content,
      imageUrl: pageInfoboxContentRevisions.imageUrl,
      chapterIdx: chapters.idx,
    })
    .from(pageInfoboxContentRevisions)
    .innerJoin(chapters, eq(pageInfoboxContentRevisions.chapterId, chapters.id))
    .innerJoin(maxIdxSq, eq(chapters.idx, maxIdxSq.maxIdx))
    .where(eq(pageInfoboxContentRevisions.pageId, pageId))
    .limit(1);

  return {
    content: row?.content ?? "",
    imageUrl: row?.imageUrl ?? null,
    lastUpdatedChapterIdx: row?.chapterIdx ?? null,
  };
}

/**
 * Fetches the active child pages for `parentPageId` at `cutoffIdx`, including
 * chapter-versioned titles and the `hasChildren` flag for folder-icon rendering.
 *
 * Uses the max-idx pattern: the latest relationship revision per child at or
 * before `cutoffIdx` must be `isActive = true` to appear in the result.
 * Soft-deleted child pages, and those that redirect at the cutoff, are excluded.
 */
export async function fetchPageChildPagesAtIdx(
  parentPageId: number,
  cutoffIdx: number,
): Promise<ChildPageStub[]> {
  const relMaxIdxSq = childRelMaxIdxSq(parentPageId, cutoffIdx);

  const childPagesRaw = await db
    .select({
      id: pages.id,
      name: pages.name,
      slug: pages.slug,
      serialId: pages.serialId,
      isActive: pageRelationships.isActive,
    })
    .from(pageRelationships)
    .innerJoin(pages, eq(pageRelationships.childPageId, pages.id))
    .innerJoin(chapters, eq(pageRelationships.chapterId, chapters.id))
    .innerJoin(
      relMaxIdxSq,
      and(
        eq(pageRelationships.childPageId, relMaxIdxSq.childPageId),
        eq(chapters.idx, relMaxIdxSq.maxIdx),
      ),
    )
    .where(
      and(
        eq(pageRelationships.parentPageId, parentPageId),
        isNull(pages.deletedAt),
      ),
    );

  if (childPagesRaw.length === 0) return [];

  const redirects = await resolvePageRedirectsAtIdx(
    childPagesRaw[0].serialId,
    cutoffIdx,
  );
  const redirectedIds = new Set(redirects.keys());
  const activeChildPages = childPagesRaw.filter(
    (r) => r.isActive && !redirectedIds.has(r.id),
  );
  if (activeChildPages.length === 0) return [];

  const childPageIds = activeChildPages.map((r) => r.id);
  const [childTitleMap, hasChildrenSet] = await Promise.all([
    resolvePageTitlesAtIdx(childPageIds, cutoffIdx),
    resolveHasChildrenSet(childPageIds, cutoffIdx, redirectedIds),
  ]);

  return activeChildPages
    .map((r) => ({
      id: r.id,
      name: r.name,
      slug: r.slug,
      title: childTitleMap.get(r.id) ?? r.name,
      hasChildren: hasChildrenSet.has(r.id),
    }))
    .sort((a, b) => a.title.localeCompare(b.title));
}

/**
 * Returns all temporal title entries for a page (no cutoff), ordered by chapter idx.
 * Used by the edit-mode titles panel where admins can see and manage every title revision.
 */
export async function fetchPageTitleEntries(
  pageId: number,
): Promise<PageTitleEntry[]> {
  const rows = await db
    .select({
      chapterId: pageTitles.chapterId,
      title: pageTitles.title,
      chapterDisplayName: chapters.displayName,
      volumeName: volumes.displayName,
    })
    .from(pageTitles)
    .innerJoin(chapters, eq(pageTitles.chapterId, chapters.id))
    .innerJoin(volumes, eq(chapters.volumeId, volumes.id))
    .where(eq(pageTitles.pageId, pageId))
    .orderBy(asc(chapters.idx));

  return rows.map((r) => ({
    chapterId: r.chapterId,
    chapterLabel: `${r.volumeName} - ${r.chapterDisplayName}`,
    title: r.title,
  }));
}

/**
 * Returns the temporal title entries for a page up to `cutoffIdx` AND the resolved
 * display title (the entry with the highest chapter idx ≤ cutoffIdx).
 *
 * `resolvedTitle` is `null` when no title entry exists at or before `cutoffIdx`;
 * callers fall back to `page.name` in that case.
 */
export async function fetchPageTitleEntriesAtIdx(
  pageId: number,
  cutoffIdx: number,
): Promise<PageTitlesAtIdx> {
  const titleMaxIdxSq = db
    .select({ maxIdx: max(chapters.idx).as("max_idx") })
    .from(pageTitles)
    .innerJoin(chapters, eq(pageTitles.chapterId, chapters.id))
    .where(and(eq(pageTitles.pageId, pageId), lte(chapters.idx, cutoffIdx)))
    .as("title_max_idx_sq");

  const [allPageTitleRows, [resolvedTitleRow]] = await Promise.all([
    db
      .select({
        chapterId: pageTitles.chapterId,
        title: pageTitles.title,
        chapterDisplayName: chapters.displayName,
        volumeName: volumes.displayName,
      })
      .from(pageTitles)
      .innerJoin(chapters, eq(pageTitles.chapterId, chapters.id))
      .innerJoin(volumes, eq(chapters.volumeId, volumes.id))
      .where(and(eq(pageTitles.pageId, pageId), lte(chapters.idx, cutoffIdx)))
      .orderBy(asc(chapters.idx)),
    db
      .select({ title: pageTitles.title })
      .from(pageTitles)
      .innerJoin(chapters, eq(pageTitles.chapterId, chapters.id))
      .innerJoin(titleMaxIdxSq, eq(chapters.idx, titleMaxIdxSq.maxIdx))
      .where(eq(pageTitles.pageId, pageId))
      .limit(1),
  ]);

  return {
    entries: allPageTitleRows.map((r) => ({
      chapterId: r.chapterId,
      chapterLabel: `${r.volumeName} - ${r.chapterDisplayName}`,
      title: r.title,
    })),
    resolvedTitle: resolvedTitleRow?.title ?? null,
  };
}

/** Maximum number of rows returned by `searchPagesByNameAtIdx`. */
export const SEARCH_RESULT_LIMIT = 20;

/**
 * Returns up to 20 visible, non-home pages whose canonical name, or any title
 * revealed by `cutoffIdx`, matches `query` (case-insensitive substring). Returns
 * an empty array when `query` is blank so callers can skip the network round-trip.
 *
 * A match on a page that redirects at the cutoff yields the surviving page, once,
 * so a merged subject is found by either name.
 *
 * Spoiler rule: pages with an intro chapter index beyond `cutoffIdx` are excluded
 * (same filter as `fetchSearchablePagesAtIdx`).
 *
 * Does NOT resolve chapter-versioned titles — call `resolvePageTitlesAtIdx` on the
 * returned IDs and fall back to `name` when no title row exists.
 *
 * `matchedTitles` lists the revealed titles that matched: the page's own first,
 * then those of pages redirecting to it, each newest first. A match on the
 * canonical `name` alone is not listed, because that name may never have been
 * revealed as a title and so must not be shown to the reader.
 */
export async function searchPagesByNameAtIdx(
  serialId: number,
  cutoffIdx: number,
  query: string,
): Promise<(PageStub & { matchedTitles: string[] })[]> {
  const trimmed = query.trim();
  if (!trimmed) return [];

  const pattern = `%${trimmed}%`;
  const titleChapters = alias(chapters, "title_chapters");
  const matchingTitles = db
    .select({ pageId: pageTitles.pageId })
    .from(pageTitles)
    .innerJoin(titleChapters, eq(pageTitles.chapterId, titleChapters.id))
    .where(
      and(
        eq(pageTitles.pageId, pages.id),
        lte(titleChapters.idx, cutoffIdx),
        ilike(pageTitles.title, pattern),
      ),
    );

  // The limit applies after redirects are merged, or duplicates would use it up.
  const matches = await db
    .select({ id: pages.id })
    .from(pages)
    .leftJoin(chapters, eq(pages.introChapterId, chapters.id))
    .where(
      and(
        eq(pages.serialId, serialId),
        eq(pages.isHomePage, false),
        isNull(pages.deletedAt),
        or(isNull(pages.introChapterId), lte(chapters.idx, cutoffIdx)),
        or(ilike(pages.name, pattern), exists(matchingTitles)),
      ),
    );
  if (matches.length === 0) return [];

  const redirects = await resolvePageRedirectsAtIdx(serialId, cutoffIdx);
  const survivingIds = new Set(
    matches.map((p) => redirects.get(p.id) ?? p.id),
  );

  const [results, titleRows] = await Promise.all([
    db
      .select({ id: pages.id, name: pages.name, slug: pages.slug })
      .from(pages)
      .where(inArray(pages.id, [...survivingIds]))
      .orderBy(asc(pages.name))
      .limit(SEARCH_RESULT_LIMIT),
    db
      .select({ pageId: pageTitles.pageId, title: pageTitles.title })
      .from(pageTitles)
      .innerJoin(chapters, eq(pageTitles.chapterId, chapters.id))
      .where(
        and(
          inArray(
            pageTitles.pageId,
            matches.map((p) => p.id),
          ),
          lte(chapters.idx, cutoffIdx),
          ilike(pageTitles.title, pattern),
        ),
      )
      .orderBy(desc(chapters.idx)),
  ]);

  return results.map((page) => ({
    ...page,
    matchedTitles: [
      ...titleRows
        .filter((t) => t.pageId === page.id)
        .map((t) => t.title),
      ...titleRows
        .filter((t) => redirects.get(t.pageId) === page.id)
        .map((t) => t.title),
    ],
  }));
}

/**
 * Returns all pages introduced in a specific chapter, ordered by name.
 * Used by the chapter detail page to render the "Introduced in this chapter" list.
 *
 * Title resolution is NOT performed here — call `resolvePageTitlesAtIdx` on the
 * returned IDs to apply chapter-versioned display names.
 */
export async function fetchPagesIntroducedInChapter(
  serialId: number,
  chapterId: number,
): Promise<PageStub[]> {
  return db
    .select({ id: pages.id, name: pages.name, slug: pages.slug })
    .from(pages)
    .where(
      and(eq(pages.serialId, serialId), eq(pages.introChapterId, chapterId)),
    )
    .orderBy(pages.name);
}

/**
 * Like `fetchPageAtSlug` but excludes soft-deleted pages. Use this where a
 * deleted page should be treated as non-existent (e.g. wiki-link hover previews).
 * For page rendering, use `fetchPageAtSlug` so the caller can show a "deleted"
 * notice instead of a 404.
 */
export async function fetchLivePageAtSlug(
  serialId: number,
  slug: string,
): Promise<WikiPageRow | undefined> {
  const [row] = await db
    .select()
    .from(pages)
    .where(
      and(
        eq(pages.serialId, serialId),
        eq(pages.slug, slug),
        isNull(pages.deletedAt),
      ),
    )
    .limit(1);
  return row;
}

/**
 * Returns all non-deleted pages for a serial ordered by name, including their
 * `introChapterId` so callers can apply a chapter cutoff filter client-side or
 * in a subsequent query.
 *
 * Used by the new-page form to populate the parent-page dropdown and the
 * similar-pages warning. Soft-deleted pages are excluded — they are not valid
 * targets for parent assignment or name-collision checks.
 *
 */
export async function getSerialPages(
  serialId: number,
): Promise<SerialPageStub[]> {
  return db
    .select({
      id: pages.id,
      name: pages.name,
      slug: pages.slug,
      introChapterId: pages.introChapterId,
    })
    .from(pages)
    .where(and(eq(pages.serialId, serialId), isNull(pages.deletedAt)))
    .orderBy(asc(pages.name));
}

/**
 * Returns every title revealed by `cutoffIdx` for the serial's live pages,
 * newest first, so a page's first entry is its current title. Pages with no
 * title row by then are absent; callers fall back to `pages.name`.
 *
 * Applies no intro-chapter filter: callers must not show titles of pages that
 * are still beyond the cutoff.
 *
 * @example
 * const titles = await fetchRevealedTitlesAtIdx(serial.id, cutoffIdx);
 * titles.get(erin.id); // ["Erin Solstice", "Erin"]
 */
export async function fetchRevealedTitlesAtIdx(
  serialId: number,
  cutoffIdx: number,
): Promise<Map<number, string[]>> {
  const rows = await db
    .select({ pageId: pageTitles.pageId, title: pageTitles.title })
    .from(pageTitles)
    .innerJoin(pages, eq(pageTitles.pageId, pages.id))
    .innerJoin(chapters, eq(pageTitles.chapterId, chapters.id))
    .where(
      and(
        eq(pages.serialId, serialId),
        isNull(pages.deletedAt),
        lte(chapters.idx, cutoffIdx),
      ),
    )
    .orderBy(desc(chapters.idx));

  const titles = new Map<number, string[]>();
  for (const { pageId, title } of rows) {
    const existing = titles.get(pageId);
    if (existing) existing.push(title);
    else titles.set(pageId, [title]);
  }
  return titles;
}

/**
 * Maps each child page in the serial to the ids of its active parents at
 * `cutoffIdx`. The bulk counterpart of `fetchActiveParentPagesAtIdx`, for lists
 * that would otherwise run one query per page.
 *
 * Parent ids are unfiltered: they may be deleted, redirected, or not yet
 * introduced at the cutoff.
 *
 * @example
 * const parents = await fetchActiveParentIdsAtIdx(serial.id, cutoffIdx);
 * parents.get(erin.id); // [characters.id]
 */
export async function fetchActiveParentIdsAtIdx(
  serialId: number,
  cutoffIdx: number,
): Promise<Map<number, number[]>> {
  const latest = await db
    .selectDistinctOn(
      [pageRelationships.childPageId, pageRelationships.parentPageId],
      {
        childPageId: pageRelationships.childPageId,
        parentPageId: pageRelationships.parentPageId,
        isActive: pageRelationships.isActive,
      },
    )
    .from(pageRelationships)
    .innerJoin(pages, eq(pageRelationships.childPageId, pages.id))
    .innerJoin(chapters, eq(pageRelationships.chapterId, chapters.id))
    .where(and(eq(pages.serialId, serialId), lte(chapters.idx, cutoffIdx)))
    .orderBy(
      asc(pageRelationships.childPageId),
      asc(pageRelationships.parentPageId),
      desc(chapters.idx),
    );

  const parents = new Map<number, number[]>();
  for (const { childPageId, parentPageId, isActive } of latest) {
    if (!isActive) continue;
    const existing = parents.get(childPageId);
    if (existing) existing.push(parentPageId);
    else parents.set(childPageId, [parentPageId]);
  }
  return parents;
}

/**
 * Fetches the `serialId` for a page by its primary key. Returns `null` when the
 * page does not exist. Used by auth guards that receive only a `pageId`.
 */
export async function fetchPageSerialId(
  pageId: number,
): Promise<number | null> {
  const [row] = await db
    .select({ serialId: pages.serialId })
    .from(pages)
    .where(eq(pages.id, pageId))
    .limit(1);
  return row?.serialId ?? null;
}

/**
 * Returns visible, non-home pages in a serial at `cutoffIdx`, ordered by name.
 * Excludes the home page and soft-deleted pages. Used by the wiki-link search
 * autocomplete, which lists pages a user can navigate to.
 *
 * Does NOT resolve chapter-versioned titles — call `resolvePageTitlesAtIdx` on
 * the returned IDs and fall back to `name` when no title row exists.
 */
export async function fetchSearchablePagesAtIdx(
  serialId: number,
  cutoffIdx: number,
): Promise<(PageStub & { introIdx: number | null })[]> {
  return db
    .select({
      id: pages.id,
      name: pages.name,
      slug: pages.slug,
      introIdx: chapters.idx,
    })
    .from(pages)
    .leftJoin(chapters, eq(pages.introChapterId, chapters.id))
    .where(
      and(
        eq(pages.serialId, serialId),
        eq(pages.isHomePage, false),
        isNull(pages.deletedAt),
        or(isNull(pages.introChapterId), lte(chapters.idx, cutoffIdx)),
      ),
    )
    .orderBy(asc(pages.name));
}

/**
 * Returns the latest chapter with a body, infobox or title revision for a page,
 * or `null` when it has none. Ignores the reader's cutoff: use it to decide
 * whether spoilers exist, not to pick what to show.
 *
 * Wrapped in `React.cache()` so `generateMetadata` and the page share one query.
 */
export const fetchPageLatestRevisionChapter = cache(
  async function fetchPageLatestRevisionChapter(
    pageId: number,
  ): Promise<ChapterDisplayInfo | null> {
    const revisionChapterIds = [
      pageContentRevisions,
      pageInfoboxContentRevisions,
      pageTitles,
    ].map((table) =>
      inArray(
        chapters.id,
        db
          .select({ chapterId: table.chapterId })
          .from(table)
          .where(eq(table.pageId, pageId)),
      ),
    );
    const [row] = await db
      .select({ displayName: chapters.displayName, idx: chapters.idx })
      .from(chapters)
      .where(or(...revisionChapterIds))
      .orderBy(desc(chapters.idx))
      .limit(1);
    return row ?? null;
  },
);

/**
 * Returns every live page across all serials for the sitemap. Deliberately
 * applies no spoiler filter, so crawlers can find later-chapter pages; it
 * returns slugs only, never titles.
 */
export async function fetchSitemapPages(): Promise<SitemapPageStub[]> {
  return db
    .select({
      serialSlug: serials.slug,
      slug: pages.slug,
      isHomePage: pages.isHomePage,
    })
    .from(pages)
    .innerJoin(serials, eq(pages.serialId, serials.id))
    .where(isNull(pages.deletedAt))
    .orderBy(asc(serials.slug), asc(pages.slug));
}
