"use client";

import { useState } from "react";
import type { ReactNode } from "react";
import Link from "next/link";
import {
  FilePenLine,
  ChevronLeft,
  ChevronRight,
  Folder,
  FileText,
} from "lucide-react";
import { Text } from "@/components/ui/Text";
import { Button } from "@/components/ui/Button";
import { Input } from "@/components/ui/Input";
import { MarkdownRenderer } from "@/components/ui/MarkdownRenderer";
import {
  WikiPageRefsProvider,
  useWikiPageRefs,
} from "@/contexts/WikiPageRefsContext";
import { hidePlaceholderRows } from "@/lib/infobox-rows";
import { PageInfobox } from "./PageInfobox";
import { SuggestionForm } from "./SuggestionForm";
import type { ChapterData } from "./types";
import type { SuggestionStatus } from "@/types";

type MyPageSuggestion = {
  id: number;
  status: SuggestionStatus;
  reviewNote: string | null;
  createdAt: Date;
  targetChapterName: string;
  proposedContent: string | null;
  proposedInfoboxContent: string | null;
} | null;

/**
 * All data needed to render the suggestion form and status banner for
 * authenticated non-admin users. Grouped to avoid a sprawling flat props list.
 * Omit this prop entirely for anonymous or admin users.
 */
type SuggestionContext = {
  /** True when the viewer is an admin - hides the suggest button and status banner. */
  isAdmin: boolean;
  /** All chapters for the "Writing as of:" selector. */
  allChapters: ChapterData[];
  /** The chapter the user is currently reading up to. */
  readingChapterId: number | null;
  /** Wiki pages for `[[Page]]` autocomplete in the editor. */
  wikiPagesList: { name: string; slug: string; introIdx?: number | null }[];
  /** Chapters for `[[Chapter:Name]]` autocomplete. */
  wikiChaptersList: { name: string; idx: number }[];
  /** All of the current user's suggestions for this page, most recent first. */
  myPageSuggestions: MyPageSuggestion[];
};

type PageReadViewProps = {
  /** Slug of the parent serial, used to resolve wiki links. */
  serialSlug: string;
  /** The page's title at the reader's cutoff, shown at the top of the infobox. */
  pageTitle: string;
  /** The page's merged body content at the reader's cutoff. */
  content: string;
  /** Chapter idx the body content was last updated at, used to pre-fill the suggestion form. */
  contentLastUpdatedChapterIdx: number | null;
  /** Merged infobox content at the reader's cutoff. Empty string when the page has no infobox content. */
  infoboxContent: string;
  /** Chapter idx the infobox content was last updated at, used to pre-fill the suggestion form. */
  infoboxLastUpdatedChapterIdx: number | null;
  /** URL of the infobox cover image, or null when absent. */
  floaterImageUrl: string | null;
  /** Sub-pages active at the reader's chapter cutoff. `hasChildren` drives folder vs. document icon. */
  childPages: {
    id: number;
    name: string;
    slug: string;
    title: string;
    hasChildren: boolean;
  }[];
  /** DB id of this page, used for linking to the new-page form and suggestion submission. */
  pageId: number;
  /** slug → title map passed to MarkdownRenderer so `[[slug]]` links show the correct title. */
  pageTitles?: Record<string, string>;
  /** Chapter display name → idx map for resolving `[[Chapter:Name]]` links. */
  wikiChapters?: Record<string, number>;
  /** The serial's chapter type (e.g. `"Chapter"`, `"Episode"`). */
  chapterType?: string;
  /**
   * When provided, the authenticated non-admin suggestion flow is enabled -
   * shows a "Suggest an edit" icon button, status banner, and inline form.
   * Omit for anonymous users or when the page is rendered in edit mode.
   */
  suggestionContext?: SuggestionContext;
  /** Optional element rendered next to the "Sub-pages" heading, visible only on hover. */
  subPagesAdornment?: ReactNode;
  /** Display name of the reader's current chapter, used in the empty-content message. */
  readingChapterName?: string;
  /**
   * Serial home page: top-level sub-pages render as category cards instead of a list.
   * @default false
   */
  isHomePage?: boolean;
  /**
   * Whether the page has a body version at any chapter. When the body is empty
   * this means a later version exists; only resolved for admins.
   * @default false
   */
  hasLaterContent?: boolean;
  /** Opens the editor to fill an empty body. Provided for admins only. */
  onWriteContent?: () => void;
  /** Prefix for reference anchor ids, needed when a second view is on the same page. */
  refIdPrefix?: string;
};

