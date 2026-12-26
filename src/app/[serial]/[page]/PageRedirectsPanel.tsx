"use client";

import { useState } from "react";
import { Text } from "@/components/ui/Text";
import { Box } from "@/components/ui/Box";
import { Select } from "@/components/ui/Select";
import { Button } from "@/components/ui/Button";
import { InfoIcon } from "@/components/ui/InfoIcon";
import type { PageRedirectEntry } from "@/types";

interface PageRedirectsPanelProps {
  /** Draft redirect revisions (saved entries plus staged changes), ordered by chapter. */
  entries: PageRedirectEntry[];
  /** Chapter ids whose entry is a staged (unsaved) add or change. */
  unsavedChapterIds: Set<number>;
  /** Pages that can be chosen as the surviving page. */
  targetOptions: { id: number; title: string }[];
  /** Display name of the "Writing as of" chapter a new revision is stamped with. */
  chapterLabel: string | null;
  /** Whether an earlier redirect is still in effect, so it can be ended at this chapter. */
  canEndRedirect: boolean;
  /** Stages a redirect at the "Writing as of" chapter, or its end when null. */
  onSet: (targetPageId: number | null) => void;
  /** Stages removal of the revision at a chapter; applied on page Save. */
  onRemove: (chapterId: number) => void;
  /** Whether the parent editor is pending a transition (disables inputs). */
  isPending: boolean;
}

/**
 * Edit-mode panel for declaring that this page turns out to be the same subject
 * as another, from a given chapter on. Controlled: changes are drafts owned by
 * `PageEditor` and are only written on page Save. Cycles are rejected server-side.
 */
export function PageRedirectsPanel(props: PageRedirectsPanelProps) {
  const {
    entries,
    unsavedChapterIds,
    targetOptions,
    chapterLabel,
    canEndRedirect,
    onSet,
    onRemove,
    isPending,
  } = props;
  const [selectedTargetId, setSelectedTargetId] = useState<number | null>(null);
  const disabled = isPending || !chapterLabel;

  // The option list changes with the "Writing as of" chapter, so drop a stale pick.
  const targetId = targetOptions.some((p) => p.id === selectedTargetId)
    ? selectedTargetId
    : null;

  function handleSet() {
    if (targetId === null) return;
    onSet(targetId);
    setSelectedTargetId(null);
  }

  return (
    <Box col className="gap-3 rounded-lg border border-border bg-card p-4">
      <Box className="items-center gap-2">
        <Text variant="h4">Same as…</Text>
        <InfoIcon contents="For two pages revealed to be one subject. From the chosen chapter on, this page redirects to the other and drops out of search and lists. Readers before that chapter still see both pages. If only one page exists, add a new title instead." />
      </Box>
      {chapterLabel && (
        <Text muted className="text-sm">
          {`A new redirect applies from ${chapterLabel} (the "Content version as of" chapter) when you click Save. Content is not merged: write the combined text on the page you redirect to.`}
        </Text>
      )}

      {entries.length > 0 && (
        <ul className="flex flex-col gap-1">
          {entries.map((entry) => (
            <li
              key={entry.chapterId}
              className="flex items-center gap-2 rounded-md bg-muted/50 px-3 py-2 text-sm"
            >
              <Box col className="min-w-0 flex-1">
                <Text as="span" muted className="text-xs">
                  From {entry.chapterLabel}
                  {unsavedChapterIds.has(entry.chapterId) && " · unsaved"}
                </Text>
                <Text as="span" variant="label" className="truncate">
                  {entry.targetPageId === null
                    ? "Separate page again"
                    : `Same as ${entry.targetTitle}`}
                </Text>
              </Box>
              <Button
                type="button"
                variant="ghost"
                size="sm"
                aria-label={`Remove redirect revision from ${entry.chapterLabel}`}
                disabled={isPending}
                onClick={() => onRemove(entry.chapterId)}
                className="shrink-0 text-red-500 hover:bg-red-50 hover:text-red-700"
              >
                Delete
              </Button>
            </li>
          ))}
        </ul>
      )}

      <Box className="flex-wrap items-center gap-2">
        <Select<number>
          options={targetOptions.map((p) => ({ label: p.title, value: p.id }))}
          value={targetId ?? undefined}
          onChange={setSelectedTargetId}
          placeholder="Redirect to a page…"
          className="min-w-40 flex-1"
          disabled={disabled}
        />
        <Button
          type="button"
          size="sm"
          disabled={targetId === null || disabled}
          onClick={handleSet}
        >
          Set redirect
        </Button>
        {canEndRedirect && (
          <Button
            type="button"
            variant="outline"
            size="sm"
            disabled={disabled}
            onClick={() => onSet(null)}
          >
            {`End redirect from ${chapterLabel}`}
          </Button>
        )}
      </Box>
    </Box>
  );
}
