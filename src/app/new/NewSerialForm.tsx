"use client";

import { useEffect, useRef, useState } from "react";
import { createSerial } from "./actions";
import { Input } from "@/components/ui/Input";
import { Select } from "@/components/ui/Select";
import { Text } from "@/components/ui/Text";
import { Box } from "@/components/ui/Box";
import { Label } from "@/components/ui/Label";
import { Button, buttonVariants } from "@/components/ui/Button";
import { PageContainer } from "@/components/ui/PageContainer";
import {
  CHAPTER_TYPE_OPTIONS,
  VOLUME_TYPE_OPTIONS,
  type ChapterType,
  type VolumeType,
} from "@/lib/serial-types";
import Link from "next/link";
import type { ReactNode } from "react";
import { BookPlus, Plus, X } from "lucide-react";
import {
  SimilarWikisNotice,
  type ExistingSerialStub,
} from "./SimilarWikisNotice";
import { WikiLinkMDEditor } from "@/components/MDEditor/index";
import { MainScrollArea } from "@/components/ui/MainScrollArea";

type NewSerialFormProps = {
  /** Pre-filled title value, e.g. from a search-to-create redirect. When non-empty the input is focused automatically. */
  defaultTitle?: string;
  /** All existing wikis, used to warn about likely duplicates while typing the title. */
  existingSerials: ExistingSerialStub[];
};

type FormSectionProps = {
  /** Section heading. */
  title: string;
  /** Short helper text under the heading. */
  description: ReactNode;
  children: ReactNode;
};

function FormSection(props: FormSectionProps) {
  const { title, description, children } = props;
  return (
    <section className="grid gap-4 border-t border-border py-8 md:grid-cols-[200px_1fr] md:gap-8">
      <Box col className="gap-1">
        <Text variant="h4">{title}</Text>
        <Text className="text-sm text-muted-foreground">{description}</Text>
      </Box>
      <Box col className="min-w-0 gap-5">
        {children}
      </Box>
    </section>
  );
}

/**
 * Form for creating a new serial wiki.
 *
 * Accepts an optional `defaultTitle` to pre-fill and focus the title field -
 * used when the user is redirected here after a no-results search. While the
 * title is typed, similar existing wikis are surfaced to prevent duplicates.
 *
 * @example
 * <NewSerialForm defaultTitle="One Piece" existingSerials={serials} />
 */
