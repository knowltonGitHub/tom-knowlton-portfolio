#!/usr/bin/env node
// Renders the admin hub to PLAINTEXT html. build-admin.sh then encrypts every page.
// Never put the output of this step anywhere public or inside the store folder.
//
// Usage: node build-admin.mjs --content <dir with manifest.json + markdown> --out <plain html dir>
// Env:   ADMIN_HUB_NODE_DIR  directory that holds node_modules (marked)  [required, set by build-admin.sh]
//        ADMIN_HUB_SYNCED    text for "Last synced" (default: today, Mountain Time)

import fs from "node:fs";
import path from "node:path";
import { createRequire } from "node:module";
import { fileURLToPath } from "node:url";

const here = path.dirname(fileURLToPath(import.meta.url));
const args = Object.fromEntries(
  process.argv.slice(2).reduce((acc, a, i, all) => (a.startsWith("--") ? [...acc, [a.slice(2), all[i + 1]]] : acc), [])
);
if (!args.content || !args.out) {
  console.error("Usage: node build-admin.mjs --content <dir> --out <dir>");
  process.exit(2);
}
const nodeDir = process.env.ADMIN_HUB_NODE_DIR || here;
const require = createRequire(path.join(nodeDir, "noop.js"));
const { Marked } = require("marked");

const BASE = "/portfolio/admin";
const TZ = "America/Denver";
const contentDir = path.resolve(args.content);
const outDir = path.resolve(args.out);
const manifest = JSON.parse(fs.readFileSync(path.join(contentDir, "manifest.json"), "utf8"));
const css = fs.readFileSync(path.join(here, "templates/admin.css"), "utf8");
const layout = fs.readFileSync(path.join(here, "templates/layout.html"), "utf8");

const esc = (s) =>
  String(s ?? "").replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");

const fmtDate = (iso) => {
  if (!iso) return "";
  const d = new Date(iso);
  if (isNaN(d)) return "";
  const s = new Intl.DateTimeFormat("en-US", {
    timeZone: TZ, month: "short", day: "numeric", year: "numeric", hour: "numeric", minute: "2-digit",
  }).format(d);
  return `${s.replace(" at ", ", ")} MT`;
};
const today = new Intl.DateTimeFormat("en-US", { timeZone: TZ, month: "long", day: "numeric", year: "numeric" }).format(new Date());
const synced = process.env.ADMIN_HUB_SYNCED || `${today} (Mountain Time)`;

const docs = manifest.documents;
for (const d of docs) {
  if (!/^[a-z0-9][a-z0-9-]*$/.test(d.slug)) throw new Error(`Bad slug: ${d.slug}`);
}
const slugs = new Set();
for (const d of docs) {
  if (slugs.has(d.slug)) throw new Error(`Duplicate slug: ${d.slug}`);
  slugs.add(d.slug);
}
const hasPage = (d) => d.exported && d.path;
const pageById = new Map(docs.filter(hasPage).map((d) => [d.driveId, d]));

const isSupporting = (d) => !hasPage(d) && !/google-apps/.test(d.mimeType || "");
const driveLabel = (d) =>
  /spreadsheet/.test(d.mimeType || "") ? "Open in Google Sheets" : /document/.test(d.mimeType || "") ? "Open in Google Docs" : "Open in Google Drive";

const md = new Marked({ gfm: true });
md.use({
  renderer: {
    // Docs are text, not HTML: show any raw <tags> literally.
    html(token) {
      return esc(token.text ?? token.raw ?? "");
    },
  },
});

