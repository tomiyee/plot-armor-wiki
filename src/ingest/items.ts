/**
 * Turns the model's output into markdown the wiki can store. The model writes
 * simple syntax and this code does the mechanical parts (ref encoding, infobox
 * tables, link targets, page order), so there is no validate-and-retry loop.
 */
import { formatCellList, expandCellLists } from "@/lib/cell-lists";
import { parseInfoboxFields, serializeInfoboxFields } from "@/lib/infobox-fields";
import { formatRef } from "@/lib/refs";
import { titleToSlug } from "@/lib/slug";
import type { IngestContext, IngestItem, ModelInfoboxField, ModelOutput } from "./types";

const LINK_RE = /\[\[page:([^\]|\\]+)(?:\\?\|([^\]]*))?\]\]/gi;
const CITE_RE = /\{\{cite:([\s\S]*?)\}\}/g;
/** Fields that can grow to several values are always stored as a bulleted list. */
const LIST_FIELDS = new Set([
  "aliases", "class(es)", "classes", "affiliation", "family", "occupation",
]);

/** Slugs of every `[[page:…]]` link in `md`, including those inside cell lists. */
export function linkTargets(md: string): string[] {
  return [...expandCellLists(md).matchAll(LINK_RE)].map((m) => m[1].trim());
}

/** Replaces links to pages rejected by `keep` with their shown text. */
export function unlink(md: string, keep: (slug: string) => boolean, titleOf: (slug: string) => string) {
  const plain = (text: string) =>
    text.replace(LINK_RE, (m, slug: string, shown?: string) =>
      keep(slug.trim()) ? m : shown || titleOf(slug.trim()),
    );
  const encodedLists = md.replace(/\{\{list:([^}]*)\}\}/g, (m) => {
    const items = expandListItems(m);
    const next = items.map(plain);
    return next.some((v, i) => v !== items[i]) ? formatCellList(next) : m;
  });
  return plain(encodedLists);
}

function expandListItems(list: string): string[] {
  // Expand one item at a time: expandCellLists joins items with a space.
  return list
    .slice("{{list:".length, -"}}".length)
    .split(";")
    .map((raw) => expandCellLists(`{{list:${raw}}}`));
}

/** Comparison form of a quote: whitespace, curly quotes and dashes unified. */
function normalizeQuote(s: string): string {
  return s
    .replace(/[‘’]/g, "'")
    .replace(/[“”]/g, '"')
    .replace(/[–—]/g, "-")
    .replace(/…/g, "...")
    .replace(/\s+/g, " ")
    .trim();
}

type Edit = ModelOutput["updates"][number]["edits"][number];

