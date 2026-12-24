"use client";

import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { Button } from "@/components/ui/Button";
import { Text } from "@/components/ui/Text";
import { useServerAction } from "@/hooks/useServerAction";
import { regenerate } from "./actions";

type RunStatusProps = {
  /** Batch id. */
  id: string;
  /** `interrupted` means the server restarted during the run. */
  status: "running" | "ready" | "error" | "interrupted";
  /** Failure message when `status` is `error`. */
  error?: string;
  /** ISO start time of the run. */
  startedAt: string;
  /** Some items were already written to the wiki. */
  applied: boolean;
};

/** Progress, failure and regenerate controls for one run; polls while it runs. */
export function RunStatus(props: RunStatusProps) {
  const { id, status, error, startedAt, applied } = props;
  const router = useRouter();
  const { runAsync, isPending } = useServerAction();
  const [elapsed, setElapsed] = useState(0);
  const [actionError, setActionError] = useState("");
  const running = status === "running";

  useEffect(() => {
    if (!running) return;
    const timer = setInterval(() => {
      setElapsed(Math.round((Date.now() - Date.parse(startedAt)) / 1000));
      router.refresh();
    }, 2000);
    return () => clearInterval(timer);
  }, [running, startedAt, router]);

  if (running)
    return (
      <Text role="status">
        Claude is reading the chapter… {elapsed}s. You can leave this page; the run continues while
        the dev server is up.
      </Text>
    );
  return (
    <div className="flex flex-wrap items-center gap-3">
      {status === "error" && <Text className="text-destructive">{error}</Text>}
      {status === "interrupted" && <Text>The server restarted during this run.</Text>}
      <Button
        size="sm"
        variant="outline"
        disabled={isPending}
        onClick={() => {
          const lost = applied ? "Items you already applied stay in the wiki. " : "";
          if (status === "ready" && !window.confirm(`Replace these proposals? ${lost}Your edits here are lost.`))
            return;
          runAsync(() => regenerate(id), undefined, setActionError);
        }}
      >
        {status === "ready" ? "Regenerate" : "Try again"}
      </Button>
      {actionError && <Text className="text-destructive">{actionError}</Text>}
    </div>
  );
}
