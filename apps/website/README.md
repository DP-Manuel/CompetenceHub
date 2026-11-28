# Competence Hub Website

Astro workspace for the static public website MVP.

COACH-4 adds only an opt-in local comparison build. Static defaults remain
canonical. See the [projection/transition contract](../../docs/architecture/coach-public-projection-contract-v0.1.md)
for public artifacts, environment rights, isolated output and later release gates.

## Current MVP Routes

- `/` - homepage
- `/leistungen` - offer overview
- `/livecoaching` - live coaching offer
- `/businesscoaching` - business coaching offer
- `/unternehmen` - company-facing page
- `/coaches` - coach network page
- `/kontakt` - static request/contact page
- `/impressum` - reference to the central D+P legal information
- `/datenschutz` - reference to the central D+P privacy information

Legacy/prototype routes remain build-safe but are not part of the main navigation:

- `/seminare`
- `/qualifizierung`
- `/system`
- `/login`

The contact form is static. It does not authenticate, submit data, store data, or connect to a database.

## Local Commands

Use the portable Node.js runtime from the repository root:

```powershell
$env:PATH = "$PWD\tools\node-v22.16.0-win-x64;$env:PATH"
cd apps\website
  npm ci
npm run dev
```

If Astro's dev server is blocked by the Windows sandbox, build and serve the static output:

```powershell
$env:PATH = "$PWD\tools\node-v22.16.0-win-x64;$env:PATH"
cd apps\website
$env:ASTRO_TELEMETRY_DISABLED = "1"
npm run build
node .\scripts\serve-dist.mjs
```

Static preview URL:

```text
http://127.0.0.1:4321/
```

## Local V2 Calendar Journey

Build from this workspace with the portable Node runtime on PATH. Use a fresh,
private output directory supplied by the loopback runner:

```powershell
$env:ASTRO_TELEMETRY_DISABLED = "1"
node ./node_modules/astro/astro.js build --config astro.v2-local.config.mjs "--outDir=$privateOut"
node ./scripts/verify-v2-local-dist.mjs "$privateOut"
```

Serve the output as directory indexes and static assets at `/website/` on the
same loopback origin as `/portal/`. The separate config is the only switch;
standard Production and Pages builds cannot opt in via environment flags.
The local output is deliberately non-indexable and is not a release artifact.

- `/website/leistungen/#v2-demo-angebot` links to
  `/website/coaches/v2-demo-coach/`. The demo is separate from approved Finder
  entries, family links and real contact links.
- The synthetic profile links to `/portal/calendar-public.html?coach=v2-demo-coach`.
  The Portal owns event selection and maps only the synthetic stored path
  `/coaches/v2-demo-coach/` to the mounted profile. The Website's main Calendar
  navigation opens the unfiltered calendar; Portal-Login opens `/portal/`.
- Astro's local scripts and bundled styles are same-origin files. The loopback
  runner can authorize retained inline style blocks with per-document CSP
  SHA-256 hashes. No inline style attributes or executable inline scripts are
  required. Keep Portal and API CSP unchanged.

The optional second argument to `verify-v2-local-dist.mjs` is a standard
Production artifact directory for checking official Finder data and family links.

## Deployment

The prepared header Portal entry is off until `WEBSITE_PORTAL_URL` holds the
confirmed HTTPS `/portal/` address. Local design mode is dev-only and cannot
appear in a public build. See [local design, single setting and evidence](../../docs/architecture/website-portal-login-2026-11-17.md).

The repository contains a manual GitHub Pages review workflow at
`.github/workflows/pages-review.yml`. It has no `push` trigger and cannot
publish automatically. The review build uses `/CompetenceHub` as its base path,
adds a visible draft banner, and sets `noindex, nofollow, noarchive`.

Before a manual run:

1. Confirm that every named coach has approved publication of the current draft.
2. Commit and push the reviewed website state without `.env`, `.tmp`, or private source material.
3. In GitHub repository settings, select GitHub Actions as the Pages source.
4. Run `Publish GitHub Pages review` manually from the Actions tab.

GitHub Pages is not an access-controlled review environment. `noindex` reduces
search-engine discovery but does not make the URL private. Production deployment
to the final domain remains a separate approval and release step.

## Post-Messe Preview

`WEBSITE_ENV` is the only mode selector. `production` (default) preserves
the legacy build, `preview` is the noindex Pages build, and
`production-candidate` is the separate IONOS marketing candidate.
`PUBLIC_LAUNCH_MODE === "true"` selects the common customer experience in
the last two modes; `PUBLIC_REVIEW_MODE` still selects Pages-only crawler,
canonical and preview-banner behavior. Do not set these derived flags or
`GITHUB_PAGES_REVIEW` independently. Local environment files are not loaded.

From this workspace, with Node 22.16.0 on PATH:

```powershell
$env:ASTRO_TELEMETRY_DISABLED = "1"
npm ci
npm run test:preview
$env:WEBSITE_ENV = "production"
npm run build
npm run verify:dist
$env:WEBSITE_ENV = "preview"
npm run build
npm run verify:dist
node scripts/serve-dist.mjs
```

Preview: http://127.0.0.1:4321/CompetenceHub/
Production output stays in `dist`; preview output is isolated in `dist-preview`.
Only the latter is uploaded by the manual Pages workflow.

For local IONOS candidate verification set `$env:WEBSITE_ENV = "production-candidate"`
and run `npm run build` and `npm run verify:dist`. The output is
`dist-production-candidate`; the standard website archive builder selects
that same directory when explicitly run in this mode and records the mode
in the manifest. The candidate does not allow a Portal link or local Coach
projection. It contains exactly Galvano and Rodríguez, four workshop pages,
and the same twelve Würzburg views as Pages. Its sitemap must match its
indexable IONOS URLs. Pages and default production are not replaced by this build.

The candidate's generated Apache rules return 410 for retired profile and
portrait paths, including known legacy demo slugs. This is additional protection:
the later release must still remove verified obsolete files, including stale
bundles, and must not restore the old unrestricted webroot. Validate the
rules and both approved profiles after a separately authorized upload.

The legacy 19.11 build has eight active profiles.
The explicit [scope](config/active-coach-publication.mjs) retains the source
history without publishing it in the marketing candidate. A new profile for Frau Rappelt
belongs to the Personalvermittlung entry at `/leistungen/#recruiting` after
approval, not to the Coach portfolio. No personal profile is published here.

The `/leistungen/#angebotsfinder` candidate has 28 entries and 33 formats from
four approved sources. The Celic profile and Finder share the existing formats
for Rhetorik & Vertrieb. Contextual drafts open the visitor's own mail client;
the site does not send or store them. Held Becker candidates and psychotherapy
are not offered. Registry projection stays opt-in and inactive by default.
Local artifacts do not change the current Pages or IONOS releases; each actual
publication still requires its own approval.

For the feedback proofs run `scripts/run-website-release-acceptance.py` with
Playwright Firefox after building both modes. It checks keyboard use, 390 px,
native 200% zoom and basic no-JavaScript access without contacting live sites.
For an explicitly selected installed browser the QA runner accepts
`WEBSITE_QA_BROWSER_EXECUTABLE`; its report names the actual engine/version.

For Edge browser checks use `scripts/run-preview-browser-acceptance.py` and the
existing production `scripts/run-messe-browser-acceptance.py`. Both accept
`WEBSITE_NODE` for the absolute Node executable in a separate worktree.
The Python environment must provide Playwright and Microsoft Edge.
Detailed boundaries, provenance and verification:
[Preview implementation](../../docs/architecture/github-pages-preview-2026-10-21.md).
