import { cache } from "react";
import { db } from "@/db/index";
import { serials, serialAuthors, serialAdmins, serialSearchableInfoboxLabels, pageInfoboxContentRevisions, pages, users } from "@/db/schema";
import { and, asc, eq, isNull } from "drizzle-orm";
import { extractInfoboxFields } from "@/lib/infobox-fields";
import type { SerialRow, SerialAdminStub } from "@/types";

/**
 * Fetches the full serial row by its URL slug. Returns `undefined` when no
 * serial matches, so callers can call `notFound()` immediately.
 *
 * Wrapped in `React.cache()` so that when the layout and its nested page both
 * call this function in the same request they share a single DB round-trip.
 */
export const getSerialBySlug = cache(async function getSerialBySlug(
  serialSlug: string,
): Promise<SerialRow | undefined> {
  const [row] = await db
    .select()
    .from(serials)
    .where(eq(serials.slug, serialSlug))
    .limit(1);
  return row;
});

/**
 * Returns the ordered author names for a serial, ready to pass to `<SerialMetadataEditor>`.
 */
export async function fetchSerialAuthors(serialId: number): Promise<string[]> {
  const rows = await db
    .select({ name: serialAuthors.name })
    .from(serialAuthors)
    .where(eq(serialAuthors.serialId, serialId))
    .orderBy(serialAuthors.displayOrder);
  return rows.map((r) => r.name);
}

/**
 * Returns all admins for a serial joined with their usernames, ordered by grant date.
 * Used by the admin management panel to display and revoke admin access.
 */
export async function fetchSerialAdmins(
  serialId: number,
): Promise<SerialAdminStub[]> {
  return db
    .select({ userId: serialAdmins.userId, username: users.username })
    .from(serialAdmins)
    .innerJoin(users, eq(serialAdmins.userId, users.id))
    .where(eq(serialAdmins.serialId, serialId))
    .orderBy(asc(serialAdmins.grantedAt));
}

/**
 * Returns the set of infobox row labels currently marked as searchable for a serial.
 * These are the labels configured via the serial home page admin panel.
 */
export async function fetchSerialSearchableLabels(
  serialId: number,
): Promise<string[]> {
  const rows = await db
    .select({ label: serialSearchableInfoboxLabels.label })
    .from(serialSearchableInfoboxLabels)
    .where(eq(serialSearchableInfoboxLabels.serialId, serialId))
    .orderBy(asc(serialSearchableInfoboxLabels.label));
  return rows.map((r) => r.label);
}

/**
 * Returns all distinct infobox row labels for a serial, ordered alphabetically:
 * those parsed from any infobox revision on a non-deleted page, plus labels
 * already marked searchable (so one that no longer appears can still be removed).
 *
 * Not chapter-filtered; only expose the result to serial admins.
 */
export async function fetchAllInfoboxLabelsForSerial(
  serialId: number,
): Promise<string[]> {
  const [rows, searchable] = await Promise.all([
    db
      .select({ content: pageInfoboxContentRevisions.content })
      .from(pageInfoboxContentRevisions)
      .innerJoin(pages, eq(pages.id, pageInfoboxContentRevisions.pageId))
      .where(and(eq(pages.serialId, serialId), isNull(pages.deletedAt))),
    fetchSerialSearchableLabels(serialId),
  ]);
  const labels = new Set(searchable);
  for (const { content } of rows) {
    for (const { label } of extractInfoboxFields(content ?? "")) {
      labels.add(label);
    }
  }
  return [...labels].sort((a, b) => a.localeCompare(b));
}

/**
 * Returns all serial rows, ordered by insertion order. Used by the home page to
 * list every wiki on the platform.
 */
export async function fetchAllSerials(): Promise<SerialRow[]> {
  return db.select().from(serials);
}

/**
 * Returns `true` when `userId` is in `serial_admins` for `serialId`. Does not
 * throw — safe for Server Component render paths where a hard error would break
 * the page for all visitors.
 */
export async function checkSerialAdminMembership(
  userId: string,
  serialId: number,
): Promise<boolean> {
  const [row] = await db
    .select({ userId: serialAdmins.userId })
    .from(serialAdmins)
    .where(
      and(eq(serialAdmins.userId, userId), eq(serialAdmins.serialId, serialId)),
    )
    .limit(1);
  return !!row;
}
