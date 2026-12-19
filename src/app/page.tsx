import Link from "next/link";
import {
  ArrowRight,
  BookOpen,
  EyeOff,
  Layers,
  PenLine,
  ShieldCheck,
  SlidersHorizontal,
} from "lucide-react";
import type { LucideIcon } from "lucide-react";
import { fetchAllSerials } from "@/data/serials/queries";
import SerialList from "@/components/SerialList";
import { Text } from "@/components/ui/Text";
import { PageContainer } from "@/components/ui/PageContainer";
import { buttonVariants } from "@/components/ui/Button";
import { cn } from "@/lib/utils";
import { MainScrollArea } from "@/components/ui/MainScrollArea";

export const dynamic = "force-dynamic";

const FEATURES: { icon: LucideIcon; title: string; body: string }[] = [
  {
    icon: SlidersHorizontal,
    title: "Your chapter, your wiki",
    body: "Set how far you've read and every page rewrites itself to match. Nothing from later chapters slips through.",
  },
  {
    icon: EyeOff,
    title: "Hidden until it matters",
    body: "Characters, places, and twists stay invisible — titles included — until the chapter that introduces them.",
  },
  {
    icon: Layers,
    title: "Versioned by chapter",
    body: "Editors write what's true as of each chapter, so a page grows alongside the story instead of spoiling it.",
  },
];

const STEPS: { icon: LucideIcon; title: string; body: string }[] = [
  {
    icon: BookOpen,
    title: "Pick a serial",
    body: "Find the book, web serial, or show you're following.",
  },
  {
    icon: SlidersHorizontal,
    title: "Set your progress",
    body: "Choose the last chapter you finished. We remember it for you.",
  },
  {
    icon: ShieldCheck,
    title: "Read without fear",
    body: "Browse freely — the wiki only knows what you know.",
  },
];

/**
 * Landing page: hero, feature overview, how-it-works steps, the searchable
 * wiki grid, and a create-a-wiki call to action.
 *
 * @example
 * // Rendered by Next.js at `/`
 * <Home />
 */
