import { JSDOM } from "jsdom";
import { describe, expect, it } from "vitest";
import { detectProvider, parseRepositoryPage } from "../src/providers";
import { parseBitbucketPage } from "../src/providers/bitbucket";
import { parseGiteaPage } from "../src/providers/gitea";
import { parseGitHubPage } from "../src/providers/github";
import { parseGitLabPage } from "../src/providers/gitlab";

describe("provider detection", () => {
  it("supports only secure GitHub.com, GitLab.com, Bitbucket.org, and Gitea.com pages", () => {
    expect(detectProvider("https://github.com/owner/repo")).toBe("github");
    expect(detectProvider("https://gitlab.com/group/repo")).toBe("gitlab");
    expect(detectProvider("https://bitbucket.org/workspace/repo")).toBe("bitbucket");
    expect(detectProvider("https://gitea.com/owner/repo")).toBe("gitea");
    expect(detectProvider("https://gitlab.example.com/group/repo")).toBeNull();
    expect(detectProvider("https://gitea.example.com/owner/repo")).toBeNull();
    expect(detectProvider("http://github.com/owner/repo")).toBeNull();
  });
});

describe("GitHub repository extraction", () => {
  it("extracts visible files, ref, and folder from GitHub-specific links", () => {
    const dom = new JSDOM(`
      <button data-hotkey="w">trunk</button>
      <a href="/acme/photos/blob/trunk/landscapes/mountain.webp?access_token=secret">mountain.webp</a>
      <a href="/acme/photos/blob/trunk/landscapes/clip.mp4">clip.mp4</a>
      <a href="/acme/photos/blob/trunk/other/elsewhere.png">elsewhere.png</a>
      <a href="/outside/project/blob/trunk/secret.jpg">secret.jpg</a>
    `, { url: "https://github.com/acme/photos/tree/trunk/landscapes?access_token=secret" });
    const result = parseGitHubPage(dom.window.document, dom.window.location.href);
    expect(result?.repository).toBe("acme/photos");
    expect(result?.branch).toBe("trunk");
    expect(result?.folder).toBe("landscapes");
    expect(result?.entries.map((entry) => entry.name)).toEqual(["mountain.webp", "clip.mp4"]);
    expect(result?.entries[0].mediaUrl).toContain("?raw=1");
    expect(result?.entries[1].kind).toBe("video");
    expect(result?.sourceUrl).not.toContain("secret");
    expect(result?.entries[0].href).not.toContain("secret");
    expect(result?.entries.some((entry) => entry.name === "secret.jpg")).toBe(false);
    expect(result?.entries.some((entry) => entry.name === "elsewhere.png")).toBe(false);
  });

  it("ignores GitHub lookalikes and non-repository hosts", () => {
    const dom = new JSDOM('<a href="/a/b/blob/main/photo.jpg">photo.jpg</a>', {
      url: "https://notgithub.com/a/b/tree/main"
    });
    expect(parseGitHubPage(dom.window.document, dom.window.location.href)).toBeNull();
  });

  it("recognizes an empty repository view without inventing media entries", () => {
    const dom = new JSDOM('<div id="repo-content-pjax-container"></div>', {
      url: "https://github.com/acme/photos"
    });
    const result = parseGitHubPage(dom.window.document, dom.window.location.href);
    expect(result?.repository).toBe("acme/photos");
    expect(result?.entries).toEqual([]);
  });

  it("does not mistake unrelated GitHub pages for repositories", () => {
    const dom = new JSDOM("<main></main>", { url: "https://github.com/features/copilot" });
    expect(parseGitHubPage(dom.window.document, dom.window.location.href)).toBeNull();
  });
});

describe("GitLab repository extraction", () => {
  it("uses GitLab's /-/blob/ links and converts previews to raw media paths", () => {
    const dom = new JSDOM(`
      <a href="/dept/design/mockups/-/blob/release/images/cover.avif">cover.avif</a>
      <a href="/dept/design/mockups/-/blob/release/images/clip.webm">clip.webm</a>
      <a href="/dept/design/mockups/-/blob/release/notes.md">notes.md</a>
    `, { url: "https://gitlab.com/dept/design/mockups/-/tree/release/images?token=secret" });
    const result = parseGitLabPage(dom.window.document, dom.window.location.href);
    expect(result?.repository).toBe("dept/design/mockups");
    expect(result?.branch).toBe("release");
    expect(result?.folder).toBe("images");
    expect(result?.entries.map((entry) => entry.name)).toEqual(["cover.avif", "clip.webm"]);
    expect(result?.entries[0].mediaUrl).toContain("/-/raw/release/images/cover.avif");
    expect(result?.sourceUrl).not.toContain("secret");
  });

  it("finds the repository from visible file links on the project root", () => {
    const dom = new JSDOM(`
      <a href="/dept/design/mockups/-/blob/main/cover.png">cover.png</a>
    `, { url: "https://gitlab.com/dept/design/mockups" });
    const result = parseGitLabPage(dom.window.document, dom.window.location.href);
    expect(result?.repository).toBe("dept/design/mockups");
    expect(result?.entries.map((entry) => entry.name)).toEqual(["cover.png"]);
  });

  it("rejects unrecognized GitLab pages and non-GitLab hosts", () => {
    const unrecognized = new JSDOM("<main></main>", { url: "https://gitlab.com/sign-in" });
    const impostor = new JSDOM('<a href="/a/b/-/blob/main/photo.jpg">photo.jpg</a>', {
      url: "https://gitlab.example.com/a/b/-/tree/main"
    });
    expect(parseGitLabPage(unrecognized.window.document, unrecognized.window.location.href)).toBeNull();
    expect(parseGitLabPage(impostor.window.document, impostor.window.location.href)).toBeNull();
  });
});

