import { classifyMedia, createMediaEntry } from "../shared/media";
import type { MediaEntry, RepositorySnapshot } from "../shared/types";

const BITBUCKET_HOST = "bitbucket.org";

const RESERVED_ROOTS = new Set([
  "product",
  "account",
  "dashboard",
  "blog",
  "pricing",
  "features",
  "marketplace",
  "support",
  "legal",
  "security",
  "careers",
  "about",
  "team",
  "integrations",
  "tutorials",
  "downloads",
  "plugins",
  "apps",
  "enterprise",
  "solutions",
  "resources",
  "customers",
  "company",
  "press",
  "jobs",
  "trust",
  "status",
  "api",
  "site",
  "docs",
  "help"
]);

function safeDecode(value: string): string {
  try {
    return decodeURIComponent(value);
  } catch {
    return value;
  }
}

function textOf(element: Element | null): string {
  return element?.textContent?.trim() ?? "";
}

function refLength(parts: string[], start: number, ref: string): number {
  const expected = ref.split("/").filter(Boolean).join("/");
  let actual = "";
  for (let index = start; index < parts.length; index += 1) {
    actual = actual ? `${actual}/${safeDecode(parts[index])}` : safeDecode(parts[index]);
    if (actual === expected) return index - start + 1;
    if (!expected.startsWith(`${actual}/`)) break;
  }
  return Math.min(1, parts.length - start);
}

function repositoryParts(url: URL, document: Document): string[] | null {
  const routeParts = url.pathname.split("/").filter(Boolean);
  if (routeParts.length < 2) return null;
  if (RESERVED_ROOTS.has(routeParts[0])) return null;

  const routeEvidence = routeParts[2] === "src" || routeParts[2] === "raw";
  const linkEvidence = [...document.querySelectorAll<HTMLAnchorElement>('a[href*="/src/"]')].some((anchor) => {
    try {
      const link = new URL(anchor.href, url);
      if (link.hostname !== BITBUCKET_HOST) return false;
      const linkParts = link.pathname.split("/").filter(Boolean);
      return linkParts[0] === routeParts[0] && linkParts[1] === routeParts[1] && linkParts[2] === "src";
    } catch {
      return false;
    }
  });
  const containerEvidence = Boolean(document.querySelector(
    '[data-qa="repository-content"], [data-testid="repository-content"], #repo-content'
  ));
  if (!routeEvidence && !linkEvidence && !containerEvidence) return null;
  return routeParts.slice(0, 2);
}

export function parseBitbucketPage(document: Document, pageUrl: string): RepositorySnapshot | null {
  const url = new URL(pageUrl);
  if (url.hostname !== BITBUCKET_HOST) return null;
  url.username = "";
  url.password = "";
  url.search = "";
  url.hash = "";
  const repositoryPartsValue = repositoryParts(url, document);
  if (!repositoryPartsValue) return null;
  const [workspace, repository] = repositoryPartsValue;

  const routeParts = url.pathname.split("/").filter(Boolean);
  const sourceAt = routeParts.findIndex((part, index) => index >= 2 && part === "src");
  const rawAt = routeParts.findIndex((part, index) => index >= 2 && part === "raw");
  const routeAt = sourceAt >= 0 ? sourceAt : rawAt;
  const routeType = routeAt >= 0 ? routeParts[routeAt] : "";
  const branchLabel = textOf(
    document.querySelector('[data-qa="branch-selector"], [data-qa="ref-name"], [data-testid="branch-selector"], [data-testid="ref-selector"]')
  );
  const branchFromRoute = routeAt >= 0 ? safeDecode(routeParts[routeAt + 1] ?? "") : "";
  const branch = branchLabel || branchFromRoute || "default branch";
  const currentRefLength = routeAt >= 0 ? refLength(routeParts, routeAt + 1, branch) : 0;
  const folderParts = routeAt >= 0
    ? routeParts.slice(routeAt + 1 + currentRefLength).map(safeDecode)
    : [];
  const isFileView = folderParts.length > 0 &&
    classifyMedia(folderParts[folderParts.length - 1]) !== null;
  const folder = isFileView
    ? folderParts.slice(0, -1).join("/")
    : folderParts.join("/");

  const entries = new Map<string, MediaEntry>();
  for (const anchor of document.querySelectorAll<HTMLAnchorElement>('a[href*="/src/"]')) {
    const link = new URL(anchor.href, url);
    if (link.hostname !== BITBUCKET_HOST) continue;
    const linkParts = link.pathname.split("/").filter(Boolean);
    if (linkParts[0] !== workspace || linkParts[1] !== repository || linkParts[2] !== "src") continue;
    const linkRefLength = refLength(linkParts, 3, branch);
    const fileParts = linkParts.slice(3 + linkRefLength).map(safeDecode);
    if (fileParts.length === 0) continue;
    const filePath = fileParts.join("/");
    const path = filePath.includes("/") ? filePath.slice(0, filePath.lastIndexOf("/")) : "";
    if (routeType === "src" && !isFileView && folder && path !== folder) continue;
    const name = textOf(anchor) || fileParts[fileParts.length - 1];
    link.search = "";
    link.hash = "";
    link.username = "";
    link.password = "";
    const mediaUrl = new URL(link.href);
    mediaUrl.pathname = mediaUrl.pathname.replace(/^(\/[^/]+\/[^/]+\/)src\//, "$1raw/");
    const entry = createMediaEntry(name, path, link.href, "bitbucket", url.href, mediaUrl.href);
    if (entry) entries.set(entry.href, entry);
  }

  return {
    provider: "bitbucket",
    repository: `${workspace}/${repository}`,
    branch,
    folder,
    sourceUrl: url.href,
    entries: [...entries.values()],
    scanScope: "folder",
    scannedAt: Date.now()
  };
}
