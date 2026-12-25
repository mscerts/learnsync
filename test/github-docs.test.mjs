import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdirSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { editionShown, editionsOf, githubRecord, readFeatures, readVariables, renderGithubText, versionHolds } from "../scripts/lib/github-docs.mjs";
import { readGithubDocs } from "../scripts/lib/github-docs-run.mjs";
import { makeTempDir, removeDir } from "./learn-fixtures.mjs";

// trimmed copies of real files of github/docs (2026-12-25)
const PRODUCT = `# Contains versioned and unversioned variables for all of our product names
github: 'GitHub'
prodname_copilot: 'GitHub Copilot'
prodname_copilot_short: 'Copilot'
prodname_codespaces: '{% data variables.product.github %} Codespaces'
prodname_ghe_server: 'GitHub Enterprise Server'
pat_v1_plural: >-
  personal access tokens (classic)
`;
const LOCATION = `product_location: >-
  {% ifversion ghes %}your GitHub Enterprise Server instance{% else %}GitHub.com{% endif %}
`;
const COPILOT = "versions:\n  fpt: '*'\n  ghec: '*'\n";
const SCIM = "#14827\n# SCIM for GitHub Enterprise Server, public beta\n\nversions:\n  ghes: '>=3.14'\n";

const variables = readVariables([
  { name: "product", text: PRODUCT },
  { name: "location", text: LOCATION },
]);
const features = readFeatures([
  { name: "copilot", text: COPILOT },
  { name: "scim-for-ghes-public-beta", text: SCIM },
]);
const shown = (text, edition = "fpt") => renderGithubText(text, { variables, features, edition });

test("the editions of a page: named, through a feature, or both; in one order, and null when the block does not say", () => {
  assert.deepEqual(editionsOf({ fpt: "*", ghes: "*", ghec: "*" }), ["fpt", "ghec", "ghes"]);
  assert.deepEqual(editionsOf({ ghes: "<=3.20" }), ["ghes"]);
  assert.deepEqual(editionsOf("*"), ["fpt", "ghec", "ghes"]);
  assert.deepEqual(editionsOf({ feature: "copilot" }, features), ["fpt", "ghec"]);
  assert.deepEqual(editionsOf({ feature: "scim-for-ghes-public-beta", ghec: "*" }, features), ["ghec", "ghes"]);
  assert.equal(editionsOf({ feature: "unknown" }, features), null);
  assert.equal(editionsOf(undefined), null);
  assert.equal(editionsOf(""), null);
  assert.equal(editionsOf({}), null);
});

test("the address of a page leads to the general edition when it has the page, then to Enterprise Cloud", () => {
  assert.equal(editionShown(["fpt", "ghec"]), "fpt");
  assert.equal(editionShown(["ghec", "ghes"]), "ghec");
  assert.equal(editionShown(["ghes"]), "ghes");
  assert.equal(editionShown(null), "fpt");
});

test("the conditions of ifversion: editions, features, not, and/or read from the right, and releases of Enterprise Server", () => {
  const holds = (condition, edition) => versionHolds(condition, edition, features);
  assert.equal(holds("fpt or ghec", "ghec"), true);
  assert.equal(holds("fpt or ghec", "ghes"), false);
  assert.equal(holds("not fpt", "ghec"), true);
  assert.equal(holds("not fpt or ghec", "fpt"), false);
  assert.equal(holds("copilot", "fpt"), true);
  assert.equal(holds("copilot", "ghes"), false);
  assert.equal(holds("not-a-feature", "fpt"), false);
  assert.equal(holds("not not-a-feature", "fpt"), true);
  // the newest release of Enterprise Server counts
  assert.equal(holds("ghes > 3.14", "ghes"), true);
  assert.equal(holds("ghes < 3.20", "ghes"), false);
  assert.equal(holds("ghes = 3.19", "ghes"), false);
  assert.equal(holds("ghes != 3.0", "ghes"), true);
  assert.equal(holds("ghes > 2.21 and ghes < 3.1", "ghes"), false);
  assert.equal(holds("ghes > 3.14", "fpt"), false);
  // "a and b or c" is "a and (b or c)"
  assert.equal(holds("ghes and fpt or ghec", "ghec"), false);
});

test("a title gets the names of its products, also names made of other names", () => {
  assert.equal(shown("Getting started with {% data variables.product.prodname_codespaces %}"), "Getting started with GitHub Codespaces");
  assert.equal(shown("{%- data variables.product.prodname_copilot_short -%} spaces"), "Copilot spaces");
  assert.equal(shown("Managing {% data variables.product.pat_v1_plural %}"), "Managing personal access tokens (classic)");
  // a name this repo does not know is left out, like any other tag
  assert.equal(shown("Using {% data variables.product.brand_new %} {% octicon \"plus\" %} today"), "Using today");
  assert.equal(shown("{% data reusables.shortdesc.identifying_apps %}"), null);
  assert.equal(shown(undefined), null);
});

