"use client";

import { useDeferredValue, useMemo, useState } from "react";
import { useFormStatus } from "react-dom";
import Link from "next/link";
import { createPage } from "./actions";
import { Text } from "@/components/ui/Text";
import { Box } from "@/components/ui/Box";
import { Input } from "@/components/ui/Input";
import { Label } from "@/components/ui/Label";
import { Button, buttonVariants } from "@/components/ui/Button";
import { Select } from "@/components/ui/Select";
import { cn } from "@/lib/utils";
import { findDuplicatePages } from "./duplicate-pages";
import { SimilarPagesWarning } from "./SimilarPagesWarning";

import type {
  ChapterRow as Chapter,
  ExistingPageOption,
  VolumeRow as Volume,
} from "@/types";

type SubmitButtonProps = {
  /** When true, disables the button regardless of form-pending state. */
  disabled: boolean;
  /** When true, demotes the button to a secondary "Create anyway". */
  isDuplicate: boolean;
};

/**
 * Submit button that disables itself while its parent `<form>` is pending.
 * Must be rendered inside a `<form>` to receive `useFormStatus` context.
 * Prevents double-click races by locking out further clicks as soon as the
 * first submission is in-flight.
 */
function SubmitButton(props: SubmitButtonProps) {
  const { disabled, isDuplicate } = props;
  const { pending } = useFormStatus();
  return (
    <Button
      type="submit"
      variant={isDuplicate ? "outline" : "default"}
      className={isDuplicate ? undefined : "flex-1"}
      disabled={disabled || pending}
    >
      {pending ? "Creating…" : isDuplicate ? "Create anyway" : "Create page"}
    </Button>
  );
}

interface NewPageFormProps {
  /** URL slug of the serial — used to scope the `createPage` action. */
  serialSlug: string;
  /** Label for the chapter unit (e.g. `"Chapter"`, `"Episode"`). */
  chapterType: string;
  /** All volumes for the intro chapter grouped selector. */
  volumeList: Volume[];
  /** All chapters for the intro chapter selector. */
  chapterList: Chapter[];
  /** All existing pages in the serial, including unnamed ones beyond the reader's cutoff. */
  existingPages: ExistingPageOption[];
  /** Pre-selected parent page id, e.g. when navigating here from a page's edit mode. */
  defaultParentPageId?: number;
  /** The user's current reading chapter cutoff; pre-selects the intro chapter and disables future chapters. */
  defaultIntroChapterId?: number;
  /** Pre-filled page name, e.g. when navigating here from the search palette's "+ Page" option. */
  defaultName?: string;
}

/**
 * Page creation form. Tracks the selected intro chapter and narrows the parent
 * page dropdown to pages that are visible at (i.e. introduced at or before) that
 * chapter, so a child page cannot reference a parent that doesn't exist yet.
 *
 * Never picks a parent on the user's behalf: a wrong one is easy to miss and
 * files the page in the wrong place.
 */