export default async function Home() {
  const allSerials = await fetchAllSerials();

  return (
    <MainScrollArea className="overflow-y-scroll">
      {/* Hero */}
      <section className="relative overflow-hidden border-b">
        <div
          aria-hidden
          className="pointer-events-none absolute inset-0 bg-[radial-gradient(ellipse_at_top,var(--color-accent)_0%,transparent_60%)] opacity-30"
        />
        <PageContainer className="relative grid items-center gap-12 py-20 md:grid-cols-2 md:py-28">
          <div className="flex flex-col gap-6">
            <Text
              as="span"
              variant="label"
              className="w-fit rounded-full border bg-card px-3 py-1 text-xs text-muted-foreground"
            >
              The spoiler-safe wiki
            </Text>
            <Text
              variant="h1"
              className="text-4xl leading-tight tracking-tight sm:text-5xl"
            >
              Look things up.
              <br />
              <span className="text-primary">Never get spoiled.</span>
            </Text>
            <Text muted className="max-w-lg text-lg">
              PlotArmor wikis only show what&apos;s happened up to the chapter
              you&apos;ve reached. Catch up on who&apos;s who without reading
              about who dies next.
            </Text>
            <div className="flex flex-wrap gap-3">
              <Link
                href="#browse"
                className={cn(buttonVariants({ size: "lg" }), "h-11 px-5")}
              >
                Browse wikis
                <ArrowRight />
              </Link>
              <Link
                href="/new"
                className={cn(
                  buttonVariants({ variant: "outline", size: "lg" }),
                  "h-11 px-5",
                )}
              >
                Start a wiki
              </Link>
            </div>
            <Link
              href="/help#what-is-plotarmor"
              className="w-fit text-sm text-muted-foreground hover:text-primary hover:underline"
            >
              How does it work?
            </Link>
          </div>
          <HeroPreview />
        </PageContainer>
      </section>

      {/* Features */}
      <section className="py-20">
        <PageContainer className="flex flex-col gap-12">
          <div className="mx-auto flex max-w-2xl flex-col gap-3 text-center">
            <Text variant="h2" className="text-3xl tracking-tight">
              A wiki that reads at your pace
            </Text>
            <Text muted>
              Traditional wikis assume you&apos;ve finished the story.
              PlotArmor assumes nothing.
            </Text>
          </div>
          <div className="grid gap-6 md:grid-cols-3">
            {FEATURES.map(({ icon: Icon, title, body }) => (
              <div
                key={title}
                className="flex flex-col gap-3 rounded-xl border bg-card p-6 shadow-sm"
              >
                <div className="flex size-10 items-center justify-center rounded-lg bg-primary/10 text-primary">
                  <Icon className="size-5" />
                </div>
                <Text variant="h3">{title}</Text>
                <Text muted className="text-sm">
                  {body}
                </Text>
              </div>
            ))}
          </div>
        </PageContainer>
      </section>

      {/* How it works */}
      <section className="border-y bg-muted/40 py-20">
        <PageContainer className="flex flex-col gap-12">
          <Text variant="h2" className="text-center text-3xl tracking-tight">
            How it works
          </Text>
          <ol className="grid gap-10 md:grid-cols-3">
            {STEPS.map(({ icon: Icon, title, body }, i) => (
              <li
                key={title}
                className="flex flex-col items-center gap-3 text-center"
              >
                <div className="relative flex size-14 items-center justify-center rounded-full border bg-card text-primary shadow-sm">
                  <Icon className="size-6" />
                  <Text
                    as="span"
                    className="absolute -right-1 -top-1 flex size-6 items-center justify-center rounded-full bg-primary text-xs font-semibold text-primary-foreground"
                  >
                    {i + 1}
                  </Text>
                </div>
                <Text variant="h3">{title}</Text>
                <Text muted className="max-w-xs text-sm">
                  {body}
                </Text>
              </li>
            ))}
          </ol>
        </PageContainer>
      </section>

      {/* Browse */}
      <section id="browse" className="scroll-mt-4 py-20">
        <PageContainer className="flex flex-col gap-8">
          <div className="flex flex-col gap-2">
            <Text variant="h2" className="text-3xl tracking-tight">
              Explore wikis
            </Text>
            <Text muted>
              {allSerials.length > 0
                ? `${allSerials.length} ${allSerials.length === 1 ? "wiki" : "wikis"} and counting.`
                : "Be the first to start one."}
            </Text>
          </div>
          <SerialList serials={allSerials} />
        </PageContainer>
      </section>

      {/* Closing CTA */}
      <section className="pb-20">
        <PageContainer>
          <div className="flex flex-col items-center gap-5 rounded-2xl bg-primary px-6 py-14 text-center text-primary-foreground">
            <PenLine className="size-8 opacity-80" />
            <Text
              variant="h2"
              className="text-3xl tracking-tight text-primary-foreground"
            >
              Don&apos;t see your story?
            </Text>
            <Text className="max-w-md text-primary-foreground/80">
              Start a wiki in minutes. Add chapters, write pages, and invite
              fellow readers to help.
            </Text>
            <Link
              href="/new"
              className={cn(
                buttonVariants({ variant: "secondary", size: "lg" }),
                "h-11 px-5",
              )}
            >
              Create a wiki
              <ArrowRight />
            </Link>
          </div>
        </PageContainer>
      </section>

      <footer className="border-t py-8">
        <PageContainer className="flex flex-col items-center justify-between gap-3 py-0 sm:flex-row">
          <Text muted className="text-sm">
            PlotArmor — spoiler-safe wikis.
          </Text>
          <Link
            href="/help"
            className="text-sm text-muted-foreground hover:text-primary"
          >
            Help &amp; documentation
          </Link>
        </PageContainer>
      </footer>
    </MainScrollArea>
  );
}

/**
 * Static illustration of a wiki page filtered by a chapter cutoff. Purely
 * decorative, so it is hidden from assistive tech.
 *
 * @example
 * <HeroPreview />
 */
function HeroPreview() {
  return (
    <div aria-hidden className="relative mx-auto w-full max-w-md">
      <div className="absolute -inset-4 -z-10 rotate-2 rounded-2xl bg-accent/30" />
      <div className="flex flex-col gap-4 rounded-2xl border bg-card p-6 shadow-xl">
        <div className="flex items-center justify-between">
          <Text variant="h3">Captain Elara Voss</Text>
          <Text
            as="span"
            className="rounded-full bg-primary/10 px-2.5 py-0.5 text-xs font-medium text-primary"
          >
            As of Ch. 12
          </Text>
        </div>
        <div className="flex flex-col gap-2">
          <div className="h-2 w-full rounded-full bg-muted">
            <div className="h-2 w-2/5 rounded-full bg-primary" />
          </div>
          <div className="flex justify-between text-xs text-muted-foreground">
            <span>Ch. 1</span>
            <span>Ch. 30</span>
          </div>
        </div>
        <Text className="text-sm">
          Commander of the <span className="text-primary">Silver Fleet</span>,
          Elara rose through the ranks after the siege of Harrow&apos;s Gate.
          She currently serves under Admiral Kade.
        </Text>
        <div className="flex flex-col gap-2">
          <div className="h-3 w-full rounded bg-foreground/10 blur-[3px]" />
          <div className="h-3 w-4/5 rounded bg-foreground/10 blur-[3px]" />
        </div>
        <div className="flex items-center gap-2 rounded-lg border border-dashed bg-muted/50 px-3 py-2 text-xs text-muted-foreground">
          <EyeOff className="size-3.5" />
          18 chapters of content hidden
        </div>
      </div>
    </div>
  );
}
