"use client";

import { useEffect, useId, useRef, useState } from "react";
import type { ReactNode } from "react";
import { flushSync } from "react-dom";
import Image from "next/image";
import { ChevronDown } from "lucide-react";
import { Button } from "@/components/ui/Button";
import { Text } from "@/components/ui/Text";
import { cn } from "@/lib/utils";

type PageInfoboxProps = {
  /** Page title at the reader's cutoff; also the image's alt text. */
  title: string;
  /** Cover image URL, or null when absent. */
  imageUrl: string | null;
  /** Rendered infobox fields. */
  children?: ReactNode;
};

/**
 * Infobox card floated beside the page body. On mobile it starts collapsed, so
 * the article's first sentence stays above the fold.
 */
export function PageInfobox(props: PageInfoboxProps) {
  const { title, imageUrl, children } = props;
  const [isExpanded, setIsExpanded] = useState(false);
  const contentId = useId();
  const contentRef = useRef<HTMLDivElement>(null);

  // The reference list links back to citations in here, and the browser cannot
  // scroll to a target inside a collapsed box.
  useEffect(() => {
    const revealTarget = (hash: string) => {
      const target = document.getElementById(hash.slice(1));
      if (!target || !contentRef.current?.contains(target)) return;
      flushSync(() => setIsExpanded(true));
      target.scrollIntoView();
    };
    const handleHashChange = () => revealTarget(window.location.hash);
    // Clicking a link to the current hash fires no `hashchange`.
    const handleClick = (event: MouseEvent) => {
      if (!(event.target instanceof Element)) return;
      const link = event.target.closest<HTMLAnchorElement>('a[href^="#"]');
      if (link && link.hash === window.location.hash) revealTarget(link.hash);
    };
    // The page may load with the hash already set. `flushSync` cannot run
    // inside an effect, so wait a frame.
    const frame = requestAnimationFrame(handleHashChange);
    window.addEventListener("hashchange", handleHashChange);
    document.addEventListener("click", handleClick);
    return () => {
      cancelAnimationFrame(frame);
      window.removeEventListener("hashchange", handleHashChange);
      document.removeEventListener("click", handleClick);
    };
  }, []);

  return (
    <aside className="mb-4 sm:float-right sm:w-72 sm:ml-4 rounded-lg border border-border bg-muted/40 p-3 flex flex-col gap-2">
      <Text
        as="div"
        className="hidden text-center font-semibold text-foreground sm:block"
      >
        {title}
      </Text>
      <Button
        variant="ghost"
        className="-m-2 h-auto justify-between gap-3 p-2 sm:hidden"
        aria-expanded={isExpanded}
        aria-controls={contentId}
        onClick={() => setIsExpanded((v) => !v)}
      >
        <span className="min-w-0 truncate font-semibold">{title}</span>
        <span className="flex shrink-0 items-center gap-1 text-xs text-muted-foreground">
          {isExpanded ? "Hide details" : "Show details"}
          <ChevronDown
            className={cn("transition-transform", isExpanded && "rotate-180")}
          />
        </span>
      </Button>

      <div
        ref={contentRef}
        id={contentId}
        className={cn(
          "flex-col gap-2 sm:flex",
          isExpanded ? "mt-2 flex sm:mt-0" : "hidden",
        )}
      >
        {imageUrl && (
          <Image
            src={imageUrl}
            alt={title}
            width={288}
            height={288}
            unoptimized
            className="w-full rounded object-cover"
          />
        )}
        {children}
      </div>
    </aside>
  );
}
