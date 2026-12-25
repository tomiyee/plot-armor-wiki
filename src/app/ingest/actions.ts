"use server";

import { requireSiteAdmin } from "@/lib/auth-guard";
import { applyItems } from "@/ingest/apply";
import { buildContext } from "@/ingest/context";
import { generate } from "@/ingest/generate";
import { buildItems } from "@/ingest/items";
import { batchId, readBatch, saveBatch } from "@/ingest/store";
import type { Batch, Capture, ContextPage, IngestContext } from "@/ingest/types";
import { DB_ENV, runningBatches, SERIAL_SLUG } from "./config";

/** Drops the text of pages the model did not see; storing the whole wiki per run is waste. */
const withoutUnreadText = (context: IngestContext): IngestContext => ({
  ...context,
  otherPages: context.otherPages.map(({ id, slug, title, aliases }) => ({
    id, slug, title, aliases, content: "", infobox: "",
  })),
});

/**
 * Starts a background Claude run for a chapter and returns its batch id at
 * once; the page polls the batch file. Re-running a chapter replaces its batch.
 */
export async function startIngest(
  capture: Capture,
  chapterId: number,
): Promise<{ id?: string; error?: string }> {
  await requireSiteAdmin();
  if (!capture.text.trim()) return { error: "The chapter text is empty." };
  try {
    const context = await buildContext(SERIAL_SLUG, chapterId, capture.text);
    const id = batchId(chapterId, context.chapter.displayName);
    if (runningBatches.has(id)) return { id };
    const batch: Batch = {
      id,
      dbEnv: DB_ENV,
      status: "running",
      createdAt: new Date().toISOString(),
      capture,
      context: withoutUnreadText(context),
      items: [],
    };
    saveBatch(batch);
    runningBatches.add(id);
    // Not awaited: the run outlives this request.
    void generate(context, capture)
      .then(({ output, usage, readSlugs }) => {
        // Pages the model opened count as seen, so it may update them.
        const read = (p: ContextPage) => readSlugs.includes(p.slug);
        const seen = {
          ...context,
          pages: [...context.pages, ...context.otherPages.filter(read)],
          otherPages: context.otherPages.filter((p) => !read(p)),
        };
        saveBatch({
          ...batch,
          status: "ready",
          usage,
          context: withoutUnreadText(seen),
          items: buildItems(output, seen, capture.text),
        });
      })
      .catch((e: unknown) =>
        saveBatch({ ...batch, status: "error", error: e instanceof Error ? e.message : String(e) }),
      )
      .finally(() => runningBatches.delete(id));
    return { id };
  } catch (e) {
    return { error: e instanceof Error ? e.message : String(e) };
  }
}

/** Runs a stored chapter again against the current wiki. */
export async function regenerate(id: string): Promise<{ error?: string }> {
  await requireSiteAdmin();
  const batch = readBatch(id);
  if (!batch) return { error: "Batch not found." };
  return startIngest(batch.capture, batch.context.chapter.id);
}

/** An item the reviewer approved, with the text as they left it. */
export type ApprovedItem = { key: string; body: string; infobox: string };

/** Writes the approved items to the wiki, all or nothing. */
export async function applyApproved(
  id: string,
  createdAt: string,
  approved: ApprovedItem[],
): Promise<{ error?: string }> {
  await requireSiteAdmin();
  const batch = readBatch(id);
  if (!batch || batch.createdAt !== createdAt || batch.status !== "ready")
    return { error: "These proposals were replaced. Reload the page." };
  if (batch.dbEnv !== DB_ENV)
    return { error: `Generated from the ${batch.dbEnv} database, but the app is running on ${DB_ENV}.` };
  const edits = new Map(approved.map((a) => [a.key, a]));
  const chosen = batch.items
    .filter((i) => edits.has(i.key) && !i.applied)
    .map((i) => ({ ...i, body: edits.get(i.key)!.body, infobox: edits.get(i.key)!.infobox }));
  try {
    await applyItems(batch, chosen);
  } catch (e) {
    return { error: e instanceof Error ? e.message : String(e) };
  }
  const done = new Map(chosen.map((i) => [i.key, { ...i, applied: true }]));
  saveBatch({ ...batch, items: batch.items.map((i) => done.get(i.key) ?? i) });
  return {};
}
