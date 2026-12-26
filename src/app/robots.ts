import type { MetadataRoute } from "next";
import { getSiteOrigin } from "@/lib/site-url";

/**
 * Crawl rules. `/admin` is matched exactly and as a folder, because a bare
 * prefix would also block any serial whose slug starts with "admin".
 */
export default function robots(): MetadataRoute.Robots {
  return {
    rules: { userAgent: "*", disallow: ["/admin$", "/admin/"] },
    sitemap: `${getSiteOrigin()}/sitemap.xml`,
  };
}
