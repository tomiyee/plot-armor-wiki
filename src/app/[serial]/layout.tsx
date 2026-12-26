import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { getSerialBySlug } from "@/data/serials/queries";
import {
  getChapterCutoff,
  getSerialVolumesAndChapters,
  getUserProgress,
} from "@/data/chapters/queries";
import { isSerialAdmin } from "@/lib/auth-guard";
import { fetchPageChildPagesAtIdx, fetchSerialHomePage } from "@/data/pages/queries";
import { ChapterSelector } from "@/components/ChapterSelector";
import { SerialNavInjector } from "@/components/SerialNavInjector";
import { SerialTOC } from "@/components/SerialTOC";
import { SerialTOCDrawer } from "@/components/SerialTOCDrawer";
import { ChapterRow, NavbarSerialData } from "@/types";
import { auth } from "@/auth";
import { SerialTOCSidebar } from "@/components/SerialTOCSidebar";
import { MainScrollArea } from "@/components/ui/MainScrollArea";

interface SerialLayoutProps {
  /** Route segment children rendered inside the layout. */
  children: React.ReactNode;
  /** Next.js dynamic route params containing the `serial` slug. */
  params: Promise<{ serial: string }>;
}

/**
 * Titles the serial home and gives child routes a "Page · Serial · PlotArmor"
 * template. The template repeats the site name because Next.js applies only
 * the nearest parent template, not the root one too.
 */
export async function generateMetadata(
  props: Pick<SerialLayoutProps, "params">,
): Promise<Metadata> {
  const { params } = props;
  const { serial: serialSlug } = await params;
  const serial = await getSerialBySlug(serialSlug);
  if (!serial) return {};
  return {
    title: {
      default: serial.title,
      template: `%s · ${serial.title} · PlotArmor`,
    },
  };
}

/**
 * Layout for all pages under /{serial}/…. Injects typed serial data and a
 * pre-rendered ChapterSelector into the global navbar via SerialNavInjector.
 *
 * @example
 * // Automatically applied to /[serial], /[serial]/[schema], /[serial]/[schema]/[page], etc.
 */
export default async function SerialLayout(props: SerialLayoutProps) {
  const { children, params } = props;
  const { serial: serialSlug } = await params;

  const serial = await getSerialBySlug(serialSlug);

  if (!serial) {
    notFound();
  }

  // Read authenticated session to determine whether to load DB progress.
  const session = await auth();
  const userId = session?.user?.id ?? null;

  const [{ volumeList, chapterList }, adminStatus] = await Promise.all([
    getSerialVolumesAndChapters(serial.id),
    isSerialAdmin(serial.id),
  ]);

  // Every volume gets an entry (even empty ones), as SerialEditor's prop type expects.
  const chaptersByVolume: Record<number, ChapterRow[]> = Object.fromEntries(
    volumeList.map((v) => [v.id, []]),
  );
  for (const c of chapterList) {
    chaptersByVolume[c.volumeId]?.push(c);
  }

  // Priority (1): authenticated user's DB progress for this serial.
  // Priority (2): cookie/localStorage handled client-side by ChapterSelector.
  // Navbar "Pages" dropdown: immediate children of the Home page at the
  // reader's cutoff. Uses the same query as the serial home body so the two
  // lists agree and titles introduced after the cutoff are never leaked.
  const [
    dbChapterId,
    homePage,
    { cutoffIdx, readingChapterId: readingCookieChapterId },
  ] = await Promise.all([
    userId ? getUserProgress(userId, serial.id) : null,
    fetchSerialHomePage(serial.id),
    getChapterCutoff(serial.id),
  ]);
  // DB progress wins; otherwise fall back to the cookie mirrored by ChapterSelector.
  const readingChapterId = dbChapterId ?? readingCookieChapterId;
  const childPages = homePage
    ? await fetchPageChildPagesAtIdx(homePage.id, cutoffIdx)
    : [];
  const navPages = childPages
    .map((p) => ({ id: p.id, name: p.title, slug: p.slug }))
    .sort((a, b) => a.name.localeCompare(b.name));

  const serialNavData: NavbarSerialData = {
    serialSlug,
    serialTitle: serial.title,
    categories: navPages,
    isAdmin: adminStatus,
  };

  const tocContent = (
    <SerialTOC
      key="serial-toc"
      serialId={serial.id}
      serialSlug={serialSlug}
      volumes={volumeList}
      chaptersByVolume={chaptersByVolume}
      chapterType={serial.chapterType}
      readingChapterId={readingChapterId}
    />
  );

  return (
    <>
      <SerialNavInjector
        data={serialNavData}
        chapterSelectorSlot={
          <ChapterSelector
            key="chapter-selector"
            serialId={serial.id}
            serialSlug={serialSlug}
            chapterType={serial.chapterType}
            volumes={volumeList}
            chaptersByVolume={chaptersByVolume}
            initialChapterId={dbChapterId}
            isAuthenticated={!!userId}
          />
        }
        tocSlot={<SerialTOCDrawer key="toc-drawer" tocContent={tocContent} />}
        tocContent={tocContent}
      />
      {/* The scroll container is itself the flex row so the sidebar's `h-full`
          resolves to the visible height, whatever sits above it (navbar, preview
          banner). A viewport calc would overshoot and make short pages scroll. */}
      <MainScrollArea as="div" className="flex items-start justify-center">
        <aside className="sticky top-0 hidden h-full w-(--toc-sidebar-width) shrink-0 py-6 pl-4 md:block">
          <SerialTOCSidebar
            serialId={serial.id}
            serialSlug={serialSlug}
            volumes={volumeList}
            chaptersByVolume={chaptersByVolume}
            chapterType={serial.chapterType}
            volumeType={serial.volumeType}
            readingChapterId={readingChapterId}
            isAdmin={adminStatus}
          />
        </aside>
        <div className="min-h-full min-w-0 flex-1 md:max-w-[calc(var(--content-width)-var(--toc-sidebar-width))]">
          {children}
        </div>
      </MainScrollArea>
    </>
  );
}
