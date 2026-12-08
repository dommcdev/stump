#!/usr/bin/env bun
import { addDefaultParsers, createCliRenderer, getDataPaths } from "@opentui/core";
import { createRoot } from "@opentui/react";
import { existsSync, realpathSync, statSync } from "node:fs";
import { relative, resolve } from "node:path";
import { configPath, loadConfig } from "./config";
import { currentBranch, repoLog, repoRoot } from "./git";
import { FileHistory } from "./history";
import { createKeymap } from "./keybinds";
import parsers from "./parsers-config";
import { App } from "./ui/App";
import { DEFAULT_THEME, hasTheme, loadThemes } from "./ui/theme";
import pkg from "../package.json" with { type: "json" };

const arg = process.argv[2];
if (arg === "-h" || arg === "--help") {
  console.log(`stump ${pkg.version} — browse a file's git history in the terminal

usage: stump [file | directory]

  stump            browse the repository's tree through time
  stump <file>     open the history of <file>
  stump <dir>      open the tree with <dir> expanded

Config: ${configPath}  (theme, keybinds; press ? in stump for keys)`);
  process.exit(0);
}
if (arg === "-v" || arg === "--version") {
  console.log(pkg.version);
  process.exit(0);
}

const fail = (msg: string): never => {
  console.error(`stump: ${msg}`);
  process.exit(1);
};

let root: string;
let initialPath: string | null = null;
let initialDir: string | null = null;
try {
  const target = resolve(arg ?? ".");
  const isDir = !arg || (existsSync(target) && statSync(target).isDirectory());
  root = await repoRoot(isDir ? target : process.cwd());
  if (isDir) {
    const dir = relative(root, realpathSync(target));
    if (dir) initialDir = dir;
  } else {
    // Validate up front so a bad path fails on the command line, not inside the UI.
    initialPath = (await FileHistory.open(arg!)).path;
  }
} catch (e) {
  fail((e as Error).message);
}

const [branch, commits] = await Promise.all([currentBranch(root!), repoLog(root!)]);

const { config, warning } = loadConfig();
const { keymap, warnings } = createKeymap(config.keybinds ?? {});
const themes = loadThemes();
const theme = config.theme && hasTheme(config.theme) ? config.theme : DEFAULT_THEME;
const notices = [warning, ...warnings, config.theme && !hasTheme(config.theme) ? `unknown theme "${config.theme}"` : undefined].filter(Boolean);

// Grammars download on first use into ~/.local/share/stump/tree-sitter; offline → plain text.
getDataPaths().appName = "stump";
addDefaultParsers(parsers.parsers);

const renderer = await createCliRenderer({ exitOnCtrlC: true });
const mode = config.mode ?? (await renderer.waitForThemeMode(300)) ?? "dark";
createRoot(renderer).render(
  <App
    root={root!}
    branch={branch}
    commits={commits}
    initialPath={initialPath}
    initialDir={initialDir}
    keymap={keymap}
    themes={themes}
    theme={theme}
    mode={mode}
    notice={notices[0]}
  />,
);