/** Adds `text` at the end of the section `heading` opens (before the next heading of any level). */
function addToSection(body: string, heading: string, text: string): string {
  const lines = body.split("\n");
  const isHeading = (l: string) => /^#{1,6}\s/.test(l);
  const name = (l: string) => l.replace(/^#+/, "").trim().toLowerCase();
  const start = lines.findIndex((l) => isHeading(l) && name(l) === name(heading));
  if (start === -1) {
    const line = /^#/.test(heading) ? heading : `## ${heading}`;
    // Trivia is the last section of every page type.
    const trivia = lines.findIndex((l) => /^##\s+trivia\s*$/i.test(l));
    const at = trivia === -1 ? lines.length : trivia;
    return [lines.slice(0, at).join("\n").trimEnd(), line, text, lines.slice(at).join("\n").trim()]
      .filter(Boolean)
      .join("\n\n");
  }
  const offset = lines.slice(start + 1).findIndex(isHeading);
  const end = offset === -1 ? lines.length : start + 1 + offset;
  const section = lines.slice(start, end).join("\n").trimEnd();
  // Keep consecutive bullets in one list.
  const bullet = /^\s*[-*] /;
  const tight = bullet.test(section.split("\n").at(-1)!) && bullet.test(text);
  return [
    ...lines.slice(0, start),
    `${section}${tight ? "\n" : "\n\n"}${text}`,
    ...(end < lines.length ? ["", ...lines.slice(end)] : []),
  ].join("\n");
}

/** Applies edits in order; an edit that does not fit is skipped and reported. */
export function applyEdits(base: string, edits: Edit[], warnings: string[]): string {
  let body = base;
  for (const e of edits) {
    const text = e.text.trim();
    if (e.replace) {
      const at = body.indexOf(e.replace);
      if (at === -1 || body.indexOf(e.replace, at + 1) !== -1) {
        warnings.push(`Edit skipped (text to replace not found exactly once): ${e.replace.slice(0, 100)} → ${text}`);
        continue;
      }
      body = body.slice(0, at) + text + body.slice(at + e.replace.length);
    } else if (text) {
      body = e.section ? addToSection(body, e.section, text) : `${body.trimEnd()}\n\n${text}`.trim();
    }
  }
  return body;
}

const GRID_HEAD = "| | |\n| --- | --- |";

/** Merges changed fields into an infobox, keeping its format (table or label/value) and other rows. */
export function mergeInfobox(base: string, changes: ModelInfoboxField[], warnings: string[]): string {
  const fields = changes
    .map((c) => ({ field: c.field.trim(), values: c.values.map((v) => v.trim()).filter(Boolean) }))
    .filter((c) => c.field && c.values.length);
  if (!fields.length) return base;
  const render = (c: ModelInfoboxField) =>
    c.values.length > 1 || LIST_FIELDS.has(c.field.toLowerCase())
      ? formatCellList(c.values)
      : c.values[0];

  const pairs = base.trim() ? parseInfoboxFields(base) : null;
  if (pairs) {
    for (const c of fields) {
      const row = pairs.find((p) => p.label.toLowerCase() === c.field.toLowerCase());
      if (row) row.value = render(c);
      else pairs.push({ label: c.field, value: render(c) });
    }
    return serializeInfoboxFields(pairs);
  }

  const rows = (base.trim() || GRID_HEAD).split("\n");
  if (!rows.every((r) => r.trim().startsWith("|"))) {
    warnings.push(`Infobox format not recognised; change by hand: ${fields.map((f) => `${f.field} = ${f.values.join(", ")}`).join("; ")}`);
    return base;
  }
  for (const c of fields) {
    const row = `| **${c.field}** | ${render(c).replace(/(?<!\\)\|/g, "\\|")} |`;
    const at = rows.findIndex(
      (r) => r.split("|")[1]?.replace(/\*/g, "").trim().toLowerCase() === c.field.toLowerCase(),
    );
    if (at === -1) rows.push(row);
    else rows[at] = row;
  }
  return rows.join("\n");
}

/** Builds the review items. Never throws on bad model text: problems become `warnings`. */
export function buildItems(out: ModelOutput, context: IngestContext, chapterText: string): IngestItem[] {
  const chapter = normalizeQuote(chapterText);
  const known = [...context.pages, ...context.otherPages];
  const slugByName = new Map<string, string>();
  for (const p of known)
    for (const n of [...p.aliases, p.title]) slugByName.set(titleToSlug(n), p.slug);
  for (const p of known) slugByName.set(p.slug, p.slug);
  const newPages = out.newPages.filter((n) => titleToSlug(n.title));
  for (const n of newPages) {
    const s = titleToSlug(n.title);
    if (!slugByName.has(s)) slugByName.set(s, s);
  }
  const resolve = (name: string) => slugByName.get(name.trim()) ?? slugByName.get(titleToSlug(name));

  const links = (md: string) =>
    md.replace(LINK_RE, (_m, name: string, shown?: string) => {
      const slug = resolve(name);
      if (!slug) return shown || name;
      return shown ? `[[page:${slug}|${shown}]]` : `[[page:${slug}]]`;
    });
  /** Fixes links and em dashes in prose, and turns `{{cite:…}}` into verified, encoded refs. */
  const clean = (md: string, warnings: string[]) => {
    let result = "";
    let last = 0;
    const prose = (s: string) => links(s).replace(/\s*—\s*/g, ", ");
    for (const m of md.matchAll(CITE_RE)) {
      result += prose(md.slice(last, m.index));
      last = m.index + m[0].length;
      const quote = m[1].trim();
      if (chapter.includes(normalizeQuote(quote)))
        result += formatRef({ token: context.refToken, quotes: [quote] });
      else warnings.push(`Quote is not in the chapter, reference removed: "${quote}"`);
    }
    return result + prose(md.slice(last));
  };
  const cleanInfobox = (fields: ModelInfoboxField[]) =>
    fields.map((f) => ({ field: f.field, values: f.values.map((v) => links(v.replace(CITE_RE, ""))) }));

  const items: IngestItem[] = [];
  const seen = new Set<string>();
  for (const n of newPages) {
    const slug = titleToSlug(n.title);
    const warnings: string[] = [];
    if (seen.has(slug)) continue;
    seen.add(slug);
    if (resolve(n.title) !== slug || known.some((p) => p.slug === slug))
      warnings.push(`A page for this already exists (${resolve(n.title)}); skip this one and edit that page.`);
    const parent = resolve(n.parent);
    items.push({
      key: `new:${slug}`,
      kind: "new",
      title: n.title.trim(),
      slug,
      parentSlug: parent && parent !== slug ? parent : null,
      baseBody: "",
      body: clean(n.body, warnings).trim(),
      baseInfobox: "",
      infobox: mergeInfobox("", cleanInfobox(n.infobox), warnings),
      warnings,
    });
  }

  // Merge repeated updates so each page is one card and one write.
  const updates = new Map<string, ModelOutput["updates"][number]>();
  for (const u of out.updates) {
    const slug = resolve(u.slug) ?? u.slug;
    const prev = updates.get(slug);
    updates.set(slug, {
      slug,
      edits: [...(prev?.edits ?? []), ...u.edits],
      infobox: [...(prev?.infobox ?? []), ...u.infobox],
    });
  }
  for (const [slug, u] of updates) {
    const page = context.pages.find((p) => p.slug === slug);
    if (!page) {
      // The model never saw this page's text, so applying blind edits is unsafe.
      console.warn(`ingest: ignored an update to ${slug}, whose text was not in the context`);
      continue;
    }
    const warnings: string[] = [];
    const edits = u.edits.map((e) => ({ ...e, text: clean(e.text, warnings) }));
    const body = applyEdits(page.content, edits, warnings);
    const infobox = mergeInfobox(page.infobox, cleanInfobox(u.infobox), warnings);
    if (body === page.content && infobox === page.infobox && !warnings.length) continue;
    items.push({
      key: `update:${slug}`,
      kind: "update",
      title: page.title,
      slug,
      pageId: page.id,
      baseBody: page.content,
      body,
      baseInfobox: page.infobox,
      infobox,
      warnings,
    });
  }

  if (out.synopsis?.trim()) {
    const warnings: string[] = [];
    items.unshift({
      key: "synopsis",
      kind: "synopsis",
      title: "Synopsis",
      slug: "",
      baseBody: context.existingSynopsis,
      body: clean(out.synopsis, warnings).trim(),
      baseInfobox: "",
      infobox: "",
      warnings,
    });
  }
  return items;
}
