import "../styles/base.css";
import "./gallery.css";
import { renderProjectBranding } from "../shared/branding";
import { validateMediaUrl } from "../shared/media";
import { getPageWindow } from "../shared/pagination";
import { getNextSlideIndex } from "../shared/slideshow";
import {
  readSettings,
  SETTINGS_KEY,
  TRANSIENT_SETTINGS_KEY,
  writeSettings
} from "../shared/settings";
import type { GallerySettings, MediaEntry, Provider, RepositorySnapshot } from "../shared/types";

const PROVIDER_LABELS: Record<Provider, string> = {
  github: "GitHub repository",
  gitlab: "GitLab project",
  bitbucket: "Bitbucket repository",
  gitea: "Gitea repository"
};

const params = new URLSearchParams(location.search);
const snapshotId = params.get("id");
const snapshotStorage = chrome.storage.session;
const settingsStorage = chrome.storage.local;
const repoTitle = document.querySelector<HTMLHeadingElement>("#repo-title")!;
const repoProvider = document.querySelector<HTMLParagraphElement>("#repo-provider")!;
const repoLocation = document.querySelector<HTMLParagraphElement>("#repo-location")!;
const scopeLabel = document.querySelector<HTMLElement>("#scope-label")!;
const scanNotice = document.querySelector<HTMLElement>("#scan-notice")!;
const returnLink = document.querySelector<HTMLAnchorElement>("#return-link")!;
const state = document.querySelector<HTMLElement>("#gallery-state")!;
const grid = document.querySelector<HTMLElement>("#media-grid")!;
const count = document.querySelector<HTMLElement>("#result-count")!;
const searchInput = document.querySelector<HTMLInputElement>("#search")!;
const typeFilter = document.querySelector<HTMLSelectElement>("#type-filter")!;
const densityInput = document.querySelector<HTMLInputElement>("#density")!;
const pageSizeControl = document.querySelector<HTMLLabelElement>("#page-size-control")!;
const pageSizeSelect = document.querySelector<HTMLSelectElement>("#page-size")!;
const pagination = document.querySelector<HTMLElement>("#gallery-pagination")!;
const previousPageButton = document.querySelector<HTMLButtonElement>("#previous-page")!;
const nextPageButton = document.querySelector<HTMLButtonElement>("#next-page")!;
const pageStatus = document.querySelector<HTMLElement>("#page-status")!;
const startSlideshowButton = document.querySelector<HTMLButtonElement>("#start-slideshow")!;
const dialog = document.querySelector<HTMLDialogElement>("#lightbox")!;
const lightboxContent = document.querySelector<HTMLElement>("#lightbox-content")!;
const lightboxTitle = document.querySelector<HTMLElement>("#lightbox-title")!;
const lightboxPath = document.querySelector<HTMLElement>("#lightbox-path")!;
const previousButton = document.querySelector<HTMLButtonElement>("#previous")!;
const nextButton = document.querySelector<HTMLButtonElement>("#next")!;
const slideshowToggle = document.querySelector<HTMLButtonElement>("#toggle-slideshow")!;
const slideshowLabel = document.querySelector<HTMLElement>("#slideshow-label")!;
const slideshowStatus = document.querySelector<HTMLElement>("#slideshow-status")!;
const fullscreenButton = document.querySelector<HTMLButtonElement>("#toggle-fullscreen")!;
let snapshot: RepositorySnapshot | null = null;
let settings: GallerySettings;
let matchingEntries: MediaEntry[] = [];
let visibleEntries: MediaEntry[] = [];
let currentPage = 1;
let currentIndex = -1;
let slideshowTimer: number | undefined;
let slideshowRunning = false;
let selectedPageSize = pageSizeSelect.value;
const LARGE_GALLERY_WARNING_THRESHOLD = 1000;

function setTheme(theme: GallerySettings["theme"]): void {
  document.documentElement.dataset.theme = theme;
}

function makeLink(href: string, label: string, className = "file-link"): HTMLAnchorElement {
  const link = document.createElement("a");
  link.className = className;
  const safeHref = snapshot && validateMediaUrl(href, snapshot.provider, snapshot.sourceUrl);
  if (safeHref) {
    link.href = safeHref;
  } else {
    link.setAttribute("aria-disabled", "true");
    link.tabIndex = -1;
  }
  link.textContent = label;
  link.target = "_blank";
  link.rel = "noopener noreferrer";
  return link;
}

