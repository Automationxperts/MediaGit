import { DEFAULT_SETTINGS, type ExtensionStorage, type GallerySettings } from "./types";

const KEY = "gallerySettings";
const TRANSIENT_KEY = "transientGallerySettings";

export function normalizeSettings(value: unknown): GallerySettings {
  if (!value || typeof value !== "object") return { ...DEFAULT_SETTINGS };
  const candidate = value as Partial<GallerySettings>;
  return {
    theme: candidate.theme === "light" || candidate.theme === "dark" ? candidate.theme : "system",
    density: Number.isInteger(candidate.density)
      ? Math.min(7, Math.max(2, candidate.density as number))
      : DEFAULT_SETTINGS.density,
    includeGifs: typeof candidate.includeGifs === "boolean" ? candidate.includeGifs : true,
    includeVideos: typeof candidate.includeVideos === "boolean" ? candidate.includeVideos : true,
    slideshowInterval: candidate.slideshowInterval === 3 ||
      candidate.slideshowInterval === 8 ||
      candidate.slideshowInterval === 10
      ? candidate.slideshowInterval
      : DEFAULT_SETTINGS.slideshowInterval,
    loopSlideshow: typeof candidate.loopSlideshow === "boolean" ? candidate.loopSlideshow : true,
    remember: typeof candidate.remember === "boolean" ? candidate.remember : true
  };
}

export async function readSettings(
  storage: ExtensionStorage,
  sessionStorage?: ExtensionStorage
): Promise<GallerySettings> {
  const record = await storage.get([KEY]);
  const saved = normalizeSettings(record[KEY]);
  if (saved.remember || !sessionStorage) return saved;
  const transient = await sessionStorage.get([TRANSIENT_KEY]);
  return normalizeSettings(transient[TRANSIENT_KEY] ?? saved);
}

export async function writeSettings(
  storage: ExtensionStorage,
  settings: GallerySettings,
  sessionStorage?: ExtensionStorage
): Promise<void> {
  const normalized = normalizeSettings(settings);
  if (normalized.remember) {
    await storage.set({ [KEY]: normalized });
    await sessionStorage?.remove([TRANSIENT_KEY]);
  } else {
    await sessionStorage?.set({ [TRANSIENT_KEY]: normalized });
    await storage.set({ [KEY]: { remember: false } });
  }
}

export const SETTINGS_KEY = KEY;
export const TRANSIENT_SETTINGS_KEY = TRANSIENT_KEY;
