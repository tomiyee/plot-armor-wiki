import type { Metadata } from "next";
import Link from "next/link";
import NewSerialForm from "./NewSerialForm";
import { AccessNotice } from "@/components/AccessNotice";
import { buttonVariants } from "@/components/ui/Button";
import { cn } from "@/lib/utils";
import { isAuthenticated } from "@/lib/auth-guard";
import { fetchAllSerials } from "@/data/serials/queries";
import { MainScrollArea } from "@/components/ui/MainScrollArea";

export const metadata: Metadata = { title: "Create a wiki" };

type NewSerialPageProps = {
  /** Query params; `title` pre-fills the title field (e.g. from a no-results search). */
  searchParams: Promise<{ title?: string }>;
};

/**
 * Create-a-wiki route. `createSerial` requires a session, so signed-out
 * visitors get a sign-in prompt up front rather than a form that fails on submit.
 *
 * @example
 * // Rendered by Next.js for /new and /new?title=One%20Piece
 */
export default async function NewSerialPage(props: NewSerialPageProps) {
  const { searchParams } = props;
  const [{ title }, userId, serials] = await Promise.all([
    searchParams,
    isAuthenticated(),
    fetchAllSerials(),
  ]);

  if (!userId) {
    const callbackUrl = title ? `/new?title=${encodeURIComponent(title)}` : "/new";
    return (
      <MainScrollArea>
        <AccessNotice
          title="Sign in to create a wiki"
          description="You need an account to create a wiki. You'll become its first admin."
          actions={
            <>
              <Link
                href={`/signin?callbackUrl=${encodeURIComponent(callbackUrl)}`}
                className={cn(buttonVariants())}
              >
                Sign in
              </Link>
              <Link href="/" className={cn(buttonVariants({ variant: "outline" }))}>
                Browse wikis
              </Link>
            </>
          }
        />
      </MainScrollArea>
    );
  }

  const existingSerials = serials.map(({ title, slug, splashArtUrl }) => ({
    title,
    slug,
    splashArtUrl,
  }));
  return <NewSerialForm defaultTitle={title} existingSerials={existingSerials} />;
}