type SubPageListProps = {
  /** Sub-pages to render, with `hasChildren` flag for folder vs. document icon. */
  childPages: {
    id: number;
    name: string;
    slug: string;
    title: string;
    hasChildren: boolean;
  }[];
  /** Serial slug used to build hrefs. */
  serialSlug: string;
  /** Case-insensitive substring filter applied to page titles. */
  search: string;
};

/**
 * Renders sub-pages as a responsive multi-column grid: sub-categories (hasChildren=true)
 * first with a folder icon, then leaf pages with a document icon. Each group keeps the
 * alphabetical order from the DAL and is filtered by the search string before rendering.
 *
 * @example
 * <SubPageList childPages={childPages} serialSlug="one-piece" search="" />
 */
function SubPageList(props: SubPageListProps) {
  const { childPages, serialSlug, search } = props;
  const needle = search.toLowerCase();
  const filtered = needle
    ? childPages.filter((p) => p.title.toLowerCase().includes(needle))
    : childPages;

  const categories = filtered.filter((p) => p.hasChildren);
  const leaves = filtered.filter((p) => !p.hasChildren);
  const ordered = [...categories, ...leaves];

  if (filtered.length === 0) {
    return (
      <Text muted className="text-sm px-3 py-2">
        No sub-pages match your search.
      </Text>
    );
  }

  return (
    <ul className="grid grid-cols-1 gap-x-2 p-1 sm:grid-cols-2 lg:grid-cols-3">
      {ordered.map((child) => (
        <li key={child.id}>
          <Link
            href={`/${serialSlug}/${child.slug}`}
            className="flex items-center gap-2 rounded px-2 py-1.5 text-sm hover:bg-muted transition-colors"
          >
            {child.hasChildren ? (
              <Folder className="size-3.5 shrink-0 text-muted-foreground" />
            ) : (
              <FileText className="size-3.5 shrink-0 text-muted-foreground" />
            )}
            {child.title}
          </Link>
        </li>
      ))}
    </ul>
  );
}

type CategoryCardsProps = {
  /** Top-level pages to show as cards. Categories (pages with children) come first. */
  childPages: PageReadViewProps["childPages"];
  /** Serial slug used to build page hrefs. */
  serialSlug: string;
};

/**
 * Card grid of top-level pages, so new readers on the serial home see where to start.
 *
 * @example
 * <CategoryCards childPages={childPages} serialSlug="one-piece" />
 */
function CategoryCards(props: CategoryCardsProps) {
  const { childPages, serialSlug } = props;
  const ordered = [
    ...childPages.filter((p) => p.hasChildren),
    ...childPages.filter((p) => !p.hasChildren),
  ];
  return (
    <ul className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
      {ordered.map((child) => (
        <li key={child.id}>
          <Link
            href={`/${serialSlug}/${child.slug}`}
            className="flex items-center gap-3 rounded-lg border border-border px-4 py-3 hover:bg-muted transition-colors"
          >
            {child.hasChildren ? (
              <Folder className="size-5 shrink-0 text-muted-foreground" />
            ) : (
              <FileText className="size-5 shrink-0 text-muted-foreground" />
            )}
            <Text as="span" className="font-medium truncate">
              {child.title}
            </Text>
          </Link>
        </li>
      ))}
    </ul>
  );
}

