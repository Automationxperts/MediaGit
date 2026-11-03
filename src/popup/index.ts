import "../styles/base.css";
import "./popup.css";
import { renderProjectBranding } from "../shared/branding";
import type { RepositorySnapshot, ScanResult } from "../shared/types";

const openButton = document.querySelector<HTMLButtonElement>("#open-gallery")!;
const status = document.querySelector<HTMLParagraphElement>("#status")!;
const returnButton = document.querySelector<HTMLButtonElement>("#return-to-page")!;
const settingsButton = document.querySelector<HTMLButtonElement>("#settings-link")!;

openButton.addEventListener("click", async () => {
  openButton.disabled = true;
  status.textContent = "Reading visible repository file links…";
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

    const id = crypto.randomUUID();
    const key = `snapshot:${id}`;
    await chrome.storage.session.set({ [key]: result.snapshot as RepositorySnapshot });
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
