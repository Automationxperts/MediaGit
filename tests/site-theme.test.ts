import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { JSDOM } from "jsdom";
import { describe, expect, it, vi } from "vitest";

const themeScript = readFileSync(resolve(process.cwd(), "docs/site.js"), "utf8");

function createSite(systemIsDark: boolean): JSDOM {
  const dom = new JSDOM(`
    <html data-theme="system">
      <head><meta name="theme-color" content="#f1f4f4"></head>
      <body>
        <select id="theme-select">
          <option value="system">System</option>
          <option value="light">Light</option>
          <option value="dark">Dark</option>
        </select>
        <span id="theme-status"></span>
      </body>
    </html>
  `, { url: "https://mediagit.test/", runScripts: "outside-only" });
  const preference = {
    matches: systemIsDark,
    addEventListener: vi.fn()
  };
  Object.defineProperty(dom.window, "matchMedia", { value: vi.fn(() => preference) });
  return dom;
}

describe("project website theme control", () => {
  it("defaults to the system preference and saves explicit theme choices locally", () => {
    const dom = createSite(true);
    dom.window.eval(themeScript);
    const root = dom.window.document.documentElement;
    const themeSelect = dom.window.document.querySelector<HTMLSelectElement>("#theme-select")!;
    const themeColor = dom.window.document.querySelector<HTMLMetaElement>('meta[name="theme-color"]')!;

    expect(root.dataset.theme).toBe("system");
    expect(themeSelect.value).toBe("system");
    expect(themeColor.content).toBe("#121b21");

    themeSelect.value = "light";
    themeSelect.dispatchEvent(new dom.window.Event("change"));
    expect(root.dataset.theme).toBe("light");
    expect(dom.window.localStorage.getItem("mediagit-site-theme")).toBe("light");
    expect(themeColor.content).toBe("#f1f4f4");
    dom.window.close();
  });

  it("restores a saved theme instead of overriding it with the OS preference", () => {
    const dom = createSite(true);
    dom.window.localStorage.setItem("mediagit-site-theme", "dark");
    dom.window.eval(themeScript);

    expect(dom.window.document.documentElement.dataset.theme).toBe("dark");
    expect(dom.window.document.querySelector<HTMLSelectElement>("#theme-select")!.value).toBe("dark");
    expect(dom.window.document.querySelector<HTMLMetaElement>('meta[name="theme-color"]')!.content).toBe("#121b21");
    dom.window.close();
  });
});
