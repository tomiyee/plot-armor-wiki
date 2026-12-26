# PlotArmor Wiki

## Overview

**PlotArmor** is a spoiler-protected wiki platform for serial media such as novels, comics, anime, manga, and TV shows.

Traditional wikis always display the latest known state of characters, locations, and events, which exposes readers to spoilers. PlotArmor solves this by treating all wiki content as **time-versioned data tied to chapters**. Readers select their current progress, and the wiki renders a snapshot of the story world only up to that point.

---

# Core Concepts

## Serials, Volumes, and Chapters

### Definitions

- **Serial** - a complete story or franchise.
- **Volume** - a collection of chapters.
- **Chapter** - the smallest progression unit in a serial.

The exact terminology for Chapter and Volume can change per Serial. For example, for a TV show, it could be Seasons and Episodes. For a book series, it could be Books and Chapters.

### Ordering Rules

- Volumes and chapters are strictly ordered.
- Every chapter belongs to exactly one volume.
- Chapters never occur simultaneously.
- Chapter ordering defines the canonical story timeline.

### IDs vs Indices

Each volume and chapter has:

- A stable **ID**
- A mutable **index/order**

All references use the stable **chapter ID**, not the index.

This allows:

- Reordering chapters
- Inserting chapters retroactively
- Preserving existing references

### Constraints

- Chapters or volumes may only be deleted if nothing references them.
- Temporal data always references chapter IDs.

---

# User Progress System

Each user has a **progress chapter** per serial. This acts as the spoiler cutoff for all rendering.

## First-Time Visitors

- New visitors default to the first chapter.
- A temporary callout prompts them to select their actual progress.

## Persistence

### Anonymous Users

- Progress is stored in `localStorage`
- Scoped per serial
- Persists across browser sessions

### Logged-In Users

- Progress is stored server-side per serial
- Automatically restored on login or revisit

---

# Wiki Pages

## Structure

Every wiki page belongs to a single serial and contains temporal content.

A page consists of:

- Temporal page visibility
- Temporal titles
- Ordered page sections
- Optional infoboxes
- Temporal relationships to other pages

---

## Temporal Rendering Model

Every piece of content becomes visible starting at a specific chapter ID.

When rendering a page for a user:

1. Determine the user's cutoff chapter
2. Fetch the latest valid revision whose chapter index is less than or equal to the cutoff
3. Hide all future revisions

---

## Page Visibility

The page itself is temporal.

A page is only listed, linked and searchable for users once its visibility chapter has been reached.

### Spoiler Gate

Opening a page's URL directly always returns its latest content in the HTML, so search engines can index it. Anything past the reader's cutoff is collapsed behind a gate:

- **Page not introduced yet:** the whole page, including its title, is gated. The gate names the intro chapter and the reader's current chapter.
- **Page with later revisions:** the page renders at the cutoff, with the gate above its title. Revealing swaps the page for its latest version; the two are never shown together. Readers can hide this banner everywhere, and restore it from the account menu. The choice is stored per browser. The gate on pages not introduced yet can't be hidden.

Every visitor at the same cutoff gets the same page content. Content must never vary by user agent, which search engines penalize as cloaking.

### Search and Social Previews

