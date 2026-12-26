import { Button } from "@/components/ui/Button";
import {
  Dialog,
  DialogBody,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/Dialog";

type SwitchChapterDialogProps = {
  /** Whether the confirmation is showing. */
  isOpen: boolean;
  /** Called when the user accepts losing the current draft. */
  onConfirm: () => void;
  /** Called when the user keeps editing at the current chapter. */
  onCancel: () => void;
};

/**
 * Confirms a "Content version as of" change that would replace an unsaved draft.
 * Shared by every control that switches the chapter being written.
 */
export function SwitchChapterDialog(props: SwitchChapterDialogProps) {
  const { isOpen, onConfirm, onCancel } = props;
  return (
    // disablePointerDismissal prevents @base-ui from closing the dialog when
    // the same mousedown that triggered the chapter selection propagates to
    // document after the dialog mounts.
    <Dialog
      isOpen={isOpen}
      onClose={onCancel}
      showCloseButton={false}
      disablePointerDismissal
    >
      <DialogHeader>
        <DialogTitle>Switch chapter and discard changes?</DialogTitle>
      </DialogHeader>
      <DialogBody>
        You have unsaved changes. Switching to a different chapter will discard
        your current edits and load the content for that chapter.
      </DialogBody>
      <DialogFooter>
        <Button variant="outline" onClick={onCancel}>
          Keep editing
        </Button>
        <Button variant="destructive" onClick={onConfirm}>
          Switch chapter
        </Button>
      </DialogFooter>
    </Dialog>
  );
}
