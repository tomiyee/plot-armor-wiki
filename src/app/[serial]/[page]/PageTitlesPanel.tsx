"use client";

import { useState } from "react";
import { Text } from "@/components/ui/Text";
import { Box } from "@/components/ui/Box";
import { Input } from "@/components/ui/Input";
import { Label } from "@/components/ui/Label";
import { Select } from "@/components/ui/Select";
import { Button } from "@/components/ui/Button";
import { InfoIcon } from "@/components/ui/InfoIcon";
import type { PageTitleEntry, ChapterGroupOption } from "./types";

interface PageTitlesPanelProps {
  /** Draft title revisions to display (saved entries plus staged changes). */
  pageTitleEntries: PageTitleEntry[];
  /** Chapter ids whose entry is a staged (unsaved) add or change. */
  unsavedChapterIds: Set<number>;
  /** Stages a title revision at a chapter; applied on page Save. */
  onAdd: (chapterId: number, title: string) => void;
  /** Stages removal of the title revision at a chapter; applied on page Save. */
  onDelete: (chapterId: number) => void;
  /** Options for the chapter select when adding a new title revision. */
  chapterSelectOptions: ChapterGroupOption[];
  /** Whether the parent editor is pending a transition (disables inputs). */
  isPending: boolean;
}

/**
 * Edit-mode panel for staging chapter-versioned page title revisions.
 * Controlled: changes are drafts owned by `PageEditor` and are only written
 * on page Save, so Discard reverts them.
 *
 * @example
 * <PageTitlesPanel
 *   pageTitleEntries={[{ chapterId: 1, chapterLabel: "Chapter 1", title: "Luffy" }]}
 *   unsavedChapterIds={new Set()}
 *   onAdd={stageTitleAdd}
 *   onDelete={stageTitleDelete}
 *   chapterSelectOptions={[]}
 *   isPending={false}
 * />
 */
export function PageTitlesPanel(props: PageTitlesPanelProps) {
  const {
    pageTitleEntries,
    unsavedChapterIds,
    onAdd,
    onDelete,
    chapterSelectOptions,
    isPending: disabled,
  } = props;
  const [newTitleChapterId, setNewTitleChapterId] = useState<
    number | undefined
  >();
  const [newTitleText, setNewTitleText] = useState<string>("");

  function handleAddTitle() {
    if (newTitleChapterId == null || !newTitleText.trim()) return;
    onAdd(newTitleChapterId, newTitleText.trim());
    setNewTitleText("");
    setNewTitleChapterId(undefined);
  }

  return (
    <Box col className="gap-3 rounded-lg border border-border bg-muted/40 p-4">
      <Box className="items-center gap-2">
        <Text variant="h3">Titles</Text>
        <InfoIcon contents="A page's display name can change over the story. Each revision is shown to readers whose chapter cutoff is at or after the listed chapter. Changes apply when you click Save." />
      </Box>

      {pageTitleEntries.length > 0 ? (
        <ul className="flex flex-col gap-2">
          {pageTitleEntries.map((entry) => (
            <li
              key={entry.chapterId}
              className="flex items-center justify-between gap-3 rounded border border-border bg-card px-3 py-2"
            >
              <div className="flex flex-col min-w-0">
                <Text
                  variant="label"
                  className="text-xs text-muted-foreground uppercase tracking-wide"
                >
                  From {entry.chapterLabel}
                  {unsavedChapterIds.has(entry.chapterId) && " · unsaved"}
                </Text>
                <Text variant="body" as="span" className="font-medium truncate">
                  {entry.title}
                </Text>
              </div>
              <Button
                variant="ghost"
                size="sm"
                onClick={() => onDelete(entry.chapterId)}
                disabled={disabled || pageTitleEntries.length <= 1}
                className="shrink-0 text-red-500 hover:text-red-700 hover:bg-red-50"
              >
                Delete
              </Button>
            </li>
          ))}
        </ul>
      ) : (
        <Text muted className="text-sm">
          No title revisions yet. Add one below.
        </Text>
      )}

      {chapterSelectOptions.length > 0 && (
        <Box className="items-end gap-2 flex-wrap">
          <Box col className="gap-1 flex-1 min-w-40">
            <Label htmlFor="new-title-chapter" className="text-xs">
              Title used from chapter
            </Label>
            <Select<number>
              id="new-title-chapter"
              options={chapterSelectOptions}
              value={newTitleChapterId}
              onChange={setNewTitleChapterId}
              placeholder="Select a chapter…"
              disabled={disabled}
              className="w-full"
            />
          </Box>
          <Box col className="gap-1 flex-2 min-w-48">
            <Label htmlFor="new-title-text" className="text-xs">
              Title
            </Label>
            <Input
              id="new-title-text"
              value={newTitleText}
              onChange={(e) => setNewTitleText(e.target.value)}
              placeholder="Enter title…"
              disabled={disabled}
              onKeyDown={(e) => {
                if (e.key === "Enter") {
                  e.preventDefault();
                  handleAddTitle();
                }
              }}
            />
          </Box>
          <Button
            onClick={handleAddTitle}
            disabled={
              disabled || newTitleChapterId == null || !newTitleText.trim()
            }
            size="sm"
          >
            Add title
          </Button>
        </Box>
      )}
    </Box>
  );
}
