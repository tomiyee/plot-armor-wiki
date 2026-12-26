import {
  PG_INT_MAX,
  fetchPageChildPagesAtIdx,
  fetchPageContentAtIdx,
  fetchPageInfoboxAtIdx,
  fetchPageTitleEntriesAtIdx,
  fetchSerialPagesAtIdx,
  resolvePageTitlesAtIdx,
} from "@/data/pages/queries";
import { Box } from "@/components/ui/Box";
import { Text } from "@/components/ui/Text";
import { expandCellLists } from "@/lib/cell-lists";
import type { ChapterRow, SerialRow, WikiPageRow } from "@/types";
import { PageReadView } from "./PageReadView";

type LatestPageViewProps = {
  /** The page to render. */
  page: WikiPageRow;
  /** The serial that owns the page. */
  serial: SerialRow;
  /** All of the serial's chapters, for resolving chapter links. */
  chapters: ChapterRow[];
  /** Display name of the latest chapter the page covers. */
  latestChapterName: string;
  /**
   * Title element. Use "h2" when the page already has its own "h1".
   * @default "h1"
   */
  titleAs?: "h1" | "h2";
};

/**
 * Read-only view of a page at its latest revision, ignoring the reader's cutoff.
 * Contains spoilers: only render it inside `<SpoilerGate>`.
 */
export async function LatestPageView(props: LatestPageViewProps) {
  const {
    page,
    serial,
    chapters,
    latestChapterName,
    titleAs = "h1",
  } = props;

  const [content, infobox, childPages, { resolvedTitle }, serialPages] =
    await Promise.all([
      fetchPageContentAtIdx(page.id, PG_INT_MAX),
      fetchPageInfoboxAtIdx(page.id, PG_INT_MAX),
      fetchPageChildPagesAtIdx(page.id, PG_INT_MAX),
      fetchPageTitleEntriesAtIdx(page.id, PG_INT_MAX),
      fetchSerialPagesAtIdx(serial.id, PG_INT_MAX),
    ]);

  // Send only the titles this content may link to, not the whole serial's
  // future titles. A substring match can include extras but misses none.
  const markdown = expandCellLists(`${infobox.content}\n${content.content}`);
  const linkedPages = serialPages.filter((p) => markdown.includes(p.slug));
  const titles = await resolvePageTitlesAtIdx(
    linkedPages.map((p) => p.id),
    PG_INT_MAX,
  );

  return (
    <Box col className="gap-6">
      <Text variant="h1" as={titleAs}>
        {resolvedTitle ?? page.name}
      </Text>
      <PageReadView
        serialSlug={serial.slug}
        pageId={page.id}
        content={content.content}
        contentLastUpdatedChapterIdx={content.lastUpdatedChapterIdx}
        infoboxContent={infobox.content}
        infoboxLastUpdatedChapterIdx={infobox.lastUpdatedChapterIdx}
        floaterImageUrl={infobox.imageUrl}
        childPages={childPages}
        pageTitles={Object.fromEntries(
          linkedPages.map((p) => [p.slug, titles.get(p.id) ?? p.name]),
        )}
        wikiChapters={Object.fromEntries(
          chapters.map((c) => [c.displayName, c.idx]),
        )}
        chapterType={serial.chapterType}
        readingChapterName={latestChapterName}
        refIdPrefix="latest-"
      />
    </Box>
  );
}