- Pages with an intro chapter or revision after the first chapter set `nosnippet` and `max-image-preview:none`, so results show only a title and URL.
- `<title>` uses the title at the intro chapter (or the reader's cutoff, if later), so later renames don't leak. The title and slug are public, so neither should be a spoiler.
- Social descriptions are neutral, and no image is set.
- `/sitemap.xml` lists every live page, and `/robots.txt` disallows `/admin`.

---

## Temporal Titles

Page titles are versioned over time.

Each title revision includes:

- The title text
- The chapter ID where it becomes valid

---

## Page Sections

Each wiki page contains ordered sections.

### Properties

- Section order is permanent
- Section names are permanent
- Section visibility is temporal
- Section content is versioned over time

Each section includes:

- Visibility chapter ID
- Temporal content revisions

---

## Infoboxes

Pages may optionally include an infobox.

### Infobox Structure

- Optional image
- Ordered infobox sections
- Temporal values

Each infobox section includes:

- Visibility chapter ID
- Versioned values over time

---

# Wiki Page Relationships

Wiki pages form a **directed acyclic graph (DAG)**.

## Rules

- Pages may have multiple parents
- Pages may have multiple children
- Relationships are temporal
- Cycles are forbidden

The serial index page, or the "Home" page, is itself a Wiki Page that:

- Has no parent
- Serves as the DAG root

All other pages:

- Must have at least one parent

### Home page edit restrictions

The home page has two permanent constraints that restrict its edit UI:

- **No title renaming** - The home page slug is fixed and canonical (`/{serial}`). Its name cannot be changed, so the Titles panel is hidden in edit mode.
- **No parent relationships** - The home page is the DAG root and can never have a parent. The Relationships panel is hidden in edit mode.

In edit mode on the serial index page, Page Templates are shown above the "Writing as of:" selector so administrators can manage templates before editing content.

---

## Temporal Relationships

Parent-child relationships can change over time.

Examples:

- Pages gaining new parents
- Pages losing parents
- Reorganizing page hierarchies

At any chapter snapshot:

- The graph must still remain acyclic

---

## Common Query

Given:

- A wiki page
- A chapter ID

Return:

- All visible parent pages
- All visible child pages

---

# Page Redirects

Some stories reveal that two apparently distinct subjects are the same one (a disguise, an alter ego). A **page redirect** joins their pages from the reveal chapter on.

```
page_redirects  page_id, chapter_id, target_page_id (nullable), PRIMARY KEY (page_id, chapter_id)
```

Read it like other temporal data: the row with the highest chapter index `<= N` wins. A null target ends an earlier redirect, which covers fake or reversed reveals.

## Rules

- **Before the reveal**, both pages behave normally.
- **From the reveal on**, the page's URL temporarily redirects to the surviving page, which shows a "Redirected from" note. Search and page lists show only the surviving page, and search finds it by either name. A result found through a former or merged title shows "Previously *title*" beneath its name. Existing links keep their text.
- **Content is never merged automatically.** An editor writes the combined text as a revision of the surviving page. Earlier revisions of both pages stay intact.
- **Spoiler safety:** redirects are resolved on the server at the reader's cutoff. A future redirect is never sent to the browser, and the "Redirected from" note is verified rather than taken from the URL.
- **Chains** (A to B to C) lead to the final page. **Cycles** are rejected at every chapter.
- A redirect whose target is deleted or not yet introduced is ignored.
- The home page can neither redirect nor be a target.
- Serial admins are not redirected. The page opens with a notice at the top, "As of {chapter}, this page redirects to {page}", and a button to the surviving page.

## When to use one

- **Only one page exists:** add a new title at that chapter instead.
- **Two pages turn out to be one subject:** add a redirect. Keep the page with more content and links, and retitle it if needed.
- **The identities remain distinct** (a mantle held by several people, a body and its possessor): keep both pages and cross-link them at the reveal.

---

# URL and Slug System

## Slugs

Each page has a unique slug within its serial.

### Requirements

- Generated from the earliest visible title
- Must avoid spoiler-sensitive names
- Deduplicated with numeric suffixes

Example:

- `john-doe`
- `john-doe-2`

---

## URL Format

```txt
/{serial-slug}/{page-slug}
```

---

# Templates

Each serial may define reusable page templates.

## Template Features

Templates may define:

- Page sections
- Infobox presence
- Infobox sections

## Usage

When creating a page, contributors may choose a template to initialize the page structure.

Templates are manageable from the serial index page by administrators in edit mode.

---

# Contributor Suggestions

Authenticated non-admin users can propose content changes for admin review. Suggestions never go live without an explicit admin approval - admin review is the sole spoiler gate.

## What can be suggested

- **Wiki page sections** - one or more body section edits per suggestion.
- **Infobox rows** - proposed values for any row on the page's infobox.
- **Chapter synopses** - a proposed replacement for the synopsis text on a chapter page.

## Suggestion workflow

1. A logged-in non-admin clicks "Suggest an edit" on a wiki page or "Suggest an edit to the synopsis" on a chapter page.
2. They edit the content (using the same WYSIWYG editor as admins for body sections; plain text for infobox rows and synopses), select a "Writing as of:" target chapter, and provide a required citation.
3. On submit, a pending suggestion record is created. The contributor sees a status banner indicating their suggestion is under review.
4. The admin reviews suggestions inline - on the wiki page itself (in the admin review panel below the page body) or on the chapter page (in the synopsis review panel). The panel shows a before/after diff for each changed field.
5. Approving a suggestion writes the proposed content directly into the appropriate revision table at the target chapter (same upsert as a direct admin save). Rejecting accepts an optional review note shown to the contributor.

## Data model

```
page_suggestions                 id, page_id, proposed_by_user_id, target_chapter_id, status, citation, created_at, reviewed_at, reviewed_by_user_id, review_note
page_suggestion_section_changes  id, suggestion_id, section_id, proposed_content
page_suggestion_infobox_changes  id, suggestion_id, infobox_section_id, proposed_content
chapter_synopsis_suggestions     id, chapter_id, serial_id, proposed_by_user_id, proposed_content, citation, status, created_at, reviewed_at, reviewed_by_user_id, review_note
```

One `page_suggestions` row covers all body section and infobox row changes for a single page suggestion. `chapter_synopsis_suggestions` is a separate table since synopses are keyed by chapter rather than page.

The serial home page shows admins an accordion listing all pages with pending suggestions and their counts, so outstanding review work can be found without visiting every page.

---

# Home Page

The home page provides:

## Search

Users can search for existing serial wikis.

## Wiki Creation

Users can create a new serial wiki if one does not already exist.

---

# Versioning Strategy

PlotArmor uses **single-timestamp versioning**.

## Read Rule

To resolve content for chapter `N`:

- Find the latest revision whose chapter index is `<= N`

---

## Progress Semantics

User progress stores a **chapter ID**, not a positional index.

This ensures:

- Reordering chapters does not invalidate progress
- Inserted earlier chapters are implicitly considered read

Example:

- User selects "Book 2, Chapter 3"
- A new earlier chapter is inserted later
- User progress still points to the same chapter ID

This behavior is intentional.

---

# Technical Stack

## Frontend Framework - Next.js (App Router)

Reasons:

- File-based routing
- SSR support for user-specific spoiler filtering
- Unified frontend and API layer

Example route:

```txt
/{serial}/{page}
```

---

## Database - PostgreSQL

Chosen for:

- Relational data modeling
- Temporal queries
- Aggregate + self-join support
- DAG relationship handling

---

## ORM - Drizzle ORM

Chosen because:

- Temporal queries require custom SQL
- Strong TypeScript integration
- Minimal abstraction overhead

---

## Authentication - Auth.js (NextAuth v5)

Responsibilities:

- User authentication
- Session management
- Anonymous-to-account progress migration

---

## Search - PostgreSQL Full-Text Search

Chosen because:

- Spoiler filtering must happen server-side
- Search queries integrate naturally with chapter visibility filtering
- Avoids syncing external search infrastructure

Uses:

- `tsvector`
- SQL `WHERE` filtering by chapter visibility

---

## Markdown Editor

### Editing

- `@uiw/react-md-editor`

### Rendering

- `react-markdown`

---

## Styling

- Tailwind CSS

---

## Hosting

### Vercel

Chosen for:

- Simple deployment workflow
- SSR support
- Free-tier viability during early development
