"use client";

import { ArrowRight } from "lucide-react";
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
import type { ChapterData } from "./types";

// ── Line diff ──────────────────────────────────────────────────────────────

type LineType = "equal" | "removed" | "added" | "empty";

type DiffRow = {
  left: { text: string; type: LineType };
  right: { text: string; type: LineType };
};

/**
 * LCS-based line diff. Returns aligned row pairs for a side-by-side view.
 * "removed" rows appear only on the left (lines deleted from current);
 * "added" rows appear only on the right (lines present in previous but not current).
 */
function computeLineDiff(current: string, previous: string): DiffRow[] {
  const a = current ? current.split("\n") : [];
  const b = previous ? previous.split("\n") : [];
  const m = a.length;
  const n = b.length;

  const dp = Array.from({ length: m + 1 }, () => new Array(n + 1).fill(0));
  for (let i = 1; i <= m; i++) {
    for (let j = 1; j <= n; j++) {
      dp[i][j] =
        a[i - 1] === b[j - 1]
          ? dp[i - 1][j - 1] + 1
          : Math.max(dp[i - 1][j], dp[i][j - 1]);
    }
  }

  const rows: DiffRow[] = [];
  let i = m;
  let j = n;
  while (i > 0 || j > 0) {
    if (i > 0 && j > 0 && a[i - 1] === b[j - 1]) {
      rows.unshift({
        left: { text: a[i - 1], type: "equal" },
        right: { text: b[j - 1], type: "equal" },
      });
      i--;
      j--;
    } else if (j > 0 && (i === 0 || dp[i][j - 1] >= dp[i - 1][j])) {
      rows.unshift({
        left: { text: "", type: "empty" },
        right: { text: b[j - 1], type: "added" },
      });
      j--;
    } else {
      rows.unshift({
        left: { text: a[i - 1], type: "removed" },
        right: { text: "", type: "empty" },
      });
      i--;
    }
  }
  return rows;
}

// ── Unified diff ───────────────────────────────────────────────────────────

type UnifiedLine = { text: string; type: "equal" | "removed" | "added" };

/** Flattens aligned diff rows into a single-column (unified) line list. */
function toUnifiedLines(rows: DiffRow[]): UnifiedLine[] {
  const lines: UnifiedLine[] = [];
  for (const { left, right } of rows) {
    if (left.type === "equal") lines.push({ text: left.text, type: "equal" });
    else if (left.type === "removed")
      lines.push({ text: left.text, type: "removed" });
    else if (right.type === "added")
      lines.push({ text: right.text, type: "added" });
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

  const selectedChapter = allChapters.find((c) => c.idx === selectedChapterIdx);
  const chapterLabel = selectedChapter
    ? `${selectedChapter.volumeName} · ${selectedChapter.displayName}`
    : selectedChapterIdx !== null
      ? `Chapter ${selectedChapterIdx}`
      : "the selected chapter";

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

  const nextChapter =
    nextRevisionChapterIdx !== null
      ? allChapters.find((c) => c.idx === nextRevisionChapterIdx)
      : null;
  const nextChapterLabel = nextChapter
    ? `${nextChapter.volumeName} · ${nextChapter.displayName}`
    : null;

  const label = (idx: number | null) => {
    if (idx === null) return null;
    const ch = allChapters.find((c) => c.idx === idx);
    return ch ? `${ch.volumeName} · ${ch.displayName}` : `Chapter ${idx}`;
  };
  const lastAffected = affectedChapters[affectedChapters.length - 1];
  const rangeLabel =
    affectedCount <= 1
      ? chapterLabel
      : `${chapterLabel} – ${label(lastAffected.idx)}`;

  const diffLines = toUnifiedLines(
    computeLineDiff(currentContent, previousContent),
  );
  const hasChanges = diffLines.some((l) => l.type !== "equal");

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
                {diffLines.map((line, idx) => (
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
