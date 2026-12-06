import "../styles/base.css";
import "./popup.css";
import { renderProjectBranding } from "../shared/branding";
import { discoverPublicRepositoryMedia } from "../providers/repository-api";
import type { RepositorySnapshot, ScanResult } from "../shared/types";

const openButton = document.querySelector<HTMLButtonElement>("#open-gallery")!;
const status = document.querySelector<HTMLParagraphElement>("#status")!;
const returnButton = document.querySelector<HTMLButtonElement>("#return-to-page")!;
const settingsButton = document.querySelector<HTMLButtonElement>("#settings-link")!;

function mergeEntries(
  primary: RepositorySnapshot["entries"],
  fallback: RepositorySnapshot["entries"]
): RepositorySnapshot["entries"] {
  const entries = new Map(primary.map((entry) => [`${entry.path}/${entry.name}`, entry]));
  for (const entry of fallback) {
    const key = `${entry.path}/${entry.name}`;
    if (!entries.has(key)) entries.set(key, entry);
  }
  return [...entries.values()];
}

function apiFallbackNotice(error: unknown): string {
  const status = error instanceof Error
    ? error.message.match(/^The public repository API returned HTTP (\d+)\.$/)?.[1]
    : undefined;
  return `The public repository listing was unavailable${status ? ` (HTTP ${status})` : ""}. Showing media visible in the current folder only.`;
}

openButton.addEventListener("click", async () => {
  openButton.disabled = true;
  status.textContent = "Reading repository media…";
  try {
    const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
    if (!tab?.id || !tab.url || !/^https:\/\/(github\.com|gitlab\.com|bitbucket\.org|gitea\.com)\//.test(tab.url)) {
      status.textContent = "Open a repository page on GitHub, GitLab, Bitbucket, or Gitea, then try again.";
      return;
    }

    await chrome.scripting.executeScript({ target: { tabId: tab.id }, files: ["scan.js"] });
    const [injection] = await chrome.scripting.executeScript<[], ScanResult>({
      target: { tabId: tab.id },
      func: () => {
        const page = window as Window & { __repositoryGalleryScan?: () => ScanResult };
        return page.__repositoryGalleryScan?.() ?? {
          ok: false,
          error: "The repository page could not be read. Return to the repository and try again."
        };
      }
    });
    const result = injection?.result;
    if (!result?.ok || !result.snapshot) {
      status.textContent = result?.error ?? "The repository page could not be read.";
      return;
    }

    let snapshot = result.snapshot;
    if (snapshot.provider === "github" || snapshot.provider === "gitlab") {
      status.textContent = "Reading the public repository media index…";
      try {
        const discovery = await discoverPublicRepositoryMedia(snapshot);
        snapshot = {
          ...snapshot,
          entries: discovery.complete
            ? discovery.entries
            : mergeEntries(discovery.entries, snapshot.entries),
          scanScope: discovery.complete ? "repository" : "partial-repository",
          scanNotice: discovery.notice
        };
      } catch (error) {
        snapshot = {
          ...snapshot,
          scanScope: "folder",
          scanNotice: apiFallbackNotice(error)
        };
      }
    }

    const id = crypto.randomUUID();
    const key = `snapshot:${id}`;
    await chrome.storage.session.set({ [key]: snapshot as RepositorySnapshot });
    await chrome.tabs.create({ url: chrome.runtime.getURL(`gallery.html?id=${encodeURIComponent(id)}`) });
    window.close();
  } catch {
    status.textContent = "Could not scan this page. Check that it is an open GitHub, GitLab, Bitbucket, or Gitea repository tab.";
  } finally {
    openButton.disabled = false;
  }
});

settingsButton.addEventListener("click", () => {
  void chrome.tabs.create({ url: chrome.runtime.getURL("settings.html") });
});

returnButton.addEventListener("click", () => window.close());

renderProjectBranding(document.querySelector<HTMLElement>("#project-footer")!);
