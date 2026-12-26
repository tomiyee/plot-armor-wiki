/**
 * Shared Tailwind class strings for the wiki-link chip appearance.
 *
 * Centralised here so the WYSIWYG editor chips (`WikiLinkChip`, `RefChip`) and
 * the read-mode hover-card triggers (`WikiLinkPreview`, `ChapterLinkPreview`)
 * stay visually consistent without duplicating the class list.
 *
 * These strings are concatenated without `cn`, so conflicting utilities are not
 * resolved. Strings that are combined must never set the same property.
 *
 * @example
 * // Editor chip (clickable, non-navigable)
 * className={`${WIKI_LINK_CHIP_BASE} ${WIKI_LINK_CHIP_EDITOR} ${WIKI_LINK_CHIP_LIVE} ${WIKI_LINK_CHIP_INTERACTIVE}`}
 *
 * // Read-mode anchor (navigable link)
 * className={`${WIKI_LINK_CHIP_BASE} ${WIKI_LINK_CHIP_LIVE} ${WIKI_LINK_CHIP_LINK}`}
 */

/** Visual treatment shared by every chip. Leaves layout and text colour to the caller. */
export const WIKI_LINK_CHIP_BASE = "rounded bg-muted font-medium";

/** Layout for editor chips, which need `inline-flex` to space their badges. */
export const WIKI_LINK_CHIP_EDITOR =
  "inline-flex select-none items-baseline gap-1 px-1.5 py-0.5 text-sm";

/**
 * Colour and underline that mark a chip as a working link. The text uses the
 * `-hover` shade because `text-wiki-link` misses AA contrast on the light chip.
 */
export const WIKI_LINK_CHIP_LIVE =
  "text-wiki-link-hover underline decoration-wiki-link underline-offset-2";

/**
 * Interactive hover style for editor chips (pointer cursor, accent background).
 * Use when the chip opens an edit popover rather than navigating.
 */
export const WIKI_LINK_CHIP_INTERACTIVE =
  "cursor-pointer hover:bg-accent hover:text-accent-foreground hover:decoration-current";

/**
 * Layout and interaction for read-mode anchors. Stays `inline` so long labels
 * wrap like text, with `box-decoration-clone` rounding the background on each
 * line.
 */
export const WIKI_LINK_CHIP_LINK =
  "inline box-decoration-clone px-1.5 py-0.5 hover:bg-accent hover:text-accent-foreground hover:decoration-current focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring";

/**
 * Replaces `WIKI_LINK_CHIP_LIVE` when the target page or chapter cannot be
 * resolved — i.e. the link is "dead". The dashed underline and destructive
 * text colour give authors an immediate in-editor signal without blocking the
 * editing workflow.
 */
export const WIKI_LINK_CHIP_DEAD =
  "text-destructive underline decoration-dashed";
