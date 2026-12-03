"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { ArrowRight, Search } from "lucide-react";
import { Input } from "@/components/ui/Input";
import { Text } from "@/components/ui/Text";

type Serial = {
  id: number;
  title: string;
  slug: string;
  splashArtUrl: string | null;
};

type SerialListProps = {
  /** All serials to show; filtered client-side by the search box. */
  serials: Serial[];
};

/**
 * Searchable card grid of serial wikis, with splash art when available.
 * Pressing Enter on a search with no matches opens `/new` with the title
 * prefilled.
 *
 * @example
 * <SerialList serials={await fetchAllSerials()} />
 */
export default function SerialList(props: SerialListProps) {
  const { serials } = props;
  const [query, setQuery] = useState("");
  const router = useRouter();

  const filtered = query.trim()
    ? serials.filter((s) =>
        s.title.toLowerCase().includes(query.trim().toLowerCase()),
      )
    : serials;

  function handleKeyDown(e: React.KeyboardEvent<HTMLInputElement>) {
    if (e.key === "Enter" && query.trim() && filtered.length === 0) {
      router.push("/new?title=" + encodeURIComponent(query.trim()));
    }
  }

  return (
    <>
      <div className="relative w-full max-w-md">
        <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
        <Input
          type="search"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          onKeyDown={handleKeyDown}
          placeholder="Search wikis…"
          className="h-10 pl-9"
        />
      </div>
      {filtered.length > 0 ? (
        <ul className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
          {filtered.map((serial) => (
            <li key={serial.id}>
              <Link
                href={`/${serial.slug}`}
                className="group flex h-full flex-col overflow-hidden rounded-xl border bg-card shadow-sm transition-all hover:-translate-y-0.5 hover:shadow-md"
              >
                <div className="aspect-[16/9] overflow-hidden bg-muted">
                  {serial.splashArtUrl ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img
                      src={serial.splashArtUrl}
                      alt=""
                      className="size-full object-cover transition-transform duration-300 group-hover:scale-105"
                    />
                  ) : (
                    <div className="flex size-full items-center justify-center bg-gradient-to-br from-accent/40 to-primary/20">
                      <Text
                        as="span"
                        className="text-4xl font-bold text-primary/60"
                      >
                        {serial.title.charAt(0).toUpperCase()}
                      </Text>
                    </div>
                  )}
                </div>
                <div className="flex items-center justify-between gap-2 px-4 py-3">
                  <Text as="span" variant="label" className="truncate">
                    {serial.title}
                  </Text>
                  <ArrowRight className="size-4 shrink-0 text-muted-foreground transition-transform group-hover:translate-x-0.5 group-hover:text-primary" />
                </div>
              </Link>
            </li>
          ))}
        </ul>
      ) : (
        <Text muted className="rounded-xl border border-dashed py-12 text-center">
          {query.trim() ? (
            "No serials match your search."
          ) : (
            <>
              No wikis yet -{" "}
              <Link href="/new" className="text-primary hover:underline">
                create one
              </Link>
              .
            </>
          )}
        </Text>
      )}
    </>
  );
}