test("a part for some editions is there for these editions only", () => {
  const title = "Configuring SCIM provisioning {% ifversion ghec %}for Enterprise Managed Users{% else %}to manage users{% endif %}";
  assert.equal(shown(title, "ghec"), "Configuring SCIM provisioning for Enterprise Managed Users");
  assert.equal(shown(title, "ghes"), "Configuring SCIM provisioning to manage users");
  assert.equal(shown("Work on {% data variables.location.product_location %}."), "Work on GitHub.com.");
  assert.equal(shown("Work on {% data variables.location.product_location %}.", "ghes"), "Work on your GitHub Enterprise Server instance.");
  const three = "{% ifversion ghes %}A{% elsif copilot %}B{% elsif fpt %}C{% else %}D{% endif %}";
  assert.equal(shown(three), "B");
  assert.equal(shown(three, "ghes"), "A");
  assert.equal(shown("{% ifversion ghec %}x{% elsif ghes %}y{% endif %}"), null);
  // a condition inside a part that is not shown stays hidden, whatever it says
  assert.equal(shown("a{% ifversion ghes %} b{% ifversion fpt %} c{% else %} d{% endif %} e{% endif %} f"), "a f");
  assert.equal(shown("a{% endif %} b"), "a b", "a stray end does no harm");
});

test("a text loses its markup: links keep their words, code its letters; a gap before a full stop is closed", () => {
  assert.equal(shown("You [create a new branch](/articles/creating-branches/) with `git switch`."), "You create a new branch with git switch.");
  assert.equal(shown("For more information, see [AUTOTITLE](/admin/data-residency)."), "For more information, see.");
  assert.equal(shown("Reuse workflows {% ifversion ghes %}on your server{% endif %}."), "Reuse workflows.");
  assert.equal(shown("Use .gitignore and .NET"), "Use .gitignore and .NET");
});

test("a variable that uses itself ends", () => {
  const loop = readVariables([{ name: "a", text: "b: 'x {% data variables.a.b %}'" }]);
  assert.match(renderGithubText("{% data variables.a.b %}", { variables: loop }), /^x( x)*$/);
});

test("a record has the title, intro and editions of the page; a file without a title or with NOINDEX is no page", () => {
  const record = (frontMatter) => githubRecord({ frontMatter, rel: "copilot/concepts/spaces.md", url: "https://docs.github.com/copilot/concepts/spaces", variables, features });
  assert.deepEqual(record({ title: "About {% data variables.product.prodname_copilot_short %} Spaces", intro: "Organize context for {% data variables.product.prodname_copilot %}.", versions: { feature: "copilot" } }), {
    title: "About Copilot Spaces",
    url: "https://docs.github.com/copilot/concepts/spaces",
    product: "copilot",
    subproduct: null,
    description: "Organize context for GitHub Copilot.",
    versions: ["fpt", "ghec"],
  });
  const bare = record({ title: "Spaces" });
  assert.equal("description" in bare, false);
  assert.equal("versions" in bare, false, "an unknown edition is left out, not guessed");
  assert.equal(record({ title: "Spaces", ROBOTS: "NOINDEX" }), null);
  assert.equal(record({ title: "{% data variables.product.brand_new %}" }), null);
  assert.equal(record({}), null);
  assert.equal(record(null), null);
});

const FILES = {
  "data/variables/product.yml": PRODUCT,
  "data/features/copilot.yml": COPILOT,
  "content/index.md": "---\ntitle: '{% data variables.product.github %}{% ifversion fpt or ghec %}.com{% endif %} Help Documentation'\nversions:\n  fpt: '*'\n---\n",
  "content/copilot/index.md": "---\ntitle: '{% data variables.product.prodname_copilot %} documentation'\nintro: >-\n  Use {% data\n  variables.product.prodname_copilot %} everywhere.\nversions:\n  feature: copilot\n  ghes: '*'\n---\n",
  "content/copilot/concepts/about-spaces.md": "---\ntitle: About Spaces\nversions: # DO NOT MANUALLY EDIT\n  ghec: '*'\n---\n# Text\n",
  "content/copilot/README.md": "# No front matter\n",
  "content/copilot/media/skipped.md": "---\ntitle: Skipped\n---\n",
};

function checkout(files) {
  const dir = makeTempDir();
  for (const [name, text] of Object.entries(files)) {
    mkdirSync(dirname(join(dir, name)), { recursive: true });
    writeFileSync(join(dir, name), text);
  }
  return dir;
}

const SOURCE = { domain: "docs.github.com", targets: [{ sourceFolder: "content", baseUrlPath: "" }] };

test("a checkout of github/docs becomes one record per page", () => {
  const dir = checkout(FILES);
  try {
    const records = readGithubDocs(dir, SOURCE).sort((a, b) => (a.url < b.url ? -1 : 1));
    assert.deepEqual(
      records.map((r) => [r.url, r.title, r.description, r.versions]),
      [
        ["https://docs.github.com/", "GitHub.com Help Documentation", undefined, ["fpt"]],
        ["https://docs.github.com/copilot", "GitHub Copilot documentation", "Use GitHub Copilot everywhere.", ["fpt", "ghec", "ghes"]],
        ["https://docs.github.com/copilot/concepts/about-spaces", "About Spaces", undefined, ["ghec"]],
      ],
    );
  } finally {
    removeDir(dir);
  }
});

test("a checkout without the names or the features is a failure, not a catalog of half titles", () => {
  for (const missing of ["data/variables/product.yml", "data/features/copilot.yml"]) {
    const { [missing]: _, ...files } = FILES;
    const dir = checkout(files);
    try {
      assert.throws(() => readGithubDocs(dir, SOURCE), /has no data\/(variables|features)/);
    } finally {
      removeDir(dir);
    }
  }
});
