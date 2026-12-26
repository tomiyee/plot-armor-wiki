/**
 * Public origin of the site, for absolute URLs in metadata and the sitemap.
 * Reuses `AUTH_URL`, which is already the canonical domain, then falls back to
 * Vercel's production domain, so no new variable is needed.
 */
export function getSiteOrigin(): string {
  const vercelHost = process.env.VERCEL_PROJECT_PRODUCTION_URL;
  const url =
    process.env.AUTH_URL ||
    (vercelHost ? `https://${vercelHost}` : "http://localhost:3000");
  return new URL(url).origin;
}