function placeholder(message: string): HTMLDivElement {
  const element = document.createElement("div");
  element.className = "preview-placeholder";
  element.textContent = message;
  return element;
}

function setState(title: string, message: string, href?: string): void {
  state.replaceChildren();
  const heading = document.createElement("h2");
  heading.textContent = title;
  const detail = document.createElement("p");
  detail.textContent = message;
  state.append(heading, detail);
  if (href && snapshot) {
    const safeHref = validateMediaUrl(href, snapshot.provider, snapshot.sourceUrl);
    if (safeHref) state.append(makeLink(safeHref, "Return to repository"));
  }
  state.hidden = false;
}

function allowed(entry: MediaEntry): boolean {
  if (!settings.includeGifs && entry.extension === "gif") return false;
  if (!settings.includeVideos && entry.kind === "video") return false;
  return true;
}

function filteredEntries(): MediaEntry[] {
  const query = searchInput.value.trim().toLocaleLowerCase();
  const type = typeFilter.value;
  return (snapshot?.entries ?? []).filter((entry) => {
    if (!allowed(entry)) return false;
    if (type !== "all" && entry.kind !== type) return false;
    return !query || entry.name.toLocaleLowerCase().includes(query);
  });
}

function makeCard(entry: MediaEntry, index: number): HTMLElement {
  const card = document.createElement("article");
  card.className = `media-card media-${entry.kind}`;
  const openButton = document.createElement("button");
  openButton.className = "media-preview";
  openButton.type = "button";
  openButton.setAttribute("aria-label", `Preview ${entry.name}`);

  if (entry.kind === "image") {
    const image = document.createElement("img");
    const safeUrl = snapshot && validateMediaUrl(entry.mediaUrl, snapshot.provider, snapshot.sourceUrl);
    if (safeUrl) {
      image.src = safeUrl;
    } else {
      image.alt = "";
      openButton.append(placeholder("Unsafe media URL"));
    }
    image.alt = entry.name;
    image.loading = "lazy";
    image.decoding = "async";
    image.addEventListener("error", () => {
      image.remove();
      openButton.append(placeholder("Preview unavailable"));
    }, { once: true });
    if (safeUrl) openButton.append(image);
  } else {
    const preview = placeholder(entry.kind === "video" ? "▶  Video" : `Unsupported ${entry.extension.toUpperCase()}`);
    openButton.append(preview);
  }
  openButton.addEventListener("click", () => openPreview(index));
  const caption = document.createElement("div");
  caption.className = "media-caption";
  const name = document.createElement("span");
  name.className = "file-name";
  name.textContent = entry.name;
  name.title = entry.name;
  caption.append(name);
  if (entry.kind === "unsupported" || entry.kind === "video") {
    const openFile = makeLink(entry.href, "Open file", "open-file-link");
    openFile.setAttribute("aria-label", `Open ${entry.name} on ${snapshot?.provider}`);
    caption.append(openFile);
  }
  const path = document.createElement("p");
  path.className = "file-path";
  path.textContent = entry.path ? `${entry.path}/${entry.name}` : entry.name;
  card.append(openButton, caption, path);
  return card;
}

function render(): void {
  if (!snapshot) return;
  matchingEntries = filteredEntries();
  const total = matchingEntries.length;
  const window = getPageWindow(
    total,
    pageSizeSelect.value === "all" ? "all" : Number(pageSizeSelect.value),
    currentPage
  );
  currentPage = window.page;
  visibleEntries = matchingEntries.slice(window.start, window.end);
  grid.replaceChildren();
  grid.style.setProperty("--columns", densityInput.value);
  pageSizeControl.hidden = total <= 30;
  pagination.hidden = window.pageCount <= 1;
  previousPageButton.disabled = currentPage <= 1;
  nextPageButton.disabled = currentPage >= window.pageCount;
  pageStatus.textContent = `Page ${currentPage} of ${window.pageCount}`;
  count.textContent = total > 30
    ? `Showing ${window.start + 1}–${window.end} of ${total} files`
    : `${total} ${total === 1 ? "file" : "files"}`;
  if (visibleEntries.length) {
    state.hidden = true;
    visibleEntries.forEach((entry, index) => grid.append(makeCard(entry, window.start + index)));
  } else {
    grid.replaceChildren();
    const hasEntries = snapshot.entries.length > 0;
    const repositoryScope = snapshot.scanScope === "repository";
    const partialRepositoryScope = snapshot.scanScope === "partial-repository";
    setState(
      hasEntries
        ? "No files match these filters"
        : repositoryScope
          ? "No media files in this repository"
          : partialRepositoryScope
            ? "No media files in the available repository results"
            : "No media files in this folder",
      hasEntries
        ? "Try another filename or media type, or include GIFs and video in settings."
        : repositoryScope
          ? "No supported image or video files were found in the repository."
          : partialRepositoryScope
            ? "No supported media files were found in the available results. The scan notice explains why the listing may be incomplete."
          : "This gallery reads links rendered in the current repository folder. Open a folder containing media files and scan again.",
      snapshot.sourceUrl
    );
  }
  updateSlideshowControls();
}