type RefAwareMarkdownProps = {
  /** Stable key identifying this section in the global refs registry (e.g. `"section-42"`). */
  sectionKey: string;
  /** Raw markdown to render; scanned for `{{ref|token}}` to register with the refs context. */
  markdown: string;
  serialSlug?: string;
  pageTitles?: Record<string, string>;
  chapterType?: string;
  wikiChapters?: Record<string, number>;
  refIdPrefix?: string;
};

/**
 * Registers this section's ref tokens with `WikiPageRefsProvider` and renders the
 * markdown with globally consistent reference ordinals.
 *
 * @example
 * <RefAwareMarkdown sectionKey="section-42" markdown={section.content} serialSlug="one-piece" />
 */
function RefAwareMarkdown(props: RefAwareMarkdownProps) {
  const { sectionKey, markdown, ...rest } = props;
  const { ordinalMap, quotesMap } = useWikiPageRefs(sectionKey, markdown);
  return (
    <MarkdownRenderer
      refOrdinalMap={ordinalMap}
      refQuotesMap={quotesMap}
      {...rest}
    >
      {markdown}
    </MarkdownRenderer>
  );
}

type InfoboxFieldsProps = {
  /** The full infobox markdown, including placeholder rows. */
  markdown: string;
  /** `markdown` without its placeholder rows; equal to it when there are none. */
  filteredMarkdown: string;
  serialSlug: string;
  pageTitles?: Record<string, string>;
  chapterType?: string;
  wikiChapters?: Record<string, number>;
  refIdPrefix?: string;
};

/**
 * Infobox rows with a toggle for the hidden placeholder ones. Owns the toggle
 * state and always registers refs from the full markdown, so toggling neither
 * re-renders the article body nor renumbers its references.
 */
function InfoboxFields(props: InfoboxFieldsProps) {
  const { markdown, filteredMarkdown, ...rest } = props;
  const [showAllRows, setShowAllRows] = useState(false);
  const { ordinalMap, quotesMap } = useWikiPageRefs("infobox", markdown);
  const visibleMarkdown = showAllRows ? markdown : filteredMarkdown;

  return (
    <>
      {visibleMarkdown && (
        // The paragraph rules pair up the Fields editor's format, a bold-only
        // label paragraph followed by a value paragraph. Tables don't use them.
        <div className="[&_p]:mb-1 [&_p:has(>strong:only-child)]:mt-3 [&_p:has(>strong:only-child)]:mb-0.5 [&_p:has(>strong:only-child)]:text-xs [&_p:has(>strong:only-child)]:uppercase [&_p:has(>strong:only-child)]:tracking-wide [&_p:has(>strong:only-child)]:text-muted-foreground [&>div>p:first-child]:mt-0">
          <MarkdownRenderer
            infobox
            refOrdinalMap={ordinalMap}
            refQuotesMap={quotesMap}
            {...rest}
          >
            {visibleMarkdown}
          </MarkdownRenderer>
        </div>
      )}
      {filteredMarkdown !== markdown && (
        <Button
          variant="ghost"
          size="sm"
          className="w-full text-xs text-muted-foreground"
          aria-expanded={showAllRows}
          onClick={() => setShowAllRows((v) => !v)}
        >
          {showAllRows ? "Hide empty rows" : "Show all rows"}
        </Button>
      )}
    </>
  );
}

/**
 * Read-mode layout for a wiki page: infobox floater, body content, and child page list.
 * Authenticated non-admins see a FilePenLine icon on hover over the body to open the
 * inline suggestion form. Multiple past suggestions can be browsed via prev/next navigation.
 *
 * @example
 * <PageReadView
 *   serialSlug="one-piece"
 *   pageTitle="Monkey D. Luffy"
 *   content="..."
 *   contentLastUpdatedChapterIdx={1}
 *   infoboxContent="**Age:** 19"
 *   infoboxLastUpdatedChapterIdx={1}
 *   floaterImageUrl="https://..."
 *   childPages={[]}
 *   pageId={42}
 * />
 */
