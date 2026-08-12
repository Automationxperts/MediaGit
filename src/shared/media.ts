import type { MediaEntry, MediaKind, Provider } from "./types";

const IMAGE_EXTENSIONS = new Set(["png", "jpg", "jpeg", "gif", "webp", "svg", "avif"]);
const VIDEO_EXTENSIONS = new Set(["mp4", "webm"]);
const CANDIDATE_EXTENSIONS = new Set([
  ...IMAGE_EXTENSIONS,
  ...VIDEO_EXTENSIONS,
  "tif",
  "tiff",
  "bmp",
  "heic",
  "mov",
  "mkv",
  "avi"
]);

export function classifyMedia(filename: string): { kind: MediaKind; extension: string } | null {
  const extension = filename.split(".").pop()?.toLowerCase() ?? "";
  if (!CANDIDATE_EXTENSIONS.has(extension)) return null;
  if (IMAGE_EXTENSIONS.has(extension)) return { kind: "image", extension };
  if (VIDEO_EXTENSIONS.has(extension)) return { kind: "video", extension };
  return { kind: "unsupported", extension };
}

export function validateMediaUrl(value: string, provider: Provider, baseUrl: string): string | null {
  try {
    const url = new URL(value, baseUrl);
    if (url.protocol !== "https:") return null;
    if (url.username || url.password) return null;
    const allowed = provider === "github"
      ? new Set(["github.com", "raw.githubusercontent.com"])
      : new Set(["gitlab.com"]);
    return allowed.has(url.hostname) ? url.href : null;
  } catch {
    return null;
  }
}

export function createMediaEntry(
  name: string,
  path: string,
  href: string,
  provider: Provider,
  baseUrl: string,
  mediaUrl = href
): MediaEntry | null {
  const classification = classifyMedia(name);
  if (!classification) return null;
  const safeHref = validateMediaUrl(href, provider, baseUrl);
  const safeMedia = validateMediaUrl(mediaUrl, provider, baseUrl);
  if (!safeHref || !safeMedia) return null;
  return {
    name,
    path: path.replace(/^\/+|\/+$/g, ""),
    href: safeHref,
    mediaUrl: safeMedia,
    ...classification
  };
}
