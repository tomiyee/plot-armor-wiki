"use client";

import { useId, useState } from "react";
import type { ReactNode } from "react";
import { EyeIcon, EyeOffIcon, XIcon } from "lucide-react";
import { Box } from "@/components/ui/Box";
import { Button } from "@/components/ui/Button";
import { Text } from "@/components/ui/Text";
import { Tooltip } from "@/components/ui/Tooltip";
import { useToast } from "@/components/ui/Toast";
import { useEditMode } from "@/contexts/EditModeContext";
import { useLaterContentBanner } from "@/hooks/useLaterContentBanner";

type SpoilerGateProps = {
  /** Spoiler-free sentence saying what is hidden. */
  message: string;
  /** Latest chapter the hidden content covers, e.g. "Chapter 12". */
  contentChapterLabel: string;
  /** Chapter the reader is on, e.g. "Chapter 1". */
  readerChapterLabel: string;
  /** What the reader sees until they reveal the spoilers, which then replace it. */
  safeContent?: ReactNode;
  /**
   * Whether the reader's cookie says to hide the banner, so the server can omit it.
   * @default false
   */
  initialBannerHidden?: boolean;
  /** The spoilers. Always in the HTML, but not displayed until revealed. */
  children: ReactNode;
};

/**
 * Hides content past the reader's cutoff until they confirm, then shows it in
 * place of `safeContent`. The banner stays above whichever is shown. The children
 * stay in the HTML so search engines can index them. Plain `hidden` is used, not
 * `until-found`, so find-in-page can't reveal a spoiler by accident.
 *
 * Edit mode shows only `safeContent`, which holds the editor. It is hidden rather
 * than unmounted while spoilers show, so toggling never discards editor state.
 *
 * Readers can hide the banner only when there is `safeContent` to fall back on.
 * Otherwise the page would be blank, with no way to reveal it.
 */
export function SpoilerGate(props: SpoilerGateProps) {
  const {
    message,
    contentChapterLabel,
    readerChapterLabel,
    safeContent,
    initialBannerHidden = false,
    children,
  } = props;
  const [isRevealed, setIsRevealed] = useState(false);
  const contentId = useId();
  const { isEditing } = useEditMode();
  const { toast } = useToast();
  const { isHidden, setIsHidden } = useLaterContentBanner(initialBannerHidden);

  const canHideBanner = !!safeContent;
  const showBanner = !isEditing && !(canHideBanner && isHidden);
  // Without the banner there is no way back, so fall back to the safe content.
  const showSpoilers = isRevealed && showBanner;

  function hideBanner() {
    setIsRevealed(false);
    setIsHidden(true);
    toast({
      title: "Spoiler banners hidden",
      description: "Show them again from the account menu.",
    });
  }

  return (
    <Box col className="gap-6">
      {showBanner && (
        <Box className="flex-wrap items-center justify-between gap-3 rounded-lg border border-border bg-muted/40 px-4 py-3">
          <Box col className="gap-1">
            <Text variant="label">{message}</Text>
            <Text muted className="text-sm">
              {isRevealed
                ? `Showing content up to ${contentChapterLabel}. You are on ${readerChapterLabel}.`
                : `This reveals content up to ${contentChapterLabel}. You are on ${readerChapterLabel}. Show anyway?`}
            </Text>
          </Box>
          <Box className="items-center gap-1">
            <Button
              variant="outline"
              size="sm"
              aria-expanded={isRevealed}
              aria-controls={contentId}
              onClick={() => setIsRevealed((v) => !v)}
            >
              {isRevealed ? <EyeOffIcon /> : <EyeIcon />}
              {isRevealed ? "Hide spoilers" : "Show spoilers"}
            </Button>
            {canHideBanner && (
              <Tooltip content="Hide these banners" side="bottom">
                <Button
                  variant="ghost"
                  size="icon-sm"
                  aria-label="Hide spoiler banners"
                  onClick={hideBanner}
                >
                  <XIcon />
                </Button>
              </Tooltip>
            )}
          </Box>
        </Box>
      )}
      {safeContent && (
        <div hidden={showSpoilers}>{safeContent}</div>
      )}
      <div id={contentId} hidden={!showSpoilers}>
        {children}
      </div>
    </Box>
  );
}
