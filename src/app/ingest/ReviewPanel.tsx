"use client";

import dynamic from "next/dynamic";
import { useState } from "react";
import { TextDiff } from "@/components/TextDiff";
import { Button } from "@/components/ui/Button";
import { Input } from "@/components/ui/Input";
import { MarkdownRenderer } from "@/components/ui/MarkdownRenderer";
import { Text } from "@/components/ui/Text";
import { useServerAction } from "@/hooks/useServerAction";
import type { Batch, IngestItem } from "@/ingest/types";
import { applyApproved } from "./actions";

const WikiLinkMDEditor = dynamic(
  () => import("@/components/MDEditor").then((m) => m.WikiLinkMDEditor),
  { ssr: false },
);

const SECTIONS = [
  { kind: "synopsis", title: "Synopsis" },
  { kind: "new", title: "New pages" },
  { kind: "update", title: "Page updates" },
] as const;

/** Text of an item as edited by the reviewer. */
type Draft = { body: string; infobox: string };

type ReviewPanelProps = {
  /** A finished run. */
  batch: Batch;
};

/** All proposals of a chapter: uncheck or edit what is wrong, then apply the rest at once. */
export function ReviewPanel(props: ReviewPanelProps) {
  const { batch } = props;
  const { runAsync, isPending } = useServerAction();
  // Items with a warning start unchecked, so nothing doubtful is applied unread.
  const [skipped, setSkipped] = useState(
    () => new Set(batch.items.filter((i) => i.warnings.length).map((i) => i.key)),
  );
  const [drafts, setDrafts] = useState<Record<string, Draft>>({});
  const [error, setError] = useState("");

  const open = batch.items.filter((i) => !i.applied);
  const chosen = open.filter((i) => !skipped.has(i.key));
  const wikiPages = [
    ...batch.context.pages,
    ...batch.context.otherPages,
    ...batch.items.filter((i) => i.kind === "new"),
  ].map((p) => ({ name: p.title, slug: p.slug }));
  const pageTitles = Object.fromEntries(wikiPages.map((p) => [p.slug, p.name]));

  function toggle(key: string) {
    const next = new Set(skipped);
    if (!next.delete(key)) next.add(key);
    setSkipped(next);
  }

  function apply() {
    setError("");
    runAsync(
      () =>
        applyApproved(
          batch.id,
          batch.createdAt,
          chosen.map((i) => ({
            key: i.key,
            body: drafts[i.key]?.body ?? i.body,
            infobox: drafts[i.key]?.infobox ?? i.infobox,
          })),
        ),
      undefined,
      setError,
    );
  }

  if (!batch.items.length) return <Text>Claude proposed no changes for this chapter.</Text>;
  return (
    <div className="flex flex-col gap-6">
      {SECTIONS.map(({ kind, title }) => {
        const items = batch.items.filter((i) => i.kind === kind);
        if (!items.length) return null;
        return (
          <section key={kind} className="flex flex-col gap-3">
            <Text variant="h2">
              {title}
              {kind !== "synopsis" && ` (${items.length})`}
            </Text>
            {items.map((item) => (
              <ReviewCard
                key={item.key}
                item={item}
                serialSlug={batch.context.serial.slug}
                chapterIdx={batch.context.chapter.idx}
                wikiPages={wikiPages}
                pageTitles={pageTitles}
                checked={!skipped.has(item.key)}
                onToggle={() => toggle(item.key)}
                draft={drafts[item.key]}
                onDraft={(d) => setDrafts((all) => ({ ...all, [item.key]: d }))}
              />
            ))}
          </section>
        );
      })}
      <div className="sticky bottom-0 -mx-4 flex flex-wrap items-center gap-3 border-t bg-background px-4 py-3">
        <Button disabled={isPending || !chosen.length} onClick={apply}>
          {isPending ? "Applying…" : `Apply ${chosen.length} of ${open.length}`}
        </Button>
        <Text variant="label" muted>
          {open.length
            ? "Links to new pages you leave out become plain text."
            : "Everything is applied."}
        </Text>
        {error && <Text className="text-destructive">{error}</Text>}
      </div>
    </div>
  );
}

type ReviewCardProps = {
  /** Proposal to show. */
  item: IngestItem;
  /** Serial slug for links in previews. */
  serialSlug: string;
  /** Caps the editor's reference picker at this chapter. */
  chapterIdx: number;
  /** Pages the editor offers as links, including proposed ones. */
  wikiPages: { name: string; slug: string }[];
  /** Slug to title, so previews show titles. */
  pageTitles: Record<string, string>;
  /** Will be applied. */
  checked: boolean;
  /** Flips `checked`. */
  onToggle: () => void;
  /** Reviewer's version, once edited. */
  draft: Draft | undefined;
  /** Stores the reviewer's version. */
  onDraft: (draft: Draft) => void;
};

function ReviewCard(props: ReviewCardProps) {
  const { item, serialSlug, chapterIdx, wikiPages, pageTitles, checked, onToggle, draft, onDraft } = props;
  const [view, setView] = useState<"diff" | "preview" | "edit">(item.baseBody ? "diff" : "preview");
  const { body, infobox } = draft ?? item;
  const views = item.applied
    ? []
    : ([...(item.baseBody || item.baseInfobox ? ["diff"] : []), "preview", "edit"] as (typeof view)[]);

  const field = (key: keyof Draft, value: string, base: string) => {
    if (view === "edit")
      return (
        <WikiLinkMDEditor
          value={value}
          onChange={(v) => onDraft({ body, infobox, [key]: v ?? "" })}
          height={key === "body" ? 400 : 240}
          wikiPages={wikiPages}
          serialSlug={serialSlug}
          maxChapterIdx={chapterIdx}
        />
      );
    if (view === "diff") return value === base ? null : <TextDiff before={base} after={value} />;
    return value ? (
      <div className="max-h-[36rem] overflow-auto rounded-md border p-3">
        <MarkdownRenderer serialSlug={serialSlug} pageTitles={pageTitles} sm={key === "infobox"}>
          {value}
        </MarkdownRenderer>
      </div>
    ) : null;
  };

  return (
    <div className={`flex flex-col gap-3 rounded-lg border p-4 ${checked || item.applied ? "" : "opacity-60"}`}>
      <div className="flex flex-wrap items-center gap-3">
        {item.applied ? (
          <Text variant="label" muted>
            Applied
          </Text>
        ) : (
          <Input
            type="checkbox"
            aria-label={`Apply ${item.title}`}
            checked={checked}
            onChange={onToggle}
            className="size-4 shrink-0"
          />
        )}
        <Text variant="h4" className="flex-1">
          {item.title}
          {item.kind === "new" && (
            <Text as="span" variant="label" muted>
              {" "}
              in {item.parentSlug ? (pageTitles[item.parentSlug] ?? item.parentSlug) : "home page"}
            </Text>
          )}
        </Text>
        {views.map((v) => (
          <Button key={v} size="sm" variant={v === view ? "secondary" : "ghost"} onClick={() => setView(v)}>
            {v[0].toUpperCase() + v.slice(1)}
          </Button>
        ))}
      </div>
      {item.warnings.map((w) => (
        <Text key={w} className="text-sm text-amber-700 dark:text-amber-400">
          {w}
        </Text>
      ))}
      {field("body", body, item.baseBody)}
      {(infobox || item.baseInfobox) && field("infobox", infobox, item.baseInfobox)}
    </div>
  );
}
