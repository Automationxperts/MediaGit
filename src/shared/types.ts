export type Provider = "github" | "gitlab" | "bitbucket" | "gitea";
export type MediaKind = "image" | "video" | "unsupported";

export interface MediaEntry {
  name: string;
  path: string;
  href: string;
  mediaUrl: string;
  kind: MediaKind;
  extension: string;
}

export interface RepositorySnapshot {
  provider: Provider;
  repository: string;
  branch: string;
  folder: string;
  sourceUrl: string;
  entries: MediaEntry[];
  scanScope?: "folder" | "repository" | "partial-repository";
  scanNotice?: string;
  scannedAt: number;
}

export interface GallerySettings {
  theme: "system" | "light" | "dark";
  density: number;
  includeGifs: boolean;
  includeVideos: boolean;
  slideshowInterval: 3 | 5 | 8 | 10;
  loopSlideshow: boolean;
  remember: boolean;
}

export const DEFAULT_SETTINGS: GallerySettings = {
  theme: "system",
  density: 4,
  includeGifs: true,
  includeVideos: true,
  slideshowInterval: 5,
  loopSlideshow: true,
  remember: true
};

export interface ScanResult {
  ok: boolean;
  snapshot?: RepositorySnapshot;
  error?: string;
}

export interface ExtensionStorage {
  get(keys: string[]): Promise<Record<string, unknown>>;
  set(items: Record<string, unknown>): Promise<void>;
  remove(keys: string[]): Promise<void>;
}
