"use client";

import { useMemo } from "react";
import { ArrowRight } from "lucide-react";
import { diffLines } from "diff";
import { cn } from "@/lib/utils";
import { Box } from "@/components/ui/Box";
import { Text } from "@/components/ui/Text";
import { Button } from "@/components/ui/Button";
import {
  Dialog,
  DialogBody,
  DialogClose,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/Dialog";
import { formatChapterLabel, type ChapterData } from "./types";

// ── Unified diff ───────────────────────────────────────────────────────────

type UnifiedLine = { text: string; type: "equal" | "removed" | "added" };

/**
 * Unified line diff of what readers see change: lines only in `current` are
 * "removed", lines only in `previous` are "added".
 */
function computeUnifiedLines(current: string, previous: string): UnifiedLine[] {
  const lines: UnifiedLine[] = [];
  for (const part of diffLines(current, previous)) {
    const type = part.removed ? "removed" : part.added ? "added" : "equal";
    const texts = part.value.replace(/\n$/, "").split("\n");
    for (const text of texts) lines.push({ text, type });
  }
  // Blank context lines add noise to markdown paragraph diffs.
  return lines.filter((l) => l.type !== "equal" || l.text.trim() !== "");
}

type DiffLineProps = {
  /** The diff line to render. */
  line: UnifiedLine;
};

/**
 * One row of the unified diff, tinted by whether it is removed, added or context.
 *
 * @example
 * <DiffLine line={{ text: "**Species**", type: "removed" }} />
 */
function DiffLine(props: DiffLineProps) {
  const { line } = props;
  return (
    <Box
      className={cn(
        "gap-2 px-3 font-mono text-xs leading-5 whitespace-pre-wrap break-all",
        line.type === "removed" &&
          "bg-red-50 text-red-800 dark:bg-red-950/40 dark:text-red-200",
        line.type === "added" &&
          "bg-green-50 text-green-800 dark:bg-green-950/40 dark:text-green-200",
        line.type === "equal" && "text-muted-foreground",
      )}
    >
      <Text as="span" className="w-3 shrink-0 select-none text-xs opacity-60">
        {line.type === "removed" ? "−" : line.type === "added" ? "+" : " "}
      </Text>
      <Text as="span" className="min-w-0 text-xs text-inherit">
        {line.text || " "}
      </Text>
    </Box>
  );
}

type ImpactStepProps = {
  /** Small caption above the chapter label. */
  caption: string;
  /** Chapter label, or a fallback phrase. */
  value: string;
  /** Visual emphasis for the step. */
  tone: "removed" | "result" | "neutral";
};

/**
 * One card in the removal impact summary.
 *
 * @example
 * <ImpactStep caption="Removing revision at" value="Volume 1 · 1.08" tone="removed" />
 */
function ImpactStep(props: ImpactStepProps) {
  const { caption, value, tone } = props;
  return (
    <Box
      col
      flex={1}
      className={cn(
        "min-w-0 gap-0.5 rounded-md border px-3 py-2",
        tone === "removed" &&
          "border-red-200 bg-red-50/60 dark:border-red-900 dark:bg-red-950/30",
        tone === "result" &&
          "border-green-200 bg-green-50/60 dark:border-green-900 dark:bg-green-950/30",
        tone === "neutral" && "bg-muted/30",
      )}
    >
      <Text className="text-xs text-muted-foreground">{caption}</Text>
      <Text className="text-sm font-medium text-foreground">{value}</Text>
    </Box>
  );
}

// ── RemoveRevisionDialog ───────────────────────────────────────────────────

type RemoveRevisionDialogProps = {
  /** Whether the dialog is visible. */
  isOpen: boolean;
  /** Called when the dialog requests closure without confirming. */
  onClose: () => void;
  /** Called when the user confirms the removal. */
  onConfirm: () => void;
  /** Name of the section whose revision is being removed. */
  sectionName: string;
  /**
   * Saved content of the revision at the selected chapter (what is being removed).
   * Shown on the left side of the diff.
   */
  currentContent: string;
  /**
   * Content from the revision immediately prior to the selected chapter (what readers
   * will see after the removal). Shown on the right side of the diff.
   */
  previousContent: string;
  /** Chapter idx of the revision immediately before the selected chapter's revision, or null when no prior revision exists. */
  previousRevisionChapterIdx: number | null;
  /** All chapters in the serial, used to compute impact range and chapter labels. */
  allChapters: ChapterData[];
  /** The idx of the chapter whose revision is being removed. */
  selectedChapterIdx: number | null;
  /**
   * Chapter idx of the next revision strictly after the selected chapter, or null when
   * this is the most recent revision. Used to compute the exact upper bound of the
   * affected chapter range (chapters between selectedChapterIdx and nextRevisionChapterIdx - 1).
   */
  nextRevisionChapterIdx: number | null;
};

/**
 * Confirmation dialog for removing a single chapter revision from a wiki section.
 * Shows a three-step impact summary (removed revision, what the affected
 * chapters fall back to, where the next revision takes over) and a unified
 * line diff of what readers will see change.
 *
 * Confirming loads the previous content into the draft; the actual DB deletion
 * happens when the editor saves (the save action deletes consecutive-duplicate revisions).
 *
 * @example
 * <RemoveRevisionDialog
 *   isOpen={isOpen}
 *   onClose={() => setIsOpen(false)}
 *   onConfirm={() => { onChange(previousContent); setIsOpen(false); }}
 *   sectionName="Summary"
 *   currentContent={section.content}
 *   previousContent={previousRevisionContent}
 *   allChapters={allChapters}
 *   selectedChapterIdx={5}
 * />
 */
export function RemoveRevisionDialog(props: RemoveRevisionDialogProps) {
  const {
    isOpen,
    onClose,
    onConfirm,
    sectionName,
    currentContent,
    previousContent,
    previousRevisionChapterIdx,
    allChapters,
    selectedChapterIdx,
    nextRevisionChapterIdx,
  } = props;

  const chapterLabel =
    formatChapterLabel(allChapters, selectedChapterIdx) ?? "the selected chapter";

  // Affected chapters: from selectedChapterIdx up to (but not including) the next revision.
  // When no next revision exists, all chapters from selectedChapterIdx onwards are affected.
  const affectedChapters =
    selectedChapterIdx !== null
      ? allChapters.filter(
          (c) =>
            c.idx >= selectedChapterIdx &&
            (nextRevisionChapterIdx === null || c.idx < nextRevisionChapterIdx),
        )
      : [];
  const affectedCount = affectedChapters.length;

  const nextChapterLabel = formatChapterLabel(allChapters, nextRevisionChapterIdx);
  const label = (idx: number | null) => formatChapterLabel(allChapters, idx);
  const lastAffected = affectedChapters[affectedChapters.length - 1];
  const rangeLabel =
    affectedCount <= 1
      ? chapterLabel
      : `${chapterLabel} – ${label(lastAffected.idx)}`;

  // The dialog stays mounted while closed; skip the diff until it is shown.
  const unifiedLines = useMemo(
    () => (isOpen ? computeUnifiedLines(currentContent, previousContent) : []),
    [isOpen, currentContent, previousContent],
  );
  const hasChanges = unifiedLines.some((l) => l.type !== "equal");

  return (
    <Dialog isOpen={isOpen} onClose={onClose} popupClassName="sm:max-w-2xl">
      <DialogHeader>
        <DialogTitle>Remove this {sectionName.toLowerCase()} revision?</DialogTitle>
      </DialogHeader>

      <DialogBody>
        <Box col className="gap-5">
          <Box col className="gap-2">
            <Box className="flex-col gap-2 sm:flex-row sm:items-stretch">
              <ImpactStep caption="Removing revision at" value={chapterLabel} tone="removed" />
              <ArrowRight className="hidden shrink-0 self-center text-muted-foreground sm:block" size={16} />
              <ImpactStep
                caption={`${affectedCount} ${affectedCount === 1 ? "chapter" : "chapters"} will show`}
                value={
                  previousRevisionChapterIdx !== null
                    ? `Revision from ${label(previousRevisionChapterIdx)}`
                    : "Nothing (empty)"
                }
                tone="result"
              />
              <ArrowRight className="hidden shrink-0 self-center text-muted-foreground sm:block" size={16} />
              <ImpactStep
                caption="Unchanged from"
                value={nextChapterLabel ?? "No later revision"}
                tone="neutral"
              />
            </Box>
            <Text className="text-xs text-muted-foreground">
              Affects readers at {rangeLabel}. The change applies when you save
              the page.
            </Text>
          </Box>

          <Box col className="gap-2">
            <Text className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
              What readers will see change
            </Text>
            {!hasChanges ? (
              <Text className="text-sm text-muted-foreground italic">
                The previous revision has identical content - no visible change
                to readers.
              </Text>
            ) : (
              <Box col className="max-h-80 overflow-y-auto rounded-md border py-1">
                {unifiedLines.map((line, idx) => (
                  <DiffLine key={idx} line={line} />
                ))}
              </Box>
            )}
          </Box>
        </Box>
      </DialogBody>

      <DialogFooter>
        <DialogClose render={<Button variant="outline" />}>Cancel</DialogClose>
        <Button variant="destructive" onClick={onConfirm}>
          Remove revision
        </Button>
      </DialogFooter>
    </Dialog>
  );
}
