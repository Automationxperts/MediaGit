/** @vitest-environment jsdom */
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import type { RepositorySnapshot } from "../src/shared/types";

const entries = [
  {
    name: "photo.png",
    path: "",
    href: "https://github.com/acme/photos/blob/main/photo.png",
    mediaUrl: "https://raw.githubusercontent.com/acme/photos/main/photo.png",
    kind: "image" as const,
    extension: "png"
  },
  {
    name: "clip.mp4",
    path: "",
    href: "https://github.com/acme/photos/blob/main/clip.mp4",
    mediaUrl: "https://github.com/acme/photos/blob/main/clip.mp4?raw=1",
    kind: "video" as const,
    extension: "mp4"
  },
  ...Array.from({ length: 999 }, (_, index) => ({
    name: `extra-${index}.jpg`,
    path: "",
    href: `https://github.com/acme/photos/blob/main/extra-${index}.jpg`,
    mediaUrl: `https://raw.githubusercontent.com/acme/photos/main/extra-${index}.jpg`,
    kind: "image" as const,
    extension: "jpg"
  }))
];

const snapshot: RepositorySnapshot = {
  provider: "github",
  repository: "acme/photos",
  branch: "main",
  folder: "",
  sourceUrl: "https://github.com/acme/photos/tree/main",
  entries,
  scanScope: "repository",
  scanNotice: "Fixture notice",
  scannedAt: Date.now()
};

describe("gallery UI interactions", () => {
  beforeAll(async () => {
    const markup = readFileSync(resolve(process.cwd(), "src/gallery.html"), "utf8");
    const parsed = new DOMParser().parseFromString(markup, "text/html");
    document.body.replaceWith(parsed.body.cloneNode(true));
    window.history.replaceState({}, "", "?id=ui-test");

    Object.defineProperty(HTMLDialogElement.prototype, "showModal", {
      configurable: true,
      value(this: HTMLDialogElement) {
        this.setAttribute("open", "");
      }
    });
    Object.defineProperty(HTMLDialogElement.prototype, "close", {
      configurable: true,
      value(this: HTMLDialogElement) {
        this.removeAttribute("open");
        this.dispatchEvent(new Event("close"));
      }
    });

    const sessionData: Record<string, unknown> = { "snapshot:ui-test": snapshot };
    vi.stubGlobal("chrome", {
      storage: {
        session: {
          get: vi.fn(async (keys: string[]) =>
            Object.fromEntries(keys.filter((key) => key in sessionData).map((key) => [key, sessionData[key]]))
          )
        },
        local: { get: vi.fn(async () => ({})) },
        onChanged: { addListener: vi.fn() }
      }
    });

    await import("../src/gallery/index");
  });

  afterAll(() => {
    vi.unstubAllGlobals();
  });

  it("keeps arrow-key navigation while preserving focused video seeking and guards large All renders", async () => {
    const grid = document.querySelector<HTMLElement>("#media-grid")!;
    const title = document.querySelector<HTMLElement>("#lightbox-title")!;
    const dialog = document.querySelector<HTMLDialogElement>("#lightbox")!;
    const pageSize = document.querySelector<HTMLSelectElement>("#page-size")!;

    await vi.waitFor(() => expect(grid.querySelectorAll(".media-card").length).toBe(30));
    expect(document.querySelector("#scope-label")?.textContent).toBe("All media in this repository");
    expect(document.querySelector("#scan-notice")?.textContent).toBe("Fixture notice");

    grid.querySelector<HTMLButtonElement>(".media-preview")!.click();
    dialog.dispatchEvent(new KeyboardEvent("keydown", {
      key: "ArrowRight",
      bubbles: true,
      cancelable: true
    }));
    expect(title.textContent).toBe("clip.mp4");
    const video = document.querySelector<HTMLVideoElement>("#lightbox-content video")!;
    const videoLink = document.querySelector<HTMLAnchorElement>("#lightbox-content a")!;
    expect(videoLink.textContent).toBe("Open or download video");
    expect(videoLink.href).toBe("https://github.com/acme/photos/blob/main/clip.mp4");
    video.dispatchEvent(new Event("error"));
    expect(document.querySelector("#lightbox-content .preview-placeholder")?.textContent)
      .toContain("open or download");
    expect(document.querySelector<HTMLAnchorElement>("#lightbox-content a")?.textContent)
      .toBe("Open or download video");

    grid.querySelector<HTMLButtonElement>('[aria-label="Preview clip.mp4"]')!.click();
    const playableVideo = document.querySelector<HTMLVideoElement>("#lightbox-content video")!;
    playableVideo.tabIndex = 0;
    playableVideo.focus();
    const videoArrow = new KeyboardEvent("keydown", {
      key: "ArrowRight",
      bubbles: true,
      cancelable: true
    });
    playableVideo.dispatchEvent(videoArrow);
    expect(videoArrow.defaultPrevented).toBe(false);
    expect(title.textContent).toBe("clip.mp4");

    const imageArrow = new KeyboardEvent("keydown", {
      key: "ArrowRight",
      bubbles: true,
      cancelable: true
    });
    dialog.dispatchEvent(imageArrow);
    expect(imageArrow.defaultPrevented).toBe(true);
    expect(title.textContent).toBe("extra-0.jpg");

    document.querySelector<HTMLButtonElement>("#close-lightbox")!.click();
    const confirm = vi.fn((_message: string) => false);
    vi.stubGlobal("confirm", confirm);
    pageSize.value = "all";
    pageSize.dispatchEvent(new Event("change", { bubbles: true }));

    expect(confirm).toHaveBeenCalledOnce();
    expect(confirm.mock.calls[0][0]).toContain("1,001 matching files");
    expect(pageSize.value).toBe("30");
    expect(grid.querySelectorAll(".media-card").length).toBe(30);
  });
});
