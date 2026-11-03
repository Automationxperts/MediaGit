import { parseBitbucketPage } from "./bitbucket";
import { parseGiteaPage } from "./gitea";
import { parseGitHubPage } from "./github";
import { parseGitLabPage } from "./gitlab";
import type { Provider, RepositorySnapshot } from "../shared/types";

export function detectProvider(pageUrl: string): Provider | null {
  try {
    const url = new URL(pageUrl);
    if (url.protocol !== "https:") return null;
    if (url.hostname === "github.com") return "github";
    if (url.hostname === "gitlab.com") return "gitlab";
    if (url.hostname === "bitbucket.org") return "bitbucket";
    if (url.hostname === "gitea.com") return "gitea";
    return null;
  } catch {
    return null;
  }
}

export function parseRepositoryPage(document: Document, pageUrl: string): RepositorySnapshot | null {
  const provider = detectProvider(pageUrl);
  if (provider === "github") return parseGitHubPage(document, pageUrl);
  if (provider === "gitlab") return parseGitLabPage(document, pageUrl);
  if (provider === "bitbucket") return parseBitbucketPage(document, pageUrl);
  if (provider === "gitea") return parseGiteaPage(document, pageUrl);
  return null;
}
