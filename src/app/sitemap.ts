import type { MetadataRoute } from "next";
import { fetchSitemapPages } from "@/data/pages/queries";
import { getSiteOrigin } from "@/lib/site-url";

// Built per request: pages change at any time, and builds may have no database.
export const dynamic = "force-dynamic";

/**
 * Lists every live wiki page, since links to later-chapter pages are hidden from
 * crawlers. One sitemap holds 50,000 URLs; split it before reaching that.
 */
export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const origin = getSiteOrigin();
  const pages = await fetchSitemapPages();
  return [
    { url: origin },
    ...pages.map((page) => {
      const serialUrl = `${origin}/${encodeURIComponent(page.serialSlug)}`;
      return {
        url: page.isHomePage
          ? serialUrl
          : `${serialUrl}/${encodeURIComponent(page.slug)}`,
      };
    }),
  ];
}
