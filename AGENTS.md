# Agent Instructions — learnsync

> For AI coding agents (and humans) working on this repository.
> Keep this file updated as the project evolves. The code is the source of
> truth; `DATA_CONTRACT.md` is the source of truth for the data files.

---

## Identity

learnsync keeps zero-dependency Node 22 scripts that build JSON caches of
Microsoft Learn content, refreshed twice a week (Monday and Thursday) by GitHub Actions. The caches serve
two purposes:

1. **Research datasets** for AI agents and humans ("everything Learn has about
   product X") without re-scraping Learn.
2. **A validity source**: they answer "is this learn.microsoft.com URL still
   good?" for consumers such as the [mscerts/hub](https://github.com/mscerts/hub)
   Learn URL Check workflow, through the validator in this repo.
3. **A changelog of broken links**: two small files, `data/changes/removed.json` and
   `moved.json`, list every link learnsync knows has changed, so an automation reads a
   few KB instead of the multi-MB caches (see "Change files" below).

It was extracted from mscerts/hub (msfthub.com) and is standalone.

## Read this first: what the data can and cannot say

Absence from a cache is evidence only where the data is complete. Rules a
consumer must follow (the validator implements them; see `DATA_CONTRACT.md`):

- **Modules:** `modules` ∪ `outOfScope` is the complete set of modules the
  catalog API returns, so a module in neither does not exist. `removed` holds
  tombstones (when a module vanished).
- **Units:** only `unitUrls` (real live URLs from the hierarchy API) can say
  whether a unit exists. Unit slugs are not derivable from unit uids or from
  positions (`06-exercise`, `exercise`, `4a-exercise-forall`, `10-quiz` after `8`).
- **Learn removes a module by redirecting it** with HTTP 200 (to "Browse all
  training", to a docs page or to a learning path), not with a 404. A status code
  alone proves nothing.
- **The catalog API's exam list is incomplete.** It holds legacy exams that have
  their own page. Current exams (az-104, pl-300, ...) are absent because
  `/credentials/certifications/exams/<code>` answers 200 after redirecting to the
  owning certification page. An exam or study guide missing from the cache is
  `unverifiable`, never `broken`.
- **Docs:** `docs-urls.txt` (the sitemap index) is the existence list for
  documentation pages; `docs-catalog.json` (metadata) is deliberately partial
  for weeks after a scope change (`pendingNew`). Read the index, not the
  catalog, for "does this page exist". Sitemaps lag new pages by days to weeks
  and moved pages are recorded in `docs-redirects.json`.
- **`status.json` is the heartbeat.** Both syncs write their section on every
  run that passes its failsafes, including runs that change nothing. A failsafe
  abort writes nothing, so a missing/old heartbeat means "no good run".
- Some page kinds have no cache source at all (practice assessments, Learn
  shows, collections, legacy `/certifications/` paths): the validator says
  `unverifiable`; a consumer may probe them live.
- **The change files are not a validity oracle.** A link they do not list reads
  `none`, which means "no change recorded", never "valid" (a typo, a page that was
  never cached, or a change from before they existed all read `none`). Judge a `none`
  by the files' freshness (`sources.<family>`), then by the validator and a live probe.

---

## Directory structure

```
learnsync/
├── DATA_CONTRACT.md                 # schemas, rules, failsafes (authoritative)
├── scripts/
│   ├── learn-catalog-sync.mjs       # modules + real unit URLs  -> data/learn-catalog.json
│   ├── learn-content-sync.mjs       # paths/courses/certs/exams/skills/study guides -> data/learn-content.json
│   ├── docs-catalog-sync.mjs        # sitemap index + metadata + ledger -> data/docs-*.{txt,json}
│   ├── module-links-sync.mjs        # links of the last unit of each module -> data/module-links.json
│   ├── docs-toc-sync.mjs            # sidebar groups of the docs (toc.json per folder) -> data/docs-toc.json
│   ├── docs-page-links.mjs          # on demand: the links of given docs pages and their topic type (nothing stored)
│   ├── validate-urls.mjs            # validator CLI (cache-only; optional live layer)
│   ├── check-changes.mjs            # change-file CLI: which links changed? (reads only data/changes/)
│   ├── seed-changes.mjs             # one-off tool: seed the change files with older breakage
│   ├── commit-data.sh               # commit + push data with rebase/retry (used by the workflows)
│   └── lib/                         # pure, unit-tested logic (no I/O) + small I/O wrappers
│       ├── canonical.mjs  scope.mjs  status.mjs          # shared by everything
│       ├── validate.mjs   live-probe.mjs                  # the validator (+ change-file enrichment)
│       ├── changes.mjs                                    # the change files: format, detectors, probe classifier, lifecycle, lookup
│       ├── learn-changes-run.mjs  docs-changes.mjs        # how the Learn runs / the docs run use changes.mjs
│       ├── seed-changes.mjs  check-changes.mjs            # the seed tool / the check-changes CLI
│       ├── learn-*.mjs                                    # learn config/build/hierarchy/failsafe/http/run/status/content
│       ├── module-links.mjs  module-links-run.mjs         # module links: extraction/plan/failsafes (pure) / the run
│       ├── docs-toc.mjs  docs-toc-run.mjs                 # sidebar groups: parsing/plan/failsafes/lookup (pure) / the run
│       ├── docs-page-links.mjs  docs-page-links-run.mjs   # the links of a docs page (pure) / the fetching tool
│       ├── github-docs.mjs  github-docs-run.mjs           # docs.github.com: names, editions, one record (pure) / the reader
│       └── docs-*.mjs  sitemap-helpers.mjs                # docs config/reconcile/redirects/failsafes/budget/phases/run/sitemaps
├── test/                            # node:test, no network, no real data
├── data/
│   ├── learn-catalog.json  learn-content.json  module-links.json  docs-toc.json
│   ├── docs-urls.txt  docs-catalog.json  docs-redirects.json
│   ├── docs-catalog-invalid.json  docs-sitemap-families.json
│   ├── changes/removed.json  changes/moved.json           # links learnsync knows are gone / moved (small)
│   └── status.json
└── .github/workflows/  learn-catalog-monitor.yml  docs-catalog-monitor.yml  module-links-monitor.yml  docs-toc-monitor.yml  ci.yml
```

Run locally (Node 22+, `git` only for the github/docs source):

```bash
npm run sync:learn      # learn-catalog-sync + learn-content-sync
npm run sync:docs       # docs-catalog-sync (DRY_RUN=1 plans only)
npm run sync:module-links  # module-links-sync (DRY_RUN=1 fetches, writes nothing; MODULE_LINKS_SCOPE=all for every module)
npm run sync:docs-toc   # docs-toc-sync (DRY_RUN=1 asks, writes nothing; DOCS_TOC_FAMILIES=entra,azure for some families only)
npm test                # everything, offline
echo '["https://learn.microsoft.com/azure/key-vault/general/overview"]' | node scripts/validate-urls.mjs
echo '["https://learn.microsoft.com/training/modules/foundry-sdk/06-exercise"]' | node scripts/check-changes.mjs
node scripts/check-changes.mjs --since 2026-09-01     # what changed recently (changelog view)
node scripts/seed-changes.mjs --dry-run --no-probe     # plan the one-off seed of the change files
```

---

## Learn catalog (modules): `scripts/learn-catalog-sync.mjs`

Source: `https://learn.microsoft.com/api/catalog/?type=modules,units` plus the
product and subject taxonomies, and `https://learn.microsoft.com/api/hierarchy/modules/<uid>?locale=en-us`
for real unit URLs. Output: `data/learn-catalog.json` (schema v2, see the
contract). Records sort by uid in code-point order.

### Category filter
`ALLOWED_CATEGORIES` (scripts/lib/learn-config.mjs) is the allowlist of top-level
product ids (50 of 61 today). `EXCLUDED_CATEGORIES` lists the ten deliberately
excluded ones (consumer, hololens, makecode, minecraft, mrtk, ms-website,
playwright, qdk, surface, xbox). A top-level product with modules in neither list
prints a warning and appears in `status.json` as `unusedCategories`, so a new
Microsoft category is never lost silently. `KNOWN_EMPTY_CATEGORIES` are allowlisted
ids that have no modules upstream today (agent-framework, microsoft-search,
microsoft-whiteboard, vs-app-center); the "category has zero modules" failsafe
exempts them only while they were empty in the previous file. A category that
loses its last module(s) is a separate case, see "Failsafes" below.
Modules excluded by the filter are listed in `outOfScope` (paths only).

### Real unit URLs
- The catalog API gives unit uids and titles but no unit URLs. The hierarchy API
  returns `units[].url` per module; those canonical paths are stored in
  `unitUrls` (module order). Eight in-scope modules live outside `/training/modules/`
  (`/training/saas/...`, `/training/azure-databases/...`, `/training/research/...`);
  their real paths are recorded faithfully.
- `$` in a uid (for example `$learn.become-learn-contributor`): the API accepts
  the id raw or percent-encoded and answers 404 without the `$`. Requests always
  use `encodeURIComponent(uid)`.
- A response that is not a strict 1:1 match (same unit uids, same order) with
  the catalog is rejected and counted as a failure. Four modules are listed by
  the catalog but the hierarchy API answers `module_id_not_found`; their pages
  redirect to a learning path. They get `hierarchyNotFound: true` (only when the
  API's own `module_id_not_found` body was seen), `unitUrls: null`, and are
  re-requested every run; the flag clears when Learn serves them.
- **Incremental refresh** is keyed on `unitSig` (sha1 of module `last_modified` +
  each unit's `uid:last_modified`). A module is re-fetched when it is new, has no
  `unitUrls`, its signature changed, its stored URLs fail a consistency check, or
  the catalog's first unit disagrees. `FULL_UNIT_REFRESH=1`, or `unitUrlsRefreshedAt`
  older than 30 days, forces a full pass (about 3,400 requests, 13 minutes at 3
  workers). `unitUrlsRefreshedAt` moves only when a full pass really ran.
- A failed module keeps its previous `unitUrls` only if its `unitSig` is
  unchanged; otherwise `null`, never an empty guess.

### Two modules on one page
The catalog API can list two modules (two uids) under one URL: on 2026-11-16 `learn-bizapps.sovereignty-overview` and
`learn.wwl.sovereignty-overview` both claimed `/training/modules/sovereignty-overview`, and the self-check
("duplicate path") aborted the whole Learn sync (issue 22). A path is one page, so `resolvePathCollisions`
(`learn-build.mjs`) keeps the module with the newest `last_modified` (tie: smaller uid) and leaves the others out of
`modules`; the run logs a `shadowed` warning naming them. They are still in the raw API response, so they never become
tombstones. Verified: Learn serves the newer module's title and unit slugs on that page.

### Tombstones and out of scope
`removed` = a uid in the previous `modules` and absent from the whole raw API
response now (dated today; `lastSeen` = latest of the previous `lastChecked` and
the status heartbeat). A module that merely left the allowlist goes to `outOfScope`.
Tombstones are append-only and dropped if the uid returns. History before the
first v2 run is unknown, so tombstones start empty.

### Failsafes (a bad run must never replace good data; nothing is written, not even `status.json`)
In-scope module count drops more than `MAX_MODULE_DROP_PCT` (5) versus the previous
file; raw API count drops more than `MAX_API_DROP_PCT` (3; `totalApiModules` is stored);
an allowlisted category has zero modules (rules below); fewer than
`MIN_MODULES` (3,000); unit-title fallbacks above 5%; more than 10% of hierarchy
requests failed (checked when at least 20 were made; a circuit breaker stops a dead
API after 50 requests when more than half failed). Each is a pure function in
`scripts/lib/learn-failsafe.mjs` with fault-injection tests (the 2,900-module truncation
that used to be committed now aborts).

**A category that loses its last module(s)** (`classifyCategoryCoverage`; full rules in
`DATA_CONTRACT.md`). This used to be an unconditional abort, which froze the whole Learn
sync from 2026-10-06 until it was fixed: on 2026-10-12 the only module of
`m365-ems-advanced-threat-analytics` left the API, the failsafe tripped, and because the
sync stops at the first failure (`catalog && content`) no Learn data, change file or
heartbeat moved. Now the emptying is **accepted, loudly**, only when all of these hold:
every other catalog failsafe passes (a truncated response still aborts); at most
`MAX_EMPTIED_CATEGORIES` (1; env override, 0 = never) categories emptied in the run; and
every module the previous file had in that category is absent from the whole raw API
response (they become tombstones this run; a module that was only re-tagged keeps the
abort). Accepted means: the run writes as usual, logs a `WARNING` naming the category and
modules, and records the id in `status.json` `learn.emptiedCategories` (only the run that
emptied it). A category that stays empty is tolerated automatically because it was already
in the previous file's `categoryFilter` and empty there (otherwise the next run would abort
on "zero modules"), with a "still empty" warning each run; a NEW id in `ALLOWED_CATEGORIES`
with no modules still aborts (typo guard). Tidy-up is optional: add the id to
`KNOWN_EMPTY_CATEGORIES` or drop it from `ALLOWED_CATEGORIES`. If the run aborts with
"re-tagged rather than removed", Microsoft changed the taxonomy, not the content: update the
allowlist deliberately instead of raising the limit. The sync writes no GitHub job summary and
a green run opens no issue, so whoever reads `status.json` (for example the hub's monitors)
is what makes `emptiedCategories` visible.

### Subject enrichment (unchanged)
Microsoft's own `subjects` tagging is sparse. `PRODUCT_SUBJECT_HINTS` (scripts/lib/learn-config.mjs)
adds high-confidence subject ids for products with one obvious, undiluted subject; it
only ever adds, never removes, official tags. Sample real module titles before adding
a rule; the products deliberately NOT mapped (power-apps, dataverse, SharePoint,
Exchange, Teams, ms-copilot, agent-365, bare dotnet/vs/vs-code, the umbrella tags
Azure/Windows/Office 365/Windows Server) were rejected because they are broad co-tags
on unrelated content. `CUSTOM_SUBJECTS` holds invented ids (currently `education`).
The 11 modules whose unit titles fall back to raw uids are listed on every run.

## Learn content: `scripts/learn-content-sync.mjs`

Everything else the catalog API serves, one request per type: learning paths (820),
courses (139), certifications (152), exams (145), applied skills (37), as canonical
paths with `lastModified`, plus tombstones per type and these probes:

- **Study guides.** Every exam in the list is probed at
  `/en-us/credentials/certifications/resources/study-guides/<code>` (HTTP 200 and
  an unchanged final path counts; 404/410 and a redirect elsewhere, for example
  `/credentials/browse` for retired exams, count as absent; 429/5xx/timeouts keep
  the previous value, and an exam never confirmed is listed in `unverifiedStudyGuides`).
- **Applied-skill study guides.** The API has no code for applied skills; every
  skill page links `https://aka.ms/APL<nnnn>-StudyGuide`, which the sync reads
  (code and `studyGuide` fields on the skill) and probes the same way.
- Learning-path `modules[]` are resolved to canonical module paths; references to
  modules not in the catalog are dropped and counted (limit 5%).
- Failsafes: per-type drop above `MAX_CONTENT_DROP_PCT` (20), per-list floors, more
  than 10% transient probes, fewer than half of the known applied-skill codes still
  readable (page layout change), and module list below 3,000.
- Probes run at a 1,000 ms per-worker pace: real 429s occurred at 500 ms.
- The exam-list gap (see above) means 29 of the 145 listed exams have a verified
  study guide today (the rest are retired exams: 404 or a redirect to `/credentials/browse`).

Both learn scripts merge only their own keys into the single `learn` section of
`status.json` (`scripts/lib/learn-status.mjs`); `generatedAt` is the older of the two
part stamps, so a fresh catalog run cannot make stale content look fresh.

## Module links: `scripts/module-links-sync.mjs`

Research data, not a validity source. The last unit of a Learn module ("Summary", "Summary and
resources") lists Microsoft-curated links, mostly documentation pages that belong to what the module
teaches; `data/module-links.json` stores them per module so an agent can ask "which docs does Microsoft
itself point to for this topic" (for example when building a reading list for an exam topic). Format, rules and
failsafes are in `DATA_CONTRACT.md`; the code is `scripts/lib/module-links.mjs` (pure: extraction, scope,
plan, failsafes) and `module-links-run.mjs` (the run, every dependency injectable).

- **Source and scope.** Only the LAST entry of a module's `unitUrls` is read, from
  `learn.microsoft.com/en-us<unit>`. Default scope `courses` = the modules of every learning path (and every
  module) in an official course's `study_guide` (catalog API `type=courses`; about 1,400 modules, one extra
  request, 4 entries never resolve: a learning path missing from the cache and three Minecraft Education
  modules, a category learnsync excludes). `MODULE_LINKS_SCOPE=all` reads every module (about 3,400 pages,
  roughly 20-40 minutes at 3 workers and 1 s per worker).
- **Extraction rule (checked on 80 random modules and the AZ-104/AZ-700/SC-300 course modules).** Unit
  content = `#unit-inner-section` up to the hidden `#next-section` placeholder; both markers must exist or
  the page counts as "no unit content" (a missing end marker would pull the feedback area and footer links
  in). Every `<h2>` section counts except the ones named like Copilot prompts, feedback, knowledge checks
  and learning objectives, because headings vary too much to list ("Learn more", "Additional resources",
  "Learn more with documentation", "References for this module include", "Further reading"...). The heading
  is stored per link. Links hang off lists AND inline text of the summary ("lead" section).
- **The links are cleaned before they are stored** (`module-links-clean.mjs`, rules in `module-links.mjs`
  "Link cleaning"). Module pages lag docs reorganisations: of 50 live-probed docs links that were not in the docs
  index, 37 had moved and 2 were gone (797 of 2,802 unique docs links were not indexed in the first harvest). Every
  run asks the validator (`validate.mjs`, caches only) about every Learn link and live-probes (`live-probe.mjs
  probe`) what the caches cannot settle: a moved page is rewritten to its destination (`was` keeps the old path,
  `checked` the day of the live check), a gone page or a redirect to a landing page / archive is dropped, an
  inconclusive check leaves the link `unverified` for the next run. Probes are budgeted (`MODULE_LINKS_MAX_PROBES`
  3,000, 3 workers at 1 s), a confirmed link is not probed again for `MODULE_LINKS_RECHECK_DAYS` (30), and the
  run aborts when more than 20% of the checks are inconclusive or more than 30% find the page gone (an outage looks
  like a mass removal). External links are not checked. The validator needs `docs-urls.txt` and
  `docs-redirects.json`: with the docs index missing every docs link is probed.
- **What it cannot do.** Only 40% of random modules (72% of course modules) have any docs link in the last
  unit; the lesson units carry inline links too (0-3 per unit, short anchor text), which are NOT harvested
  yet. Absence of a link says nothing.
- **Same politeness as the other syncs**: 3 workers, `MODULE_LINKS_DELAY_MS` (1,000) per worker, backoff and
  `Retry-After` through `learn-http.mjs`, a circuit breaker after 50 requests when more than half failed.
- **Failsafe abort = nothing written**, `status.json` included. After a markup change on Learn the run aborts
  ("no unit content", or "the link extraction probably stopped working"): look at a real unit page, adjust
  `unitContent` / `SKIP_SECTION` in `module-links.mjs` with a test on the real markup, never lower the limit.
- **Scheduling.** `module-links-monitor.yml` (Mondays and Thursdays 08:41 UTC) shares the `learnsync-data` queue; it reads
  the committed `learn-catalog.json`, so it never needs the Learn sync to run in the same job.

---

## Docs sidebar groups: `scripts/docs-toc-sync.mjs`

Research data, not a validity source. The left sidebar of a documentation page is a table of contents, and pages in
the same group of it are about the same topic ("Add users and groups > Groups" holds "Manage groups" and "Learn about
groups"). `data/docs-toc.json` stores the groups so that a consumer that finds one page finds the others (the hub's
course tooling uses it to look for the concept pages next to a how-to page). The sidebar also names every page, so the
file keeps the titles of the pages that `docs-catalog.json` has none for (the index-only areas, pages still waiting for
their first read): no request is made for them. Format, rules and failsafes are in `DATA_CONTRACT.md`; the code is
`scripts/lib/docs-toc.mjs` (pure: parsing, plan, failsafes, the lookup) and `docs-toc-run.mjs` (the run, every
dependency injectable).

- **Source and scope.** `<folder>/toc.json` of every folder of `docs-urls.txt` with at least 3 pages, in the families
  `docs-sitemap-families.json` marks relevant (`DOCS_TOC_FAMILIES` limits it to some). A toc file exists per FOLDER, not
  per product (`/entra/identity/users/toc.json` yes, `/entra/identity/toc.json` 404), so every folder is asked; the
  ones that answered 404 are remembered for 28 days. A first run asks about 4,000 folders (3 workers, 500 ms each,
  roughly 15-25 minutes); later runs refresh the known tocs (one small file each) and ask the new folders.
- **A toc is a tree**: `{ items: [ { toc_title, href?, children? } ] }`. A node with children is a group, a node with
  only an `href` is a page; `href` is relative to the toc's folder (`./` is the folder's landing page, `../x/` another
  folder). `parseToc` flattens it to groups in sidebar order with the breadcrumb of titles; checked on
  `/entra/fundamentals/toc.json` and the `entra` family (34 tocs, 707 groups, 93% of the family's pages in a group).
- **The failsafes** abort the run and write nothing (not even `status.json`): too many failed requests, answers that are
  200 but not a toc tree (the format changed), far fewer pages in a group than before. After a format change look at a
  real `toc.json`, adjust `parseToc` with a test on the real shape, never lower the limit. A `200` with an HTML body (a
  sign-in or error page) is a failed request.
- **`scripts/docs-page-links.mjs`** is the on-demand companion: the links of the article of the pages it is given, with
  their section, and the page's `ms.topic`, product and toc folder. One request per page, nothing stored. Run it for a
  handful of pages, not for the catalog (about 140,000 pages). Markup: the article is the part of `<main>` after the
  `<h1>` up to the `ms--inline-notifications` placeholder, links carry `data-linktype`; a page without it is an error, not
  "no links" (see `test/fixtures/docs-page-how-to-manage-groups.html`, a trimmed real page).
- **Scheduling.** `docs-toc-monitor.yml` (Mondays and Thursdays 09:41 UTC) shares the `learnsync-data` queue; it reads the committed
  `docs-urls.txt` and `docs-sitemap-families.json`, so it needs no other sync in the same job. Failure issue `Microsoft Docs
  Sidebar Sync Failed`, label `bug`.

---

## Docs catalog: `scripts/docs-catalog-sync.mjs`

Source: Learn's own sitemaps (`learn.microsoft.com/_sitemaps/sitemapindex.xml`),
plus the page `<head>` of changed pages, plus `git clone` of `github/docs` for
docs.github.com (Microsoft is retiring the MicrosoftDocs/* repos by the end of
December 2026; the old git/REPOS design is gone). The script is a thin wrapper over
`scripts/lib/docs-run.mjs` (an injectable pipeline built from the pure modules
`docs-reconcile`, `docs-redirects`, `docs-failsafes`, `docs-budget`, `docs-phases`,
`docs-sitemap-pass`, `docs-sitemaps`, `docs-index`, `docs-config`).

### Scope (`scripts/lib/scope.mjs`)
- `LEARN_SCOPE`: pages get an index entry AND a metadata record (title, description,
  product, subproduct, lastmod, checked) in `docs-catalog.json`.
- `INDEX_ONLY_SCOPE`: index entry only (no per-page fetch), so a consumer can tell
  whether a URL exists without paying for metadata of thousands of pages. Their titles come from
  the sidebars (`docs-toc.json` `titles`).
- **Which list:** an area that the skills of a certification exam are about belongs in `LEARN_SCOPE`. A
  consumer that looks for pages by topic (the hub's course tooling) needs titles and descriptions; until
  2026-12 Power BI, Power Apps, Purview, Teams and Copilot Studio were index-only, and none of their pages
  could be found by topic. Areas a consumer only links to, and generated reference, are index-only. The
  parts of a `LEARN_SCOPE` area of which the address is enough are listed once, in `INDEX_ONLY_PARTS`: excluded
  there, index-only here (the Business Central table reference alone had 9,200 records, two thirds without a
  description).
- **Adding a prefix:** edit `scope.mjs`; the family memo carries a scope signature, so
  the next run re-opens stale `relevant:false` families (one-time download of all ~350
  sitemap files). Run `DRY_RUN=1 node scripts/docs-catalog-sync.mjs` first and read the
  per-prefix counts: `/dotnet` has 2.6 million addresses and `/windows` 133,000, nearly all API reference, so
  name the parts that are needed (`windows/security`). `docs-catalog.json` is about 47 MB; GitHub warns at 50 MB
  and refuses a file at 100 MB. Everything else is `unverifiable` in the validator.

### What a run does
1. **Index** (`data/docs-urls.txt`): every in-scope sitemap URL with its lastmod, sorted by
   code point, canonical lowercase paths. Never rewritten when any sitemap file failed
   (a truncated file counts as failed); a live page missing from the sitemaps stays in the
   index with its previous lastmod.
2. **Plan:** new and changed pages (LEARN_SCOPE only), changed first and at least 20% of
   `MAX_PAGE_FETCHES` (6,000) reserved for each kind; `lastmod` drives change detection.
3. **Fetch** `<head>` metadata (GET, concurrency 3, 500 ms per worker, retries/backoff).
   Pages with no usable title or `noindex` get no record (4 untitled Dynamics 365 pages today).
4. **Removal detection** covers the whole index: a URL in the previous index or catalog and
   absent from the sitemaps now is probed (cap `MAX_MISSING_CHECKS`, 2,000 by default, 10,000 in the workflow; oldest-checked
   first; case variants folded first so aliases never use the budget). 404/410 -> quarantine;
   a redirect to a different canonical path -> `docs-redirects.json`; live -> kept;
   transient -> kept and retried. With any sitemap failure removal detection is off.
5. **Verification pass:** the oldest-`checked` catalog records still in the sitemaps are
   re-probed (`VERIFY_PER_RUN`, 2,000, about 8 minutes; a full cycle of ~85,000 records
   takes ~43 weekly runs, half that at two runs a week; raise it if fresher `checked` dates matter). Live sets
   `checked = today`.
6. **Quarantine** (`docs-catalog-invalid.json`): definitive 404/410 only; re-checked every
   run and released when restored (`MAX_QUARANTINE_RECHECKS`). A new quarantine opens no
   issue (alerting is in mscerts/hub); the run log counts the new ones.
7. **Status** and files are written atomically and only when content changed; `status.json`
   `docs` is written on every run that passes the failsafes.

All status probes are **GET** (never HEAD: the live site answers HEAD and GET differently
for the same URL) with `redirect: "manual"` so the first hop's real status and the chain's
destination are recorded. `classifyRedirect`: `landing` = destination is a strict ancestor
path, a generic hub or a one-segment product root; `retired` = under `/previous-versions` or
`/archive`; else `moved`.

### Budgets and breakers
`MAX_RUNTIME_MINUTES` (90) stops the fetch phases (everything gathered is still written,
deferrals recorded). `CONSECUTIVE_TRANSIENT_LIMIT` (40) stops a phase during a rate-limit
storm and marks the run degraded (exit 1 AFTER writing). Unstarted items keep their data.
A URL beyond the missing-probe cap is `deferredMissing`, and any deferral makes `status.json` `docs.complete`
false, which the hub's freshness check reports as a stale docs index. That is a backlog, not a failure (removal
detection is off only when a sitemap file failed): after Learn regenerates sitemaps it can reach thousands, and
each run works off at most the cap, so keep the workflow's cap above the size such a drop produces.

### Failsafes (abort with exit 1, write nothing, not even `status.json`)
New index under 85% of the previous index (`INDEX_SANITY_RATIO`; skipped when a sitemap
file failed; with no previous index the baseline is the catalog's unique Learn paths at
50%); catalog under max(20,000, 60% of the previous catalog); duplicate audit above 50
exact or case-variant groups (a few are deduplicated with a warning); a damaged previous
data file.

### Facts worth remembering
- Learn regenerates sitemap files every one to a few weeks, so detection lags publishing.
- ~125 Learn pages are live but missing from the sitemaps (120/120 probed were live): they
  ride along in the index and are probed in rotation.
- After a scope change the metadata is backfilled at up to 6,000 pages per run (`pendingNew`; it does not make
  `docs.complete` false). Until then the sidebars provide the titles of the waiting pages.
- `docs-sitemap-families.json` has an additive `scope` field per family (the scope signature);
  families that were irrelevant are re-checked after 28 days (at most 25 per run).
- **github-docs** (`GIT_SOURCES`) is a different org, domain and pipeline (Next.js + Liquid), read from a sparse
  clone of `github/docs` by `github-docs-run.mjs`. Titles and intros are templates: "Getting started with
  `{% data variables.product.prodname_copilot %}`" and `{% ifversion ghes %}…{% endif %}`. `github-docs.mjs`
  renders them as docs.github.com shows them, with the names of `data/variables/*.yml`, and reads which editions
  (`fpt`, `ghec`, `ghes`) a page exists in from its `versions:` and `data/features/*.yml`. The names used to be
  dropped ("Getting started with"), which made 2,000 pages hard to find. Without the names or the features the
  reader throws: like a failed clone, that carries the previous entries forward and degrades the run.
  `buildUrl()` strips `index` segments. `SKIP_GIT_SOURCES=1` skips the source for local runs.

Env knobs: `DRY_RUN=1`, `FULL_DISCOVERY=1`, `MAX_PAGE_FETCHES`, `MAX_MISSING_CHECKS`,
`VERIFY_PER_RUN`, `MAX_RUNTIME_MINUTES`, `CONSECUTIVE_TRANSIENT_LIMIT`,
`MAX_QUARANTINE_RECHECKS`, `SKIP_GIT_SOURCES=1`.

---

## Change files: `data/changes/removed.json` and `moved.json`

Two small files, written by the syncs, listing every link learnsync **knows has changed**:
`removed.json` (gone, or no longer leading to the same content: outcomes `gone`, `landing`,
`retired`, `unverified`) and `moved.json` (still works through a redirect to the same kind
of page). An automation asks them "did anything I link to break or move?" instead of reading
the multi-MB caches, and `git log -p data/changes/` is a readable changelog. Format, fields,
outcomes, lifecycle, lookup and the exact write rules are in `DATA_CONTRACT.md`; this section
is how the code is organised and how to work with the files.

**Who does what.** `scripts/lib/changes.mjs` is the pure core: file format and normalisation
(`loadChanges`, `writeChanges`), the detectors that turn two consecutive caches into
candidates (`diffModules`, `diffUnits`, `diffContent`), the live-probe classifier
(`classifyLearnProbe`), the lifecycle (`applyChanges`, `planVerification`,
`refreshLearnChanges`), the docs family (`docsChanges`, `replaceFamily`) and the consumers
(`indexChanges`, `lookupChange`, `changesSince`, `summarizeChanges`). The glue lives next to
the syncs: `learn-changes-run.mjs` (shared by the catalog and the content run: open before
any download, refresh after the failsafes, counters for `status.json`) and `docs-changes.mjs`
(the docs run derives its entries from the final ledger and quarantine; it never probes).
`live-probe.mjs` `rawProbe` supplies the first-hop HTTP status and the redirect chain the
classifier needs. `validate.mjs` attaches a `change` record to broken/moved verdicts.
`seed-changes.mjs` (CLI + lib) backfills older breakage; `check-changes.mjs` (CLI + lib) is
the reader. Rules for changes to this code: stay pure and offline-testable (the tests inject
the probe); a classification rests on an authoritative cache diff or a live probe, never a
guess; sort with `byCodePoint`; keep the write order (change files before the data file in a
Learn run, `status.json` last); the files are machine-written, do not hand-edit them
except to remove an entry on purpose (keep the JSON valid, the next run keeps it removed).

**Working with them.**

- *Read what changed:* `node scripts/check-changes.mjs --since <date>` (changelog) or pipe
  links in (`echo '[...]' | node scripts/check-changes.mjs`, `--all` to see the `none`
  rows). The report's `freshness` and `warnings` say whether the files are fresh and
  complete; every warning is also printed to stderr. Exit 0 means "the check ran" whatever
  it found, 2 a usage error, 1 an unreadable change file.
- *A link reads `none`:* that is "no change recorded". Check `freshness.sources.<family>`
  (a null or old stamp means that family's sync has not diffed recently), then run
  `node scripts/validate-urls.mjs --confirm-live` on it: the validator checks the caches and
  the live site.
- *Seed the files once* (the syncs only record changes from the day they run): with the
  caches up to date, `node scripts/seed-changes.mjs --dry-run --no-probe` shows the plan;
  add `--history <clone-of-the-repo-that-held-the-catalog>[::<old/path/learn-catalog.json>]`
  (once per historical name of the file, for example the hub repo's
  `src/data_files/learn-catalog.json`) and `--urls <links.json>` (every Learn link a site
  uses) as needed, then run without `--dry-run`/`--no-probe` so a live probe classifies
  each candidate (300 probes by default, 3 workers, about a second apart). Re-running is
  safe: classified entries are not probed again and `unverified` ones are worked off first.
  `sources.learn` stays null until the Learn sync has run once. A candidate that Learn still
  serves (the tombstoned `become-learn-contributor` module answers 200 on its own path) is
  recorded nowhere, so each run asks again. Commit `data/changes/` with a normal commit.
- *An entry stays `unverified`:* a probe answered 429/5xx/timed out, or the budget
  (`CHANGES_MAX_PROBES`, default 300 per Learn run) was too small. The run log says so
  ("verification queue is longer than the probe budget", "probes stopped early") and
  `status.json` `learn.catalogChanges.unverified` / `contentChanges.unverified` counts them.
  It still counts as removed. The next scheduled run retries; a manual way to work it off sooner
  is `node scripts/seed-changes.mjs --max-probes <n>`.
- *An entry is wrong or a link comes back:* nothing to do. An entry is deleted when the path
  is valid again in the caches (or the docs index) or a probe finds it live. A listed module
  whose hierarchy could not be read (`unitUrls` null, no flag) does not count as valid again:
  its entry stays until the hierarchy answers or a probe finds it live. Units under a
  removed module entry are dropped because the module entry covers them, but only once that
  module entry is classified (`gone`, `landing`, `retired`); under an `unverified` module entry
  they stay (the module may be a false alarm) and are not probed until the module is settled.
- *A sync fails with "Cannot use change file":* the file is invalid JSON, has another
  `schemaVersion`, or `entries` is not an array. The run stops before any download rather than
  overwrite state it cannot read. Restore the file from git. (Deleting it works too, a missing
  file reads as an empty one, but the Learn entries recorded so far are lost: only the
  tombstones and whatever the seed tool finds in history can be backfilled.)
- *Probe budgets:* `CHANGES_MAX_PROBES` and `CHANGES_REVERIFY_PER_RUN` (environment of a Learn
  run or the seed tool); a typo fails the run before any request.

**What the files do NOT tell you.** Absence is not validity: links that were never in a
cache (typos, new pages, shows, collections, practice assessments, legacy `/certifications/`,
support pages) never appear; a change from before the files existed appears only if the
seed tool found it; a family whose sync has not run recently says nothing about new changes;
a unit removed while its module's hierarchy request failed is never recorded; a `moved`
entry for a unit of a moved module is only inferred (`confidence: low`). The validator and a
live probe cover what the files cannot.

## Validator: `scripts/lib/validate.mjs`, CLI `scripts/validate-urls.mjs`

```bash
node scripts/validate-urls.mjs --input urls.json [--output verdicts.json] [--data data]
     [--confirm-live] [--probe-unverifiable] [--concurrency 3] [--delay 500]
```

Input: JSON array of URLs. Output: `{ generatedAt, dataDir, freshness, summary, probed, results }`.
Each result: `url, path, kind, verdict (valid|broken|moved|unverifiable), reason, evidence,
confidence (high|low), redirectsTo, suggestion`. Cache-only by default (pure, no network);
rules per kind are in `DATA_CONTRACT.md`. Highlights: unit links are checked against `unitUrls`
and a dead slug gets a suggestion with the same slug text; a module with `hierarchyNotFound` is
broken; `/training/<area>/` modules published outside `/training/modules/` are recognised from
the cached paths; a docs page absent from the index but inside a scope is `broken` with
`confidence: low` (sitemaps lag), a page in `docs-redirects.json` is `moved`.

When the change files exist, a `broken` or `moved` result whose path they record also carries a
`change` object (same fields as a `check-changes` result) and, for a high-confidence record, a
`redirectsTo` / `suggestion` the verdict lacked. No verdict rule changes, `valid` and
`unverifiable` results are never touched, and the files stay optional (`freshness.changes` says
whether they were read). A result `--confirm-live` turns `valid` loses its `change`.

The live layer (`--confirm-live`, `--probe-unverifiable`) re-probes negative verdicts and the
classes no cache covers; results are labelled `evidence: "live-probe"`. `interpretProbe` knows
Learn's quirks: removed modules redirect with 200 (broken), a current exam URL redirecting to
its certification page is healthy, a study guide that redirects does not exist, any other
redirect to a different path is `moved`. Rate limits, timeouts and 5xx never change a verdict.

`freshness` (heartbeat ages, `docsComplete`, `unitUrlsCached`, missing files) lets a consumer
refuse to act on stale data. The hub clones this repo and imports these modules, so code and data
always come from the same commit.

---

## Workflows and CI

- `learn-catalog-monitor.yml` (Mondays and Thursdays 07:17 UTC) runs `npm run sync:learn`; `docs-catalog-monitor.yml`
  (07:43 UTC) runs the docs sync with `MAX_RUNTIME_MINUTES=90`. GitHub starts scheduled runs 6-8 hours
  late, which is why nothing relies on clock times: consumers read `status.json`.
- `module-links-monitor.yml` (Mondays and Thursdays 08:41 UTC) runs `npm run sync:module-links` and commits
  `data/module-links.json` and `data/status.json` (60 min timeout; failure issue `Microsoft Learn Module Links
  Sync Failed`, label `bug`).
- `docs-toc-monitor.yml` (Mondays and Thursdays 09:41 UTC) runs `npm run sync:docs-toc` and commits `data/docs-toc.json` and
  `data/status.json` (90 min timeout; failure issue `Microsoft Docs Sidebar Sync Failed`, label `bug`).
- All four share the concurrency group `learnsync-data` (`cancel-in-progress: false`): they never run at the
  same time and never race on `data/status.json` or the change files. Timeouts: learn 60 min (a first or
  monthly full unit refresh is ~15-20 min), docs 120 min.
- Both check out `ref: ${{ github.ref }}` (the branch tip). Without it `actions/checkout` uses the commit that
  TRIGGERED the run, and a sync that waited in the queue behind the other would start from data that predates
  the other's push and hit a rebase conflict in the shared change files (it happened on the first real run
  with both syncs dispatched together). `test/workflows.test.mjs` guards it for every workflow that commits data.
- Commits go through `scripts/commit-data.sh`: commit, push, and on rejection `pull --rebase --autostash`
  and retry (tested against a real git remote). Data commits include `status.json` on every run; that tiny
  diff is the heartbeat. Both workflows also stage `data/changes/removed.json` and `moved.json` (each only
  if the file exists, so a first run that fails before writing cannot break the commit step with an
  unknown pathspec); the Learn run rewrites them on every run and the docs run does too (their
  `generatedAt` / `sources.<family>` stamps move, the entries only when something changed).
- Each Learn run (catalog, then content) adds at most `CHANGES_MAX_PROBES` (300) live probes for the
  change files, 3 workers about a second apart: a few minutes, well inside the 60-minute timeout.
- Failures open or comment on ONE issue with a stable title (`Microsoft Learn Catalog Sync Failed`,
  `Microsoft Docs Catalog Sync Failed`, label `bug`). Changes to URLs (quarantined, moved or removed links) open no issue: alerting on them lives in mscerts/hub, which reads `data/docs-catalog-invalid.json` and `data/changes/`. The run log still says how many URLs were newly quarantined.
- **Optional hub trigger:** if the repository secret `HUB_DISPATCH_TOKEN` (a token that may create
  repository dispatch events on mscerts/hub) is set, each successful sync sends
  `repository_dispatch` `learnsync-synced` to mscerts/hub so its Learn URL Check runs right away.
  Without the secret the step is skipped and the hub runs on its own schedule.
- `ci.yml` (push to main and PRs touching scripts/tests/workflows): `node --check` on every script,
  `bash -n` on `commit-data.sh`, `npm test`, a smoke run of `scripts/check-changes.mjs` on the committed
  `data/` (exit 1 = an unreadable change file), `actionlint` (download script pinned to the commit of
  v1.7.12), YAML check of issue templates (PyYAML pinned), `permissions: contents: read`.
  The syntax-check globs and `npm test` pick up new scripts and `test/*.test.mjs` automatically.
  All actions are pinned to full commit SHAs (Dependabot keeps them current).

## First run after deploying schema v2
- Learn: the first run is a full unit refresh (~3,400 hierarchy requests) and rewrites
  `learn-catalog.json` in code-point order (one large diff, 2.9 MB -> 6.0 MB). Tombstones start empty.
- Docs: the first run re-opens every family (all ~350 sitemap files), builds `docs-urls.txt`,
  folds ~1,300 case-alias records and respells ~660, and starts the metadata backfill
  (~28,700 pages pending, about 5 weekly runs at 6,000 per run).
- Dispatch both workflows once after merging so consumers have data before Monday.
- Change files: the first successful runs create `data/changes/removed.json` and `moved.json` (empty
  files are fine: `sources.learn` / `sources.docs` start null and are stamped by the first Learn / docs
  run). They record only changes from then on, plus modules the catalog lists but Learn does not serve.
  To backfill older breakage run `scripts/seed-changes.mjs` once (see "Change files"); until then the
  hub's changes mode reports a missing-file error (or use its `full_audit` input).

## Conventions
- Pure logic in `scripts/lib/*.mjs` with fixture tests; scripts stay thin. No dependencies.
- Anything written to `data/` is sorted with `byCodePoint`, never `localeCompare`.
- Learn rate limits: at most 3 concurrent requests, 500 ms+ per worker, backoff on 429/5xx
  honouring `Retry-After`, per-request timeouts. Never loosen this for a one-off run.
- Verify a changed mapping or scope against real pages before trusting it; a passing test suite and
  a plausible count do not catch wrong-but-well-formed URLs (that is how the old Dynamics 365 base
  path bug survived).