export function PageReadView(props: PageReadViewProps) {
  const {
    serialSlug,
    pageTitle,
    content,
    contentLastUpdatedChapterIdx,
    infoboxContent,
    infoboxLastUpdatedChapterIdx,
    floaterImageUrl,
    childPages,
    pageId,
    pageTitles,
    wikiChapters,
    chapterType,
    suggestionContext,
    subPagesAdornment,
    readingChapterName,
    isHomePage = false,
    hasLaterContent = false,
    onWriteContent,
    refIdPrefix,
  } = props;

  const chapterLabel = (chapterType ?? "chapter").toLowerCase();
  const progressLabel = readingChapterName
    ? `${chapterLabel} ${readingChapterName}`
    : `your current ${chapterLabel}`;
  const browseHint =
    childPages.length > 0
      ? " Move your progress forward or browse the pages below."
      : " Move your progress forward to see more.";

  const [showSuggestionForm, setShowSuggestionForm] = useState(false);
  const [showSuggestionDetail, setShowSuggestionDetail] = useState(false);
  const [selectedSuggestionIdx, setSelectedSuggestionIdx] = useState(0);
  const [subPageSearch, setSubPageSearch] = useState("");

  const filteredInfoboxContent = hidePlaceholderRows(infoboxContent);
  const hasFloaterContent = !!(floaterImageUrl || filteredInfoboxContent);

  // Build the global ref ordering: infobox first, then body content.
  const refsOrderedSections = [
    { key: "infobox", markdown: hasFloaterContent ? infoboxContent : "" },
    { key: "content", markdown: content ?? "" },
  ];
  const refsOrderedSectionKeys = refsOrderedSections.map((s) => s.key);

  const showSuggestButton =
    !!suggestionContext && !suggestionContext.isAdmin && !showSuggestionForm;

  const allSuggestions = suggestionContext?.myPageSuggestions ?? [];
  const totalSuggestions = allSuggestions.length;
  const currentSuggestion =
    totalSuggestions > 0
      ? (allSuggestions[selectedSuggestionIdx] ?? null)
      : null;

  // Prev/next pager shown when the user has submitted multiple suggestions.
  const suggestionPager =
    totalSuggestions > 1 ? (
      <div className="flex items-center gap-1 shrink-0">
        <Text as="span" className="text-xs text-muted-foreground">
          {selectedSuggestionIdx + 1} of {totalSuggestions}
        </Text>
        <Button
          variant="ghost"
          size="icon-xs"
          onClick={() => {
            setSelectedSuggestionIdx((i) => i - 1);
          }}
          disabled={selectedSuggestionIdx === 0}
        >
          <ChevronLeft />
          <span className="sr-only">Previous suggestion</span>
        </Button>
        <Button
          variant="ghost"
          size="icon-xs"
          onClick={() => {
            setSelectedSuggestionIdx((i) => i + 1);
          }}
          disabled={selectedSuggestionIdx === totalSuggestions - 1}
        >
          <ChevronRight />
          <span className="sr-only">Next suggestion</span>
        </Button>
      </div>
    ) : null;

  // Status banner for pending/approved/rejected suggestions.
  const suggestionStatusBanner = (() => {
    if (!currentSuggestion || suggestionContext?.isAdmin) return null;
    const { status, reviewNote } = currentSuggestion;
    if (status === "pending") {
      const hasChanges =
        !!currentSuggestion.proposedContent ||
        !!currentSuggestion.proposedInfoboxContent;
      return (
        <Text
          as="div"
          className="rounded-md border border-border bg-muted/40 px-4 py-3 text-sm text-muted-foreground"
        >
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <Text as="span">Your suggestion is pending admin review.</Text>
              {suggestionPager}
            </div>
            {hasChanges && (
              <Button
                variant="ghost"
                className="h-auto px-2 py-1 text-xs shrink-0"
                onClick={() => setShowSuggestionDetail((v) => !v)}
              >
                {showSuggestionDetail ? "Hide" : "View your suggestion"}
              </Button>
            )}
          </div>
          {showSuggestionDetail && hasChanges && (
            <div className="mt-3 flex flex-col gap-3 border-t border-border pt-3">
              <Text className="text-xs font-medium uppercase tracking-wide text-muted-foreground">
                Writing as of {currentSuggestion.targetChapterName}
              </Text>
              {currentSuggestion.proposedContent && (
                <div className="flex flex-col gap-1">
                  <Text className="text-xs font-medium">Body</Text>
                  <div className="rounded border border-border bg-background p-3 text-xs overflow-auto">
                    <MarkdownRenderer serialSlug={serialSlug} sm>
                      {currentSuggestion.proposedContent}
                    </MarkdownRenderer>
                  </div>
                </div>
              )}
              {currentSuggestion.proposedInfoboxContent && (
                <div className="flex flex-col gap-1">
                  <Text className="text-xs font-medium">Infobox</Text>
                  <div className="rounded border border-border bg-background p-3 text-xs overflow-auto">
                    <MarkdownRenderer sm serialSlug={serialSlug}>
                      {currentSuggestion.proposedInfoboxContent}
                    </MarkdownRenderer>
                  </div>
                </div>
              )}
            </div>
          )}
        </Text>
      );
    }
    if (status === "approved") {
      return (
        <Text
          as="div"
          className="rounded-md border border-green-500/30 bg-green-50/50 dark:bg-green-950/20 px-4 py-3 text-sm text-green-700 dark:text-green-400"
        >
          <div className="flex items-center justify-between gap-2">
            <Text as="span">
              Your suggestion was approved and applied to the page.
            </Text>
            {suggestionPager}
          </div>
        </Text>
      );
    }
    if (status === "rejected") {
      return (
        <Text
          as="div"
          className="rounded-md border border-destructive/30 bg-destructive/5 px-4 py-3 text-sm text-destructive"
        >
          <div className="flex items-center justify-between gap-2">
            <Text as="span">Your suggestion was not accepted.</Text>
            {suggestionPager}
          </div>
          {reviewNote && (
            <Text as="span" muted className="block mt-1">
              Admin note: {reviewNote}
            </Text>
          )}
        </Text>
      );
    }
    return null;
  })();

  const pageKind = isHomePage ? "page" : "category";
  const writeNowButton = onWriteContent && (
    <Button
      type="button"
      variant="link"
      className="h-auto p-0 text-[length:inherit]"
      onClick={onWriteContent}
    >
      Write it now
    </Button>
  );

  // Category pages without an intro render nothing here, so the wrapper is skipped
  // to avoid a blank gap above the sub-pages list.
  const bodyNode = content ? (
    <RefAwareMarkdown
      sectionKey="content"
      markdown={content}
      serialSlug={serialSlug}
      pageTitles={pageTitles}
      chapterType={chapterType}
      wikiChapters={wikiChapters}
      refIdPrefix={refIdPrefix}
    />
  ) : childPages.length === 0 ? (
    <Text muted>
      Nothing has been written on this page as of {progressLabel} yet.
      {browseHint}
      {writeNowButton && (
        <>
          {hasLaterContent && ` The first version starts at a later ${chapterLabel}.`}{" "}
          {writeNowButton}
        </>
      )}
    </Text>
  ) : suggestionContext?.isAdmin ? (
    // Category pages are useful without an intro, so only nudge editors.
    <Text muted className="text-sm">
      {hasLaterContent
        ? `The intro for this ${pageKind} starts at a later ${chapterLabel}, so readers don't see it here.`
        : `This ${pageKind} has no intro yet.`}{" "}
      {writeNowButton}
    </Text>
  ) : null;

  const showSuggestionArea =
    !!suggestionStatusBanner || (showSuggestionForm && !!suggestionContext);

  return (
    <WikiPageRefsProvider
      orderedSectionKeys={refsOrderedSectionKeys}
      initialSections={refsOrderedSections}
    >
      <div className="overflow-hidden">
        {hasFloaterContent && (
          <PageInfobox title={pageTitle} imageUrl={floaterImageUrl}>
            {infoboxContent && (
              <InfoboxFields
                markdown={infoboxContent}
                filteredMarkdown={filteredInfoboxContent}
                serialSlug={serialSlug}
                pageTitles={pageTitles}
                chapterType={chapterType}
                wikiChapters={wikiChapters}
                refIdPrefix={refIdPrefix}
              />
            )}
          </PageInfobox>
        )}

        {(bodyNode || showSuggestButton) && (
          <div className="group mb-6">
            {showSuggestButton && (
              <div className="flex justify-end mb-1 sm:opacity-0 sm:group-hover:opacity-100 sm:focus-within:opacity-100 transition-opacity">
                <Button
                  variant="ghost"
                  size="icon-sm"
                  onClick={() => setShowSuggestionForm(true)}
                >
                  <FilePenLine />
                  <span className="sr-only">Suggest an edit</span>
                </Button>
              </div>
            )}
            {bodyNode}
          </div>
        )}

        {/* Suggestion form or status feedback */}
        {showSuggestionArea && (
          <div className="clear-right mt-4 flex flex-col gap-4">
            {suggestionStatusBanner}

            {showSuggestionForm && suggestionContext && (
              <SuggestionForm
                pageId={pageId}
                allChapters={suggestionContext.allChapters}
                readingChapterId={suggestionContext.readingChapterId}
                wikiPages={suggestionContext.wikiPagesList}
                wikiChapters={suggestionContext.wikiChaptersList}
                chapterType={chapterType}
                serialSlug={serialSlug}
                initialContent={content}
                initialContentLastUpdatedChapterIdx={
                  contentLastUpdatedChapterIdx
                }
                initialInfoboxContent={infoboxContent}
                initialInfoboxLastUpdatedChapterIdx={
                  infoboxLastUpdatedChapterIdx
                }
                onClose={() => setShowSuggestionForm(false)}
              />
            )}
          </div>
        )}

        <div className="clear-right mt-6 pt-6 border-t border-border">
          <div className="group flex items-center gap-2 mb-3">
            <Text variant="h3">{isHomePage ? "Browse" : "Sub-pages"}</Text>
            {subPagesAdornment && (
              <span className="opacity-0 group-hover:opacity-100 focus-within:opacity-100 transition-opacity duration-150">
                {subPagesAdornment}
              </span>
            )}
          </div>
          {isHomePage && childPages.length > 0 ? (
            <CategoryCards childPages={childPages} serialSlug={serialSlug} />
          ) : childPages.length > 0 ? (
            <div className="border border-border rounded-lg overflow-hidden max-w-sm">
              <div className="border-b border-border">
                <Input
                  type="search"
                  placeholder="Search sub-pages…"
                  value={subPageSearch}
                  onChange={(e) => setSubPageSearch(e.target.value)}
                  className="border-0 rounded-none focus-visible:ring-0 focus-visible:ring-offset-0 h-8 text-sm"
                />
              </div>
              <SubPageList
                childPages={childPages}
                serialSlug={serialSlug}
                search={subPageSearch}
              />
            </div>
          ) : (
            <Text muted className="text-sm">
              No sub-pages yet.
            </Text>
          )}
          {suggestionContext?.isAdmin && (
            <Link
              href={`/${serialSlug}/new?parentPageId=${pageId}`}
              className="mt-3 text-sm text-primary hover:underline inline-block"
            >
              + New page
            </Link>
          )}
        </div>
      </div>
    </WikiPageRefsProvider>
  );
}
