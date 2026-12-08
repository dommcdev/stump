#!/usr/bin/env bun
/** `bun run release 0.2.0`: bump the version, commit, tag, push and publish a GitHub release.
 * Publishing starts .github/workflows/release.yml, which builds the binaries and attaches them.
 */
import { $ } from "bun";
import { readFile, writeFile } from "node:fs/promises";

const version = process.argv[2]?.replace(/^v/, "");
if (!version || !/^\d+\.\d+\.\d+(-[\w.]+)?$/.test(version)) {
  console.error("Usage: bun run release <version>   (for example 0.2.0)");
  process.exit(1);
}
const tag = `v${version}`;
if ((await $`git status --porcelain`.text()).trim()) throw new Error("Commit or stash your changes first.");
if ((await $`git branch --show-current`.text()).trim() !== "main") throw new Error("Release from main.");
if ((await $`git tag --list ${tag}`.text()).trim()) throw new Error(`${tag} already exists.`);

const pkg = await readFile("package.json", "utf8");
if (!/"version": "[^"]*"/.test(pkg)) throw new Error("No version found in package.json.");
await writeFile("package.json", pkg.replace(/"version": "[^"]*"/, `"version": "${version}"`));

if ((await $`git status --porcelain`.text()).trim()) await $`git commit -am ${`Release ${tag}`}`;
await $`git tag ${tag}`;
await $`git push origin main ${tag}`;
await $`gh release create ${tag} --title ${tag} --generate-notes`;
console.log(`Published ${tag}. Binaries are attached once the Release workflow finishes:`);
console.log((await $`gh repo view --json url -q .url`.text()).trim() + "/actions/workflows/release.yml");
