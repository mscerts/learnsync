/**
 * What a page of github/docs is called on docs.github.com, and which editions of the site have it. The repo is a
 * Next.js/Liquid pipeline: a title or an intro is a small template. The names of products are variables ("Getting
 * started with {% data variables.product.prodname_codespaces %}", from data/variables/<file>.yml), and a part of it can
 * be for some editions only ({% ifversion ghec %} ... {% endif %}). Without them "Getting started with GitHub
 * Codespaces" is "Getting started with". Pure: no I/O.
 *
 * The editions: "fpt" the general one (Free, Pro and Team; the address without an edition shows it), "ghec" GitHub
 * Enterprise Cloud (/en/enterprise-cloud@latest/...), "ghes" GitHub Enterprise Server (/en/enterprise-server@latest/...).
 */

import { buildUrl, cleanTitle, parseYaml } from "./docs-helpers.mjs";

export const GITHUB_EDITIONS = ["fpt", "ghec", "ghes"];

const TAG = /(\{%-?[\s\S]*?-?%\})/;
// a variable can use other variables, which can use others
const MAX_DEPTH = 5;

/**
 * The editions of a `versions` block, in the order of GITHUB_EDITIONS: `{ fpt: "*", ghec: "*" }`, or `{ feature: "x" }`
 * for the editions that have the feature (`features`, name -> editions). Null when the block does not say. Which
 * releases of Enterprise Server are meant (">=3.14") is left out.
 */
export function editionsOf(versions, features = new Map()) {
  if (versions === "*") return [...GITHUB_EDITIONS];
  if (!versions || typeof versions !== "object") return null;
  const found = new Set();
  for (const [key, value] of Object.entries(versions)) {
    if (GITHUB_EDITIONS.includes(key)) found.add(key);
    else if (key === "feature") {
      if (!features.has(value)) return null;
      for (const edition of features.get(value)) found.add(edition);
    }
  }
  return found.size > 0 ? GITHUB_EDITIONS.filter((edition) => found.has(edition)) : null;
}

/** The edition that the address of a page leads to: the general one when it has the page. */
export const editionShown = (editions) => GITHUB_EDITIONS.find((edition) => editions?.includes(edition)) ?? "fpt";

/** Whether an `ifversion` condition holds for an edition. For Enterprise Server the newest release counts. */
export function versionHolds(condition, edition, features = new Map()) {
  // Liquid has no brackets and reads "and"/"or" from the right
  const join = /^([\s\S]*?)\s+(and|or)\s+([\s\S]*)$/.exec(condition.trim());
  if (join) {
    const [, left, operator, right] = join;
    const first = versionHolds(left, edition, features);
    const second = versionHolds(right, edition, features);
    return operator === "and" ? first && second : first || second;
  }
  const [, not, name, comparison] = /^(not\s+)?([\w.-]+)\s*(<=|>=|!=|<|>|=)?/.exec(condition.trim()) ?? [];
  if (!name) return false;
  const has = GITHUB_EDITIONS.includes(name)
    ? edition === name && !["<", "<=", "="].includes(comparison)
    : (features.get(name)?.includes(edition) ?? false);
  return not ? !has : has;
}

/** A template as the reader of an edition sees it, on one line. Null when nothing is left. */
export function renderGithubText(template, { variables = new Map(), features = new Map(), edition = "fpt" } = {}) {
  const render = (text, depth) => {
    let out = "";
    const open = [{ shows: true }]; // the conditions we are in: does this branch show, may a later one still?
    for (const part of String(text).split(TAG)) {
      const now = open[open.length - 1];
      const [, name, rest] = /^\{%-?\s*(\w+)\s*([\s\S]*?)\s*-?%\}$/.exec(part) ?? [];
      if (!name) {
        if (now.shows) out += part;
      } else if (name === "ifversion") {
        const shows = now.shows && versionHolds(rest, edition, features);
        open.push({ shows, later: now.shows && !shows });
      } else if (name === "elsif") {
        now.shows = Boolean(now.later) && versionHolds(rest, edition, features);
        if (now.shows) now.later = false;
      } else if (name === "else") {
        now.shows = Boolean(now.later);
        now.later = false;
      } else if (name === "endif") {
        if (open.length > 1) open.pop();
      } else if (name === "data" && now.shows && depth < MAX_DEPTH) {
        out += render(variables.get(rest.replace(/^variables\./, "")) ?? "", depth + 1);
      }
    }
    return out;
  };
  const text = render(template ?? "", 0)
    .replace(/\[AUTOTITLE\]\([^)]*\)/g, "")
    .replace(/\[([^\]]*)\]\([^)]*\)/g, "$1")
    .replace(/`/g, "")
    .replace(/\s+/g, " ")
    .replace(/\s+([.,;:])(?=\s|$)/g, "$1")
    .trim();
  return text || null;
}

/** data/variables/<file>.yml of github/docs: Map "<file>.<name>" -> template. `files` is [{ name, text }]. */
export function readVariables(files) {
  const variables = new Map();
  for (const { name, text } of files)
    for (const [key, value] of Object.entries(parseYaml(text)))
      if (typeof value === "string") variables.set(`${name}.${key}`, value);
  return variables;
}

/** data/features/<name>.yml of github/docs: Map name -> editions. */
export function readFeatures(files) {
  const features = new Map();
  for (const { name, text } of files) {
    const editions = editionsOf(parseYaml(text).versions);
    if (editions) features.set(name, editions);
  }
  return features;
}

/** The catalog record of one page, or null for a file that is no page. `rel` is its path below content/. */
export function githubRecord({ frontMatter, rel, url, variables, features }) {
  if (!frontMatter?.title || /\bNOINDEX\b/i.test(frontMatter.ROBOTS || "")) return null;
  const versions = editionsOf(frontMatter.versions, features);
  const shown = { variables, features, edition: editionShown(versions) };
  const title = renderGithubText(frontMatter.title, shown);
  if (!title) return null;
  const description = renderGithubText(frontMatter.intro, shown);
  return {
    title: cleanTitle(title),
    url,
    product: rel.split("/")[0],
    subproduct: null,
    ...(description ? { description } : {}),
    ...(versions ? { versions } : {}),
  };
}
