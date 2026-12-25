"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { Button } from "@/components/ui/Button";
import { Select } from "@/components/ui/Select";
import { Text } from "@/components/ui/Text";
import { Textarea } from "@/components/ui/Textarea";
import { useServerAction } from "@/hooks/useServerAction";
import { matchChapter } from "@/ingest/match";
import type { Capture } from "@/ingest/types";
import { startIngest } from "./actions";
import { bookmarkletUrl } from "./bookmarklet";

type CapturePanelProps = {
  /** Serial the chapters belong to. */
  serialSlug: string;
  /** Chapters that exist in the wiki, in reading order. */
  chapters: { id: number; displayName: string }[];
};

/** Receives a chapter from the bookmarklet (or a paste) and starts the run. */
export function CapturePanel(props: CapturePanelProps) {
  const { serialSlug, chapters } = props;
  const router = useRouter();
  const { runAsync, isPending } = useServerAction();
  const [capture, setCapture] = useState<Capture>({ title: "", url: "", text: "" });
  const [chapterId, setChapterId] = useState<number>();
  const [error, setError] = useState("");

  useEffect(() => {
    const opener = window.opener as Window | null;
    if (!opener) return;
    function onMessage(e: MessageEvent) {
      if (e.source !== opener || e.data?.plotarmor !== 1) return;
      const received = {
        title: String(e.data.title),
        url: String(e.data.url),
        text: String(e.data.text),
      };
      setCapture(received);
      setChapterId(matchChapter(chapters, received)?.id);
    }
    window.addEventListener("message", onMessage);
    // Any page may hear this; it carries no data.
    opener.postMessage("plotarmor-ready", "*");
    return () => window.removeEventListener("message", onMessage);
  }, [chapters]);

  function start() {
    let id: string | undefined;
    setError("");
    runAsync(
      async () => {
        const res = await startIngest(capture, chapterId!);
        id = res.id;
        return res;
      },
      () => router.push(`/ingest?batch=${encodeURIComponent(id!)}`),
      setError,
    );
  }

  const wordCount = capture.text.split(/\s+/).filter(Boolean).length;
  return (
    <div className="flex flex-col gap-4">
      <Text muted>
        Drag{" "}
        <a
          // React blocks `javascript:` URLs in JSX, so set it on the node.
          ref={(a) => a?.setAttribute("href", bookmarkletUrl(window.location.origin))}
          onClick={(e) => e.preventDefault()}
          className="inline-block rounded-md border bg-muted px-2 py-0.5 font-medium text-foreground cursor-grab"
        >
          Send to PlotArmor
        </a>{" "}
        to your bookmarks bar once. Then click it on any chapter page, or paste the chapter text here.
      </Text>
      <Textarea
        aria-label="Chapter text"
        rows={10}
        placeholder="Chapter text"
        value={capture.text}
        onChange={(e) => setCapture({ ...capture, text: e.target.value })}
      />
      <div className="flex flex-wrap items-center gap-3">
        <Select
          className="w-72"
          placeholder="Choose the chapter"
          options={chapters.map((c) => ({ label: c.displayName, value: c.id }))}
          value={chapterId}
          onChange={setChapterId}
        />
        <Button disabled={isPending || !wordCount || !chapterId} onClick={start}>
          Generate proposals
        </Button>
        {wordCount > 0 && (
          <Text variant="label" muted>
            {capture.title && `${capture.title} · `}
            {wordCount.toLocaleString()} words
          </Text>
        )}
      </div>
      {capture.title && !chapterId && (
        <Text className="text-sm">
          No chapter is named &quot;{capture.title}&quot;. Choose it above, or{" "}
          <Link href={`/${serialSlug}`} target="_blank" className="text-primary hover:underline">
            add it to the wiki
          </Link>{" "}
          and click the bookmark again.
        </Text>
      )}
      {error && <Text className="text-destructive">{error}</Text>}
    </div>
  );
}
