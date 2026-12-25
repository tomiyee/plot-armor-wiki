"use client";

import { useState } from "react";
import dynamic from "next/dynamic";
import { PenIcon } from "lucide-react";
import { Button } from "@/components/ui/Button";
import {
  Dialog,
  DialogHeader,
  DialogTitle,
  DialogBody,
} from "@/components/ui/Dialog";
import { Tooltip } from "@/components/ui/Tooltip";
import type { SerialEditorProps } from "@/components/SerialEditor";

// The sidebar is on every serial route, so load the admin-only editor (and
// dnd-kit) when the dialog opens instead of shipping it to every reader.
const SerialEditor = dynamic(
  () => import("@/components/SerialEditor").then((m) => m.SerialEditor),
  { ssr: false },
);

/**
 * Pen-icon trigger + dialog shell for SerialEditor; all props are forwarded to
 * it. Keeps "use client" isolated so SerialTOCSidebar can remain a server
 * component.
 */
export function SerialEditorDialog(props: SerialEditorProps) {
  const { chapterType, volumeType } = props;

  const [open, setOpen] = useState(false);
  const editLabel = `Edit ${volumeType.toLowerCase()}s and ${chapterType.toLowerCase()}s`;

  return (
    <>
      <Tooltip content={editLabel} side="right">
        <Button
          variant="ghost"
          size="icon-xs"
          onClick={() => setOpen(true)}
          aria-label={editLabel}
          className="text-muted-foreground hover:text-foreground hover:bg-transparent"
        >
          <PenIcon className="h-3 w-3" />
        </Button>
      </Tooltip>

      <Dialog isOpen={open} onClose={() => setOpen(false)}>
        <DialogHeader>
          <DialogTitle>
            {volumeType}s &amp; {chapterType}s
          </DialogTitle>
        </DialogHeader>
        <DialogBody>
          <SerialEditor {...props} />
        </DialogBody>
      </Dialog>
    </>
  );
}
