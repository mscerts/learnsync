/**
 * Reads a checkout of github/docs into catalog records: the Markdown files of its content folder, with the names of the
 * products (data/variables) and the editions of its features (data/features). The cloning is done by
 * scripts/docs-catalog-sync.mjs, the reading of a page by github-docs.mjs.
 */

import { existsSync, readFileSync, readdirSync } from "node:fs";
import { basename, join, relative } from "node:path";
import { buildUrl, parseFrontmatter, resolveTarget } from "./docs-helpers.mjs";
import { githubRecord, readFeatures, readVariables } from "./github-docs.mjs";

const SKIP_DIRS = new Set(["includes", "media", "_themes", "breadcrumb", "archive", "zone-pivots", "obj", "v-fake"]);

/** What a sparse checkout needs besides the content: git patterns. */
export const GITHUB_DATA = ["data/variables/*.yml", "data/features/*.yml"];

function walkMarkdownFiles(dir, results = []) {
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    if (SKIP_DIRS.has(entry.name)) continue;
    const fullPath = join(dir, entry.name);
    if (entry.isDirectory()) walkMarkdownFiles(fullPath, results);
    else if (entry.name.endsWith(".md")) results.push(fullPath);
  }
  return results;
}

/** The .yml files of a data folder: [{ name, text }]. Without them titles would lose their names: that is a failure. */
function dataFiles(dir, folder) {
  const path = join(dir, "data", folder);
  const files = existsSync(path) ? readdirSync(path).filter((file) => file.endsWith(".yml")) : [];
  if (files.length === 0) throw new Error(`the checkout has no data/${folder}/*.yml: did github/docs move them?`);
  return files.sort().map((file) => ({ name: basename(file, ".yml"), text: readFileSync(join(path, file), "utf-8") }));
}

/** The records of every page of a checkout in `dir`, for a source like the ones of docs-catalog-sync.mjs. */
export function readGithubDocs(dir, { domain, targets }, log = () => {}) {
  const variables = readVariables(dataFiles(dir, "variables"));
  const features = readFeatures(dataFiles(dir, "features"));
  const records = [];
  for (const target of targets) {
    const sourceRoot = join(dir, target.sourceFolder);
    const before = records.length;
    for (const file of walkMarkdownFiles(sourceRoot)) {
      const rel = relative(sourceRoot, file).replace(/\\/g, "/");
      const { baseUrlPath, stripPrefix } = resolveTarget(target, rel);
      const record = githubRecord({
        frontMatter: parseFrontmatter(readFileSync(file, "utf-8")),
        rel,
        url: buildUrl(file, sourceRoot, baseUrlPath, domain, stripPrefix),
        variables,
        features,
      });
      if (record) records.push(record);
    }
    log(`  ${target.sourceFolder}/ -> ${domain}/${target.baseUrlPath} (${records.length - before} entries)`);
  }
  return records;
}
