import { applyPageContentRevision, applyPageInfoboxRevision } from "@/app/[serial]/[page]/revisionHelpers";
import { fetchPageContentAtIdx, fetchPageInfoboxAtIdx, getSerialPages } from "@/data/pages/queries";
import { db } from "@/db/index";
import { chapterSynopses } from "@/db/schema";
import { fetchChapterSynopsis } from "@/data/chapters/queries";
import { createPageRecord } from "@/lib/createPageRecord";
import { unlink } from "./items";
import type { Batch, IngestItem } from "./types";

/**
 * Writes the chosen items at the batch's chapter in one transaction: all of
 * them land, or none do. Links to proposed pages that were not chosen become
 * plain text, so skipping a page never leaves a dead link.
 */
export async function applyItems(batch: Batch, chosen: IngestItem[]): Promise<void> {
  const { serial, chapter, homePageId, existingSynopsis } = batch.context;
  const live = await getSerialPages(serial.id);
  const idBySlug = new Map(live.map((p) => [p.slug, p.id]));
  const titles = new Map(batch.items.map((i) => [i.slug, i.title]));
  const creating = new Set(chosen.filter((i) => i.kind === "new").map((i) => i.slug));
  const proposed = new Set(batch.items.filter((i) => i.kind === "new").map((i) => i.slug));
  const finish = (md: string) =>
    unlink(
      md,
      (slug) => !proposed.has(slug) || creating.has(slug) || idBySlug.has(slug),
      (slug) => titles.get(slug) ?? slug,
    );

  // Refuse to overwrite edits made in the wiki since the proposals were generated.
  for (const item of chosen) {
    if (item.kind === "synopsis") {
      if (((await fetchChapterSynopsis(chapter.id)) ?? "").trim() !== existingSynopsis.trim())
        throw new Error("The synopsis changed since these proposals were generated. Regenerate, or uncheck it.");
    } else if (item.kind === "update") {
      const [body, infobox] = await Promise.all([
        fetchPageContentAtIdx(item.pageId!, chapter.idx),
        fetchPageInfoboxAtIdx(item.pageId!, chapter.idx),
      ]);
      if (body.content !== item.baseBody || infobox.content !== item.baseInfobox)
        throw new Error(`"${item.title}" changed since these proposals were generated. Regenerate, or uncheck it.`);
    }
  }

  await db.transaction(async (tx) => {
    // Parents first; a parent that is not being created falls back to the home page.
    const pending = new Map(chosen.filter((i) => i.kind === "new").map((i) => [i.slug, i]));
    while (pending.size) {
      const next =
        [...pending.values()].find((i) => !i.parentSlug || !pending.has(i.parentSlug)) ??
        [...pending.values()][0];
      pending.delete(next.slug);
      const parentPageId = (next.parentSlug && idBySlug.get(next.parentSlug)) || homePageId;
      if (!parentPageId) throw new Error("The serial has no home page to file new pages under.");
      const { id, slug } = await createPageRecord(
        { serialId: serial.id, name: next.title, introChapterId: chapter.id, parentPageId },
        tx,
      );
      // Links were written for the plain slug; a "-2" suffix would point them elsewhere.
      if (slug !== next.slug)
        throw new Error(`A page with the slug "${next.slug}" already exists (deleted, or introduced in a later chapter). Uncheck "${next.title}".`);
      idBySlug.set(slug, id);
    }
    for (const item of chosen) {
      const body = finish(item.body);
      if (item.kind === "synopsis") {
        await tx
          .insert(chapterSynopses)
          .values({ chapterId: chapter.id, content: body })
          .onConflictDoUpdate({
            target: chapterSynopses.chapterId,
            set: { content: body, updatedAt: new Date() },
          });
        continue;
      }
      const pageId = item.pageId ?? idBySlug.get(item.slug)!;
      const infobox = finish(item.infobox);
      if (body !== item.baseBody)
        await applyPageContentRevision(tx, pageId, chapter.id, chapter.idx, body);
      if (infobox !== item.baseInfobox) {
        const { imageUrl } = await fetchPageInfoboxAtIdx(pageId, chapter.idx);
        await applyPageInfoboxRevision(tx, pageId, chapter.id, chapter.idx, infobox, imageUrl, true);
      }
    }
  });
}
