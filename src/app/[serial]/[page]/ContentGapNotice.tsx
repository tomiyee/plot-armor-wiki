import { useState } from "react";
import { TriangleAlert } from "lucide-react";
import { Box } from "@/components/ui/Box";
import { Button } from "@/components/ui/Button";
import { Text } from "@/components/ui/Text";
import { SwitchChapterDialog } from "./SwitchChapterDialog";
import type { ChapterData } from "./types";

type ContentGapNoticeProps = {
  /** Chapter from which readers can open the page. */
  introChapter: ChapterData;
  /** Chapter currently picked in "Content version as of". */
  selectedChapter: ChapterData;
  /** Lowest chapter idx with body content, or null when the page has none. */
  firstContentIdx: number | null;
  /** The admin's own progress; a first version past it is not named. */
  readingCutoffIdx: number | null;
  /** All chapters in the serial, used to name the first version's chapter. */
  allChapters: ChapterData[];
  /** The serial's chapter type (e.g. "Chapter"). */
  chapterType: string;
  /** Category pages may have no body on purpose, so they get no notice then. */
  hasSubPages: boolean;
  /** Whether switching chapters would lose unsaved changes. */
  isDirty: boolean;
  /** Disables the switch button while content is loading. */
  isPending: boolean;
  /** Switches "Content version as of" to the intro chapter. */
  onSwitchToIntro: () => void;
};

/**
 * Warns that readers between the page's intro chapter and its first body version
 * see an empty page, because contributors set the two separately but think of
 * them as one. Once the intro chapter is selected it becomes a writing hint.
 * Renders nothing when there is no gap.
 */
export function ContentGapNotice(props: ContentGapNoticeProps) {
  const {
    introChapter,
    selectedChapter,
    firstContentIdx,
    readingCutoffIdx,
    allChapters,
    chapterType,
    hasSubPages,
    isDirty,
    isPending,
    onSwitchToIntro,
  } = props;
  const [isConfirming, setIsConfirming] = useState(false);

  // An intro past the admin's progress can't be written for without spoilers.
  const isIntroPastCutoff =
    readingCutoffIdx !== null && introChapter.idx > readingCutoffIdx;
  const hasGap =
    firstContentIdx === null
      ? !hasSubPages && selectedChapter.idx >= introChapter.idx
      : firstContentIdx > introChapter.idx;
  if (!hasGap || isIntroPastCutoff) return null;

  const introLabel = `${chapterType} ${introChapter.displayName}`;

  if (selectedChapter.id === introChapter.id) {
    return (
      <Text
        as="div"
        className="rounded-md border border-border bg-muted/40 px-4 py-3 text-sm text-muted-foreground"
      >
        Write what readers know at {introLabel}. Add later details by changing
        &ldquo;Content version as of&rdquo;.
      </Text>
    );
  }

  const firstChapter = allChapters.find((c) => c.idx === firstContentIdx);
  const firstLabel =
    firstChapter &&
    (readingCutoffIdx === null || firstChapter.idx <= readingCutoffIdx)
      ? `${chapterType} ${firstChapter.displayName}`
      : `a later ${chapterType.toLowerCase()}`;

  function handleSwitch() {
    if (isDirty) setIsConfirming(true);
    else onSwitchToIntro();
  }

  function handleConfirm() {
    setIsConfirming(false);
    onSwitchToIntro();
  }

  return (
    <Box
      role="status"
      className="flex-wrap items-center gap-3 rounded-md border border-amber-400/40 bg-amber-50/50 dark:bg-amber-950/20 px-4 py-3 text-amber-700 dark:text-amber-400"
    >
      <TriangleAlert size={16} className="shrink-0" />
      <Text as="span" className="min-w-60 flex-1 text-sm text-inherit">
        {firstContentIdx === null ? (
          <>
            This page has no content yet. If you save the first version at{" "}
            {chapterType} {selectedChapter.displayName}, readers from{" "}
            <strong>{introLabel}</strong> until then see an empty page.
          </>
        ) : (
          <>
            Readers from <strong>{introLabel}</strong> until{" "}
            <strong>{firstLabel}</strong> see this page with no content. Write a
            spoiler-free summary as of {introLabel}?
          </>
        )}
      </Text>
      <Button
        type="button"
        variant="outline"
        size="sm"
        onClick={handleSwitch}
        disabled={isPending}
      >
        Write as of {introLabel}
      </Button>
      <SwitchChapterDialog
        isOpen={isConfirming}
        onConfirm={handleConfirm}
        onCancel={() => setIsConfirming(false)}
      />
    </Box>
  );
}