it("returns a useful unsupported result instead of throwing on other pages", () => {
  const dom = new JSDOM("", { url: "https://example.com/" });
  expect(parseRepositoryPage(dom.window.document, dom.window.location.href)).toBeNull();
});

describe("Bitbucket repository extraction", () => {
  it("uses /src/ links and converts them to raw media URLs", () => {
    const dom = new JSDOM(`
      <button data-qa="branch-selector">develop</button>
      <a href="/acme/photos/src/develop/gallery/beach.jpg?at=develop">beach.jpg</a>
      <a href="/acme/photos/src/develop/gallery/clip.mp4">clip.mp4</a>
      <a href="/acme/photos/src/develop/notes.md">notes.md</a>
      <a href="/outside/project/src/develop/secret.png">secret.png</a>
    `, { url: "https://bitbucket.org/acme/photos/src/develop/gallery?token=secret" });
    const result = parseBitbucketPage(dom.window.document, dom.window.location.href);
    expect(result?.provider).toBe("bitbucket");
    expect(result?.repository).toBe("acme/photos");
    expect(result?.branch).toBe("develop");
    expect(result?.folder).toBe("gallery");
    expect(result?.entries.map((entry) => entry.name)).toEqual(["beach.jpg", "clip.mp4"]);
    expect(result?.entries[0].mediaUrl).toContain("/raw/develop/gallery/beach.jpg");
    expect(result?.entries[1].kind).toBe("video");
    expect(result?.sourceUrl).not.toContain("secret");
    expect(result?.entries[0].href).not.toContain("secret");
    expect(result?.entries.some((entry) => entry.name === "secret.png")).toBe(false);
  });

  it("finds the repository from visible file links on a Bitbucket overview page", () => {
    const dom = new JSDOM(`
      <a href="/acme/photos/src/main/cover.png">cover.png</a>
    `, { url: "https://bitbucket.org/acme/photos" });
    const result = parseBitbucketPage(dom.window.document, dom.window.location.href);
    expect(result?.repository).toBe("acme/photos");
    expect(result?.entries.map((entry) => entry.name)).toEqual(["cover.png"]);
  });

  it("rejects Bitbucket marketing pages and non-Bitbucket hosts", () => {
    const marketing = new JSDOM("<main></main>", { url: "https://bitbucket.org/product/features" });
    const impostor = new JSDOM('<a href="/a/b/src/main/photo.jpg">photo.jpg</a>', {
      url: "https://bitbucket.example.com/a/b/src/main"
    });
    expect(parseBitbucketPage(marketing.window.document, marketing.window.location.href)).toBeNull();
    expect(parseBitbucketPage(impostor.window.document, impostor.window.location.href)).toBeNull();
  });
});

describe("Gitea repository extraction", () => {
  it("uses /src/branch/ links and converts them to raw media URLs", () => {
    const dom = new JSDOM(`
      <div data-testid="branch-selector">main</div>
      <a href="/acme/photos/src/branch/main/albums/sunset.png">sunset.png</a>
      <a href="/acme/photos/src/branch/main/albums/tour.webm">tour.webm</a>
      <a href="/acme/photos/src/branch/main/README.md">README.md</a>
      <a href="/outside/project/src/branch/main/secret.png">secret.png</a>
    `, { url: "https://gitea.com/acme/photos/src/branch/main/albums?token=secret" });
    const result = parseGiteaPage(dom.window.document, dom.window.location.href);
    expect(result?.provider).toBe("gitea");
    expect(result?.repository).toBe("acme/photos");
    expect(result?.branch).toBe("main");
    expect(result?.folder).toBe("albums");
    expect(result?.entries.map((entry) => entry.name)).toEqual(["sunset.png", "tour.webm"]);
    expect(result?.entries[0].mediaUrl).toContain("/raw/branch/main/albums/sunset.png");
    expect(result?.sourceUrl).not.toContain("secret");
    expect(result?.entries.some((entry) => entry.name === "secret.png")).toBe(false);
  });

  it("supports Gitea's legacy /src/<ref>/ routes without a ref qualifier", () => {
    const dom = new JSDOM(`
      <a href="/acme/photos/src/release/shots/aerial.jpg">aerial.jpg</a>
    `, { url: "https://gitea.com/acme/photos/src/release/shots" });
    const result = parseGiteaPage(dom.window.document, dom.window.location.href);
    expect(result?.branch).toBe("release");
    expect(result?.folder).toBe("shots");
    expect(result?.entries.map((entry) => entry.name)).toEqual(["aerial.jpg"]);
    expect(result?.entries[0].mediaUrl).toContain("/raw/release/shots/aerial.jpg");
  });

  it("rejects non-repository Gitea pages and non-Gitea hosts", () => {
    const explore = new JSDOM("<main></main>", { url: "https://gitea.com/explore/repos" });
    const impostor = new JSDOM('<a href="/a/b/src/branch/main/photo.jpg">photo.jpg</a>', {
      url: "https://gitea.example.com/a/b/src/branch/main"
    });
    expect(parseGiteaPage(explore.window.document, explore.window.location.href)).toBeNull();
    expect(parseGiteaPage(impostor.window.document, impostor.window.location.href)).toBeNull();
  });
});
