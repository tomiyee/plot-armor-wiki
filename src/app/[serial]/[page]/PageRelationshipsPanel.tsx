"use client";

import { useState } from "react";
import { Trash2Icon } from "lucide-react";
import { Text } from "@/components/ui/Text";
import { Box } from "@/components/ui/Box";
import { Select } from "@/components/ui/Select";
import { Button } from "@/components/ui/Button";
import { Tooltip } from "@/components/ui/Tooltip";

export interface ParentPageEntry {
  id: number;
  name: string;
  slug: string;
  title: string;
}

interface PageRelationshipsPanelProps {
  /** The DB id of the current (child) page. */
  pageId: number;
  /** Draft parent pages (active parents at the selected chapter plus staged changes). */
  parentPages: ParentPageEntry[];
  /** Parent ids that are staged adds (not yet saved). */
  unsavedParentIds: Set<number>;
  /** All pages in the serial (used for the "Add parent" dropdown). Excludes the current page. */
  allSerialPages: { id: number; title: string }[];
  /** Display name of the "Writing as of" chapter new/removed relationships are stamped with. */
  chapterLabel: string | null;
  /** Stages a new parent; applied on page Save. */
  onAdd: (parentPageId: number) => void;
  /** Stages removal of a parent; applied on page Save. */
  onRemove: (parentPageId: number) => void;
  /** Whether the parent editor is pending a transition (disables inputs). */
  isPending: boolean;
}

/**
 * Edit-mode panel for staging a page's parent relationships in the DAG.
 * Controlled: adds/removes are drafts owned by `PageEditor`, stamped with the
 * "Writing as of" chapter, and written on page Save so Discard reverts them.
 * Cycle detection and orphan-guard run server-side at save time.
 *
 * @example
 * <PageRelationshipsPanel
 *   pageId={42}
 *   parentPages={[{ id: 1, name: 'Characters', slug: 'characters', title: 'Characters' }]}
 *   unsavedParentIds={new Set()}
 *   allSerialPages={[{ id: 1, title: 'Characters' }, { id: 3, title: 'Straw Hats' }]}
 *   chapterLabel="3.00 E"
 *   onAdd={stageParentAdd}
 *   onRemove={stageParentRemove}
 *   isPending={false}
 * />
 */
export function PageRelationshipsPanel(props: PageRelationshipsPanelProps) {
  const {
    pageId,
    parentPages,
    unsavedParentIds,
    allSerialPages,
    chapterLabel,
    onAdd,
    onRemove,
    isPending,
  } = props;
  const [selectedParentId, setSelectedParentId] = useState<number | null>(null);
  const disabled = isPending || !chapterLabel;

  // Pages already a parent, plus self, are excluded from the "add" dropdown.
  const currentParentIds = new Set(parentPages.map((p) => p.id));
  const addablePages = allSerialPages.filter(
    (p) => p.id !== pageId && !currentParentIds.has(p.id),
  );

  function handleAddParent() {
    if (!selectedParentId) return;
    onAdd(selectedParentId);
    setSelectedParentId(null);
  }

  const addSelectOptions = addablePages.map((p) => ({
    label: p.title,
    value: p.id,
  }));

  return (
    <Box col className="gap-3 rounded-lg border border-border bg-card p-4">
      <Text variant="h4">Relationships</Text>
      {chapterLabel && (
        <Text muted className="text-sm">
          Parent changes apply from {chapterLabel} (the &quot;Writing as
          of&quot; chapter) when you click Save.
        </Text>
      )}

      {parentPages.length > 0 ? (
        <ul className="flex flex-col gap-1">
          {parentPages.map((parent) => (
            <li
              key={parent.id}
              className="flex items-center gap-2 rounded-md px-3 py-2 text-sm bg-muted/50"
            >
              <Text as="span" variant="label" className="flex-1">
                {parent.title}
              </Text>
              {unsavedParentIds.has(parent.id) && (
                <Text as="span" muted className="text-xs">
                  from {chapterLabel} · unsaved
                </Text>
              )}
              <Tooltip content={`Remove parent "${parent.title}"`}>
                <Button
                  type="button"
                  variant="destructive"
                  size="icon-xs"
                  aria-label={`Remove parent ${parent.title}`}
                  disabled={disabled}
                  onClick={() => onRemove(parent.id)}
                >
                  <Trash2Icon className="h-2.5 w-2.5" />
                </Button>
              </Tooltip>
            </li>
          ))}
        </ul>
      ) : (
        <Text muted className="text-sm">
          No parents yet.
        </Text>
      )}

      {addablePages.length > 0 && (
        <Box className="items-center gap-2 flex-wrap">
          <Select<number>
            options={addSelectOptions}
            value={selectedParentId ?? undefined}
            onChange={setSelectedParentId}
            placeholder="Add a parent page…"
            className="flex-1 min-w-40"
            disabled={disabled}
          />
          <Button
            type="button"
            size="sm"
            disabled={!selectedParentId || disabled}
            onClick={handleAddParent}
          >
            Add
          </Button>
        </Box>
      )}

      {!chapterLabel && (
        <Text muted className="text-sm">
          Select a chapter above to manage relationships.
        </Text>
      )}
    </Box>
  );
}