export default function NewSerialForm(props: NewSerialFormProps) {
  const { defaultTitle, existingSerials } = props;
  const [title, setTitle] = useState(defaultTitle ?? "");
  const [authors, setAuthors] = useState<string[]>([""]);
  const [description, setDescription] = useState("");
  const [volumeType, setVolumeType] = useState<VolumeType>("Volume");
  const [chapterType, setChapterType] = useState<ChapterType>("Chapter");
  const titleRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (defaultTitle && titleRef.current) {
      titleRef.current.focus();
    }
  }, [defaultTitle]);

  function addAuthor() {
    setAuthors((prev) => [...prev, ""]);
  }

  function removeAuthor(index: number) {
    setAuthors((prev) => prev.filter((_, i) => i !== index));
  }

  function updateAuthor(index: number, value: string) {
    setAuthors((prev) => prev.map((a, i) => (i === index ? value : a)));
  }

  return (
    <MainScrollArea className="overflow-y-scroll">
      <PageContainer className="max-w-3xl py-10">
        <Box className="mb-8 items-start gap-4">
          <Box className="size-11 shrink-0 items-center justify-center rounded-xl bg-primary/10 text-primary">
            <BookPlus className="size-5" />
          </Box>
          <Box col className="gap-1">
            <Text variant="h1" className="text-2xl">
              Create a new wiki
            </Text>
            <Text className="text-sm text-muted-foreground">
              Start a spoiler-safe wiki for a book, show, or comic. You can
              change any of this later.
            </Text>
          </Box>
        </Box>

        <form
          action={createSerial}
          className="rounded-xl border border-border bg-card p-6 shadow-sm md:p-8"
        >
          <div className="[&>section:first-child]:border-t-0 [&>section:first-child]:pt-0">
            <FormSection
              title="Basics"
              description="How the wiki is named and introduced to readers."
            >
              <Box col className="gap-1.5">
                <Label htmlFor="title">
                  Title <span className="text-red-500">*</span>
                </Label>
                <Input
                  ref={titleRef}
                  id="title"
                  name="title"
                  required
                  autoComplete="off"
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  placeholder="e.g. One Piece"
                />
                <SimilarWikisNotice
                  title={title}
                  existingSerials={existingSerials}
                />
              </Box>

              <Box col className="gap-1.5">
                <Label htmlFor="description">
                  Description{" "}
                  <span className="font-normal text-muted-foreground">
                    (optional)
                  </span>
                </Label>
                <WikiLinkMDEditor
                  value={description}
                  onChange={(v) => setDescription(v ?? "")}
                  height={160}
                  wikiPages={[]}
                  serialSlug=""
                />
                {/* Bridge the controlled editor value into FormData for the server action */}
                <input type="hidden" name="description" value={description} />
              </Box>

              <Box col className="gap-1.5">
                <Label htmlFor="splashArtUrl">
                  Cover image URL{" "}
                  <span className="font-normal text-muted-foreground">
                    (optional)
                  </span>
                </Label>
                <Input
                  id="splashArtUrl"
                  name="splashArtUrl"
                  type="url"
                  placeholder="https://example.com/cover.jpg"
                />
              </Box>
            </FormSection>

            <FormSection
              title="Authors"
              description="Credit the creators of the original work."
            >
              <Box col className="gap-2">
                {authors.map((author, i) => (
                  <Box key={i} className="items-center gap-2">
                    <Input
                      name="authors"
                      aria-label={`Author ${i + 1}`}
                      value={author}
                      onChange={(e) => updateAuthor(i, e.target.value)}
                      placeholder={`Author ${i + 1}`}
                      className="flex-1"
                    />
                    {authors.length > 1 && (
                      <Button
                        type="button"
                        variant="ghost"
                        size="icon"
                        aria-label={`Remove author ${i + 1}`}
                        onClick={() => removeAuthor(i)}
                      >
                        <X />
                      </Button>
                    )}
                  </Box>
                ))}
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={addAuthor}
                  className="self-start"
                >
                  <Plus /> Add author
                </Button>
              </Box>
            </FormSection>

            <FormSection
              title="Structure"
              description={
                <>
                  The vocabulary used across your wiki, e.g.
                  &ldquo;Season&rdquo; / &ldquo;Episode&rdquo; for a TV show.{" "}
                  <Link
                    href="/help#creating-a-wiki"
                    className="text-primary hover:underline"
                  >
                    Learn more
                  </Link>
                </>
              }
            >
              {/* Hidden inputs carry the selected values into FormData for the server action */}
              <input type="hidden" name="volumeType" value={volumeType} />
              <input type="hidden" name="chapterType" value={chapterType} />
              <Box className="flex-col gap-4 sm:flex-row">
                <Box col className="flex-1 gap-1.5">
                  <Label htmlFor="volumeType">Volume type</Label>
                  <Select<VolumeType>
                    id="volumeType"
                    options={VOLUME_TYPE_OPTIONS}
                    value={volumeType}
                    onChange={setVolumeType}
                    placeholder="Volume type"
                  />
                </Box>
                <Box col className="flex-1 gap-1.5">
                  <Label htmlFor="chapterType">Chapter type</Label>
                  <Select<ChapterType>
                    id="chapterType"
                    options={CHAPTER_TYPE_OPTIONS}
                    value={chapterType}
                    onChange={setChapterType}
                    placeholder="Chapter type"
                  />
                </Box>
              </Box>
            </FormSection>
          </div>

          <Box className="items-center justify-end gap-3 border-t border-border pt-6">
            <Link href="/" className={buttonVariants({ variant: "ghost" })}>
              Cancel
            </Link>
            <Button type="submit">Create wiki</Button>
          </Box>
        </form>
      </PageContainer>
    </MainScrollArea>
  );
}
