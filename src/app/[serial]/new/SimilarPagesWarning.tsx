import Link from "next/link";
import { Text } from "@/components/ui/Text";
import { Box } from "@/components/ui/Box";
import type { DuplicateMatch } from "./duplicate-pages";

type SimilarPagesWarningProps = {
  /** Possible duplicates, likeliest first. */
  matches: DuplicateMatch[];
  /** URL slug of the serial — used to build links to similar pages. */
  serialSlug: string;
  /** Label for the chapter unit (e.g. `"Chapter"`, `"Episode"`). */
  chapterType: string;
};

/**
 * Lists existing pages the new one may duplicate, with enough context (parent,
 * intro chapter) to tell similarly named pages apart. Pages beyond the reader's
 * cutoff are shown without their name.
 *
 * Returns null when there are no matches, so callers need no visibility guard.
 */
export function SimilarPagesWarning(props: SimilarPagesWarningProps) {
  const { matches, serialSlug, chapterType } = props;

  if (matches.length === 0) return null;

  return (
    <div
      role="status"
      className="mt-1 rounded-md border border-yellow-400 bg-yellow-50 dark:bg-yellow-950/30 dark:border-yellow-600 p-3"
    >
      <Text
        variant="label"
        className="text-yellow-800 dark:text-yellow-300 text-xs mb-1"
      >
        {matches.some((m) => m.isExact)
          ? "A page with this name already exists:"
          : "Similar pages:"}
      </Text>
      <Box col className="gap-0.5">
        {matches.map(({ page }) => (
          // Opens in a new tab so checking a match doesn't discard the form.
          <Link
            key={page.id}
            href={`/${serialSlug}/${page.slug}`}
            target="_blank"
            className="text-sm text-yellow-700 dark:text-yellow-400 hover:underline"
          >
            {page.title === null ? (
              `A page introduced in ${chapterType} ${page.introChapterName}`
            ) : (
              <>
                <strong>{page.title}</strong>
                {page.parentTitles.length > 0 &&
                  ` · under ${page.parentTitles.join(", ")}`}
                {page.introChapterName && ` · from ${page.introChapterName}`}
              </>
            )}
          </Link>
        ))}
      </Box>
    </div>
  );
}
