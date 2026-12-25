/**
 * Which learn.microsoft.com paths the docs caches cover. Shared by the docs
 * sync (what to index/fetch) and the validator (which URLs it can answer).
 * See DATA_CONTRACT.md. Pure data: no I/O.
 *
 * LEARN_SCOPE      pages get an index entry (data/docs-urls.txt) AND a metadata
 *                  record (data/docs-catalog.json: title, description, ...).
 * INDEX_ONLY_SCOPE pages get an index entry only (no per-page fetch), so a
 *                  consumer can tell whether a URL still exists without paying
 *                  for metadata of thousands of reference pages. Their titles
 *                  come from the sidebars (data/docs-toc.json `titles`).
 *
 * Which list an area belongs to: LEARN_SCOPE when the skills of a certification
 * exam are about it, because a consumer that looks for pages by topic needs
 * their titles and descriptions; INDEX_ONLY_SCOPE when a consumer (for example
 * the hub) only links to it, and for large generated reference areas. The
 * validator reports every other prefix as `unverifiable`.
 *
 * Prefixes have no leading or trailing slash ("azure" matches /azure and
 * /azure/x, never /azure-x) and may name a part of an area ("windows/security").
 * `exclude` wins over `include` of the same list; an area that LEARN_SCOPE
 * excludes can be listed in INDEX_ONLY_SCOPE.
 *
 * Look at the size of an area before adding it (DRY_RUN=1 prints the pages per
 * prefix): /dotnet has 2.6 million addresses and /windows 133,000, nearly all of
 * them API reference, and every sitemap file of a family is downloaded in every run.
 */

/**
 * Parts of the areas of LEARN_SCOPE of which the address is enough: generated reference (thousands of pages, many
 * without a description) and SharePoint's developer documentation, which no exam is about.
 */
const INDEX_ONLY_PARTS = [
  "dynamics365/business-central/application", // one page per table, page and codeunit
  "power-apps/developer/component-framework/reference",
  "power-apps/developer/data-platform/reference",
  "power-apps/developer/data-platform/webapi/reference",
  "power-apps/developer/model-driven-apps/clientapi/reference",
  "windows/client-management/mdm", // the policy reference (CSP)
  "sharepoint/dev",
];

export const LEARN_SCOPE = {
  include: [
    "azure",
    "entra",
    "fabric",
    "sql",
    "power-platform",
    "intune",
    "autopilot",
    "windows-server",
    "defender-endpoint",
    "defender-cloud-apps",
    "defender-xdr",
    "defender-business",
    "defender-office-365",
    "defender-vulnerability-management",
    "defender-for-identity",
    "defender-for-iot",
    "defender", // defender/threat-intelligence (pathMappings in the old config)
    "security-exposure-management",
    "unified-secops-platform",
    "unified-secops",
    "microsoft-365",
    "dynamics365",
    "troubleshoot",
    // Areas of their own on Learn that the skills of these exams are about.
    "power-bi", // PL-300, DP-600
    "power-query", // PL-300, DP-600, DP-700
    "data-integration", // PL-300: the on-premises data gateway
    "power-apps", // AB-400, AB-410 (without its reference parts, see exclude)
    "power-automate", // AB-400, AB-410
    "ai-builder", // AB-410
    "connectors/custom-connectors", // AB-400
    "microsoft-copilot-studio", // AB-100, AB-620
    "copilot", // AB-100, AB-730, SC-500
    "plugins", // AB-100, AB-620, AB-650: agents and extensions of Microsoft 365 Copilot
    "microsoft-agent-365", // AB-100, AB-650, AB-731
    "agents", // AB-100: agent architecture, adoption and center of excellence
    "agent-framework", // AI-500, DP-1000
    "semantic-kernel", // DP-1000
    "microsoft-sales-copilot", // AB-210
    "contact-center-intelligence", // AB-250
    "purview", // SC-401, AB-650
    "security", // SC-100
    "compliance", // SC-100, AB-731
    "microsoftteams", // MS-700, MS-721
    "sharepoint", // AB-650, MS-700
    "microsoft-365-apps", // MD-102
    "windows-365", // MD-102
    "windows/client-management", // MD-102 (without the policy reference, see exclude)
    "windows/configuration", // MD-102: Windows Backup
    "windows/deployment", // MD-102: Autopatch, Delivery Optimization
    "windows/security", // MD-102, AZ-802
    "windows-app", // AZ-140
    "fslogix", // AZ-140
    "universal-print", // AZ-140
    "cosmos-db", // DP-420
    "devops", // AZ-401
  ],
  // Generated reference: very large, not article content. azure/templates (the ARM/Bicep resource schemas) is
  // not covered at all, the others are in INDEX_ONLY_SCOPE.
  exclude: ["azure/templates", ...INDEX_ONLY_PARTS],
};

export const INDEX_ONLY_SCOPE = {
  include: [
    "cli", // Azure CLI reference, linked from the AZ-104 course
    "partner-center", // Partner Center docs (partner designation pages)
    "services-hub",
    "viva", // MS-721 and Viva-related content
    "exchange", // MS-700, AB-650; mostly Exchange Server and its web service reference
    "kusto", // the KQL reference: SC-200, DP-600, DP-700
    "dax", // the DAX reference: PL-300, DP-600
    "graph", // Microsoft Graph without its API reference
    "ef", // Entity Framework, linked from the DP-1000 course
    ...INDEX_ONLY_PARTS,
  ],
  exclude: ["graph/api"], // 15,000 pages, one per method
};
