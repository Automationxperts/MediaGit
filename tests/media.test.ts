import { describe, expect, it } from "vitest";
import { classifyMedia, createMediaEntry, validateMediaUrl } from "../src/shared/media";

describe("media classification and URL validation", () => {
  it.each(["png", "jpg", "jpeg", "gif", "webp", "svg", "avif"])("accepts image extension %s", (extension) => {
    expect(classifyMedia(`cover.${extension}`)?.kind).toBe("image");
  });

  it.each(["mp4", "webm"])("accepts browser video extension %s", (extension) => {
    expect(classifyMedia(`clip.${extension}`)?.kind).toBe("video");
  });

  it("keeps known media formats that may not play as unsupported", () => {
    expect(classifyMedia("clip.mkv")?.kind).toBe("unsupported");
    expect(classifyMedia("notes.md")).toBeNull();
  });

  it("only accepts HTTPS URLs on the selected provider hosts", () => {
    expect(validateMediaUrl("https://github.com/acme/app/a.png", "github", "https://github.com")).toContain("github.com");
    expect(validateMediaUrl("https://raw.githubusercontent.com/acme/app/main/a.png", "github", "https://github.com")).toContain("raw.githubusercontent.com");
    expect(validateMediaUrl("https://evil.example/a.png", "github", "https://github.com")).toBeNull();
    expect(validateMediaUrl("http://gitlab.com/group/app/a.png", "gitlab", "https://gitlab.com")).toBeNull();
    expect(validateMediaUrl("javascript:alert(1)", "gitlab", "https://gitlab.com")).toBeNull();
    expect(validateMediaUrl("https://user:pass@gitlab.com/group/app/a.png", "gitlab", "https://gitlab.com")).toBeNull();
    expect(validateMediaUrl("https://github.com/group/app/a.png", "gitlab", "https://gitlab.com")).toBeNull();
    expect(validateMediaUrl("https://bitbucket.org/acme/app/raw/main/a.png", "bitbucket", "https://bitbucket.org")).toContain("bitbucket.org");
    expect(validateMediaUrl("https://gitea.com/acme/app/raw/branch/main/a.png", "gitea", "https://gitea.com")).toContain("gitea.com");
    expect(validateMediaUrl("https://bitbucket.org/acme/app/raw/main/a.png", "gitea", "https://gitea.com")).toBeNull();
    expect(validateMediaUrl("https://gitea.com/acme/app/raw/branch/main/a.png", "bitbucket", "https://bitbucket.org")).toBeNull();
  });

  it("rejects links whose displayed file and URL are not valid media", () => {
    expect(createMediaEntry("image.png", "", "https://evil.example/image.png", "github", "https://github.com")).toBeNull();
    expect(createMediaEntry("README.md", "", "https://github.com/a/b/blob/main/README.md", "github", "https://github.com")).toBeNull();
  });
});
