import {
  fetchActiveParentPagesAtIdx,
  fetchPageContentAtIdx,
  fetchPageInfoboxAtIdx,
  fetchSerialHomePage,
  fetchSerialPagesAtIdx,
  fetchSerialPageTitlesAtIdx,
} from "@/data/pages/queries";
import { fetchChapterSynopsis, getSerialVolumesAndChapters } from "@/data/chapters/queries";
import { getSerialBySlug } from "@/data/serials/queries";
import { linkTargets } from "./items";
import type { ContextPage, IngestContext } from "./types";

const STOPWORDS = new Set(["the", "and", "for", "with", "from", "his", "her", "its"]);

/** Reads a page at chapter index `N`, plus its previous text when it already has a revision there. */
async function loadPage(
  { id, slug, title, aliases }: Omit<ContextPage, "content" | "infobox">,
  N: number,
): Promise<ContextPage> {
  const [body, infobox] = await Promise.all([
    fetchPageContentAtIdx(id, N),
    fetchPageInfoboxAtIdx(id, N),
  ]);
  const page = { id, slug, title, aliases, content: body.content, infobox: infobox.content };
  if (body.lastUpdatedChapterIdx !== N && infobox.lastUpdatedChapterIdx !== N) return page;
  const [oldBody, oldInfobox] = await Promise.all([
    fetchPageContentAtIdx(id, N - 1),
    fetchPageInfoboxAtIdx(id, N - 1),
  ]);
  return { ...page, before: { content: oldBody.content, infobox: oldInfobox.content } };
}

/** Lowercased words of `s`, so phrases can be matched on word boundaries. */
const words = (s: string) => s.toLowerCase().match(/[\p{L}\p{N}]+/gu) ?? [];

/**
 * Reads the wiki as a reader at the target chapter sees it. Everything goes
 * through the chapter-capped DAL queries, so the model cannot see (or leak)
 * later chapters.
 *
 * `pages` go into the prompt: those named in the chapter, introduced or already
 * revised at this chapter, linked from a recent synopsis, or linked
 * from one of those pages when the chapter uses a word of their title (this
 * catches "the Dragon" for "Cave Dragon"). Their parents come along so new
 * pages can be filed under the right category. All other pages are
 * `otherPages`, which the model can open when it needs them.
 */
export async function buildContext(
  serialSlug: string,
  chapterId: number,
  text: string,
): Promise<IngestContext> {
  const serial = await getSerialBySlug(serialSlug);
  if (!serial) throw new Error(`Serial "${serialSlug}" not found.`);
  const { chapterList } = await getSerialVolumesAndChapters(serial.id);
  const chapter = chapterList.find((c) => c.id === chapterId);
  if (!chapter) throw new Error("Chapter not found.");
  const N = chapter.idx;

  const [visible, titleRows, home, existingSynopsis, previousSynopses] = await Promise.all([
    fetchSerialPagesAtIdx(serial.id, N),
    fetchSerialPageTitlesAtIdx(serial.id, N),
    fetchSerialHomePage(serial.id),
    fetchChapterSynopsis(chapter.id),
    Promise.all(
      chapterList
        .filter((c) => c.idx < N)
        .sort((a, b) => a.idx - b.idx)
        .slice(-3)
        .map(async (c) => ({
          chapter: c.displayName,
          content: (await fetchChapterSynopsis(c.id))?.trim() ?? "",
        })),
    ),
  ]);

  const history = new Map<number, string[]>();
  for (const r of titleRows) history.set(r.pageId, [...(history.get(r.pageId) ?? []), r.title]);
  const stubs = visible
    .filter((p) => p.id !== home?.id)
    .map((p) => {
      const titles = history.get(p.id) ?? [];
      const title = titles.at(-1) ?? p.name;
      const aliases = [...new Set([p.name, ...titles])].filter((t) => t !== title);
      return { id: p.id, slug: p.slug, title, aliases, introChapterId: p.introChapterId };
    });
  const byId = new Map(stubs.map((p) => [p.id, p]));
  const bySlug = new Map(stubs.map((p) => [p.slug, p]));

  const textWords = words(text);
  const haystack = ` ${textWords.join(" ")} `;
  const textSet = new Set(textWords);
  const named = (t: string) => words(t).length > 0 && haystack.includes(` ${words(t).join(" ")} `);
  const sharesWord = (t: string) =>
    words(t).some((w) => w.length > 2 && !STOPWORDS.has(w) && textSet.has(w));

  const loaded = new Map(
    await Promise.all(stubs.map(async (p) => [p.id, await loadPage(p, N)] as const)),
  );

  const full = new Set(
    stubs
      .filter((p) => p.introChapterId === chapter.id || [p.title, ...p.aliases].some(named))
      .map((p) => p.id),
  );
  for (const [id, p] of loaded) if (p.before) full.add(id);
  for (const id of [...full])
    for (const slug of linkTargets(loaded.get(id)!.content)) {
      const p = bySlug.get(slug);
      if (p && [p.title, ...p.aliases].some(sharesWord)) full.add(p.id);
    }
  for (const { content } of previousSynopses)
    for (const slug of linkTargets(content)) {
      const p = bySlug.get(slug);
      if (p) full.add(p.id);
    }
  // A Set visits members added while iterating, so this walks up to the root.
  for (const id of full)
    for (const parent of await fetchActiveParentPagesAtIdx(id, N))
      if (byId.has(parent.id)) full.add(parent.id);

  const pages = [...full].sort((a, b) => a - b).map((id) => loaded.get(id)!);

  return {
    serial: { id: serial.id, slug: serial.slug, title: serial.title },
    chapter: { id: chapter.id, idx: N, displayName: chapter.displayName },
    refToken: `${serial.chapterType}:${chapter.displayName}`,
    homePageId: home?.id ?? null,
    existingSynopsis: existingSynopsis?.trim() ? existingSynopsis : "",
    previousSynopses: previousSynopses.filter((s) => s.content),
    pages,
    otherPages: [...loaded.values()].filter((p) => !full.has(p.id)),
  };
}