function prepMarkdown(src) {
  // Some Drive exports contain a literal backslash-n where a line break was meant. Turn those into real breaks (outside code fences).
  let inFence = false;
  return src
    .split("\n")
    .map((line) => {
      if (/^\s*```/.test(line)) inFence = !inFence;
      return inFence ? line : line.replace(/\\n/g, "  \n");
    })
    .join("\n");
}

function renderDoc(src) {
  let html = md.parse(prepMarkdown(src));
  html = html.replace(/<table>/g, '<div class="table-wrap"><table>').replace(/<\/table>/g, "</table></div>");
  // Links to other exported Google Docs stay inside the admin hub.
  html = html.replace(/href="https:\/\/docs\.google\.com\/document\/d\/([A-Za-z0-9_-]+)[^"]*"/g, (m, id) => {
    const t = pageById.get(id);
    return t ? `href="${BASE}/docs/${t.slug}/"` : m;
  });
  return html;
}

function page({ title, body, activeHome }) {
  return layout
    .replace("{{TITLE}}", () => esc(title))
    .replace("{{CSS}}", () => css)
    .replace("{{NAV_HOME}}", activeHome ? ' aria-current="page"' : "")
    .replace("{{BODY}}", () => body)
    .replace("{{SYNCED}}", () => esc(synced));
}

function write(rel, html) {
  const f = path.join(outDir, rel);
  fs.mkdirSync(path.dirname(f), { recursive: true });
  fs.writeFileSync(f, html);
}

function metaLine(d) {
  const parts = [];
  const c = fmtDate(d.created);
  const m = fmtDate(d.modified);
  if (c) parts.push(`Created ${esc(c)}`);
  if (m) parts.push(`Modified ${esc(m)}`);
  return parts.join(" · ");
}

function itemHtml(d) {
  const badge = d.badge ? `<span class="admin-badge">${esc(d.badge)}</span>` : "";
  const title = hasPage(d)
    ? `<a href="${BASE}/docs/${d.slug}/">${esc(d.title)}</a>`
    : `<a href="${esc(d.driveUrl)}" target="_blank" rel="noopener">${esc(d.title)}</a>`;
  const links = hasPage(d)
    ? `<a href="${BASE}/docs/${d.slug}/">Read here</a><a href="${esc(d.driveUrl)}" target="_blank" rel="noopener">${driveLabel(d)}</a>`
    : `<a href="${esc(d.driveUrl)}" target="_blank" rel="noopener">${driveLabel(d)}</a>`;
  return `<li class="admin-item">
  <h3>${title}${badge}</h3>
  <p>${esc(d.description)}</p>
  <p class="admin-meta">${metaLine(d)}</p>
  <div class="admin-links">${links}</div>
</li>`;
}

// ---------- index ----------
const categories = [];
for (const d of docs) if (!categories.includes(d.category)) categories.push(d.category);
const catId = (c) => "cat-" + c.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");

const sections = categories
  .map((cat) => {
    const inCat = docs.filter((d) => d.category === cat);
    const main = inCat.filter((d) => !isSupporting(d));
    const support = inCat.filter(isSupporting);
    const supportHtml = support.length
      ? `<details class="admin-files"><summary>Supporting files (${support.length})</summary><ul class="admin-list">${support.map(itemHtml).join("")}</ul></details>`
      : "";
    return `<section class="card admin-section" id="${catId(cat)}" aria-labelledby="${catId(cat)}-h">
  <h2 id="${catId(cat)}-h">${esc(cat)}</h2>
  <p class="admin-count">${main.length} ${main.length === 1 ? "item" : "items"}${support.length ? ` + ${support.length} supporting` : ""}</p>
  <ul class="admin-list">${main.map(itemHtml).join("")}</ul>
  ${supportHtml}
</section>`;
  })
  .join("\n");

const chips = categories.map((c) => `<li><a href="#${catId(c)}">${esc(c)}</a></li>`).join("");
const nPages = docs.filter(hasPage).length;

const indexBody = `<header class="card">
  <p class="eyebrow">Private admin</p>
  <h1>Freelance business documents</h1>
  <p class="lede">Everything written for the business, in one place. ${nPages} documents are readable here; the Google Doc is a backup copy. New work gets an entry here when it is created.</p>
  <p class="admin-meta">Last synced ${esc(synced)}</p>
  <ul class="admin-chips" aria-label="Jump to a category">${chips}</ul>
</header>
${sections}`;
write("index.html", page({ title: "Freelance documents", body: indexBody, activeHome: true }));

// ---------- doc pages ----------
let count = 1;
for (const d of docs.filter(hasPage)) {
  const src = fs.readFileSync(path.join(contentDir, d.path), "utf8");
  const badge = d.badge ? `<span class="admin-badge">${esc(d.badge)}</span>` : "";
  const body = `<header class="card">
  <p class="eyebrow">${esc(d.category)}${badge ? " " + badge : ""}</p>
  <p class="admin-meta">${metaLine(d)}</p>
  <div class="admin-toolbar">
    <a href="${BASE}/">&larr; All documents</a>
    <a href="${esc(d.driveUrl)}" target="_blank" rel="noopener">${driveLabel(d)}</a>
  </div>
</header>
<article class="card doc-body">
${renderDoc(src)}
</article>
<p><a class="btn btn-secondary" href="${BASE}/">&larr; Back to all documents</a></p>`;
  write(`docs/${d.slug}/index.html`, page({ title: d.title, body }));
  count++;
}
console.log(`Rendered ${count} plaintext pages into ${outDir}`);
