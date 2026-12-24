import { spawn } from "node:child_process";
import { tmpdir } from "node:os";
import path from "node:path";
import { expandCellLists } from "@/lib/cell-lists";
import type { Batch, Capture, IngestContext, ModelOutput } from "./types";

/** Override with INGEST_MODEL / INGEST_EFFORT in .env.local. */
const MODEL = process.env.INGEST_MODEL ?? "claude-sonnet-5-6";
const EFFORT = process.env.INGEST_EFFORT ?? "medium";
const TIMEOUT_MS = 20 * 60_000;

const str = { type: "string" };
const list = (items: object) => ({ type: "array", items });
const obj = (properties: Record<string, object>) => ({
  type: "object",
  properties,
  required: Object.keys(properties),
  additionalProperties: false,
});
const infobox = list(obj({ field: str, values: list(str) }));
/** Mirrors `ModelOutput`. */
const OUTPUT_SCHEMA = obj({
  synopsis: { type: ["string", "null"] },
  newPages: list(obj({ title: str, parent: str, body: str, infobox })),
  updates: list(
    obj({ slug: str, edits: list(obj({ replace: str, section: str, text: str })), infobox }),
  ),
});

/** The user message: wiki state first, then the chapter. */
export function buildPrompt(context: IngestContext, capture: Capture): string {
  const names = (p: { title: string; aliases: string[] }) => [p.title, ...p.aliases].join(" / ");
  const pages = context.pages.map(
    (p) =>
      `<page slug="${p.slug}" title="${names(p)}">\n${p.content}\n${p.infobox ? `<infobox>\n${expandCellLists(p.infobox)}\n</infobox>\n` : ""}</page>`,
  );
  return [
    `<wiki_pages>\n${pages.join("\n")}\n</wiki_pages>`,
    `<other_pages>\n${context.otherPages.map((p) => `${p.slug}: ${names(p)}`).join("\n")}\n</other_pages>`,
    `<existing_synopsis>\n${context.existingSynopsis}\n</existing_synopsis>`,
    `<chapter name="${context.chapter.displayName}" link="[[${context.refToken}]]">\n${capture.text}\n</chapter>`,
    "Write the wiki changes for this chapter.",
  ].join("\n\n");
}

/**
 * Runs one headless Claude Code call on the local login. It has no tools, no
 * project settings and a small system prompt, so it costs one pass over the
 * input plus the answer, and text inside the chapter cannot trigger actions.
 */
export function generate(
  context: IngestContext,
  capture: Capture,
): Promise<{ output: ModelOutput; usage: NonNullable<Batch["usage"]> }> {
  const args = [
    "-p",
    "--safe-mode",
    "--tools", "",
    "--no-session-persistence",
    "--model", MODEL,
    "--effort", EFFORT,
    "--system-prompt-file", path.join(process.cwd(), "src/ingest/prompt.md"),
    "--json-schema", JSON.stringify(OUTPUT_SCHEMA),
    "--output-format", "json",
  ];
  return new Promise((resolve, reject) => {
    // A neutral cwd keeps the repo out of the prompt.
    const child = spawn("claude", args, { cwd: tmpdir(), timeout: TIMEOUT_MS });
    let stdout = "";
    let stderr = "";
    child.stdout.setEncoding("utf8").on("data", (d: string) => (stdout += d));
    child.stderr.setEncoding("utf8").on("data", (d: string) => (stderr += d));
    child.on("error", (e) => reject(new Error(`Could not start the claude CLI: ${e.message}`)));
    child.on("close", (code) => {
      try {
        const res = JSON.parse(stdout);
        if (res.is_error || !res.structured_output)
          throw new Error(res.result || res.subtype || "no structured output");
        resolve({
          output: res.structured_output as ModelOutput,
          usage: {
            model: MODEL,
            effort: EFFORT,
            costUsd: res.total_cost_usd ?? 0,
            seconds: Math.round((res.duration_ms ?? 0) / 1000),
          },
        });
      } catch (e) {
        const detail = stderr.trim() || (e instanceof Error ? e.message : String(e));
        reject(new Error(`Claude run failed (exit ${code}): ${detail.slice(0, 500)}`));
      }
    });
    child.stdin.on("error", () => {}); // reported by "close"
    child.stdin.end(buildPrompt(context, capture));
  });
}
