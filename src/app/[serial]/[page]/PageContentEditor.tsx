import { useState, type ReactNode } from "react";
import { Eraser, History } from "lucide-react";
import { cn } from "@/lib/utils";
import { Text } from "@/components/ui/Text";
import { Box } from "@/components/ui/Box";
import { Button } from "@/components/ui/Button";
import { WikiLinkMDEditor } from "@/components/MDEditor/index";
import { InfoIcon } from "@/components/ui/InfoIcon";
import { RemoveRevisionDialog } from "./RemoveRevisionDialog";
import type { ChapterData } from "./types";

type PageContentEditorProps = {
  /** Heading shown above the editor and in the remove-revision dialog title. */
  label: string;
  /**
   * When true, shows the label as a heading with a preview-tooltip info icon (used for the page body).
   * @default false
   */
  isBody?: boolean;
  /** The currently saved content, used as the "current" side of the remove-revision diff. */
  savedContent: string;
  /** The current unsaved draft content for this field. */
  draftContent: string;
  /** Chapter index of the last saved revision, or null if never saved. */
  lastUpdatedIdx: number | null;
  /** The currently selected chapter index for the "writing as of" context. */
  selectedChapterIdx: number | null;
  /** Called with the new markdown string whenever the draft changes. */
  onChange: (val: string) => void;
  /** Slug of the parent serial, used to resolve wiki links. */
  serialSlug: string;
  /** All wiki pages in this serial for `[[Page]]` autocomplete. */
  wikiPages: { name: string; slug: string; introIdx?: number | null }[];
  /** Chapters for `[[Chapter:Name]]` autocomplete in the editor. */
  wikiChapters?: { name: string; idx: number }[];
  /** The serial's chapter type label (e.g. `"Chapter"`). */
  chapterType?: string;
  /**
   * Content from the revision immediately before the selected chapter's revision.
   * Empty string when no prior revision exists. Clicking "Remove revision" loads
   * this value into the draft; saving it triggers the same-as-previous invariant
   * which deletes the current chapter's revision.
   */
  previousRevisionContent: string;
  /** Chapter idx of the revision immediately before the selected chapter's revision, or null when no prior revision exists. */
  previousRevisionChapterIdx: number | null;
  /**
   * Called when the user confirms removing the revision in the dialog. The parent
   * (PageEditor) handles the draft update and any necessary chapter switch.
   */
  onConfirmRemove: () => void;
  /** All chapters in the serial. Used to compute impact range in the remove-revision dialog. */
  allChapters: ChapterData[];
  /**
   * Chapter idx of the next revision strictly after the selected chapter, or null when
   * this is the most recent revision. Forwarded to the remove-revision dialog to show
   * the exact range of chapters that would be affected.
   */
  nextRevisionChapterIdx: number | null;
  /**
   * Editor height in pixels; pass a smaller value for the infobox.
   * @default 300
   */
  height?: number;
  /** Replaces the default markdown editor (e.g. the infobox field form). */
  editor?: ReactNode;
};

/**
 * Editor for a single chapter-versioned page content field (the page body or
 * the infobox content). A status bar states which chapter's revision is being
 * edited (or that saving forks a new one), next to a "Remove revision" action that opens a
 * confirmation dialog showing a side-by-side diff and chapter impact
 * timeline before loading the previous revision into the draft.
 *
 * @example
 * <PageContentEditor
 *   label="Body"
 *   isBody
 *   savedContent="..."
 *   draftContent="..."
 *   lastUpdatedIdx={1}
 *   selectedChapterIdx={3}
 *   onChange={(val) => setDraft(val)}
 *   serialSlug="one-piece"
 *   wikiPages={[{ name: "Luffy", slug: "luffy" }]}
 *   previousRevisionContent="Earlier content"
 *   onConfirmRemove={() => {}}
 *   allChapters={allChapters}
 * />
 */
