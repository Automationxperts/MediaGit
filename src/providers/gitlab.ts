import { createMediaEntry } from "../shared/media";
import type { MediaEntry, RepositorySnapshot } from "../shared/types";

const GITLAB_HOST = "gitlab.com";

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

function getRepositoryParts(url: URL, document: Document): { path: string[]; routeAt: number } | null {
  const routeParts = url.pathname.split("/").filter(Boolean);
  const marker = routeParts.findIndex((part, index) =>
    part === "-" && ["tree", "blob", "raw"].includes(routeParts[index + 1] ?? "")
  );
  if (marker >= 2 && ["tree", "blob", "raw"].includes(routeParts[marker + 1] ?? "")) {
    return { path: routeParts.slice(0, marker).map(safeDecode), routeAt: marker };
  }

  const fileLink = document.querySelector<HTMLAnchorElement>('a[href*="/-/blob/"]');
  if (fileLink) {
    const linkPath = new URL(fileLink.href, url).pathname.split("/-/blob/")[0];
    const repositoryPath = linkPath.split("/").filter(Boolean).map(safeDecode);
    if (repositoryPath.length >= 2) return { path: repositoryPath, routeAt: repositoryPath.length };
  }

  const canonical = document.querySelector<HTMLLinkElement>('link[rel="canonical"]')?.href;
  const canonicalPath = canonical ? new URL(canonical, url).pathname.split("/").filter(Boolean) : [];
  const projectMarker = document.querySelector(
    '[data-testid="project-overview"], [data-testid="project-name"], .project-page'
  );
  if (projectMarker && canonicalPath.length >= 2) {
    return { path: canonicalPath.map(safeDecode), routeAt: canonicalPath.length };
  }
  return null;
}

export function parseGitLabPage(document: Document, pageUrl: string): RepositorySnapshot | null {
  const url = new URL(pageUrl);
  if (url.hostname !== GITLAB_HOST) return null;
  url.username = "";
  url.password = "";
  url.search = "";
  url.hash = "";
  const repositoryInfo = getRepositoryParts(url, document);
  if (!repositoryInfo || repositoryInfo.path.length < 2) return null;
  const repositoryPath = repositoryInfo.path.join("/");
  const routeParts = url.pathname.split("/").filter(Boolean);
  const routeType = routeParts[repositoryInfo.routeAt + 1];
  const branchLabel = textOf(document.querySelector('[data-testid="ref-selector-trigger"], .ref-selector') ?? null);
  const branch = branchLabel || (routeType ? safeDecode(routeParts[repositoryInfo.routeAt + 2] ?? "") : "default branch");
  const currentRefLength = routeType
    ? refLength(routeParts, repositoryInfo.routeAt + 2, branch)
    : 0;
  const folder = routeType === "tree"
    ? routeParts.slice(repositoryInfo.routeAt + 2 + currentRefLength).map(safeDecode).join("/")
    : "";
  const entries = new Map<string, MediaEntry>();

  for (const anchor of document.querySelectorAll<HTMLAnchorElement>('a[href*="/-/blob/"]')) {
    const link = new URL(anchor.href, url);
    if (link.hostname !== GITLAB_HOST) continue;
    const linkParts = link.pathname.split("/").filter(Boolean);
    const marker = linkParts.findIndex((part, index) => part === "-" && linkParts[index + 1] === "blob");
    const blobAt = marker + 1;
    if (marker < 2) continue;
    if (linkParts.slice(0, marker).map(safeDecode).join("/") !== repositoryPath) continue;
    const linkRefLength = refLength(linkParts, blobAt + 1, branch);
    const fileParts = linkParts.slice(blobAt + 1 + linkRefLength).map(safeDecode);
    const decodedFilePath = fileParts.join("/");
    const name = textOf(anchor);
    const path = decodedFilePath.includes("/")
      ? decodedFilePath.slice(0, decodedFilePath.lastIndexOf("/"))
      : "";
    if (routeType === "tree" && path !== folder) continue;
    link.search = "";
    link.hash = "";
    link.username = "";
    link.password = "";
    const mediaUrl = link.href.replace("/-/blob/", "/-/raw/");
    const entry = createMediaEntry(name, path, link.href, "gitlab", url.href, mediaUrl);
    if (entry) entries.set(entry.href, entry);
  }

  return {
    provider: "gitlab",
    repository: repositoryPath,
    branch,
    folder,
    sourceUrl: url.href,
    entries: [...entries.values()],
    scanScope: "folder",
    scannedAt: Date.now()
  };
}