function previewIndices(): number[] {
  return matchingEntries.flatMap((entry, index) => entry.kind === "unsupported" ? [] : [index]);
}

function updateSlideshowControls(): void {
  const canPlay = previewIndices().length > 0;
  startSlideshowButton.disabled = !canPlay;
  startSlideshowButton.textContent = slideshowRunning ? "Pause slideshow" : "Start slideshow";
  slideshowToggle.disabled = !canPlay;
  slideshowToggle.setAttribute("aria-pressed", String(slideshowRunning));
  slideshowLabel.textContent = slideshowRunning ? "Pause" : "Play";
  const fullscreen = document.fullscreenElement !== null;
  document.documentElement.dataset.mediaFullscreen = String(fullscreen);
  fullscreenButton.setAttribute("aria-label", fullscreen ? "Exit fullscreen" : "Enter fullscreen");
  fullscreenButton.title = fullscreen ? "Exit fullscreen" : "Enter fullscreen";
  fullscreenButton.disabled = !matchingEntries[currentIndex] ||
    matchingEntries[currentIndex].kind === "unsupported";
  previousButton.disabled = matchingEntries.length < 2;
  nextButton.disabled = matchingEntries.length < 2;
}

function stopSlideshow(message = ""): void {
  if (slideshowTimer !== undefined) window.clearTimeout(slideshowTimer);
  slideshowTimer = undefined;
  slideshowRunning = false;
  slideshowStatus.textContent = message;
  updateSlideshowControls();
}

function scheduleSlideshow(): void {
  if (slideshowTimer !== undefined) window.clearTimeout(slideshowTimer);
  slideshowTimer = undefined;
  if (!slideshowRunning) return;
  slideshowStatus.textContent = `Changing every ${settings.slideshowInterval} seconds`;
  slideshowTimer = window.setTimeout(() => advancePreview(1), settings.slideshowInterval * 1000);
}

function advancePreview(offset: number): void {
  if (currentIndex < 0 || !matchingEntries.length) return;
  const indices = slideshowRunning ? previewIndices() : matchingEntries.map((_, index) => index);
  const shouldLoop = slideshowRunning ? settings.loopSlideshow : true;
  const nextIndex = getNextSlideIndex(
    indices,
    currentIndex,
    offset < 0 ? -1 : 1,
    shouldLoop
  );
  if (nextIndex === null) {
    if (slideshowRunning) stopSlideshow(offset > 0 ? "Slideshow finished" : "Beginning of slideshow");
    return;
  }
  if (nextIndex !== undefined) openPreview(nextIndex);
}

function toggleSlideshow(): void {
  if (slideshowRunning) {
    stopSlideshow("Slideshow paused");
    return;
  }
  const indices = previewIndices();
  if (!indices.length) {
    slideshowStatus.textContent = "There are no previewable images or videos in this view.";
    return;
  }
  const startIndex = dialog.open && indices.includes(currentIndex) ? currentIndex : indices[0];
  slideshowRunning = true;
  openPreview(startIndex);
}

async function toggleFullscreen(): Promise<void> {
  try {
    if (document.fullscreenElement) {
      await document.exitFullscreen();
    } else {
      await document.documentElement.requestFullscreen({ navigationUI: "hide" });
    }
  } catch (error) {
    const reason = error instanceof Error ? error.message : "request denied";
    slideshowStatus.textContent = `Fullscreen was blocked by the browser: ${reason}`;
  }
}

