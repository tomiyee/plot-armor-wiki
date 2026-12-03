"use client";

import Link from "next/link";
import { useDeferredValue, useMemo } from "react";
import { AlertTriangle, ArrowUpRight, BookOpen } from "lucide-react";
import { Box } from "@/components/ui/Box";
import { Text } from "@/components/ui/Text";
import { findSimilarTitles } from "@/lib/similar-titles";

/** Minimal serial shape needed to render a match. */
export type ExistingSerialStub = {
  title: string;
  slug: string;
  splashArtUrl: string | null;
};

type SimilarWikisNoticeProps = {
  /** Current value of the title input. */
  title: string;
  /** Every wiki on the platform, matched against `title`. */
  existingSerials: ExistingSerialStub[];
};

/**
 * Inline warning listing existing wikis whose title resembles the one being
 * typed, so users contribute to an existing wiki instead of creating a
 * duplicate. Renders nothing when there are no matches.
 *
 * @example
 * <SimilarWikisNotice title={title} existingSerials={serials} />
 */
export function SimilarWikisNotice(props: SimilarWikisNoticeProps) {
  const { title, existingSerials } = props;
  const deferredTitle = useDeferredValue(title);
  const matches = useMemo(
    () => findSimilarTitles(deferredTitle, existingSerials, (s) => s.title),
    [deferredTitle, existingSerials],
  );

  if (matches.length === 0) return null;
  const exact = matches[0].score === 1;

  return (
    <Box
      col
      role="status"
      aria-live="polite"
      className="gap-3 rounded-lg border border-amber-500/40 bg-amber-500/10 p-4"
    >
      <Box className="items-start gap-2">
        <AlertTriangle className="mt-0.5 size-4 shrink-0 text-amber-600" />
        <Box col className="gap-0.5">
          <Text variant="label">
            {exact
              ? "A wiki with this title already exists"
              : "Similar wikis already exist"}
          </Text>
          <Text className="text-sm text-muted-foreground">
            Consider contributing to an existing wiki instead of creating a
            duplicate.
          </Text>
        </Box>
      </Box>
      <ul className="flex flex-col gap-1.5">
        {matches.map(({ item }) => (
          <li key={item.slug}>
            <Link
              href={`/${item.slug}`}
              target="_blank"
              className="group flex items-center gap-3 rounded-md border border-border bg-background px-3 py-2 transition-colors hover:border-primary/50"
            >
              {item.splashArtUrl ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img
                  src={item.splashArtUrl}
                  alt=""
                  className="size-8 rounded object-cover"
                />
              ) : (
                <Box className="size-8 items-center justify-center rounded bg-muted">
                  <BookOpen className="size-4 text-muted-foreground" />
                </Box>
              )}
              <Box col className="min-w-0 flex-1">
                <Text className="truncate text-sm font-medium text-foreground">
                  {item.title}
                </Text>
                <Text className="truncate text-xs text-muted-foreground">
                  /{item.slug}
                </Text>
              </Box>
              <ArrowUpRight className="size-4 text-muted-foreground group-hover:text-primary" />
            </Link>
          </li>
        ))}
      </ul>
    </Box>
  );
}
