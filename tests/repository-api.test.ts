import { describe, expect, it, vi } from "vitest";
import { discoverPublicRepositoryMedia } from "../src/providers/repository-api";
import type { RepositorySnapshot } from "../src/shared/types";

const githubSnapshot: RepositorySnapshot = {
  provider: "github",
  repository: "acme/photos",
  branch: "main",
  folder: "",
  sourceUrl: "https://github.com/acme/photos/tree/main",
  entries: [],
  scannedAt: 1
};

const gitlabSnapshot: RepositorySnapshot = {
  provider: "gitlab",
  repository: "dept/design/project",
  branch: "release",
  folder: "",
  sourceUrl: "https://gitlab.com/dept/design/project/-/tree/release",
  entries: [],
  scannedAt: 1
};

function jsonResponse(body: unknown, status = 200, headers?: HeadersInit): Response {
  return new Response(JSON.stringify(body), { status, headers });
}

describe("public repository media APIs", () => {
  it("recursively maps GitHub media and omits credentials from API requests", async () => {
    const calls: Array<{ url: string; init: RequestInit }> = [];
    const replies = [
      jsonResponse({ commit: { tree: { sha: "tree-sha" } } }),
      jsonResponse({
        truncated: false,
        tree: [
          { type: "blob", path: "photos/sunset.webp" },
          { type: "blob", path: "videos/clip.mp4" },
          { type: "blob", path: "README.md" }
        ]
      })
    ];
    const fetcher: typeof fetch = async (input, init) => {
      calls.push({ url: String(input), init: init ?? {} });
      return replies.shift()!;
    };

    const result = await discoverPublicRepositoryMedia(githubSnapshot, fetcher);

    expect(result.complete).toBe(true);
    expect(result.entries.map((entry) => `${entry.path}/${entry.name}`)).toEqual([
      "photos/sunset.webp",
      "videos/clip.mp4"
    ]);
    expect(result.entries[0].mediaUrl).toContain("raw.githubusercontent.com/acme/photos/main/photos/sunset.webp");
    expect(calls[0].url).toContain("/repos/acme/photos/commits/main");
    expect(calls.every(({ init }) => init.credentials === "omit")).toBe(true);
  });

  it("resolves the default GitHub branch before listing its tree", async () => {
    const calls: string[] = [];
    const replies = [
      jsonResponse({ default_branch: "stable" }),
      jsonResponse({ commit: { tree: { sha: "stable-tree" } } }),
      jsonResponse({ truncated: false, tree: [{ type: "blob", path: "cover.png" }] })
    ];
    const fetcher: typeof fetch = async (input) => {
      calls.push(String(input));
      return replies.shift()!;
    };
    const snapshot = { ...githubSnapshot, branch: "default branch" };

    const result = await discoverPublicRepositoryMedia(snapshot, fetcher);

    expect(result.entries[0].href).toContain("/blob/stable/cover.png");
    expect(calls[0]).toBe("https://api.github.com/repos/acme/photos/");
    expect(calls[1]).toContain("/commits/stable");
  });

  it("walks GitHub subtrees when the recursive tree endpoint is truncated", async () => {
    const replies = [
      jsonResponse({ commit: { tree: { sha: "root-sha" } } }),
      jsonResponse({
        truncated: true,
        tree: [{ type: "blob", path: "partial.png" }]
      }),
      jsonResponse({
        truncated: false,
        tree: [
          { type: "blob", path: "cover.jpg" },
          { type: "tree", path: "nested", sha: "nested-sha" }
        ]
      }),
      jsonResponse({ truncated: false, tree: [{ type: "blob", path: "clip.webm" }] })
    ];
    const fetcher: typeof fetch = async () => replies.shift()!;

    const result = await discoverPublicRepositoryMedia(githubSnapshot, fetcher);

    expect(result.complete).toBe(true);
    expect(result.entries.map((entry) => `${entry.path}/${entry.name}`)).toEqual([
      "/partial.png",
      "/cover.jpg",
      "nested/clip.webm"
    ]);
    expect(result.notice).toBeUndefined();
  });

  it("paginates GitLab recursive listings and preserves nested media paths", async () => {
    const calls: string[] = [];
    const replies = [
      jsonResponse([
        { type: "blob", path: "sets/one.png" },
        { type: "tree", path: "sets" }
      ], 200, { "X-Next-Page": "2" }),
      jsonResponse([
        { type: "blob", path: "clips/two.mp4" },
        { type: "blob", path: "notes.txt" }
      ])
    ];
    const fetcher: typeof fetch = async (input) => {
      calls.push(String(input));
      return replies.shift()!;
    };

    const result = await discoverPublicRepositoryMedia(gitlabSnapshot, fetcher);

    expect(result.complete).toBe(true);
    expect(result.entries.map((entry) => `${entry.path}/${entry.name}`)).toEqual([
      "sets/one.png",
      "clips/two.mp4"
    ]);
    expect(result.entries[0].mediaUrl).toContain("/-/raw/release/sets/one.png");
    expect(calls.map((url) => new URL(url).searchParams.get("page"))).toEqual(["1", "2"]);
    expect(calls.every((url) => new URL(url).searchParams.get("recursive") === "true")).toBe(true);
  });

  it("returns explicit partial results when a later GitLab page fails", async () => {
    const firstPage = Array.from({ length: 1 }, (_, index) => ({
      type: "blob",
      path: `photos/${index}.png`
    }));
    const fetcher = vi.fn()
      .mockResolvedValueOnce(jsonResponse(firstPage, 200, { "X-Next-Page": "2" }))
      .mockResolvedValueOnce(jsonResponse({ message: "rate limited" }, 429));

    const result = await discoverPublicRepositoryMedia(gitlabSnapshot, fetcher);

    expect(result.complete).toBe(false);
    expect(result.entries).toHaveLength(1);
    expect(result.notice).toContain("stopped early");
    expect(result.notice).toContain("HTTP 429");
  });
});
