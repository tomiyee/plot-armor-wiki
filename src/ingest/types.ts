/** A chapter as sent by the bookmarklet (or pasted by hand). */
export type Capture = { title: string; url: string; text: string };

/** One infobox row as the model writes it: plain values, no table syntax. */
export type ModelInfoboxField = { field: string; values: string[] };

/** Raw structured output of the model (see `OUTPUT_SCHEMA` in generate.ts). */
export type ModelOutput = {
  synopsis: string | null;
  newPages: {
    title: string;
    /** Slug of an existing page, or title of another new page. */
    parent: string;
    body: string;
    infobox: ModelInfoboxField[];
  }[];
  updates: {
    slug: string;
    edits: {
      /** Exact existing text to swap for `text`; empty to add instead. */
      replace: string;
      /** Heading whose section `text` is added to; created when missing. Empty adds to the end. */
      section: string;
      text: string;
    }[];
    infobox: ModelInfoboxField[];
  }[];
};

/** A wiki page as readers see it at the target chapter. */
export type ContextPage = {
  id: number;
  slug: string;
  title: string;
  aliases: string[];
  content: string;
  infobox: string;
  /** Text as of the chapter before, set only when the page already has a revision at this chapter. */
  before?: { content: string; infobox: string };
};

/** Everything the model may know: the wiki at chapter N, with nothing later. */
export type IngestContext = {
  serial: { id: number; slug: string; title: string };
  chapter: { id: number; idx: number; displayName: string };
  /** Token that cites the chapter in a `{{ref|…}}`, e.g. `Chapter:1.00`. */
  refToken: string;
  homePageId: number | null;
  existingSynopsis: string;
  /** Synopses of up to three chapters just before this one, oldest first. */
  previousSynopses: { chapter: string; content: string }[];
  /** Pages whose text the model has seen. Only these can be updated. */
  pages: ContextPage[];
  /** Every other visible page: listed by title, and readable on demand. Text is blank once stored. */
  otherPages: ContextPage[];
};

/** One reviewable change, with final markdown the wiki can store as is. */
export type IngestItem = {
  /** `synopsis`, `new:<slug>` or `update:<slug>`. */
  key: string;
  kind: "synopsis" | "new" | "update";
  title: string;
  slug: string;
  /** Existing page to update. */
  pageId?: number;
  /** New pages: slug of the parent (existing or new); null for the home page. */
  parentSlug?: string | null;
  baseBody: string;
  body: string;
  baseInfobox: string;
  infobox: string;
  /** Problems the reviewer should look at (dropped quotes, edits that did not fit). */
  warnings: string[];
  applied?: boolean;
};

/** One chapter's run, stored as `.ingest/<id>.json`. */
export type Batch = {
  id: string;
  /** Database the context was read from; applying to another one is refused. */
  dbEnv: string;
  status: "running" | "ready" | "error";
  error?: string;
  createdAt: string;
  capture: Capture;
  context: IngestContext;
  items: IngestItem[];
  /** Model, cost and duration of the run, for the review header. */
  usage?: { model: string; effort: string; costUsd: number; seconds: number };
};
