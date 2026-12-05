import { createServer } from "node:http";
import { readFile, stat } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = path.dirname(fileURLToPath(import.meta.url));
const PRODUCTION_PUBLIC_DIR = path.join(ROOT, "dist", "public");
const PUBLIC_SITE_URL = "https://www.infinitevibescollective.com";
const DEFAULT_IMAGE = "/images/8f0aa5173ade.jpg";
const LEGACY_REDIRECTS = new Map([
  ["/home", "/"],
  ["/dashboard", "/hq/dashboard"],
  ["/the-ballad-of-ol-tentacly-tim", "/collectivemusic/the-ballad-of-ol-tentacly-tim"],
  ["/thank-ye-yodeling-man", "/collectivemusic/thank-ye-yodeling-man"],
  ["/mountainjimandthedevilsdice", "/collectivemusic/mountainjimandthedevilsdice"],
  ["/abigail-the-lusty-pirate-queen", "/collectivemusic/abigail-the-lusty-pirate-queen"],
  ["/sail-away-through-night-and-day", "/collectivemusic/sail-away-through-night-and-day"],
  ["/the-deep-darks-call", "/collectivemusic/the-deep-darks-call"],
  ["/mariners-call", "/collectivemusic/mariners-call"],
  ["/the-peg-leg-pirates", "/collectivemusic/the-peg-leg-pirates"],
  ["/the-sailor-boy-and-his-ships-figurehead", "/collectivemusic/the-sailor-boy-and-his-ships-figurehead"],
  ["/proposed-wire-count-methods", "/collectivemusic"],
]);

const PAGE_METADATA = new Map([
  ["/", {
    title: "Infinite Vibes Collective | Music Without Limits",
    description: "Meet Infinite Vibes Collective, a U.S.-based music group creating across genres through collaboration, original songs, and shared creativity.",
    image: "/images/ab1bea5f564b.png",
  }],
  ["/about", {
    title: "About Infinite Vibes Collective",
    description: "Learn about the U.S.-based musicians, songwriters, producers, and audio technicians who make music together as Infinite Vibes Collective.",
    image: "/images/0855a313758b.png",
  }],
  ["/collectivemusic", {
    title: "Collective Music | Infinite Vibes",
    description: "Listen to published Infinite Vibes Collective releases, explore tracklists and lyrics, and follow links to hear the music on streaming services.",
    image: DEFAULT_IMAGE,
  }],
  ["/contact", {
    title: "Contact Infinite Vibes Collective",
    description: "Contact Infinite Vibes Collective by email for music, collaboration, and other inquiries. We appreciate your patience while our members respond.",
    image: "/images/c046384e3bc3.png",
  }],
]);

const NOT_FOUND_METADATA = {
  title: "Page Not Found | Infinite Vibes Collective",
  description: "This page could not be found. Browse Infinite Vibes Collective music or return to the home page.",
  image: DEFAULT_IMAGE,
};

const MIME_TYPES = new Map([
  [".css", "text/css; charset=utf-8"],
  [".html", "text/html; charset=utf-8"],
  [".ico", "image/x-icon"],
  [".jpeg", "image/jpeg"],
  [".jpg", "image/jpeg"],
  [".js", "text/javascript; charset=utf-8"],
  [".json", "application/json; charset=utf-8"],
  [".png", "image/png"],
  [".svg", "image/svg+xml"],
  [".txt", "text/plain; charset=utf-8"],
  [".webmanifest", "application/manifest+json"],
  [".woff2", "font/woff2"],
]);

function escapeHtml(value) {
  return value.replace(/[&<>"']/g, (character) => ({
    "&": "&amp;",
    "<": "&lt;",
    ">": "&gt;",
    '"': "&quot;",
    "'": "&#39;",
  })[character]);
}

function absoluteImageUrl(image) {
  try {
    const url = new URL(image || DEFAULT_IMAGE, PUBLIC_SITE_URL);
    return url.protocol === "https:" || url.protocol === "http:"
      ? url.toString()
      : new URL(DEFAULT_IMAGE, PUBLIC_SITE_URL).toString();
  } catch {
    return new URL(DEFAULT_IMAGE, PUBLIC_SITE_URL).toString();
  }
}

