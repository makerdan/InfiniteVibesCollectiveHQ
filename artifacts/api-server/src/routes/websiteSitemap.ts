export const PUBLIC_SITE_URL = "https://www.infinitevibescollective.com";

function escapeXml(value: string): string {
  return value
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&apos;");
}

export function buildPublicWebsiteSitemap(slugs: string[]): string {
  const locations = [
    `${PUBLIC_SITE_URL}/`,
    `${PUBLIC_SITE_URL}/about`,
    `${PUBLIC_SITE_URL}/collectivemusic`,
    `${PUBLIC_SITE_URL}/contact`,
    ...slugs.map(
      (slug) =>
        `${PUBLIC_SITE_URL}/collectivemusic/${encodeURIComponent(slug)}`,
    ),
  ]
    .map(
      (location) => `  <url><loc>${escapeXml(location)}</loc></url>`,
    )
    .join("\n");

  return `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${locations}\n</urlset>\n`;
}
