import { mkdirSync, readdirSync, readFileSync, renameSync, writeFileSync } from "node:fs";
import path from "node:path";
import type { Batch } from "./types";

const ROOT = path.join(process.cwd(), ".ingest");

function batchPath(id: string) {
  // The id comes from the URL; keep it inside `.ingest/`.
  if (!/^[\p{L}\p{N}][\p{L}\p{N}.-]*$/u.test(id)) throw new Error("Invalid batch id.");
  return path.join(ROOT, `${id}.json`);
}

/** File-safe batch id for a chapter; re-running a chapter replaces its batch. */
export function batchId(chapterId: number, displayName: string): string {
  return `${chapterId}-${displayName.replace(/[^\p{L}\p{N}.]+/gu, "-").replace(/-+$/, "")}`;
}

/** Writes via a temp file so a poll never reads half a batch. */
export function saveBatch(batch: Batch): void {
  mkdirSync(ROOT, { recursive: true });
  const file = batchPath(batch.id);
  writeFileSync(`${file}.tmp`, JSON.stringify(batch, null, 2));
  renameSync(`${file}.tmp`, file);
}

/** Reads one batch, or null when it does not exist. */
export function readBatch(id: string): Batch | null {
  try {
    return JSON.parse(readFileSync(batchPath(id), "utf8")) as Batch;
  } catch {
    return null;
  }
}

/** Every stored batch, newest first. */
export function listBatches(): Batch[] {
  let files: string[];
  try {
    files = readdirSync(ROOT).filter((f) => f.endsWith(".json"));
  } catch {
    return [];
  }
  return files
    .map((f) => readBatch(f.slice(0, -".json".length)))
    .filter((b): b is Batch => !!b?.context)
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
}
