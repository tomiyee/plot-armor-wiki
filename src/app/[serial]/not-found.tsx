"use client";

import Link from "next/link";
import { useParams } from "next/navigation";
import { PageContainer } from "@/components/ui/PageContainer";
import { Text } from "@/components/ui/Text";
import { Box } from "@/components/ui/Box";
import { buttonVariants } from "@/components/ui/Button";
import { cn } from "@/lib/utils";
import { SerialSearch } from "@/components/navbar/SerialSearch";
import { BackButton } from "@/app/BackButton";

/**
 * 404 for missing pages inside a serial. Rendered within `[serial]/layout.tsx`,
 * so the serial navbar, chapter selector and search stay available, and the
 * home link returns to the serial rather than the site root.
 *
 * A Client Component because `not-found.tsx` receives no route params;
 * `useParams` supplies the serial slug. An unknown serial slug is rejected by
 * the layout itself and falls through to the root `not-found.tsx`.
 *
 * @example
 * // Rendered automatically when notFound() is called under /{serial}/…
 */
export default function SerialNotFound() {
  const { serial: serialSlug } = useParams<{ serial: string }>();

  return (
    <PageContainer className="flex flex-col items-center justify-center gap-6 py-24 text-center">
      <Text variant="h1">Page not found</Text>
      <Text muted>
        This wiki has no page at this address. It may have been renamed or
        deleted. Try searching for it.
      </Text>
      <Box className="flex-wrap justify-center gap-3">
        <SerialSearch
          serialSlug={serialSlug}
          isAdmin={false}
          variant="button"
          enableShortcut={false}
        />
        <Link
          href={`/${serialSlug}`}
          className={cn(buttonVariants({ variant: "outline" }))}
        >
          Go to wiki home
        </Link>
        <BackButton>Go back</BackButton>
      </Box>
    </PageContainer>
  );
}
