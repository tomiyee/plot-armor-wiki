/**
 * The possible lifecycle states of a user suggestion (page or synopsis).
 * Mirrors the Drizzle `text({ enum })` columns on `pageSuggestions.status`
 * and `chapterSynopsisSuggestions.status`.
 */
export type SuggestionStatus = "pending" | "approved" | "rejected";

// ── DAL return types ─────────────────────────────────────────────────────────
// One named type per distinct object shape returned by a DAL function.
// Exported from here so both the DAL (`src/data/`) and UI code import from one place.

/** Minimal serial fields — enough to render navigation and scope all /{serial}/… routes. */
export type SerialRow = {
  /** DB primary key. */
  id: number;
  /** Display title shown in the navbar and serial home page. */
  title: string;
  /** URL-safe slug used in all /{serial}/… routes. */
  slug: string;
  /** CDN URL for the serial's splash artwork; null when not uploaded. */
  splashArtUrl: string | null;
  /** Terminology for an individual chapter (e.g. "Episode" for anime, "Issue" for comics). */
  chapterType: "Chapter" | "Episode" | "Issue" | "Part";
  /** Terminology for a volume grouping (e.g. "Season" for anime, "Arc" for manga). */
  volumeType: "Volume" | "Season" | "Arc" | "Book";
};

/** A volume row scoped to the fields used by the chapter selector and TOC sidebar. */
export type VolumeRow = {
  /** DB primary key. */
  id: number;
  /** Human-readable name shown in the chapter selector accordion header (e.g. "Season 1"). */
  displayName: string;
  /** 1-based ordering integer within the serial; drives sort order in the selector. */
  idx: number;
  /** FK to the owning serial. */
  serialId: number;
};

/** Minimal volume fields returned by `fetchVolumeById` for chapter link previews. */
export type VolumeDisplayInfo = Pick<VolumeRow, "displayName">;

/**
 * A chapter row scoped to the fields used by the chapter selector and cutoff comparisons.
 * Previously exported as `ChapterData` from `@/types` — the two types are identical;
 * `ChapterRow` is the canonical name going forward.
 */
export type ChapterRow = {
  /** DB primary key; stored in the progress cookie to identify the reader's position. */
  id: number;
  /** Human-readable name shown in the chapter selector (e.g. "Episode 5"). */
  displayName: string;
  /** Global ordering integer; compared against `introChapterId.idx` for spoiler filtering. */
  idx: number;
  /** FK to the parent volume, used to group chapters under accordion headers. */
  volumeId: number;
};

/** Minimal chapter fields returned by `fetchChapterById` for spoiler-gate rendering. */
export type ChapterDisplayInfo = Pick<ChapterRow, "displayName" | "idx">;

/** Paired volumes and chapters for a serial, ready to pass to `<ChapterSelector>` and `<SerialTOCDrawer>`. */
export type SerialVolumesAndChapters = {
  volumeList: VolumeRow[];
  chapterList: ChapterRow[];
};

/** Resolved chapter cutoff for the current reader, derived from their progress cookie. */
export type ChapterCutoff = {
  /** Global chapter idx used as the upper bound in all chapter-versioned SQL subqueries. */
  cutoffIdx: number;
  /** The chapter DB id the reader is currently at; null when no progress cookie has been written yet. */
  readingChapterId: number | null;
};

/** A page stub with its intro chapter id, for the new-page parent dropdown and collision checks. */
export type SerialPageStub = Pick<WikiPageRow, "id" | "name" | "slug" | "introChapterId">;

/** Minimal page stub — enough to build option lists and wiki-link autocomplete entries. */
export type PageStub = Pick<WikiPageRow, "id" | "name" | "slug">;

/** The parts of a live page's URL, for the sitemap. The home page lives at `/{serialSlug}`. */
export type SitemapPageStub = Pick<WikiPageRow, "slug" | "isHomePage"> & {
  serialSlug: string;
};

/**
 * A parent page stub with routing information, used to render breadcrumb links.
 * `isHomePage` lets the breadcrumb skip the serial home, which the first crumb already covers.
 */
export type ParentPageStub = Pick<WikiPageRow, "id" | "name" | "slug"> & {
  isHomePage: boolean;
};

/** Full wiki page row including soft-delete and idempotency fields. */
export type WikiPageRow = {
  /** DB primary key. */
  id: number;
  /** Canonical (creation-time) name; displayed before any chapter-versioned title revision exists. */
  name: string;
  /** URL-safe slug used in the /{serial}/{slug} route. */
  slug: string;
  /** FK to the owning serial. */
  serialId: number;
  /** FK to the chapter that introduced this page; null for the home page (always visible). */
  introChapterId: number | null;
  /** True only for the one home page per serial, which bypasses spoiler filtering. */
  isHomePage: boolean;
  /** Timestamp set when an admin soft-deletes the page; null while the page is live. */
  deletedAt: Date | null;
  /** Admin-supplied reason recorded alongside the soft-delete timestamp. */
  deletionReason: string | null;
  /** Idempotency token set on the create request to prevent double-inserts on network retry. */
  idempotencyKey: string | null;
};

