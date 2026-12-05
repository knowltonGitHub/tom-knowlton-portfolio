import assert from "node:assert/strict";
import { readdirSync, readFileSync, statSync } from "node:fs";
import { describe, it } from "node:test";
import { fileURLToPath } from "node:url";

import { normalizePage } from "../netlify/lib/visit-logic.mjs";

const root = fileURLToPath(new URL("..", import.meta.url));

function walk(dir, predicate, found = []) {
  for (const name of readdirSync(dir)) {
    const full = `${dir}/${name}`;
    if (statSync(full).isDirectory()) {
      walk(full, predicate, found);
    } else if (predicate(full)) {
      found.push(full);
    }
  }
  return found;
}

describe("admin hub", () => {
  it("is left out of public visit counts", () => {
    assert.equal(normalizePage("/portfolio/admin/"), null);
    assert.equal(normalizePage("/portfolio/admin"), null);
    assert.equal(normalizePage("/portfolio/admin/index.html"), null);
    assert.equal(normalizePage("/portfolio/admin/docs/lead-checklist/"), null);
    assert.equal(normalizePage("/portfolio/admin/docs/pricing-cheat-sheet/index.html"), null);
  });

  it("asks crawlers to skip /portfolio/admin/ and does not rewrite that path", () => {
    const robots = readFileSync(`${root}/robots.txt`, "utf8");
    assert.match(robots, /^Disallow:\s*\/portfolio\/admin\/\s*$/m);

    const toml = readFileSync(`${root}/netlify.toml`, "utf8");
    assert.equal(toml.includes("/portfolio/admin"), false);
    assert.match(toml, /publish\s*=\s*"\."/);
  });

  it("gitignores StatiCrypt config and the plaintext source folder", () => {
    const ignore = readFileSync(`${root}/.gitignore`, "utf8");
    assert.match(ignore, /^\.staticrypt\.json$/m);
    assert.match(ignore, /^admin-hub-src\/$/m);
    assert.match(ignore, /admin-hub-password\.txt/);
  });

  it("commits the encrypted StatiCrypt pages with no visit beacon", () => {
    const pages = walk(`${root}/portfolio/admin`, (file) => file.endsWith(".html"));
    assert.equal(pages.length, 22);
    assert.ok(pages.some((file) => file.endsWith("/portfolio/admin/index.html")));
    assert.ok(pages.some((file) => file.endsWith("/portfolio/admin/docs/lead-checklist/index.html")));
    assert.ok(pages.some((file) => file.endsWith("/portfolio/admin/docs/pricing-cheat-sheet/index.html")));

    for (const file of pages) {
      const html = readFileSync(file, "utf8");
      assert.match(html, /<title>Tom Knowlton – Admin<\/title>/);
      assert.match(html, /name="robots" content="noindex,nofollow"/);
      assert.match(html, /staticrypt/);
      assert.equal(html.includes("visit-beacon"), false, file);
    }
  });

  it("is not linked from a public page or a sitemap", () => {
    const publicHtml = [
      ...walk(`${root}/portfolio`, (file) => file.endsWith(".html") && !file.includes("/portfolio/admin/")),
      ...walk(root, (file) => file.endsWith(".html") && !file.includes("/portfolio/") && !file.includes("/tools/")),
    ];
    assert.ok(publicHtml.length > 0);
    for (const file of publicHtml) {
      const html = readFileSync(file, "utf8");
      assert.equal(html.includes("/portfolio/admin"), false, file);
    }

    const sitemaps = walk(root, (file) => /sitemap[^/]*\.xml$/i.test(file) && !file.includes("/node_modules/"));
    for (const file of sitemaps) {
      const xml = readFileSync(file, "utf8");
      assert.equal(xml.includes("/portfolio/admin"), false, file);
    }
  });
});