function openPreview(index: number): void {
  if (!snapshot || !matchingEntries.length) return;
  currentIndex = (index + matchingEntries.length) % matchingEntries.length;
  const entry = matchingEntries[currentIndex];
  lightboxContent.replaceChildren();
  lightboxTitle.textContent = entry.name;
  lightboxPath.textContent = entry.path ? `${entry.path}/${entry.name}` : entry.name;
  const safeUrl = validateMediaUrl(entry.mediaUrl, snapshot.provider, snapshot.sourceUrl);
  if (!safeUrl || entry.kind === "unsupported") {
    lightboxContent.append(placeholder("This format cannot be previewed in the gallery."));
    lightboxContent.append(makeLink(entry.href, "Open file on repository"));
  } else if (entry.kind === "image") {
    const image = document.createElement("img");
    image.src = safeUrl;
    image.alt = entry.name;
    image.addEventListener("error", () => {
      lightboxContent.replaceChildren(
        placeholder("The browser could not load this image. You can open the file in the repository."),
        makeLink(entry.href, "Open file on repository")
      );
    }, { once: true });
    lightboxContent.append(image);
  } else {
    const video = document.createElement("video");
    video.controls = true;
    video.preload = "none";
    video.src = safeUrl;
    video.setAttribute("aria-label", entry.name);
    const sourceLink = makeLink(entry.href, "Open or download video");
    lightboxContent.append(video, sourceLink);
    video.addEventListener("error", () => {
      lightboxContent.replaceChildren(
        placeholder("This video could not be played here. Use the repository link to open or download it."),
        makeLink(entry.href, "Open or download video")
      );
    }, { once: true });
  }
  if (!dialog.open) {
    dialog.showModal();
    document.querySelector<HTMLButtonElement>("#close-lightbox")?.focus();
  }
  updateSlideshowControls();
  scheduleSlideshow();
}

function movePreview(offset: number): void {
  advancePreview(offset);
}

function initializeSnapshot(value: RepositorySnapshot): boolean {
  if (!value || !(value.provider in PROVIDER_LABELS) || !Array.isArray(value.entries)) return false;
  const sourceUrl = validateMediaUrl(value.sourceUrl, value.provider, value.sourceUrl);
  if (!sourceUrl) return false;
  snapshot = { ...value, sourceUrl };
  repoTitle.textContent = snapshot.repository;
  repoProvider.textContent = PROVIDER_LABELS[snapshot.provider];
  const scanScope = snapshot.scanScope ?? "folder";
  repoLocation.textContent = [
    snapshot.branch,
    scanScope === "repository" ? "All folders" : scanScope === "partial-repository" ? "Repository (partial)" : snapshot.folder
  ].filter(Boolean).join(" / ");
  scopeLabel.textContent = scanScope === "repository"
    ? "All media in this repository"
    : scanScope === "partial-repository"
      ? "Partial repository results"
      : "Files visible in this folder only";
  scanNotice.textContent = snapshot.scanNotice ?? "";
  scanNotice.hidden = !snapshot.scanNotice;
  returnLink.href = sourceUrl;
  returnLink.target = "_blank";
  returnLink.rel = "noopener noreferrer";
  return true;
}

async function initialize(): Promise<void> {
  if (!snapshotId) {
    setTheme("system");
    setState("Gallery snapshot missing", "Return to the repository and open the gallery again.");
    grid.hidden = true;
    return;
  }
  try {
    const [snapshotRecord, loadedSettings] = await Promise.all([
      snapshotStorage.get([`snapshot:${snapshotId}`]),
      readSettings(settingsStorage, snapshotStorage)
    ]);
    settings = loadedSettings;
    setTheme(settings.theme);
    densityInput.value = String(settings.density);
    const savedSnapshot = snapshotRecord[`snapshot:${snapshotId}`] as RepositorySnapshot | undefined;
    if (!savedSnapshot || !initializeSnapshot(savedSnapshot)) {
      grid.hidden = true;
      setState("Gallery snapshot expired", "Return to the repository and open the gallery again.");
      return;
    }
    render();
    renderProjectBranding(document.querySelector<HTMLElement>("#project-footer")!);
  } catch {
    grid.hidden = true;
    setState("Gallery could not be loaded", "Extension storage was unavailable. Reopen the gallery from the repository.");
  }
}

