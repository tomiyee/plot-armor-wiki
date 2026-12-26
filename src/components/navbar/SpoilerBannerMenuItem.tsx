"use client";

import { EyeIcon, EyeOffIcon } from "lucide-react";
import { MenuItem } from "@/components/ui/Menu";
import { useLaterContentBanner } from "@/hooks/useLaterContentBanner";

/**
 * Account menu row that hides or restores the banner on pages with later
 * content. The only way back after dismissing the banner on a page.
 */
export function SpoilerBannerMenuItem() {
  const { isHidden, setIsHidden } = useLaterContentBanner();
  return (
    <MenuItem
      className="whitespace-nowrap"
      onClick={() => setIsHidden(!isHidden)}
    >
      {isHidden ? (
        <EyeIcon className="size-4" />
      ) : (
        <EyeOffIcon className="size-4" />
      )}
      {isHidden ? "Show spoiler banners" : "Hide spoiler banners"}
    </MenuItem>
  );
}
