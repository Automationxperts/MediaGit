import { describe, expect, it } from "vitest";
import { normalizeSettings, readSettings, writeSettings } from "../src/shared/settings";
import type { ExtensionStorage } from "../src/shared/types";

class MemoryStorage implements ExtensionStorage {
  data: Record<string, unknown> = {};
  async get(keys: string[]) {
    return Object.fromEntries(keys.filter((key) => key in this.data).map((key) => [key, this.data[key]]));
  }
  async set(items: Record<string, unknown>) {
    Object.assign(this.data, items);
  }
  async remove(keys: string[]) {
    for (const key of keys) delete this.data[key];
  }
}

describe("gallery settings", () => {
  it("returns defaults for missing or invalid values and clamps grid density", () => {
    expect(normalizeSettings(null)).toMatchObject({
      theme: "system", density: 4, includeGifs: true, includeVideos: true,
      slideshowInterval: 5, loopSlideshow: true, remember: true
    });
    expect(normalizeSettings({
      theme: "sepia", density: 20, includeGifs: false, slideshowInterval: 6, loopSlideshow: false
    })).toMatchObject({
      theme: "system", density: 7, includeGifs: false, includeVideos: true,
      slideshowInterval: 5, loopSlideshow: false
    });
    expect(normalizeSettings({ density: 1 }).density).toBe(2);
  });

  it("persists choices locally and clears customized choices when remembering is disabled", async () => {
    const storage = new MemoryStorage();
    const session = new MemoryStorage();
    const customized = {
      theme: "dark" as const, density: 6, includeGifs: false, includeVideos: false,
      slideshowInterval: 8 as const, loopSlideshow: false, remember: true
    };
    await writeSettings(storage, customized, session);
    expect((await readSettings(storage, session)).theme).toBe("dark");
    await writeSettings(storage, { ...customized, remember: false }, session);
    expect(await readSettings(storage, session)).toMatchObject({
      theme: "dark", density: 6, includeGifs: false, includeVideos: false,
      slideshowInterval: 8, loopSlideshow: false, remember: false
    });
    expect(await readSettings(storage)).toMatchObject({
      theme: "system", density: 4, includeGifs: true, includeVideos: true,
      slideshowInterval: 5, loopSlideshow: true, remember: false
    });
  });
});
