import { readFileSync, writeFileSync } from "node:fs";

const MANIFESTS = ["manifest.chrome.json", "manifest.firefox.json"];
const VERSION_PATTERN = /^(0|[1-9]\d*)(\.(0|[1-9]\d*)){1,3}$/;
const MAX_VERSION_PART = 65535;

function fail(message) {
  console.error(`error: ${message}`);
  process.exit(1);
}

const args = process.argv.slice(2);
const checkOnly = args[0] === "--check";
const version = checkOnly ? args[1] : args[0];

if (!version) fail("usage: node scripts/stamp-version.mjs [--check] <version>");
if (!VERSION_PATTERN.test(version)) {
  fail(`"${version}" must be 2-4 dot-separated integers without leading zeros`);
}
if (version.split(".").some((part) => Number(part) > MAX_VERSION_PART)) {
  fail(`"${version}" has a component above ${MAX_VERSION_PART}, which Chrome and Firefox reject`);
}

const targets = ["package.json", ...MANIFESTS];
for (const file of targets) {
  const data = JSON.parse(readFileSync(file, "utf8"));
  if (checkOnly) {
    if (data.version !== version) fail(`${file} reports version ${data.version}, expected ${version}`);
    continue;
  }
  writeFileSync(file, `${JSON.stringify({ ...data, version }, null, 2)}\n`);
}

console.log(checkOnly ? `Verified version ${version} in ${targets.join(", ")}` : `Stamped version ${version}`);
