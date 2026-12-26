"use client";

import { useCallback } from "react";
import { usePersistedStore } from "@/hooks/usePersistedStore";
import { LATER_CONTENT_BANNER_COOKIE } from "@/lib/later-content-banner";

/**
 * Whether the reader hid the banner on pages with later content, shared by the
 * banner and the account menu. Applies to every serial in this browser.
 *
 * Mirrored to a cookie: pass its value as `initialHidden` where the banner
 * renders on the server, or a hidden banner would flash on each page load.
 */
export function useLaterContentBanner(initialHidden = false) {
  const [isHidden, setStored] = usePersistedStore<boolean>(
    "plotarmor:hide-later-banner",
    initialHidden,
  );
  const setIsHidden = useCallback(
    (hidden: boolean) => {
      setStored(hidden);
      document.cookie = `${LATER_CONTENT_BANNER_COOKIE}=${hidden ? 1 : 0}; path=/; SameSite=Lax; Max-Age=${60 * 60 * 24 * 365}`;
    },
    [setStored],
  );
  return { isHidden, setIsHidden };
}
