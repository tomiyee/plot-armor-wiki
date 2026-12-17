"use client";

import { ArrowDown, ArrowUp, Plus, X } from "lucide-react";
import { Box } from "@/components/ui/Box";
import { Text } from "@/components/ui/Text";
import { Input } from "@/components/ui/Input";
import { Button } from "@/components/ui/Button";
import type { InfoboxField } from "@/lib/infobox-fields";

type InfoboxFieldsEditorProps = {
  /** Current rows, parsed from the infobox draft markdown. */
  fields: InfoboxField[];
  /** Called with the full new row list after any edit, add, remove or move. */
  onChange: (fields: InfoboxField[]) => void;
};

/**
 * Form-style editor for the infobox: one label/value row per fact, so editors
 * never have to hand-write the `**Label**` + value markdown convention. Values
 * are still markdown, so `[[page:slug]]` links typed here render as links.
 *
 * @example
 * <InfoboxFieldsEditor fields={fields} onChange={(next) => setDraft(serializeInfoboxFields(next))} />
 */
export function InfoboxFieldsEditor(props: InfoboxFieldsEditorProps) {
  const { fields, onChange } = props;

  function update(index: number, patch: Partial<InfoboxField>) {
    onChange(fields.map((f, i) => (i === index ? { ...f, ...patch } : f)));
  }

  function move(index: number, delta: -1 | 1) {
    const next = [...fields];
    const [row] = next.splice(index, 1);
    next.splice(index + delta, 0, row);
    onChange(next);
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
        <Box key={index} className="group items-center gap-2">
          <Input
            aria-label={`Field ${index + 1} name`}
            value={field.label}
            onChange={(e) => update(index, { label: e.target.value })}
            placeholder="e.g. Species"
            className="w-40 shrink-0 font-semibold sm:w-48"
          />
          <Input
            aria-label={`${field.label || `Field ${index + 1}`} value`}
            value={field.value}
            onChange={(e) => update(index, { value: e.target.value })}
            placeholder="Value - [[page:slug]] links work here"
            className="min-w-0 flex-1"
          />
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
              onClick={() => onChange(fields.filter((_, i) => i !== index))}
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
        onClick={() => onChange([...fields, { label: "", value: "" }])}
        className="self-start"
      >
        <Plus />
        Add field
      </Button>
    </Box>
  );
}