function addServerMetadata(html, { title, description, image, pathname, indexable }) {
  const canonicalUrl = new URL(pathname, PUBLIC_SITE_URL).toString();
  const imageUrl = absoluteImageUrl(image);
  const replacements = [
    [/<title>[\s\S]*?<\/title>/, `<title>${escapeHtml(title)}</title>`],
    [/<meta name="description"[^>]*\/>/, `<meta name="description" content="${escapeHtml(description)}" />`],
    [/<meta name="robots"[^>]*\/>/, `<meta name="robots" content="${indexable ? "index, follow" : "noindex, nofollow"}" />`],
    [/<meta property="og:title"[^>]*\/>/, `<meta property="og:title" content="${escapeHtml(title)}" />`],
    [/<meta property="og:description"[^>]*\/>/, `<meta property="og:description" content="${escapeHtml(description)}" />`],
    [/<meta property="og:image"[^>]*\/>/, `<meta property="og:image" content="${escapeHtml(imageUrl)}" />`],
    [/<meta property="og:image:alt"[^>]*\/>/, `<meta property="og:image:alt" content="${escapeHtml(`${title} — Infinite Vibes Collective`)}" />`],
    [/<meta property="og:url"[^>]*\/>/, `<meta property="og:url" content="${escapeHtml(canonicalUrl)}" />`],
    [/<meta name="twitter:title"[^>]*\/>/, `<meta name="twitter:title" content="${escapeHtml(title)}" />`],
    [/<meta name="twitter:description"[^>]*\/>/, `<meta name="twitter:description" content="${escapeHtml(description)}" />`],
    [/<meta name="twitter:image"[^>]*\/>/, `<meta name="twitter:image" content="${escapeHtml(imageUrl)}" />`],
    [/<meta name="twitter:image:alt"[^>]*\/>/, `<meta name="twitter:image:alt" content="${escapeHtml(`${title} — Infinite Vibes Collective`)}" />`],
    [/<link rel="canonical"[^>]*\/>/, `<link rel="canonical" href="${escapeHtml(canonicalUrl)}" />`],
  ];
  return replacements.reduce(
    (result, [pattern, replacement]) => result.replace(pattern, replacement),
    html,
  );
}

async function getApiResponse(apiOrigin, route) {
  return fetch(new URL(route, apiOrigin), {
    headers: { Accept: "application/json, application/xml" },
    signal: AbortSignal.timeout(5000),
  });
}

function sendText(req, res, status, contentType, body, extraHeaders = {}) {
  res.writeHead(status, { "Content-Type": contentType, ...extraHeaders });
  res.end(req.method === "HEAD" ? undefined : body);
}

async function sendStaticFile(req, res, publicDir, pathname) {
  let decodedPath;
  try {
    decodedPath = decodeURIComponent(pathname);
  } catch {
    return false;
  }
  const filename = path.resolve(publicDir, `.${decodedPath}`);
  if (!filename.startsWith(`${publicDir}${path.sep}`)) return false;
  try {
    const fileInfo = await stat(filename);
    if (!fileInfo.isFile()) return false;
    const body = await readFile(filename);
    sendText(
      req,
      res,
      200,
      MIME_TYPES.get(path.extname(filename).toLowerCase()) ?? "application/octet-stream",
      body,
    );
    return true;
  } catch {
    return false;
  }
}

