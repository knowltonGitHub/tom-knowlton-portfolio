# Tom's private admin hub (`/portfolio/admin/`)

A password-locked set of static pages for the freelance business documents. Every page is
encrypted in the browser with [StatiCrypt](https://github.com/robinmoisson/staticrypt) 3.5.4 before it is
committed, so this public repo only ever holds scrambled files plus a generic "Tom Knowlton – Admin"
login screen. Entering the password once (with "Remember me") unlocks every page, because all pages
share the same password and salt.

The password is kept by Tom. It is read from the `ADMIN_HUB_PASSWORD` environment variable at build
time. It is not in this repo, not in Netlify, and not in chat.

## Repo layout

| Path | What it is | Committed? |
|---|---|---|
| `portfolio/admin/` | The **encrypted** pages (`index.html` plus `docs/<slug>/index.html`) | **Yes.** Netlify serves these as static files. Do not decrypt, rebuild by hand, or reformat them. |
| `tools/admin-hub/` | This folder: `build-admin.sh`, `build-admin.mjs`, `templates/`, `package.json`, `salt.txt` | **Yes.** Tooling only. `salt.txt` is not the password. Keep the same salt between builds so "Remember me" keeps working. |
| `admin-hub-src/content/` | Plaintext Markdown and `manifest.json` | **No.** This folder lives outside the repo. It is listed in `.gitignore` in case a copy lands in the tree. |
| `admin-hub-src/html/` | Optional plaintext HTML (`ADMIN_HUB_KEEP_PLAIN`) | **No.** Outside the repo, and gitignored. |
| `.staticrypt.json` | StatiCrypt's config file | **No.** Gitignored. The build runs StatiCrypt in a temp directory so this file is not written into the repo. |

Plaintext currently lives on the build machine at `/workspace/admin-hub-src/content/`
(`manifest.json` plus one folder of `.md` files per category). The password is in
`/workspace/secrets/admin-hub-password.txt` and in Tom's password vault.

Do **not** commit the `content/` folder, the plaintext HTML, a password file, or a `.staticrypt.json`.

## How the pages are served

Netlify publishes the repository root (`publish = "."` in `netlify.toml`). `/portfolio/admin/` is
`portfolio/admin/index.html`. Nothing in the Netlify config rewrites that path. The build command
is `npm ci`; it does not run this encrypt step, so a deploy serves the committed pages as they are.

The pages are not linked from the public portfolio or from a sitemap. Each page sends
`noindex,nofollow`, and `robots.txt` at the site root has `Disallow: /portfolio/admin/`.

Visit counts only accept a fixed list of public paths (`netlify/lib/visit-logic.mjs`). Admin URLs
are not on that list, and these pages do not load `visit-beacon.js`, so opening the hub does not
count as a public visit.

## Add or update an entry

1. Export the new Google Doc as Markdown and save it **outside the repo** in
   `/workspace/admin-hub-src/content/<category-folder>/<slug>.md`
   (folders: `sales-and-outreach`, `pricing-and-plans`, `client-process-templates`, `business-setup`,
   `portfolio-and-case-studies`, `planning`). The slug is lowercase letters, digits and hyphens only.
2. Add an object to `documents` in `/workspace/admin-hub-src/content/manifest.json`:

   ```json
   {
     "title": "Project Kickoff Email",
     "slug": "project-kickoff-email",
     "category": "Client Process Templates",
     "driveId": "<Google Drive file id>",
     "driveUrl": "https://docs.google.com/document/d/<id>/edit",
     "created": "2026-12-05T00:00:00.000Z",
     "modified": "2026-12-05T00:00:00.000Z",
     "description": "One line that says what it is.",
     "exported": true,
     "path": "client-process-templates/project-kickoff-email.md",
     "mimeType": "application/vnd.google-apps.document",
     "badge": "New"
   }
   ```

   - `badge` is optional (a short label such as `Private`, `New`, `Older version`).
   - For something that should be listed but not shown here (a sheet, an image), set
     `"exported": false` and `"path": null`; it gets a Google Drive link only. Images and binaries
     (any `mimeType` that is not a Google Doc/Sheet) are grouped under "Supporting files".
   - A new category appears automatically; categories show in order of first appearance.
   - Links inside a document that point at another exported Google Doc are rewritten to the
     matching admin page automatically.
3. Re-update a doc by re-exporting its Markdown over the old file and bumping `modified`.
4. From the **repository root**, rebuild. The password comes from the environment, never from the
   command line history you commit, and never from a file in the repo:

   ```bash
   ADMIN_HUB_PASSWORD="$(cat /workspace/secrets/admin-hub-password.txt)" \
   ADMIN_HUB_KEEP_PLAIN=/workspace/admin-hub-src/html \
   bash tools/admin-hub/build-admin.sh \
     --content /workspace/admin-hub-src/content \
     --out .
   ```

   `--out .` refreshes `portfolio/admin/` in the repo. Leave out `ADMIN_HUB_KEEP_PLAIN` and the
   plaintext HTML is built in a temp folder and deleted. Node 18+ is needed; the first run installs
   `marked` and `staticrypt` into `~/.cache/admin-hub-node` (override with `ADMIN_HUB_NODE_DIR`).
   Optional: `ADMIN_HUB_SALT_FILE` (default `tools/admin-hub/salt.txt`), `ADMIN_HUB_SYNCED`
   (text for the "Last synced" line).
5. Commit the updated `portfolio/admin/` on a branch and open a PR. Merge only when Tom says so.
   Netlify deploys from `main`.

## Change the password

Write a new password to `/workspace/secrets/admin-hub-password.txt` (and update the vault), rebuild
with the same `tools/admin-hub/salt.txt`, commit the new `portfolio/admin/` pages, and redeploy.
Everyone has to log in again. Keep the same salt unless there is a reason to change it.

## Things to know

- **Strong password matters.** A public repo means anyone can download the encrypted files and try
  guesses offline. StatiCrypt slows each guess (PBKDF2, 600,000 rounds), but only a long random
  password really protects the files. The current one is 25 random characters.
- **File names are visible.** The folder names (for example `docs/pricing-cheat-sheet/`) are public
  even though the contents are not. Use neutral slugs for anything whose title should be private.
- **Search engines:** every page, including the login screen, has `noindex,nofollow`. `robots.txt`
  also disallows `/portfolio/admin/`.
- **"Lock this browser"** (page footer, after unlock) clears the remembered login on that device.
  "Remember me" lasts 30 days.
- Once a document is unlocked in a browser, it is visible there. Do not unlock on a shared computer.
