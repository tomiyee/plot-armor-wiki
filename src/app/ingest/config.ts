/** Serial the tool writes to; override with INGEST_SERIAL in .env.local. */
export const SERIAL_SLUG = process.env.INGEST_SERIAL ?? "wandering-inn";

/** Database this process is connected to (see `npm run dev:dev` / `dev:prod`). */
export const DB_ENV = (process.env.DB_ENV ?? "prod").trim().toLowerCase();

declare global {
  var __ingestRunning: Set<string> | undefined;
}

/**
 * Batches with a live Claude process. Kept on globalThis so it survives hot
 * reloads; a "running" batch missing from it was interrupted by a restart.
 */
export const runningBatches = (globalThis.__ingestRunning ??= new Set<string>());