export function PageContentEditor(props: PageContentEditorProps) {
  const {
    label,
    isBody = false,
    savedContent,
    draftContent,
    lastUpdatedIdx,
    selectedChapterIdx,
    onChange,
    serialSlug,
    wikiPages,
    wikiChapters,
    chapterType,
    previousRevisionContent,
    previousRevisionChapterIdx,
    onConfirmRemove,
    allChapters,
    nextRevisionChapterIdx,
    height = 300,
    editor,
  } = props;

  const [isDialogOpen, setIsDialogOpen] = useState(false);

  function handleConfirmRemove() {
    onConfirmRemove();
    setIsDialogOpen(false);
  }

  const chapterLabel = (idx: number | null) => {
    if (idx === null) return null;
    const ch = allChapters.find((c) => c.idx === idx);
    return ch ? `${ch.volumeName} · ${ch.displayName}` : `Chapter ${idx}`;
  };
  const revisionLabel = chapterLabel(lastUpdatedIdx);
  const targetLabel = chapterLabel(selectedChapterIdx);
  const isRevisionHere =
    lastUpdatedIdx !== null && lastUpdatedIdx === selectedChapterIdx;

  return (
    <Box col className="gap-2">
      {isBody && (
        <Box className="items-center gap-2">
          <Text variant="h3">{label}</Text>
          <InfoIcon contents="This content will appear in preview tooltips when this page is mentioned elsewhere." />
        </Box>
      )}

      <Box
        className={cn(
          "items-center gap-2 rounded-md border px-3 py-1.5 text-sm",
          isRevisionHere
            ? "border-accent bg-accent/40"
            : "border-dashed bg-muted/40",
        )}
      >
        <History size={14} className="shrink-0 text-muted-foreground" />
        <Text as="span" className="min-w-0 flex-1 text-sm text-muted-foreground">
          {lastUpdatedIdx === null ? (
            <>
              No revision yet. Saving creates the first one at{" "}
              <Text as="span" className="text-sm font-medium text-foreground">
                {targetLabel}
              </Text>
              .
            </>
          ) : isRevisionHere ? (
            <>
              Editing the revision at{" "}
              <Text as="span" className="text-sm font-medium text-foreground">
                {revisionLabel}
              </Text>
              .
            </>
          ) : (
            <>
              Inherited from{" "}
              <Text as="span" className="text-sm font-medium text-foreground">
                {revisionLabel}
              </Text>
              . Changes save as a new revision at{" "}
              <Text as="span" className="text-sm font-medium text-foreground">
                {targetLabel}
              </Text>
              .
            </>
          )}
        </Text>
        {lastUpdatedIdx !== null && (
          <Button
            type="button"
            variant="ghost"
            size="xs"
            onClick={() => setIsDialogOpen(true)}
            aria-label={`Remove this ${label.toLowerCase()}'s revision`}
            className="shrink-0 text-muted-foreground hover:text-destructive"
          >
            <Eraser />
            Remove revision
          </Button>
        )}
      </Box>

      {editor ?? (
        <WikiLinkMDEditor
          value={draftContent}
          onChange={(val) => onChange(val ?? "")}
          height={height}
          preview="edit"
          wikiPages={wikiPages}
          serialSlug={serialSlug}
          wikiChapters={wikiChapters}
          chapterType={chapterType}
          maxChapterIdx={selectedChapterIdx}
        />
      )}

      <RemoveRevisionDialog
        isOpen={isDialogOpen}
        onClose={() => setIsDialogOpen(false)}
        onConfirm={handleConfirmRemove}
        sectionName={label}
        currentContent={savedContent}
        previousContent={previousRevisionContent}
        previousRevisionChapterIdx={previousRevisionChapterIdx}
        allChapters={allChapters}
        selectedChapterIdx={lastUpdatedIdx}
        nextRevisionChapterIdx={nextRevisionChapterIdx}
      />
    </Box>
  );
}
