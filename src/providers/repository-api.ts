import { createMediaEntry } from "../shared/media";
import type { MediaEntry, Provider, RepositorySnapshot } from "../shared/types";

type JsonFetcher = (url: string, init: RequestInit) => Promise<Response>;

export interface RepositoryMediaResult {
  entries: MediaEntry[];
  complete: boolean;
  notice?: string;
}

interface ApiResponse {
  body: unknown;
  response: Response;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function apiFailureDetail(error: unknown): string {
  if (error instanceof Error && /^The public repository API returned HTTP \d+\.$/.test(error.message)) {
    return error.message;
  }
  return "The public repository API request failed.";
}

function safePath(value: string): string[] | null {
  const parts = value.split("/");
  if (!parts.length || parts.some((part) => !part || part === "." || part === ".." || part.includes("\\"))) {
    return null;
  }
  return parts;
}

function encodedPath(parts: string[]): string {
  return parts.map((part) => encodeURIComponent(part)).join("/");
}

function createEntry(
  snapshot: RepositorySnapshot,
  pathValue: string,
  href: string,
  mediaUrl: string
): MediaEntry | null {
  const parts = safePath(pathValue);
  if (!parts) return null;
  const name = parts[parts.length - 1];
  const path = parts.slice(0, -1).join("/");
  return createMediaEntry(name, path, href, snapshot.provider, snapshot.sourceUrl, mediaUrl);
}

async function getJson(
  url: string,
  provider: Provider,
  fetcher: JsonFetcher
): Promise<ApiResponse> {
  const response = await fetcher(url, {
    method: "GET",
    credentials: "omit",
    headers: provider === "github"
      ? { Accept: "application/vnd.github+json" }
      : { Accept: "application/json" }
  });
  if (!response.ok) {
    throw new Error(`The public repository API returned HTTP ${response.status}.`);
  }
  const body: unknown = await response.json();
  return { body, response };
}

function githubApiUrl(owner: string, repository: string, resource: string): string {
  return `https://api.github.com/repos/${encodedPath([owner, repository])}/${resource}`;
}

function githubEntry(
  snapshot: RepositorySnapshot,
  owner: string,
  repository: string,
  ref: string,
  path: string
): MediaEntry | null {
  const pathParts = safePath(path);
  const refParts = safePath(ref);
  if (!pathParts || !refParts) return null;
  const relativePath = encodedPath(pathParts);
  const encodedRef = encodedPath(refParts);
  const href = `https://github.com/${encodedPath([owner, repository])}/blob/${encodedRef}/${relativePath}`;
  const mediaUrl = `https://raw.githubusercontent.com/${encodedPath([owner, repository])}/${encodedRef}/${relativePath}`;
  return createEntry(snapshot, path, href, mediaUrl);
}

function gitlabEntry(snapshot: RepositorySnapshot, path: string, ref: string): MediaEntry | null {
  const repoParts = safePath(snapshot.repository);
  const pathParts = safePath(path);
  const refParts = safePath(ref);
  if (!repoParts || !pathParts || !refParts) return null;
  const repositoryPath = encodedPath(repoParts);
  const encodedRef = encodedPath(refParts);
  const relativePath = encodedPath(pathParts);
  const href = `https://gitlab.com/${repositoryPath}/-/blob/${encodedRef}/${relativePath}`;
  const mediaUrl = `https://gitlab.com/${repositoryPath}/-/raw/${encodedRef}/${relativePath}`;
  return createEntry(snapshot, path, href, mediaUrl);
}

function repositoryParts(snapshot: RepositorySnapshot): [string, string] {
  const parts = snapshot.repository.split("/");
  if (parts.length !== 2 || parts.some((part) => !part || part === "." || part === "..")) {
    throw new Error("The repository path could not be safely read.");
  }
  return [parts[0], parts[1]];
}

async function fetchGitHubMedia(
  snapshot: RepositorySnapshot,
  fetcher: JsonFetcher
): Promise<RepositoryMediaResult> {
  const [owner, repository] = repositoryParts(snapshot);
  let ref = snapshot.branch;
  if (!ref || ref === "default branch") {
    const repositoryResponse = await getJson(
      githubApiUrl(owner, repository, ""),
      "github",
      fetcher
    );
    ref = isRecord(repositoryResponse.body) && typeof repositoryResponse.body.default_branch === "string"
      ? repositoryResponse.body.default_branch
      : "";
    if (!ref) throw new Error("The public repository API did not identify a default branch.");
  }

  const commitResponse = await getJson(
    githubApiUrl(owner, repository, `commits/${encodeURIComponent(ref)}`),
    "github",
    fetcher
  );
  const commit = isRecord(commitResponse.body) && isRecord(commitResponse.body.commit)
    ? commitResponse.body.commit
    : null;
  const tree = commit && isRecord(commit.tree) ? commit.tree : null;
  const treeSha = tree && typeof tree.sha === "string" ? tree.sha : "";
  if (!treeSha) throw new Error("The public repository API did not identify the repository tree.");

  const recursiveResponse = await getJson(
    githubApiUrl(owner, repository, `git/trees/${encodeURIComponent(treeSha)}?recursive=1`),
    "github",
    fetcher
  );
  if (!isRecord(recursiveResponse.body) || !Array.isArray(recursiveResponse.body.tree)) {
    throw new Error("The public repository API returned an invalid repository tree.");
  }
  const recursiveTree = recursiveResponse.body.tree;
  if (typeof recursiveResponse.body.truncated !== "boolean") {
    throw new Error("The public repository API returned an invalid repository tree.");
  }
  const entries = new Map<string, MediaEntry>();
  const readTreeEntries = (items: unknown[], prefix = ""): void => {
    for (const item of items) {
      if (!isRecord(item) || item.type !== "blob" || typeof item.path !== "string") continue;
      const path = prefix ? `${prefix}/${item.path}` : item.path;
      const entry = githubEntry(snapshot, owner, repository, ref, path);
      if (entry) entries.set(entry.href, entry);
    }
  };
  readTreeEntries(recursiveTree);
  if (!recursiveResponse.body.truncated) {
    return { entries: [...entries.values()], complete: true };
  }

  const queue: Array<{ sha: string; prefix: string }> = [{ sha: treeSha, prefix: "" }];
  const visited = new Set<string>();
  let complete = true;
  let notice: string | undefined;
  let queueIndex = 0;
  while (queueIndex < queue.length) {
    const current = queue[queueIndex++];
    const visitKey = `${current.sha}:${current.prefix}`;
    if (visited.has(visitKey)) continue;
    visited.add(visitKey);
    let response: ApiResponse;
    try {
      response = await getJson(
        githubApiUrl(owner, repository, `git/trees/${encodeURIComponent(current.sha)}`),
        "github",
        fetcher
      );
    } catch (error) {
      complete = false;
      notice = apiFailureDetail(error);
      break;
    }
    if (!isRecord(response.body) || !Array.isArray(response.body.tree)) {
      complete = false;
      continue;
    }
    const treeItems = response.body.tree;
    if (response.body.truncated !== false) complete = false;
    for (const item of treeItems) {
      if (!isRecord(item) || typeof item.path !== "string") continue;
      const path = current.prefix ? `${current.prefix}/${item.path}` : item.path;
      if (item.type === "tree" && typeof item.sha === "string") {
        queue.push({ sha: item.sha, prefix: path });
      } else if (item.type === "blob") {
        const entry = githubEntry(snapshot, owner, repository, ref, path);
        if (entry) entries.set(entry.href, entry);
      }
    }
  }
  return {
    entries: [...entries.values()],
    complete,
    notice: complete
      ? undefined
      : `The full GitHub repository listing could not be completed. ${notice ?? "Some tree data was truncated."} Some files may be missing.`
  };
}

function gitlabApiUrl(project: string): string {
  return `https://gitlab.com/api/v4/projects/${encodeURIComponent(project)}/repository/tree`;
}

function gitlabProjectApiUrl(project: string): string {
  return `https://gitlab.com/api/v4/projects/${encodeURIComponent(project)}`;
}

async function fetchGitLabMedia(
  snapshot: RepositorySnapshot,
  fetcher: JsonFetcher
): Promise<RepositoryMediaResult> {
  const entries = new Map<string, MediaEntry>();
  let page = 1;
  let ref = snapshot.branch === "default branch" ? "" : snapshot.branch;
  let complete = true;
  let notice: string | undefined;

  if (!ref) {
    const projectResponse = await getJson(gitlabProjectApiUrl(snapshot.repository), "gitlab", fetcher);
    ref = isRecord(projectResponse.body) && typeof projectResponse.body.default_branch === "string"
      ? projectResponse.body.default_branch
      : "";
    if (!ref) throw new Error("The GitLab API did not identify a default branch.");
  }

  while (true) {
    const url = new URL(gitlabApiUrl(snapshot.repository));
    url.searchParams.set("recursive", "true");
    url.searchParams.set("per_page", "100");
    url.searchParams.set("page", String(page));
    if (ref) url.searchParams.set("ref", ref);

    let response: ApiResponse;
    try {
      response = await getJson(url.href, "gitlab", fetcher);
    } catch (error) {
      if (page === 1) throw error;
      complete = false;
      notice = `The GitLab repository listing stopped early. ${apiFailureDetail(error)}`;
      break;
    }
    if (!Array.isArray(response.body)) {
      throw new Error("The GitLab API returned an invalid repository listing.");
    }

    for (const item of response.body) {
      if (!isRecord(item) || item.type !== "blob" || typeof item.path !== "string") continue;
      const entry = gitlabEntry(snapshot, item.path, ref);
      if (entry) entries.set(entry.href, entry);
    }

    const nextPage = response.response.headers.get("X-Next-Page");
    if (nextPage) {
      const parsedPage = Number(nextPage);
      if (!Number.isInteger(parsedPage) || parsedPage <= page) {
        complete = false;
        notice = "The GitLab API returned invalid pagination information; some files may be missing.";
        break;
      }
      page = parsedPage;
      continue;
    }
    if (response.body.length < 100) break;
    page += 1;
  }
  return { entries: [...entries.values()], complete, notice };
}

export async function discoverPublicRepositoryMedia(
  snapshot: RepositorySnapshot,
  fetcher: JsonFetcher = fetch
): Promise<RepositoryMediaResult> {
  if (snapshot.provider === "github") return fetchGitHubMedia(snapshot, fetcher);
  if (snapshot.provider === "gitlab") return fetchGitLabMedia(snapshot, fetcher);
  throw new Error("Recursive repository discovery is not available for this provider.");
}