export function NewPageForm(props: NewPageFormProps) {
  const {
    serialSlug,
    chapterType,
    volumeList,
    chapterList,
    existingPages,
    defaultParentPageId,
    defaultIntroChapterId,
    defaultName,
  } = props;
  const chapterTypeLabel = chapterType.toLowerCase();

  const chapterIdxById = Object.fromEntries(
    chapterList.map((c) => [c.id, c.idx]),
  );

  const chaptersByVolume = chapterList.reduce<Record<number, Chapter[]>>(
    (acc, c) => {
      (acc[c.volumeId] ??= []).push(c);
      return acc;
    },
    {},
  );

  const firstChapterId = chapterList[0]?.id ?? 0;
  // Default to the user's reading cutoff so the intro chapter matches where they are.
  // Falls back to chapter 1 when no cutoff is available (e.g. no progress cookie).
  const [selectedIntroChapterId, setSelectedIntroChapterId] = useState<number>(
    defaultIntroChapterId ?? firstChapterId,
  );
  const [selectedParentPageId, setSelectedParentPageId] = useState<
    number | undefined
  >(
    // Ignore ids the user couldn't have picked: deleted, redirected or future pages.
    existingPages.find((p) => p.id === defaultParentPageId && p.title !== null)
      ?.id,
  );
  // Generated once per form mount. Sent as a hidden field so the server can
  // detect retried submissions and redirect to the already-created page.
  const [idempotencyKey] = useState<string>(() => crypto.randomUUID());
  // Controlled name value so we can react to the user's input for similarity checks.
  const [name, setName] = useState<string>(defaultName ?? "");

  // The idx of the user's reading cutoff chapter, used to gate the chapter options.
  const cutoffIdx =
    defaultIntroChapterId !== undefined
      ? (chapterIdxById[defaultIntroChapterId] ?? Infinity)
      : Infinity;

  const chapterOptions = volumeList
    .filter((v) => (chaptersByVolume[v.id]?.length ?? 0) > 0)
    .map((v) => ({
      label: v.displayName,
      value: -v.id,
      children: (chaptersByVolume[v.id] ?? []).map((c) => ({
        label: c.displayName,
        value: c.id,
        // Disable chapters beyond the user's cutoff to prevent accidental spoilers.
        disabled: c.idx > cutoffIdx,
      })),
    }));

  // Pages visible at the selected intro chapter: home page (null introChapterId)
  // is always included; others must have been introduced at or before it.
  const selectedIdx =
    selectedIntroChapterId > 0
      ? (chapterIdxById[selectedIntroChapterId] ?? Infinity)
      : Infinity;
  const parentPageOptions = existingPages.flatMap((p) =>
    p.title !== null &&
    (p.introChapterId === null ||
      (chapterIdxById[p.introChapterId] ?? 0) <= selectedIdx)
      ? [{ label: p.title, value: p.id }]
      : [],
  );

  // A chosen parent that isn't visible at the selected intro chapter counts as no
  // choice. It is remembered, so undoing the chapter change brings it back.
  const selectedParentPage = existingPages.find(
    (p) => p.id === selectedParentPageId,
  );
  const isParentAvailable = parentPageOptions.some(
    (p) => p.value === selectedParentPageId,
  );
  const effectiveParentPageId = isParentAvailable
    ? selectedParentPageId
    : undefined;

  const deferredName = useDeferredValue(name);
  const duplicates = useMemo(
    () => findDuplicatePages(deferredName, existingPages),
    [deferredName, existingPages],
  );
  const exactDuplicate = duplicates.find((d) => d.isExact)?.page;

  const createPageAction = createPage.bind(null, serialSlug);
  const hasChapters = chapterList.length > 0;

  return (
    <form action={createPageAction} className="flex flex-col gap-5">
      {/* Idempotency key — generated once per form mount to deduplicate retries. */}
      <input type="hidden" name="idempotencyKey" value={idempotencyKey} />
      {/* Page name */}
      <Box col className="gap-1">
        <Label htmlFor="name">
          Page name <span className="text-red-500">*</span>
        </Label>
        <Input
          id="name"
          name="name"
          required
          placeholder="e.g. a character, place or item name"
          autoFocus
          value={name}
          onChange={(e) => setName(e.target.value)}
        />
        {/* Warn the admin when existing pages have similar names to prevent accidental duplicates. */}
        <SimilarPagesWarning
          matches={duplicates}
          serialSlug={serialSlug}
          chapterType={chapterType}
        />
      </Box>

      {/* Intro chapter */}
      <Box col className="gap-1">
        <Label htmlFor="introChapterId">
          Intro {chapterTypeLabel} <span className="text-red-500">*</span>
        </Label>
        {hasChapters ? (
          <>
            <input
              type="hidden"
              name="introChapterId"
              value={selectedIntroChapterId}
            />
            <Select<number>
              id="introChapterId"
              options={chapterOptions}
              placeholder={`Select a ${chapterTypeLabel}…`}
              value={selectedIntroChapterId}
              onChange={setSelectedIntroChapterId}
            />
            <Text muted className="text-sm">
              Readers before this {chapterTypeLabel} will not see this page or
              its title. Pick the {chapterTypeLabel} where it first appears.
            </Text>
          </>
        ) : (
          <Text muted className="text-sm">
            No {chapterTypeLabel}s yet.{" "}
            <Link
              href={`/${serialSlug}`}
              className="text-primary hover:underline"
            >
              Add a {chapterTypeLabel} first.
            </Link>
          </Text>
        )}
      </Box>

      {/* Parent page (restricted to pages visible at the selected intro chapter) */}
      <Box col className="gap-1">
        <Label htmlFor="parentPageId">
          Parent page <span className="text-red-500">*</span>
        </Label>
        <input
          type="hidden"
          name="parentPageId"
          value={effectiveParentPageId ?? ""}
        />
        <Select<number>
          id="parentPageId"
          options={parentPageOptions}
          value={effectiveParentPageId}
          onChange={setSelectedParentPageId}
          placeholder="Select a parent page…"
        />
        {selectedParentPage && !isParentAvailable && (
          <Text role="status" className="text-sm text-destructive">
            “{selectedParentPage.title}” can&apos;t be the parent because it is
            introduced in {chapterType} {selectedParentPage.introChapterName},
            after the intro {chapterTypeLabel} you picked. Select another
            parent, or a later intro {chapterTypeLabel}.
          </Text>
        )}
      </Box>

      <Box className="mt-2 gap-2">
        {exactDuplicate && (
          <Link
            href={`/${serialSlug}/${exactDuplicate.slug}`}
            className={cn(buttonVariants(), "flex-1")}
          >
            Open existing page
          </Link>
        )}
        <SubmitButton
          disabled={!hasChapters || effectiveParentPageId === undefined}
          isDuplicate={exactDuplicate !== undefined}
        />
      </Box>
    </form>
  );
}
