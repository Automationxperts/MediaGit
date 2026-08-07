import { mkdir, readFile, rm, writeFile } from "node:fs/promises";
import { resolve } from "node:path";
import { build } from "vite";

const target = process.argv[2];
if (!["chrome", "firefox"].includes(target)) {
  throw new Error("Choose a build target: chrome or firefox.");
}

const outDir = resolve(process.cwd(), `${target}-extension`);
await rm(outDir, { recursive: true, force: true });
await mkdir(outDir, { recursive: true });
await build({
  configFile: "vite.config.ts",
  root: resolve(process.cwd(), "src"),
  build: { outDir, emptyOutDir: true }
});
await build({
  configFile: false,
  root: process.cwd(),
  build: {
    outDir,
    emptyOutDir: false,
    rollupOptions: {
      input: "src/content/scan.ts",
      output: { format: "iife", name: "RepositoryGalleryScan", entryFileNames: "scan.js" }
    }
  }
});
const manifest = await readFile(`manifest.${target}.json`, "utf8");
await writeFile(resolve(outDir, "manifest.json"), manifest);
console.log(`Built ${target} extension in ${outDir}`);
