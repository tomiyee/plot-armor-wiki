"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import {
  Accordion,
  AccordionItem,
  AccordionTrigger,
  AccordionContent,
} from "@/components/ui/Accordion";
import { Input } from "@/components/ui/Input";
import { Text } from "@/components/ui/Text";
import { usePersistedStore } from "@/hooks/usePersistedStore";
import { ChapterRow, Volume } from "@/types";
import { cn } from "@/lib/utils";

type SerialTOCProps = {
  /** The serial's database ID, used as the localStorage key namespace. */
  serialId: number;
  /** The serial's URL slug, used to build chapter hrefs. */
  serialSlug: string;
  /** Ordered list of volumes to render as accordion sections. */
  volumes: Volume[];
  /** Map from volume ID to its chapters, used to populate each accordion section. */
  chaptersByVolume: Partial<Record<number, ChapterRow[]>>;
  /** Display label for an individual chapter (e.g. "Chapter", "Episode"). */
  chapterType: string;
  /**
   * The reader's current chapter. Highlighted and scrolled into view; volumes after it start collapsed.
   * @default null
   */
  readingChapterId?: number | null;
  /**
   * Fill a flex-column parent and scroll the volume list beneath a fixed search
   * input. Leave off where an ancestor already scrolls (dialog, mobile drawer).
   * @default false
   */
  fillHeight?: boolean;
};

/**
 * Collapsible table-of-contents listing volumes and their chapters. Collapse
 * state is persisted per-serial via localStorage (same key as SerialEditor),
 * so opening/closing volumes here stays in sync with the editor dialog.
 * Used as the body of the desktop sidebar and the mobile navbar drawer.
 *
 * @example
 * <SerialTOC
 *   serialId={serial.id}
 *   serialSlug="my-serial"
 *   volumes={volumeList}
 *   chaptersByVolume={chaptersByVolume}
 *   chapterType="Chapter"
 * />
 */
export function SerialTOC(props: SerialTOCProps) {
  const {
    serialId,
    serialSlug,
    volumes,
    chaptersByVolume,
    chapterType,
    readingChapterId = null,
    fillHeight = false,
  } = props;

  const [volCollapsed, setVolCollapsed] = usePersistedStore<
    Record<number, boolean>
  >(`plotarmor:toc-collapsed:${serialId}`, {});

  const [query, setQuery] = useState("");
  const currentChapterRef = useRef<HTMLAnchorElement>(null);

  // Keep the current chapter visible inside the scrollable sidebar on load.
  // Scrolls only the nearest scrollable ancestor (not the whole page), since
  // `scrollIntoView` would also move the main content area.
  useEffect(() => {
    const el = currentChapterRef.current;
    if (!el) return;
    let scroller = el.parentElement;
    while (
      scroller &&
      !/(auto|scroll)/.test(getComputedStyle(scroller).overflowY)
    ) {
      scroller = scroller.parentElement;
    }
    if (!scroller) return;
    const offset =
      el.getBoundingClientRect().top - scroller.getBoundingClientRect().top;
    scroller.scrollTop += offset - scroller.clientHeight / 2;
  }, [readingChapterId]);
  const normalizedQuery = query.trim().toLowerCase();

  const visibleVolumes = volumes.filter(
    (v) => (chaptersByVolume[v.id] ?? []).length > 0,
  );

  if (visibleVolumes.length === 0) {
    return (
      <Text muted className="text-sm">
        No {chapterType.toLowerCase()}s yet - add your first one below.
      </Text>
    );
  }

  // Volumes after the reader's current one are collapsed unless the reader
  // opened them before. With no progress, only the first volume is open.
  const readingVolumeIndex = Math.max(
    0,
    visibleVolumes.findIndex((v) =>
      (chaptersByVolume[v.id] ?? []).some((c) => c.id === readingChapterId),
    ),
  );
  function isCollapsed(volumeId: number, index: number) {
    return volCollapsed[volumeId] ?? index > readingVolumeIndex;
  }

  // When a search is active, only show volumes that have at least one match
  // and auto-expand them all. Otherwise respect the persisted collapse state.
  const filteredVolumes = normalizedQuery
    ? visibleVolumes.filter((v) =>
        (chaptersByVolume[v.id] ?? []).some((c) =>
          c.displayName.toLowerCase().includes(normalizedQuery),
        ),
      )
    : visibleVolumes;

  const openIds = normalizedQuery
    ? filteredVolumes.map((v) => v.id)
    : visibleVolumes.filter((v, i) => !isCollapsed(v.id, i)).map((v) => v.id);

  function handleValueChange(newValues: number[]) {
    setVolCollapsed(() => {
      const next: Record<number, boolean> = {};
      visibleVolumes.forEach((v) => {
        next[v.id] = !newValues.includes(v.id);
      });
      return next;
    });
  }

  function getChapters(volumeId: number): ChapterRow[] {
    const chaps = chaptersByVolume[volumeId] ?? [];
    if (!normalizedQuery) return chaps;
    return chaps.filter((c) =>
      c.displayName.toLowerCase().includes(normalizedQuery),
    );
  }

  return (
    <nav
      aria-label="Table of contents"
      className={cn(fillHeight && "flex min-h-0 flex-1 flex-col")}
    >
      <Input
        placeholder={`Search ${chapterType.toLowerCase()}s…`}
        value={query}
        onChange={(e) => setQuery(e.target.value)}
        className="mb-2 h-7 shrink-0 text-sm"
      />
      <div
        className={cn(
          // Negative margin puts the scrollbar at the card's edge, clear of the rows.
          fillHeight &&
            "-mx-3 min-h-0 flex-1 overflow-y-auto overscroll-contain px-3",
        )}
      >
        {filteredVolumes.length === 0 ? (
          <Text muted className="text-sm px-2">
            No {chapterType.toLowerCase()}s match &ldquo;{query}&rdquo;
          </Text>
        ) : (
          <Accordion
            value={openIds}
            onValueChange={normalizedQuery ? undefined : handleValueChange}
            multiple
            className="gap-0"
          >
            {filteredVolumes.map((volume) => (
              <AccordionItem
                key={volume.id}
                value={volume.id}
                className="border-none"
              >
                <AccordionTrigger className="border-none text-xs font-semibold uppercase tracking-wider text-muted-foreground py-1 hover:no-underline hover:text-foreground bg-transparent hover:bg-transparent rounded-none">
                  {volume.displayName}
                </AccordionTrigger>
                <AccordionContent className="[&_a]:no-underline [&_a]:hover:text-foreground pb-0">
                  <ul className="space-y-0.5 mb-2">
                    {getChapters(volume.id).map((chapter) => {
                      const isCurrent = chapter.id === readingChapterId;
                      return (
                        <li key={chapter.id}>
                          <Link
                            ref={isCurrent ? currentChapterRef : undefined}
                            href={`/${serialSlug}/chapter/${chapter.idx}`}
                            aria-current={isCurrent ? "location" : undefined}
                            className={cn(
                              "block rounded px-2 py-1 text-sm text-foreground/80 hover:bg-muted hover:text-foreground transition-colors",
                              isCurrent && "bg-muted font-medium text-foreground",
                            )}
                          >
                            {chapter.displayName}
                          </Link>
                        </li>
                      );
                    })}
                  </ul>
                </AccordionContent>
              </AccordionItem>
            ))}
          </Accordion>
        )}
      </div>
    </nav>
  );
}
