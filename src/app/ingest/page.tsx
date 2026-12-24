import Link from "next/link";
import { notFound } from "next/navigation";
import { PageContainer } from "@/components/ui/PageContainer";
import { Text } from "@/components/ui/Text";
import { getSerialVolumesAndChapters } from "@/data/chapters/queries";
import { getSerialBySlug } from "@/data/serials/queries";
import { listBatches, readBatch } from "@/ingest/store";
import { isSiteAdmin } from "@/lib/auth-guard";
import { CapturePanel } from "./CapturePanel";
import { DB_ENV, runningBatches, SERIAL_SLUG } from "./config";
import { ReviewPanel } from "./ReviewPanel";
import { RunStatus } from "./RunStatus";

type IngestPageProps = {
  /** `?batch=<id>` opens one chapter's proposals. */
  searchParams: Promise<{ batch?: string }>;
};

/** Private, local-only tool: chapter in, reviewed wiki changes out. */
export default async function IngestPage(props: IngestPageProps) {
  if (!(await isSiteAdmin())) notFound();
  const { batch: id } = await props.searchParams;
  const batch = id ? readBatch(id) : null;
  const prod = DB_ENV !== "dev";

  return (
    <main id="main-content" className="flex-1 min-h-0 overflow-y-scroll">
      <div className={`px-4 py-1.5 text-center text-sm ${prod ? "bg-destructive/15 text-destructive" : "bg-muted"}`}>
        Writes to the {prod ? "PRODUCTION" : "dev"} database
      </div>
      <PageContainer className="max-w-5xl py-8 flex flex-col gap-6">
        {id && !batch && <Text>No proposals found for this chapter.</Text>}
        {batch ? (
          <>
            <div className="flex flex-col gap-1">
              <Link href="/ingest" className="text-sm text-primary hover:underline">
                ← Chapters
              </Link>
              <Text variant="h1">{batch.context.chapter.displayName}</Text>
              {batch.usage && (
                <Text variant="label" muted>
                  {batch.usage.model} ({batch.usage.effort}) · {batch.usage.seconds}s · $
                  {batch.usage.costUsd.toFixed(2)} at API prices
                </Text>
              )}
            </div>
            <RunStatus
              // A new run starts with a fresh timer.
              key={`status-${batch.createdAt}`}
              id={batch.id}
              status={
                batch.status === "running" && !runningBatches.has(batch.id) ? "interrupted" : batch.status
              }
              error={batch.error}
              startedAt={batch.createdAt}
              applied={batch.items.some((i) => i.applied)}
            />
            {batch.status === "ready" && (
              <ReviewPanel key={batch.createdAt} batch={batch} />
            )}
          </>
        ) : (
          <Home />
        )}
      </PageContainer>
    </main>
  );
}

async function Home() {
  const serial = await getSerialBySlug(SERIAL_SLUG);
  if (!serial)
    return (
      <Text>
        No serial has the slug &quot;{SERIAL_SLUG}&quot; in this database. Set INGEST_SERIAL in
        .env.local.
      </Text>
    );
  const { chapterList } = await getSerialVolumesAndChapters(serial.id);
  const batches = listBatches().filter((b) => b.dbEnv === DB_ENV && b.context.serial.id === serial.id);
  return (
    <>
      <Text variant="h1">Add a chapter to {serial.title}</Text>
      <CapturePanel
        serialSlug={serial.slug}
        chapters={chapterList.map((c) => ({ id: c.id, displayName: c.displayName }))}
      />
      {batches.length > 0 && (
        <section className="flex flex-col gap-2">
          <Text variant="h2">Previous chapters</Text>
          <ul className="flex flex-col divide-y rounded-lg border">
            {batches.map((b) => {
              const applied = b.items.filter((i) => i.applied).length;
              return (
                <li key={b.id}>
                  <Link
                    href={`/ingest?batch=${encodeURIComponent(b.id)}`}
                    className="flex justify-between gap-4 px-4 py-2 hover:bg-muted"
                  >
                    <Text as="span">{b.context.chapter.displayName}</Text>
                    <Text as="span" variant="label" muted>
                      {b.status !== "ready" ? b.status : `${applied} of ${b.items.length} applied`}
                    </Text>
                  </Link>
                </li>
              );
            })}
          </ul>
        </section>
      )}
    </>
  );
}
