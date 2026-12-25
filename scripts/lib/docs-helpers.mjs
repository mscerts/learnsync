/**
 * Pure helper functions for scripts/docs-catalog-sync.mjs, extracted so they
 * can be unit-tested with node:test (see test/docs-helpers.test.mjs) without
 * running the full sync. No I/O, no network — keep it that way.
 */

import { relative } from "node:path";
import { canonicalPath } from "./canonical.mjs";

/** One plain, 'single quoted' or "double quoted" YAML value as text. */
function yamlScalar(text) {
  const single = /^'((?:[^']|'')*)'(?:\s+#.*)?$/.exec(text);
  if (single) return single[1].replace(/''/g, "'");
  const double = /^"((?:[^"\\]|\\.)*)"(?:\s+#.*)?$/.exec(text);
  if (double) return double[1].replace(/\\(.)/g, (_, c) => (c === "n" || c === "t" ? " " : c));
  return text.replace(/(^|\s)#.*$/, "").trim();
}

/**
 * The top-level keys of a YAML text: `{ key: text }`, or `{ key: { key: text } }` for a key that holds a map. That is
 * all the front matter and the data files of github/docs use for what this repo reads; anything else (a list) is "".
 * A text may go on over indented lines, as a block (`>-`, `|`) or simply below its key.
 */
export function parseYaml(text) {
  const out = {};
  const lines = text.split(/\r?\n/);
  for (let i = 0; i < lines.length; i++) {
    const m = lines[i].match(/^([A-Za-z0-9_.-]+):\s*(.*)$/);
    if (!m) continue;
    const [, key, rest] = m;
    const value = rest.replace(/^#.*$/, "").trim(); // "versions: # do not edit" has its value below
    const below = []; // the indented lines that belong to the key, without comments
    while (i + 1 < lines.length && /^(\s+\S|\s*$)/.test(lines[i + 1])) {
      i++;
      if (lines[i].trim() && !/^\s*#/.test(lines[i])) below.push(lines[i]);
    }
    const words = below.map((line) => line.trim());
    if (/^[>|][+-]?\d?(\s+#.*)?$/.test(value)) out[key] = words.join(" ");
    else if (value === "" && /^[A-Za-z0-9_.-]+:(\s|$)/.test(words[0] ?? "")) {
      const indent = below[0].search(/\S/);
      out[key] = parseYaml(below.map((line) => line.slice(indent)).join("\n"));
    } else if (words[0]?.startsWith("- ")) out[key] = yamlScalar(value);
    else out[key] = yamlScalar([value, ...words].join(" ").trim());
  }
  return out;
}

/** The front matter of a Markdown file (parseYaml), or null when it has none. */
export function parseFrontmatter(content) {
  const match = content.match(/^---\r?\n([\s\S]*?)\r?\n---/);
  return match ? parseYaml(match[1]) : null;
}

export function cleanTitle(title) {
  return title.replace(/\s*[|\-]\s*Microsoft (Docs|Learn|Azure)\s*$/i, "").trim();
}

export function buildUrl(filePath, sourceRoot, baseUrlPath, domain, stripPrefix) {
  let rel = relative(sourceRoot, filePath)
    .replace(/\\/g, "/")
    .replace(/\.md$/, "")
    .replace(/(^|\/)index$/, ""); // index.md is a directory's own landing page, not a literal "/index" URL segment
  // stripPrefix is the pathMappings sourcePath segment that resolveTarget() already folded
  // into baseUrlPath -- without stripping it here it would appear twice in the final URL
  // (e.g. defender/threat-intelligence/threat-intelligence/analyst-insights).
  if (stripPrefix) {
    rel = rel === stripPrefix ? "" : rel.slice(stripPrefix.length + 1);
  }
  if (!rel) return `https://${domain}/${baseUrlPath}`;
  return baseUrlPath ? `https://${domain}/${baseUrlPath}/${rel}` : `https://${domain}/${rel}`;
}

export function resolveTarget(target, relativePath) {
  const mapping = target.pathMappings?.find(
    ({ sourcePath }) => relativePath === sourcePath || relativePath.startsWith(`${sourcePath}/`)
  );
  return {
    baseUrlPath: mapping?.baseUrlPath || target.baseUrlPath,
    stripPrefix: mapping?.sourcePath,
  };
}

export function shuffleSample(arr, n) {
  const copy = [...arr];
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy.slice(0, n);
}

// Whole-catalog duplicate-URL audit. Two entries claiming the same URL usually means a
// wrong sourceFolder/baseUrlPath mapping in REPOS (this is exactly how the Dynamics 365
// baseUrlPath bug was originally caught, by hand — see AGENTS.md). Returns
// [{ url, entries }] for every URL claimed more than once.
export function findDuplicateUrls(entries) {
  const byUrl = new Map();
  for (const entry of entries) {
    const list = byUrl.get(entry.url);
    if (list) list.push(entry);
    else byUrl.set(entry.url, [entry]);
  }
  return [...byUrl.entries()].filter(([, list]) => list.length > 1).map(([url, list]) => ({ url, entries: list }));
}

/**
 * Identity of a catalog entry for alias detection: the canonical path for
 * learn.microsoft.com URLs (case, locale, query and trailing slash folded
 * away), the lowercased URL for anything else.
 */
export function aliasKey(url) {
  return canonicalPath(url) ?? String(url).toLowerCase();
}

/**
 * Case-insensitive companion of findDuplicateUrls(): groups of entries that are
 * the same page spelled differently (for example /azure/Foo and /azure/foo).
 * Exact repeats are findDuplicateUrls()' job and are not reported here.
 * Returns [{ key, urls, entries }] for every key with at least two distinct URLs.
 */
export function findAliasDuplicates(entries) {
  const byKey = new Map();
  for (const entry of entries) {
    const key = aliasKey(entry.url);
    const list = byKey.get(key);
    if (list) list.push(entry);
    else byKey.set(key, [entry]);
  }
  const groups = [];
  for (const [key, list] of byKey) {
    const urls = [...new Set(list.map((e) => e.url))];
    if (urls.length > 1) groups.push({ key, urls, entries: list });
  }
  return groups;
}

// The URL prefixes a repo's targets publish under — used to carry forward the
// previous catalog's entries for a repo whose clone/parse failed this run.
export function repoUrlPrefixes(repo) {
  const domain = repo.domain || "learn.microsoft.com";
  const prefixes = [];
  for (const target of repo.targets) {
    const paths = [target.baseUrlPath, ...(target.pathMappings ?? []).map((m) => m.baseUrlPath)];
    for (const p of paths) {
      prefixes.push(p ? `https://${domain}/${p}/` : `https://${domain}/`);
    }
  }
  return prefixes;
}
