import "../styles/base.css";
import "./settings.css";
import { renderProjectBranding } from "../shared/branding";
import { readSettings, writeSettings } from "../shared/settings";
import type { GallerySettings } from "../shared/types";

const form = document.querySelector<HTMLFormElement>("#settings-form")!;
const status = document.querySelector<HTMLElement>("#save-status")!;
const localStorage = chrome.storage.local;
const sessionStorage = chrome.storage.session;

function readForm(): GallerySettings {
  const data = new FormData(form);
  return {
    theme: (data.get("theme") as GallerySettings["theme"]) ?? "system",
    density: Number(data.get("density") ?? 4),
    includeGifs: data.get("includeGifs") === "on",
    includeVideos: data.get("includeVideos") === "on",
    slideshowInterval: Number(data.get("slideshowInterval") ?? 5) as GallerySettings["slideshowInterval"],
    loopSlideshow: data.get("loopSlideshow") === "on",
    remember: data.get("remember") === "on"
  };
}

function updateForm(settings: GallerySettings): void {
  const theme = form.querySelector<HTMLInputElement>(`input[name="theme"][value="${settings.theme}"]`)!;
  theme.checked = true;
  (form.elements.namedItem("density") as HTMLInputElement).value = String(settings.density);
  (form.elements.namedItem("includeGifs") as HTMLInputElement).checked = settings.includeGifs;
  (form.elements.namedItem("includeVideos") as HTMLInputElement).checked = settings.includeVideos;
  (form.elements.namedItem("slideshowInterval") as HTMLSelectElement).value = String(settings.slideshowInterval);
  (form.elements.namedItem("loopSlideshow") as HTMLInputElement).checked = settings.loopSlideshow;
  (form.elements.namedItem("remember") as HTMLInputElement).checked = settings.remember;
  document.documentElement.dataset.theme = settings.theme;
}

async function savePreferences(): Promise<void> {
  try {
    const settings = readForm();
    await writeSettings(localStorage, settings, sessionStorage);
    document.documentElement.dataset.theme = settings.theme;
    status.textContent = settings.remember ? "Preferences saved on this device." : "Preferences will last for this browser session.";
  } catch {
    status.textContent = "Could not save preferences. Check this browser’s extension storage settings.";
  }
}

let saveTimer: number | undefined;
form.addEventListener("input", (event) => {
  const control = event.target;
  if (!(control instanceof HTMLInputElement) || control.type !== "range") {
    void savePreferences();
    return;
  }
  window.clearTimeout(saveTimer);
  saveTimer = window.setTimeout(() => void savePreferences(), 180);
});

form.addEventListener("change", (event) => {
  const control = event.target;
  if (control instanceof HTMLInputElement && control.type === "range") {
    window.clearTimeout(saveTimer);
    void savePreferences();
  }
});

document.querySelector<HTMLButtonElement>("#back-to-gallery")!.addEventListener("click", async () => {
  window.clearTimeout(saveTimer);
  await savePreferences();
  if (history.length > 1) {
    history.back();
    return;
  }
  void chrome.tabs.getCurrent().then((tab) => {
    if (tab?.id !== undefined) return chrome.tabs.remove(tab.id);
    window.close();
  }).catch(() => {
    status.textContent = "Use your browser’s Back button to return to the gallery.";
  });
});

renderProjectBranding(document.querySelector<HTMLElement>("#project-footer")!);
void readSettings(localStorage, sessionStorage).then(updateForm).catch(() => {
  status.textContent = "Could not load preferences. Default settings are active.";
});
