import { spawn } from "node:child_process";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { diffLines } from "diff";
import { expandCellLists } from "@/lib/cell-lists";
import type { Batch, Capture, ContextPage, IngestContext, ModelOutput } from "./types";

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

/** The parts of the CLI's `--output-format json --verbose` messages used here. */
type CliBlock = {
  type: string;
  id?: string;
  name?: string;
  input?: { file_path?: string };
  tool_use_id?: string;
  is_error?: boolean;
};
type CliMessage = {
  type: string;
  message?: { content?: CliBlock[] | string };
  is_error?: boolean;
  structured_output?: unknown;
  result?: string;
  subtype?: string;
  total_cost_usd?: number;
  duration_ms?: number;
};
const blocks = (messages: CliMessage[]) =>
  messages.flatMap((m) => (Array.isArray(m.message?.content) ? m.message.content : []));

/** All names of a page, current title first. */
const names = (p: ContextPage) => [p.title, ...p.aliases].join(" / ");

/** A page as the model reads it, in the prompt or as a file. */
function renderPage(p: ContextPage): string {
  const text = (v: { content: string; infobox: string }) =>
    `${v.content}\n${v.infobox ? `<infobox>\n${expandCellLists(v.infobox)}\n</infobox>\n` : ""}`;
  const isNew = p.before && !p.before.content && !p.before.infobox;
  // Only the changed lines: a second full copy would double the page's tokens.
  const changes = p.before && !isNew
    ? diffLines(text(p.before), text(p))
        .filter((d) => d.added || d.removed)
        .flatMap((d) => d.value.split("\n").filter((l) => l.trim()).map((l) => `${d.added ? "+" : "-"} ${l}`))
    : [];
  return [
    `<page slug="${p.slug}" title="${names(p)}"${isNew ? ' created_in_this_chapter="yes"' : ""}>`,
    text(p).trimEnd(),
    ...(changes.length ? ["<changed_in_this_chapter>", ...changes, "</changed_in_this_chapter>"] : []),
    "</page>",
  ].join("\n");
}

/** The user message: wiki state first, then the chapter. */
export function buildPrompt(context: IngestContext, capture: Capture): string {
  const synopses = context.previousSynopses.map(
    (s) => `<synopsis chapter="${s.chapter}">\n${s.content}\n</synopsis>`,
  );
  return [
    `<wiki_pages>\n${context.pages.map(renderPage).join("\n")}\n</wiki_pages>`,
    `<other_pages>\n${context.otherPages.map((p) => `${p.slug}: ${names(p)}`).join("\n")}\n</other_pages>`,
    `<previous_synopses>\n${synopses.join("\n")}\n</previous_synopses>`,
    `<existing_synopsis>\n${context.existingSynopsis}\n</existing_synopsis>`,
    `<chapter name="${context.chapter.displayName}" link="[[${context.refToken}]]">\n${capture.text}\n</chapter>`,
    "Write the wiki changes for this chapter.",
  ].join("\n\n");
}

/**
 * Runs one headless Claude Code call on the local login. Related pages are in
 * the prompt; the others are files the model can open with `Read`, its only
 * tool. Reads outside that temporary folder are denied, so text inside the
 * chapter cannot reach anything else. `readSlugs` are the files it opened.
 */
export function generate(
  context: IngestContext,
  capture: Capture,
): Promise<{ output: ModelOutput; readSlugs: string[]; usage: NonNullable<Batch["usage"]> }> {
  const args = [
    "-p",
    "--safe-mode",
    "--tools", "Read",
    "--no-session-persistence",
    "--model", MODEL,
    "--effort", EFFORT,
    "--system-prompt-file", path.join(process.cwd(), "src/ingest/prompt.md"),
    "--json-schema", JSON.stringify(OUTPUT_SCHEMA),
    "--output-format", "json",
    "--verbose", // includes the tool calls
  ];
  const dir = mkdtempSync(path.join(tmpdir(), "ingest-"));
  for (const p of context.otherPages) writeFileSync(path.join(dir, `${p.slug}.md`), renderPage(p));
  return new Promise<Awaited<ReturnType<typeof generate>>>((resolve, reject) => {
    const child = spawn("claude", args, { cwd: dir, timeout: TIMEOUT_MS });
    let stdout = "";
    let stderr = "";
    child.stdout.setEncoding("utf8").on("data", (d: string) => (stdout += d));
    child.stderr.setEncoding("utf8").on("data", (d: string) => (stderr += d));
    child.on("error", (e) => reject(new Error(`Could not start the claude CLI: ${e.message}`)));
    child.on("close", (code) => {
      try {
        const messages: CliMessage[] = JSON.parse(stdout);
        const res = messages.findLast((m) => m.type === "result");
        if (!res) throw new Error("no result");
        if (res.is_error || !res.structured_output)
          throw new Error(res.result || res.subtype || "no structured output");
        const failed = new Set(
          blocks(messages).filter((b) => b.is_error).map((b) => b.tool_use_id),
        );
        const readSlugs = blocks(messages)
          .filter((b) => b.type === "tool_use" && b.name === "Read" && !failed.has(b.id))
          .map((b) => path.basename(b.input?.file_path ?? "", ".md"));
        resolve({
          readSlugs,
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
  }).finally(() => rmSync(dir, { recursive: true, force: true }));
}
