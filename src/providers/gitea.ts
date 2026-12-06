import { classifyMedia, createMediaEntry } from "../shared/media";
import type { MediaEntry, RepositorySnapshot } from "../shared/types";

const GITEA_HOST = "gitea.com";
const REF_QUALIFIERS = new Set(["branch", "tag", "commit"]);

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

function refStart(parts: string[], routeAt: number): number {
  return REF_QUALIFIERS.has(parts[routeAt + 1] ?? "") ? routeAt + 2 : routeAt + 1;
}

function repositoryParts(url: URL, document: Document): string[] | null {
  const routeParts = url.pathname.split("/").filter(Boolean);
  if (routeParts.length < 2) return null;

  const routeEvidence = ["src", "raw", "media"].includes(routeParts[2] ?? "");
  const linkEvidence = [...document.querySelectorAll<HTMLAnchorElement>('a[href*="/src/"]')].some((anchor) => {
    try {
      const link = new URL(anchor.href, url);
      if (link.hostname !== GITEA_HOST) return false;
      const linkParts = link.pathname.split("/").filter(Boolean);
      return linkParts[0] === routeParts[0] && linkParts[1] === routeParts[1] && linkParts[2] === "src";
    } catch {
      return false;
    }
  });
  const containerEvidence = Boolean(document.querySelector(
    '[data-testid="repository-content"], .repository.file.list, #repo-content, .repository'
  ));
  if (!routeEvidence && !linkEvidence && !containerEvidence) return null;
  return routeParts.slice(0, 2);
}

export function parseGiteaPage(document: Document, pageUrl: string): RepositorySnapshot | null {
  const url = new URL(pageUrl);
  if (url.hostname !== GITEA_HOST) return null;
  url.username = "";
  url.password = "";
  url.search = "";
  url.hash = "";
  const repositoryPartsValue = repositoryParts(url, document);
  if (!repositoryPartsValue) return null;
  const [owner, repository] = repositoryPartsValue;

  const routeParts = url.pathname.split("/").filter(Boolean);
  const routeAt = routeParts.findIndex(
    (part, index) => index >= 2 && (part === "src" || part === "raw" || part === "media")
  );
  const routeType = routeAt >= 0 ? routeParts[routeAt] : "";
  const branchLabel = textOf(
    document.querySelector('[data-testid="branch-selector"], [data-testid="ref-selector"], .branch-selector')
  );
  const branchAt = routeAt >= 0 ? refStart(routeParts, routeAt) : -1;
  const branchFromRoute = branchAt >= 0 ? safeDecode(routeParts[branchAt] ?? "") : "";
  const branch = branchLabel || branchFromRoute || "default branch";
  const currentRefLength = branchAt >= 0 ? refLength(routeParts, branchAt, branch) : 0;
  const folderParts = branchAt >= 0
    ? routeParts.slice(branchAt + currentRefLength).map(safeDecode)
    : [];
  const isFileView = folderParts.length > 0 &&
    classifyMedia(folderParts[folderParts.length - 1]) !== null;
  const folder = isFileView
    ? folderParts.slice(0, -1).join("/")
    : folderParts.join("/");

  const entries = new Map<string, MediaEntry>();
  for (const anchor of document.querySelectorAll<HTMLAnchorElement>('a[href*="/src/"]')) {
    const link = new URL(anchor.href, url);
    if (link.hostname !== GITEA_HOST) continue;
    const linkParts = link.pathname.split("/").filter(Boolean);
    if (linkParts[0] !== owner || linkParts[1] !== repository || linkParts[2] !== "src") continue;
    const linkBranchAt = refStart(linkParts, 2);
    const linkRefLength = refLength(linkParts, linkBranchAt, branch);
    const fileParts = linkParts.slice(linkBranchAt + linkRefLength).map(safeDecode);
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
    const entry = createMediaEntry(name, path, link.href, "gitea", url.href, mediaUrl.href);
    if (entry) entries.set(entry.href, entry);
  }

  return {
    provider: "gitea",
    repository: `${owner}/${repository}`,
    branch,
    folder,
    sourceUrl: url.href,
    entries: [...entries.values()],
    scanScope: "folder",
    scannedAt: Date.now()
  };
}
