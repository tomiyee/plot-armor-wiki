"use client";

import Link from "next/link";
import { ChevronDownIcon } from "lucide-react";
import { cn } from "@/lib/utils";
import { useEffect, useRef } from "react";
import type { FocusEvent } from "react";

// ---------------------------------------------------------------------------
// Menu
// ---------------------------------------------------------------------------

interface MenuProps {
  /** Whether the dropdown panel is visible. */
  isOpen: boolean;
  /** Called on click-outside, Escape, or when focus leaves the menu. */
  onClose: () => void;
  /** Panel contents rendered below the trigger when open. */
  contents: React.ReactNode;
  /** Trigger element(s). The consumer owns the open/close interaction. */
  children: React.ReactNode;
  /** Horizontal alignment of the panel relative to the trigger. Defaults to `"left"`. */
  align?: "left" | "right";
  /** Extra classes merged onto the dropdown panel. */
  panelClassName?: string;
  /** ARIA role for the panel div (default: `"menu"`). */
  role?: string;
  /** Accessible label for the panel element. */
  "aria-label"?: string;
}

/**
 * Controlled floating menu that renders a panel below the trigger (`children`)
 * when `isOpen`. Calls `onClose` on click-outside, Escape,
 * or when focus leaves. The caller owns all state.
 *
 * @example
 * const [open, setOpen] = useState(false);
 * <Menu
 *   isOpen={open}
 *   onClose={() => setOpen(false)}
 *   contents={<MenuItem onClick={() => setOpen(false)}>Option</MenuItem>}
 * >
 *   <Button onClick={() => setOpen(v => !v)}>Open</Button>
 * </Menu>
 */
function Menu(props: MenuProps) {
  const {
    isOpen,
    onClose,
    contents,
    children,
    align = "left",
    panelClassName,
    role = "menu",
    "aria-label": ariaLabel,
  } = props;
  const containerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!isOpen) return;
    function handleOutsideClick(e: MouseEvent) {
      if (
        containerRef.current &&
        !containerRef.current.contains(e.target as Node)
      ) {
        onClose();
      }
    }
    // Focus returns to the trigger only when it was inside the menu, so Escape
    // pressed in another control never moves the user's place in the page.
    function handleKeyDown(e: KeyboardEvent) {
      if (e.key !== "Escape" || e.defaultPrevented) return;
      const container = containerRef.current;
      const hadFocus = container?.contains(document.activeElement);
      onClose();
      if (hadFocus) {
        container
          ?.querySelector<HTMLElement>("button, a, [tabindex]")
          ?.focus();
      }
    }
    document.addEventListener("mousedown", handleOutsideClick);
    document.addEventListener("keydown", handleKeyDown);
    return () => {
      document.removeEventListener("mousedown", handleOutsideClick);
      document.removeEventListener("keydown", handleKeyDown);
    };
  }, [isOpen, onClose]);

  // Close when focus moves elsewhere (e.g. tabbing past the last item). A null
  // relatedTarget means focus left for nothing focusable or the window blurred.
  function handleBlur(e: FocusEvent<HTMLDivElement>) {
    if (
      isOpen &&
      e.relatedTarget &&
      !e.currentTarget.contains(e.relatedTarget)
    ) {
      onClose();
    }
  }

  return (
    <div ref={containerRef} className="relative" onBlur={handleBlur}>
      {children}
      {isOpen && (
        <div
          role={role}
          aria-label={ariaLabel}
          className={cn(
            "absolute top-full z-50 mt-1 min-w-40 rounded-lg border border-border bg-background shadow-md py-1 overflow-y-auto",
            align === "right" ? "right-0" : "left-0",
            panelClassName,
          )}
        >
          {contents}
        </div>
      )}
    </div>
  );
}

// ---------------------------------------------------------------------------
// MenuItem
// ---------------------------------------------------------------------------

interface MenuItemBaseProps extends React.ComponentProps<"button"> {
  /** Discriminant - omit or set `false` for a regular item. */
  group?: false;
  /** Highlights the item as the currently active selection. */
  selected?: boolean;
  /** When provided, renders as a Next.js Link instead of a button. */
  href?: string;
}

interface MenuItemGroupProps {
  /** Discriminant - must be `true` to render as a collapsible group header row. */
  group: true;
  /** Header text rendered on the collapsible group row. */
  label: React.ReactNode;
  /** Whether the group body is expanded. */
  isOpen?: boolean;
  /** Called when the group header row is clicked (use to toggle `isOpen`). */
  onClick?: () => void;
  /** Items shown beneath the header when `isOpen` is true. */
  children?: React.ReactNode;
  /** Extra classes merged onto the group header button. */
  className?: string;
}

type MenuItemProps = MenuItemBaseProps | MenuItemGroupProps;

/**
 * A selectable row inside a `Menu`. When `group` is true, renders as a
 * collapsible group header; `children` are shown beneath it when `isOpen`.
 *
 * @example
 * // Regular item
 * <MenuItem selected={active} onClick={() => pick(id)}>Chapter 5</MenuItem>
 *
 * // Collapsible group
 * <MenuItem group label="Volume 1" isOpen={expanded} onClick={toggle}>
 *   <MenuItem onClick={() => pick(id)}>Chapter 1</MenuItem>
 * </MenuItem>
 */
function MenuItem(props: MenuItemProps) {
  if (props.group) {
    const { isOpen, label, onClick, children, className } = props;
    return (
      <div>
        <button
          type="button"
          onClick={onClick}
          aria-expanded={isOpen}
          className={cn(
            "flex w-full items-center gap-1.5 px-3 py-1.5 text-left text-xs font-semibold uppercase tracking-wide text-muted-foreground hover:bg-muted outline-none focus-visible:bg-muted focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring",
            className,
          )}
        >
          <ChevronDownIcon
            aria-hidden
            className={cn(
              "size-3 shrink-0 transition-transform",
              !isOpen && "-rotate-90",
            )}
          />
          {label}
        </button>
        {isOpen && children}
      </div>
    );
  }

  const { selected, className, href, onClick, children, ...rest } = props;
  const itemClass = cn(
    "flex items-center gap-2 w-full px-3 py-1.5 text-sm font-normal hover:bg-muted cursor-pointer outline-none focus-visible:bg-muted focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring",
    selected ? "bg-primary/10 font-medium text-primary" : "text-foreground",
    className,
  );
  if (href) {
    return (
      <Link
        href={href}
        role="menuitem"
        className={itemClass}
        onClick={onClick ? () => onClick({} as never) : undefined}
      >
        {children}
      </Link>
    );
  }
  return (
    <button
      type="button"
      role={selected === undefined ? "menuitem" : "menuitemradio"}
      aria-checked={selected}
      className={itemClass}
      onClick={onClick}
      {...rest}
    >
      {children}
    </button>
  );
}

export { Menu, MenuItem };
