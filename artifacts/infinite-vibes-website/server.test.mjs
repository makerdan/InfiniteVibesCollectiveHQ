import assert from "node:assert/strict";
import { createServer } from "node:http";
import { mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import test, { after, before } from "node:test";
import { handleWebsiteRequest } from "./server.mjs";

const sitemapXml = `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
  <url><loc>https://www.infinitevibescollective.com/</loc></url>
  <url><loc>https://www.infinitevibescollective.com/collectivemusic/demo-release</loc></url>
</urlset>`;

let apiServer;
let websiteServer;
let publicDir;
let baseUrl;
let apiOrigin;

const htmlTemplate = `<!doctype html>
<html><head>
<title>Default</title>
<meta name="description" content="Default description" />
<meta name="robots" content="index, follow" />
<meta property="og:title" content="Default" />
<meta property="og:description" content="Default description" />
<meta property="og:image" content="https://example.test/default.png" />
<meta property="og:image:alt" content="Default image" />
<meta property="og:url" content="https://example.test/" />
<meta name="twitter:title" content="Default" />
<meta name="twitter:description" content="Default description" />
<meta name="twitter:image" content="https://example.test/default.png" />
<meta name="twitter:image:alt" content="Default image" />
<link rel="canonical" href="https://example.test/" />
</head><body><div id="root"></div></body></html>`;

before(async () => {
  apiServer = createServer((req, res) => {
    if (req.url === "/api/public/website/sitemap.xml") {
      res.writeHead(200, { "Content-Type": "application/xml" });
      res.end(sitemapXml);
      return;
    }
    if (req.url === "/api/public/website/releases/demo-release") {
      res.writeHead(200, { "Content-Type": "application/json" });
      res.end(JSON.stringify({
        title: "Demo Release",
        description: "A release description for sharing.",
        imageUrl: "/images/demo-cover.png",
      }));
      return;
    }
    res.writeHead(404);
    res.end();
  });
  await new Promise((resolve) => apiServer.listen(0, "127.0.0.1", resolve));
  apiOrigin = `http://127.0.0.1:${apiServer.address().port}`;

  publicDir = await mkdtemp(path.join(os.tmpdir(), "ivc-website-test-"));
  await writeFile(path.join(publicDir, "robots.txt"), "User-agent: *\n");
  websiteServer = createServer((req, res) => {
    void handleWebsiteRequest(req, res, (error) => {
      if (error) {
        res.writeHead(500);
        res.end("Unexpected test server error");
      } else {
        res.writeHead(404);
        res.end("Not found");
      }
    }, {
      publicDir,
      apiOrigin,
      getIndexHtml: () => htmlTemplate,
    });
  });
  await new Promise((resolve) => websiteServer.listen(0, "127.0.0.1", resolve));
  baseUrl = `http://127.0.0.1:${websiteServer.address().port}`;
});

after(async () => {
  await Promise.all([
    new Promise((resolve) => websiteServer.close(resolve)),
    new Promise((resolve) => apiServer.close(resolve)),
  ]);
  await rm(publicDir, { recursive: true, force: true });
});

test("legacy Squarespace addresses use permanent redirects", async () => {
  const oldHome = await fetch(`${baseUrl}/home?campaign=old`, { redirect: "manual" });
  assert.equal(oldHome.status, 301);
  assert.equal(oldHome.headers.get("location"), "/?campaign=old");

  const oldSong = await fetch(`${baseUrl}/thank-ye-yodeling-man`, { redirect: "manual" });
  assert.equal(oldSong.status, 301);
  assert.equal(
    oldSong.headers.get("location"),
    "/collectivemusic/thank-ye-yodeling-man",
  );
});

test("published release metadata is present in the initial HTML response", async () => {
  const response = await fetch(`${baseUrl}/collectivemusic/demo-release`);
  assert.equal(response.status, 200);
  const html = await response.text();
  assert.match(html, /<title>Demo Release \| Infinite Vibes Collective<\/title>/);
  assert.match(html, /name="description" content="A release description for sharing\."/);
  assert.match(html, /property="og:image" content="https:\/\/www\.infinitevibescollective\.com\/images\/demo-cover\.png"/);
  assert.match(html, /name="twitter:image" content="https:\/\/www\.infinitevibescollective\.com\/images\/demo-cover\.png"/);
  assert.match(html, /rel="canonical" href="https:\/\/www\.infinitevibescollective\.com\/collectivemusic\/demo-release"/);
});

test("root sitemap is served from the live published-release sitemap", async () => {
  const response = await fetch(`${baseUrl}/sitemap.xml`);
  assert.equal(response.status, 200);
  assert.match(response.headers.get("content-type") ?? "", /application\/xml/);
  assert.match(await response.text(), /\/collectivemusic\/demo-release/);
});

test("unknown public routes return a branded not-found shell and noindex", async () => {
  const response = await fetch(`${baseUrl}/something-unknown`);
  assert.equal(response.status, 404);
  assert.equal(response.headers.get("x-robots-tag"), "noindex, nofollow");
  const html = await response.text();
  assert.match(html, /<title>Page Not Found \| Infinite Vibes Collective<\/title>/);
  assert.match(html, /name="robots" content="noindex, nofollow"/);
});

test("unknown release addresses return not found rather than indexed content", async () => {
  const response = await fetch(`${baseUrl}/collectivemusic/not-published`);
  assert.equal(response.status, 404);
  assert.equal(response.headers.get("x-robots-tag"), "noindex, nofollow");
});