/** A serial admin record joined with their username, for the admin management panel. */
export type SerialAdminStub = {
  /** Auth.js user id (UUID string). */
  userId: string;
  /** Display username chosen during onboarding; null for accounts that skipped onboarding. */
  username: string | null;
};

/** A soft-deleted page row returned for the admin restore panel. */
export type DeletedPageStub = {
  /** DB primary key. */
  id: number;
  /** Canonical (creation-time) name. */
  name: string;
  /** URL-safe slug. */
  slug: string;
  /** Timestamp when an admin soft-deleted this page. */
  deletedAt: Date;
  /** Admin-supplied reason recorded alongside the soft-delete; null when omitted. */
  deletionReason: string | null;
};

/**
 * A page's merged body content at a given reading position. A page has
 * exactly one body field - there is no longer a per-section structure.
 */
export type PageContentAtIdx = {
  /** Markdown body at the reader's cutoff; empty string when no revision exists yet. */
  content: string;
  /** The chapter idx of the revision that supplied `content`; null when no revision exists. */
  lastUpdatedChapterIdx: number | null;
};

/**
 * A page's merged infobox content + image at a given reading position.
 * "Has an infobox" is derived, not stored: `lastUpdatedChapterIdx !== null`
 * means a revision resolved at or before the cutoff, which only happens when
 * the page has non-empty infobox content or an image at that point in time.
 */
export type PageInfoboxAtIdx = {
  /** Merged infobox markdown at the reader's cutoff; empty string when no revision exists yet. */
  content: string;
  /** CDN URL of the infobox image; null when no image has been set (even if `content` is non-empty). */
  imageUrl: string | null;
  /** The chapter idx of the revision that supplied this data; null when no revision exists (no infobox). */
  lastUpdatedChapterIdx: number | null;
};

/** A child page with its chapter-versioned title and sub-page indicator, for the sub-pages list. */
export type ChildPageStub = {
  /** DB primary key. */
  id: number;
  /** Canonical (creation-time) name; used as fallback when no chapter-versioned title exists. */
  name: string;
  /** URL-safe slug. */
  slug: string;
  /** Chapter-versioned display title at the reader's cutoff; falls back to name. */
  title: string;
  /** True when this page itself has at least one active child at the reader's cutoff. */
  hasChildren: boolean;
};

/** A temporal title entry for the edit-mode titles panel, with a human-readable chapter label. */
export type PageTitleEntry = {
  /** FK to the chapter that introduced this title revision. */
  chapterId: number;
  /** "VolumeName - ChapterName" label for the titles panel dropdown. */
  chapterLabel: string;
  /** The title string at this chapter. */
  title: string;
};

/** A page's redirect revision for the admin "Same as…" panel. */
export type PageRedirectEntry = {
  /** Chapter from which this revision applies. */
  chapterId: number;
  /** "VolumeName - ChapterName" label shown beside the entry. */
  chapterLabel: string;
  /** Surviving page, or null when this revision ends an earlier redirect. */
  targetPageId: number | null;
  /** Surviving page's title at the reader's cutoff; null when `targetPageId` is null. */
  targetTitle: string | null;
};

/** Title entries for a page up to a reading position, paired with the resolved display title. */
export type PageTitlesAtIdx = {
  /** All title entries at or before the reader's cutoff, ordered by chapter idx ascending. */
  entries: PageTitleEntry[];
  /** The title the reader should see: the entry with the highest chapter idx ≤ cutoff. Null when no entry exists. */
  resolvedTitle: string | null;
};

/**
 * An existing page as the new-page form sees it at the reader's cutoff: a
 * possible parent and a possible duplicate.
 */
export type ExistingPageOption = {
  /** DB primary key. */
  id: number;
  /** URL slug within the serial. */
  slug: string;
  /** Current title at the cutoff; null when the page is beyond it, so it can't be shown by mistake. */
  title: string | null;
  /** Names to compare a new page's name against. Never render these: they can include unrevealed names. */
  matchTitles: string[];
  /** Current titles of the page's visible parents. */
  parentTitles: string[];
  /** Chapter the page is introduced in; null for the home page. */
  introChapterId: number | null;
  /** Display name of the intro chapter; null for the home page. */
  introChapterName: string | null;
};

/** All data needed to render the new-page creation form for a serial. */
export type NewPageFormData = {
  volumeList: VolumeRow[];
  chapterList: ChapterRow[];
  /** Live pages ordered by title. Redirected pages are folded into the page they lead to. */
  existingPages: ExistingPageOption[];
};

// ── Navbar / layout types ────────────────────────────────────────────────────

export interface CategoryNavData {
  id: number;
  name: string;
  slug: string;
}

export interface NavbarSerialData {
  serialSlug: string;
  serialTitle: string;
  categories: CategoryNavData[];
  /** True when the current viewer is a serial admin; gates the "+ Page" create option in search. */
  isAdmin: boolean;
}

// ── Display-only narrower types ───────────────────────────────────────────────
// These omit DB-internal fields (e.g. serialId) that UI components don't need.

/**
 * Volume fields needed for display components (chapter selector, TOC sidebar).
 * A `VolumeRow` is always assignable here; use `VolumeRow` at the DAL boundary.
 */
export interface Volume {
  id: number;
  displayName: string;
  idx: number;
}
