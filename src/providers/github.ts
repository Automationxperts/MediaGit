import { createMediaEntry } from "../shared/media";
import type { MediaEntry, RepositorySnapshot } from "../shared/types";

const GITHUB_HOST = "github.com";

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
  const meta = document.querySelector<HTMLMetaElement>('meta[name="octolytics-dimension-repository_nwo"]')
    ?.content.trim();
  const routeParts = url.pathname.split("/").filter(Boolean);
  const hasRepositoryEvidence = Boolean(meta) ||
    routeParts.some((part) => part === "tree" || part === "blob") ||
    Boolean(document.querySelector("#repo-content-pjax-container, [data-testid='repository-content']"));
  if (!hasRepositoryEvidence) return null;
  const parts = meta ? meta.split("/") : routeParts;
  if (parts.length < 2 || parts[0] === "orgs" || parts[0] === "settings") return null;
  return parts;
}

export function parseGitHubPage(document: Document, pageUrl: string): RepositorySnapshot | null {
  const url = new URL(pageUrl);
  if (url.hostname !== GITHUB_HOST) return null;
  url.username = "";
  url.password = "";
  url.search = "";
  url.hash = "";
  const repositoryPartsValue = repositoryParts(url, document);
  if (!repositoryPartsValue) return null;
  const [owner, repository] = repositoryPartsValue;
  const routeParts = url.pathname.split("/").filter(Boolean);
  const treeAt = routeParts.indexOf("tree");
  const blobAt = routeParts.indexOf("blob");
  const branchLabel = textOf(
    document.querySelector('[data-testid="branch-picker-button"]') ??
    document.querySelector('button[data-hotkey="w"]')
  );
  const branchFromRoute = treeAt >= 0 ? safeDecode(routeParts[treeAt + 1] ?? "") :
    blobAt >= 0 ? safeDecode(routeParts[blobAt + 1] ?? "") : "";
  const branch = branchLabel || branchFromRoute || "default branch";
  const routeMarker = treeAt >= 0 ? treeAt : blobAt;
  const refParts = routeMarker >= 0 ? refLength(routeParts, routeMarker + 1, branch) : 0;
  let folder = "";
  if (treeAt >= 0) {
    folder = routeParts.slice(treeAt + 1 + refParts).map(safeDecode).join("/");
  } else if (blobAt >= 0) {
    folder = routeParts.slice(blobAt + 1 + refParts, -1).map(safeDecode).join("/");
  }

  const entries = new Map<string, MediaEntry>();
  const anchors = document.querySelectorAll<HTMLAnchorElement>('a[href*="/blob/"]');
  for (const anchor of anchors) {
    const link = new URL(anchor.href, url);
    if (link.hostname !== GITHUB_HOST) continue;
    const parts = link.pathname.split("/").filter(Boolean);
    if (parts[0] !== owner || parts[1] !== repository) continue;
    const blobAtLink = parts[2] === "blob" ? 2 : -1;
    if (blobAtLink < 2) continue;
    const linkRefParts = refLength(parts, blobAtLink + 1, branch);
    const fileParts = parts.slice(blobAtLink + 1 + linkRefParts).map(safeDecode);
    const name = textOf(anchor);
    const filePath = fileParts.join("/");
    const path = filePath.includes("/") ? filePath.slice(0, filePath.lastIndexOf("/")) : "";
    if (treeAt >= 0 && path !== folder) continue;
    link.search = "";
    link.hash = "";
    link.username = "";
    link.password = "";
    const mediaUrl = new URL(link.href);
    mediaUrl.searchParams.set("raw", "1");
    const entry = createMediaEntry(name, path, link.href, "github", url.href, mediaUrl.href);
    if (entry) entries.set(entry.href, entry);
  }

  return {
    provider: "github",
    repository: `${owner}/${repository}`,
    branch,
    folder,
    sourceUrl: url.href,
    entries: [...entries.values()],
    scanScope: "folder",
    scannedAt: Date.now()
  };
}
