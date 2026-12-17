"use client";

import { useState } from "react";
import dynamic from "next/dynamic";
import { ArrowDown, ArrowUp, Plus, X } from "lucide-react";
import { Box } from "@/components/ui/Box";
import { Text } from "@/components/ui/Text";
import { Input } from "@/components/ui/Input";
import { Button } from "@/components/ui/Button";
import type { InfoboxField } from "@/lib/infobox-fields";

const WikiLinkMDEditor = dynamic(
  () => import("@/components/MDEditor").then((m) => m.WikiLinkMDEditor),
  { ssr: false },
);

type InfoboxFieldsEditorProps = {
  /** Current rows, parsed from the infobox draft markdown. */
  fields: InfoboxField[];
  /** Called with the full new row list after any edit, add, remove or move. */
  onChange: (fields: InfoboxField[]) => void;
  /** Slug of the serial, used to build wiki-link previews. */
  serialSlug: string;
  /** Pages offered by `[[` autocomplete in value cells. */
  wikiPages: { name: string; slug: string; introIdx?: number | null }[];
  /** Chapters offered by `[[` autocomplete in value cells. */
  wikiChapters?: { name: string; idx: number }[];
  /** The serial's chapter type label (e.g. `"Chapter"`). */
  chapterType?: string;
  /** Latest chapter idx the ref picker may offer. */
  maxChapterIdx?: number | null;
};

let nextRowId = 0;

/**
 * Form-style editor for the infobox: one label/value row per fact, so editors
 * never have to hand-write the `**Label**` + value markdown convention. Values
 * use the inline WYSIWYG editor, so wiki links render as chips and `[[` opens
 * autocomplete, just like the full markdown editor.
 *
 * @example
 * <InfoboxFieldsEditor fields={fields} onChange={(next) => setDraft(serializeInfoboxFields(next))} />
 */
export function InfoboxFieldsEditor(props: InfoboxFieldsEditorProps) {
  const {
    fields,
    onChange,
    serialSlug,
    wikiPages,
    wikiChapters,
    chapterType,
    maxChapterIdx,
  } = props;

  // Stable row keys: each value cell is an uncontrolled editor seeded once, so
  // rows must keep their identity across moves/removals. When `fields` changes
  // from outside (e.g. switching chapter), mint new keys to reseed the editors.
  const [keyed, setKeyed] = useState(() => ({
    fields,
    ids: fields.map(() => nextRowId++),
  }));
  let ids = keyed.ids;
  if (keyed.fields !== fields) {
    // Our own emits are already recorded in `keyed`; anything else is external.
    ids = fields.map(() => nextRowId++);
    setKeyed({ fields, ids });
  }

  function emit(next: InfoboxField[], nextIds: number[]) {
    setKeyed({ fields: next, ids: nextIds });
    onChange(next);
  }

  function update(index: number, patch: Partial<InfoboxField>) {
    emit(
      fields.map((f, i) => (i === index ? { ...f, ...patch } : f)),
      ids,
    );
  }

  function move(index: number, delta: -1 | 1) {
    const next = [...fields];
    const nextIds = [...ids];
    const [row] = next.splice(index, 1);
    const [id] = nextIds.splice(index, 1);
    next.splice(index + delta, 0, row);
    nextIds.splice(index + delta, 0, id);
    emit(next, nextIds);
  }

  return (
    <Box col className="gap-2">
      {fields.length > 0 && (
        <Box className="gap-2 px-0.5">
          <Text className="w-40 shrink-0 text-xs font-medium text-muted-foreground sm:w-48">
            Field
          </Text>
          <Text className="text-xs font-medium text-muted-foreground">
            Value
          </Text>
        </Box>
      )}

      {fields.map((field, index) => (
        <Box key={ids[index]} className="group items-start gap-2">
          <Input
            aria-label={`Field ${index + 1} name`}
            value={field.label}
            onChange={(e) => update(index, { label: e.target.value })}
            placeholder="e.g. Species"
            className="w-40 shrink-0 font-semibold sm:w-48"
          />
          <Box
            col
            aria-label={`${field.label || `Field ${index + 1}`} value`}
            className="min-w-0 flex-1"
          >
            <WikiLinkMDEditor
              inline
              height={0}
              value={field.value}
              onChange={(v) => update(index, { value: (v ?? "").trim() })}
              serialSlug={serialSlug}
              wikiPages={wikiPages}
              wikiChapters={wikiChapters}
              chapterType={chapterType}
              maxChapterIdx={maxChapterIdx}
            />
          </Box>
          <Box className="shrink-0 gap-0.5 opacity-60 transition-opacity group-focus-within:opacity-100 group-hover:opacity-100">
            <Button
              type="button"
              variant="ghost"
              size="icon-sm"
              aria-label="Move field up"
              disabled={index === 0}
              onClick={() => move(index, -1)}
            >
              <ArrowUp />
            </Button>
            <Button
              type="button"
              variant="ghost"
              size="icon-sm"
              aria-label="Move field down"
              disabled={index === fields.length - 1}
              onClick={() => move(index, 1)}
            >
              <ArrowDown />
            </Button>
            <Button
              type="button"
              variant="ghost"
              size="icon-sm"
              aria-label={`Remove ${field.label || "field"}`}
              onClick={() =>
                emit(
                  fields.filter((_, i) => i !== index),
                  ids.filter((_, i) => i !== index),
                )
              }
              className="hover:text-destructive"
            >
              <X />
            </Button>
          </Box>
        </Box>
      ))}

      {fields.length === 0 && (
        <Text className="rounded-md border border-dashed px-3 py-4 text-center text-sm text-muted-foreground">
          No fields yet. Add facts such as species, status or affiliation.
        </Text>
      )}

      <Button
        type="button"
        variant="outline"
        size="sm"
        onClick={() =>
          emit([...fields, { label: "", value: "" }], [...ids, nextRowId++])
        }
        className="self-start"
      >
        <Plus />
        Add field
      </Button>
    </Box>
  );
}
