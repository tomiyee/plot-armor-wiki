"use client";

import { useState, useEffect, useCallback, useRef } from "react";
import { useRouter } from "next/navigation";
import { SearchIcon } from "lucide-react";
import { Button } from "@/components/ui/Button";
import { Dialog } from "@/components/ui/Dialog";
import { Text } from "@/components/ui/Text";
import { Tooltip } from "@/components/ui/Tooltip";
import {
  Command,
  CommandEmpty,
  CommandInput,
  CommandItem,
  CommandList,
} from "@/components/ui/Command";
import {
  searchPages,
  type PageSearchResult,
} from "@/app/[serial]/search-actions";

/** Debounce delay in milliseconds before firing the server-side search. */
const DEBOUNCE_MS = 300;

type SerialSearchProps = {
  /** The slug of the currently active serial, used to scope the page search. */
  serialSlug: string;
  /** When true, shows a "+ Page {query}" option so admins can jump directly to the new-page form. */
  isAdmin: boolean;
  /**
   * `"icon"` is the compact navbar trigger; `"button"` is a labelled outline button for in-page use.
   * @default "icon"
   */
  variant?: "icon" | "button";
  /**
   * Registers the global Cmd/Ctrl+K shortcut. Disable on secondary instances so one keypress doesn't open two dialogs.
   * @default true
   */
  enableShortcut?: boolean;
};

/**
 * Search icon button + command-palette dialog for the navbar. Only rendered
 * when inside a serial route. Performs debounced server-side search filtered
 * to pages visible at the user's current chapter cutoff (spoiler-safe).
 *
 * Shows a "Type to search" prompt on open so the palette is never populated
 * by an expensive fetch-all. Results are capped at 20 rows server-side.
 *
 * Also responds to Cmd+K / Ctrl+K.
 *
 * @example
 * <SerialSearch serialSlug="my-serial" isAdmin={false} />
 *
 * // Secondary in-page trigger (navbar instance keeps the shortcut)
 * <SerialSearch serialSlug="my-serial" isAdmin={false} variant="button" enableShortcut={false} />
 */
export function SerialSearch(props: SerialSearchProps) {
  const { serialSlug, isAdmin, variant = "icon", enableShortcut = true } = props;
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const [results, setResults] = useState<PageSearchResult[]>([]);
  const [isLoading, setIsLoading] = useState(false);
  /**
   * Tracks the highlighted CommandItem value. Driving this externally prevents
   * cmdk from retaining focus on the "+ Page" item when real results load above
   * it — cmdk sees the item still in the list and does not auto-move selection.
   */
  const [selectedValue, setSelectedValue] = useState("");
  const router = useRouter();
  /** Ref to track the debounce timer so we can cancel it on each keystroke. */
  const debounceRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  // Debounced server-side search: fires 300 ms after the user stops typing.
  // Clears results immediately on empty query so the empty-state prompt appears.
  useEffect(() => {
    if (debounceRef.current) clearTimeout(debounceRef.current);

    if (!query.trim()) {
      setResults([]);
      setIsLoading(false);
      return;
    }

    let cancelled = false;
    setIsLoading(true);
    debounceRef.current = setTimeout(() => {
      searchPages(serialSlug, query).then((data) => {
        if (!cancelled) {
          setResults(data);
          setIsLoading(false);
        }
      });
    }, DEBOUNCE_MS);

    return () => {
      cancelled = true;
      if (debounceRef.current) clearTimeout(debounceRef.current);
    };
  }, [query, serialSlug]);

  // Reset highlighted item to the first result whenever the result set changes.
  // Without this, cmdk keeps the "+ Page" item highlighted when results load
  // above it because the item is still present in the list.
  useEffect(() => {
    if (results.length > 0) {
      setSelectedValue(results[0].name);
    } else if (isAdmin && query.trim()) {
      setSelectedValue(`+ Page ${query.trim()}`);
    } else {
      setSelectedValue("");
    }
  }, [results, isAdmin, query]);

  // Keyboard shortcut: Cmd+K / Ctrl+K
  useEffect(() => {
    if (!enableShortcut) return;
    function handleKey(e: KeyboardEvent) {
      if (e.key === "k" && (e.metaKey || e.ctrlKey)) {
        e.preventDefault();
        setOpen(true);
      }
    }
    document.addEventListener("keydown", handleKey);
    return () => document.removeEventListener("keydown", handleKey);
  }, [enableShortcut]);

  const handleSelect = useCallback(
    (slug: string) => {
      router.push(`/${serialSlug}/${slug}`);
      setOpen(false);
      setQuery("");
    },
    [router, serialSlug],
  );

  const handleCreatePage = useCallback(() => {
    window.open(
      `/${serialSlug}/new?name=${encodeURIComponent(query.trim())}`,
      "_blank",
    );
    setOpen(false);
    setQuery("");
  }, [serialSlug, query]);

  return (
    <>
      {variant === "button" ? (
        <Button variant="outline" onClick={() => setOpen(true)}>
          <SearchIcon className="size-4" />
          Search this wiki
        </Button>
      ) : (
        <Tooltip content="Search pages (Ctrl+K)" side="bottom">
          <Button
            variant="ghost"
            size="icon"
            aria-label="Search pages (Ctrl+K)"
            onClick={() => setOpen(true)}
          >
            <SearchIcon className="size-4" />
          </Button>
        </Tooltip>
      )}
      <Dialog
        isOpen={open}
        onClose={() => { setOpen(false); setQuery(""); }}
        showCloseButton={false}
      >
        <Command
          shouldFilter={false}
          value={selectedValue}
          onValueChange={setSelectedValue}
        >
          <CommandInput
            placeholder="Search pages…"
            autoFocus
            value={query}
            onValueChange={setQuery}
          />
          <CommandList>
            <CommandEmpty>
              {!query.trim()
                ? "Search for a page - type a name to find it"
                : isLoading
                  ? "Searching…"
                  : "No pages found."}
            </CommandEmpty>
            {results.map((page) => (
              <CommandItem
                key={page.id}
                value={page.name}
                onSelect={() => handleSelect(page.slug)}
              >
                <div className="flex min-w-0 flex-col">
                  {page.name}
                  {page.matchedTitle && (
                    <Text as="span" muted className="text-xs">
                      {page.matchedTitle.isRedirect
                        ? "Redirected from"
                        : "Previously"}{" "}
                      &ldquo;{page.matchedTitle.title}&rdquo;
                    </Text>
                  )}
                </div>
              </CommandItem>
            ))}
            {isAdmin && query.trim() && (
              <CommandItem
                value={`+ Page ${query.trim()}`}
                onSelect={handleCreatePage}
              >
                + Page &ldquo;{query.trim()}&rdquo;
              </CommandItem>
            )}
          </CommandList>
        </Command>
      </Dialog>
    </>
  );
}
