import { notFound } from "next/navigation";
import Link from "next/link";
import { Text } from "@/components/ui/Text";
import { Box } from "@/components/ui/Box";
import { PageContainer } from "@/components/ui/PageContainer";
import { buttonVariants } from "@/components/ui/Button";
import { cn } from "@/lib/utils";
import { AccessNotice } from "@/components/AccessNotice";
import { isAuthenticated, isSerialAdmin } from "@/lib/auth-guard";
import { NewPageForm } from "./NewPageForm";
import { getSerialBySlug } from "@/data/serials/queries";
import { getChapterCutoff } from "@/data/chapters/queries";
import { resolvePageRedirectsAtIdx } from "@/data/pages/queries";
import { getNewPageFormData } from "./queries";

interface NewPagePageProps {
  /** Next.js dynamic route params containing the `serial` slug. */
  params: Promise<{ serial: string }>;
  /** Query params; `parentPageId` pre-selects the parent; `name` pre-fills the page name field. */
  searchParams: Promise<{ parentPageId?: string; name?: string }>;
}

/**
 * Server Component for the new-page creation form. Visitors who can't create
 * pages get an `AccessNotice` (sign in / admins only) instead of a 404.
 *
 * @example
 * // Rendered by Next.js for /{serial}/new?parentPageId=12&name=Erin
 */
export default async function NewPagePage(props: NewPagePageProps) {
  const { params, searchParams } = props;
  const { serial: serialSlug } = await params;
  const { parentPageId: parentPageIdParam, name: nameParam } = await searchParams;
  const defaultParentPageId = parentPageIdParam
    ? parseInt(parentPageIdParam, 10)
    : undefined;
  const defaultName = nameParam || undefined;

  const serial = await getSerialBySlug(serialSlug);

  if (!serial) {
    notFound();
  }

  const [userId, adminStatus] = await Promise.all([
    isAuthenticated(),
    isSerialAdmin(serial.id),
  ]);

  // Permission failures get an explanation instead of a 404: the link isn't
  // broken, the visitor just can't use it yet.
  if (!userId) {
    const query = new URLSearchParams();
    if (parentPageIdParam) query.set("parentPageId", parentPageIdParam);
    if (nameParam) query.set("name", nameParam);
    const qs = query.toString();
    const callbackUrl = `/${serialSlug}/new${qs ? `?${qs}` : ""}`;
    return (
      <AccessNotice
        title="Sign in to create pages"
        description={`You need to be signed in as a ${serial.title} wiki admin to create pages.`}
        actions={
          <>
            <Link
              href={`/signin?callbackUrl=${encodeURIComponent(callbackUrl)}`}
              className={cn(buttonVariants())}
            >
              Sign in
            </Link>
            <Link
              href={`/${serialSlug}`}
              className={cn(buttonVariants({ variant: "outline" }))}
            >
              Back to wiki
            </Link>
          </>
        }
      />
    );
  }

  if (!adminStatus) {
    return (
      <AccessNotice
        title="Only wiki admins can create pages"
        description="You can still help: open an existing page and suggest an edit, and a wiki admin will review it."
        actions={
          <Link
            href={`/${serialSlug}`}
            className={cn(buttonVariants({ variant: "outline" }))}
          >
            Back to wiki
          </Link>
        }
      />
    );
  }

  const [{ readingChapterId }, { volumeList, chapterList, existingPages }] =
    await Promise.all([
      getChapterCutoff(serial.id),
      getNewPageFormData(serial.id),
    ]);

  const cutoffIdx = chapterList.find((c) => c.id === readingChapterId)?.idx ?? 0;
  const chapterIdxById = new Map(chapterList.map((c) => [c.id, c.idx]));
  const chapterLabelById = new Map(
    chapterList.map((c) => [c.id, `${serial.chapterType} ${c.displayName}`]),
  );

  // Annotate future pages with their intro chapter label so the similarity warning
  // can display "A page introduced in chapter X" without spoiling the name.
  const redirects = await resolvePageRedirectsAtIdx(serial.id, cutoffIdx);
  const allExistingPages = existingPages.map((page) => {
    const p = { ...page, isRedirected: redirects.has(page.id) };
    if (
      p.introChapterId !== null &&
      (chapterIdxById.get(p.introChapterId) ?? Infinity) > cutoffIdx
    ) {
      return { ...p, introChapterLabel: chapterLabelById.get(p.introChapterId) };
    }
    return p;
  });

  return (
    <main>
      <PageContainer className="max-w-lg">
        <Box col className="gap-8">
          {/* Breadcrumb */}
          <Text muted className="text-sm">
            <Link href={`/${serialSlug}`} className="hover:underline">
              {serial.title}
            </Link>
          </Text>

          <Text variant="h1" className="text-2xl">
            New page
          </Text>

          <NewPageForm
            serialSlug={serialSlug}
            chapterType={serial.chapterType}
            volumeList={volumeList}
            chapterList={chapterList}
            existingPages={allExistingPages}
            defaultParentPageId={defaultParentPageId}
            defaultIntroChapterId={readingChapterId ?? undefined}
            defaultName={defaultName}
          />
        </Box>
      </PageContainer>
    </main>
  );
}