function updateFromSettings(nextSettings: GallerySettings): void {
  const intervalChanged = settings?.slideshowInterval !== nextSettings.slideshowInterval;
  const filtersChanged = settings && (
    settings.includeGifs !== nextSettings.includeGifs ||
    settings.includeVideos !== nextSettings.includeVideos
  );
  if (filtersChanged) {
    stopSlideshow();
    if (dialog.open) dialog.close();
    currentIndex = -1;
    currentPage = 1;
  }
  settings = nextSettings;
  setTheme(settings.theme);
  densityInput.value = String(settings.density);
  if (snapshot) render();
  if (slideshowRunning && intervalChanged) scheduleSlideshow();
}

searchInput.addEventListener("input", () => {
  stopSlideshow();
  if (dialog.open) dialog.close();
  currentIndex = -1;
  currentPage = 1;
  render();
});
typeFilter.addEventListener("change", () => {
  stopSlideshow();
  if (dialog.open) dialog.close();
  currentIndex = -1;
  currentPage = 1;
  render();
});
pageSizeSelect.addEventListener("change", () => {
  const requestedPageSize = pageSizeSelect.value;
  if (
    requestedPageSize === "all" &&
    matchingEntries.length > LARGE_GALLERY_WARNING_THRESHOLD &&
    !window.confirm(
      `This folder has ${matchingEntries.length.toLocaleString()} matching files. Showing all of them may slow down your browser. Continue?`
    )
  ) {
    pageSizeSelect.value = selectedPageSize;
    return;
  }
  selectedPageSize = requestedPageSize;
  currentPage = 1;
  render();
});
previousPageButton.addEventListener("click", () => {
  if (currentPage > 1) {
    currentPage -= 1;
    render();
  }
});
nextPageButton.addEventListener("click", () => {
  const window = getPageWindow(
    matchingEntries.length,
    pageSizeSelect.value === "all" ? "all" : Number(pageSizeSelect.value),
    currentPage
  );
  if (currentPage < window.pageCount) {
    currentPage += 1;
    render();
  }
});
densityInput.addEventListener("input", () => {
  if (!settings) return;
  settings.density = Number(densityInput.value);
  void writeSettings(settingsStorage, settings, snapshotStorage).catch(() => {
    setState("Preference not saved", "The grid size changed for this gallery but could not be saved to extension storage.");
  });
  render();
});
document.querySelector<HTMLButtonElement>("#close-lightbox")!.addEventListener("click", () => dialog.close());
previousButton.addEventListener("click", () => movePreview(-1));
nextButton.addEventListener("click", () => movePreview(1));
startSlideshowButton.addEventListener("click", toggleSlideshow);
slideshowToggle.addEventListener("click", toggleSlideshow);
fullscreenButton.addEventListener("click", () => void toggleFullscreen());
document.addEventListener("fullscreenchange", updateSlideshowControls);
dialog.addEventListener("close", () => {
  stopSlideshow();
  if (document.fullscreenElement) void document.exitFullscreen();
});
dialog.addEventListener("click", (event) => {
  if (event.target === dialog) dialog.close();
});
document.addEventListener("keydown", (event) => {
  if (!dialog.open) return;
  if (event.target instanceof HTMLVideoElement &&
      (event.key === "ArrowLeft" || event.key === "ArrowRight")) return;
  if (event.key === "ArrowLeft") {
    event.preventDefault();
    movePreview(-1);
  } else if (event.key === "ArrowRight") {
    event.preventDefault();
    movePreview(1);
  } else if (event.code === "Space" && !(event.target instanceof HTMLButtonElement) &&
      !(event.target instanceof HTMLVideoElement)) {
    event.preventDefault();
    toggleSlideshow();
  } else if (event.key.toLowerCase() === "f" && !(event.target instanceof HTMLButtonElement)) {
    event.preventDefault();
    void toggleFullscreen();
  }
});

chrome.storage.onChanged.addListener((changes, area) => {
  const changedSettings = area === "local" && SETTINGS_KEY in changes;
  const changedTransient = area === "session" && TRANSIENT_SETTINGS_KEY in changes;
  if (!changedSettings && !changedTransient) return;
  void readSettings(settingsStorage, snapshotStorage)
    .then(updateFromSettings)
    .catch(() => setState("Preference update failed", "The saved gallery settings could not be read."));
});

window.addEventListener("pageshow", () => {
  if (!snapshot) return;
  void readSettings(settingsStorage, snapshotStorage).then(updateFromSettings).catch(() => {
    setState("Preference update failed", "The saved gallery settings could not be read.");
  });
});

renderProjectBranding(document.querySelector<HTMLElement>("#project-footer")!);
void initialize();