export async function handleWebsiteRequest(req, res, next, {
  publicDir,
  apiOrigin = process.env.API_ORIGIN ?? "http://127.0.0.1:8080",
  getIndexHtml,
}) {
  if (!["GET", "HEAD"].includes(req.method ?? "")) return next();

  let requestUrl;
  try {
    requestUrl = new URL(req.url ?? "/", "http://localhost");
  } catch {
    return next();
  }
  const { pathname, search } = requestUrl;

  const redirect = LEGACY_REDIRECTS.get(pathname);
  if (redirect) {
    res.writeHead(301, { Location: `${redirect}${search}` });
    res.end();
    return;
  }

  if (pathname !== "/" && pathname.endsWith("/")) {
    res.writeHead(301, { Location: `${pathname.slice(0, -1)}${search}` });
    res.end();
    return;
  }

  if (pathname === "/robots.txt" || pathname.startsWith("/images/") ||
      pathname.startsWith("/fonts/") || pathname.startsWith("/assets/") ||
      pathname === "/favicon.svg") {
    if (await sendStaticFile(req, res, publicDir, pathname)) return;
    if (pathname !== "/robots.txt") {
      sendText(req, res, 404, "text/plain; charset=utf-8", "Not found");
      return;
    }
  }

  if (pathname === "/sitemap.xml") {
    try {
      const response = await getApiResponse(apiOrigin, "/api/public/website/sitemap.xml");
      if (!response.ok) {
        sendText(req, res, 503, "text/plain; charset=utf-8", "Sitemap temporarily unavailable");
        return;
      }
      sendText(
        req,
        res,
        200,
        "application/xml; charset=utf-8",
        await response.text(),
        { "Cache-Control": "public, max-age=60, stale-while-revalidate=300" },
      );
    } catch {
      sendText(req, res, 503, "text/plain; charset=utf-8", "Sitemap temporarily unavailable");
    }
    return;
  }

  let metadata = PAGE_METADATA.get(pathname);
  let status = metadata ? 200 : 404;
  let indexable = Boolean(metadata);
  const releaseMatch = pathname.match(/^\/collectivemusic\/([^/]+)$/);
  if (!metadata && releaseMatch) {
    let slug;
    try {
      slug = decodeURIComponent(releaseMatch[1]);
    } catch {
      slug = "";
    }
    if (slug) {
      try {
        const response = await getApiResponse(
          apiOrigin,
          `/api/public/website/releases/${encodeURIComponent(slug)}`,
        );
        if (response.ok) {
          const release = await response.json();
          metadata = {
            title: `${release.title} | Infinite Vibes Collective`,
            description: release.description || `Listen to ${release.title} by Infinite Vibes Collective.`,
            image: release.imageUrl || DEFAULT_IMAGE,
          };
          status = 200;
          indexable = true;
        } else if (response.status === 404) {
          metadata = NOT_FOUND_METADATA;
        } else {
          sendText(req, res, 503, "text/plain; charset=utf-8", "Website temporarily unavailable");
          return;
        }
      } catch {
        sendText(req, res, 503, "text/plain; charset=utf-8", "Website temporarily unavailable");
        return;
      }
    } else {
      metadata = NOT_FOUND_METADATA;
    }
  }
  metadata ??= NOT_FOUND_METADATA;

  const html = await getIndexHtml(pathname);
  sendText(
    req,
    res,
    status,
    "text/html; charset=utf-8",
    addServerMetadata(html, { ...metadata, pathname, indexable }),
    { "X-Robots-Tag": indexable ? "index, follow" : "noindex, nofollow" },
  );
}

if (process.argv[1] && fileURLToPath(import.meta.url) === path.resolve(process.argv[1])) {
  const port = Number(process.env.PORT);
  if (!Number.isInteger(port) || port <= 0) {
    throw new Error("PORT must be a positive integer.");
  }
  createServer((req, res) => {
    void handleWebsiteRequest(req, res, (error) => {
      if (error) {
        console.error(error);
        sendText(req, res, 500, "text/plain; charset=utf-8", "Internal server error");
      } else {
        sendText(req, res, 404, "text/plain; charset=utf-8", "Not found");
      }
    }, {
      publicDir: PRODUCTION_PUBLIC_DIR,
      getIndexHtml: () => readFile(path.join(PRODUCTION_PUBLIC_DIR, "index.html"), "utf8"),
    });
  }).listen(port, "0.0.0.0", () => {
    console.info(`Infinite Vibes website listening on port ${port}`);
  });
}
