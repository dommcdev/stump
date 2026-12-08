// User config: ~/.config/stump/config.json (or $XDG_CONFIG_HOME/stump/config.json).
//   { "theme": "tokyonight", "mode": "dark", "keybinds": { "timeline.older": "left,h" } }
// Custom themes are opencode-format JSON files in ~/.config/stump/themes/<name>.json.
import { existsSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from "node:fs";
import { homedir } from "node:os";
import { join } from "node:path";

export type Config = {
  theme?: string;
  mode?: "dark" | "light";
  keybinds?: Record<string, string>;
};

export const configDir = join(process.env.XDG_CONFIG_HOME || join(homedir(), ".config"), "stump");
export const configPath = join(configDir, "config.json");

function readJson(path: string): unknown {
  // Allow // comments and trailing commas, like opencode's config files.
  const text = readFileSync(path, "utf8")
    .replace(/("(?:\\.|[^"\\])*")|\/\/[^\n]*|\/\*[\s\S]*?\*\//g, (_, str) => str ?? "")
    .replace(/,(\s*[}\]])/g, "$1");
  return JSON.parse(text);
}

export function loadConfig(): { config: Config; warning?: string } {
  if (!existsSync(configPath)) return { config: {} };
  try {
    const raw = readJson(configPath);
    if (typeof raw !== "object" || raw === null || Array.isArray(raw)) throw new Error("expected a JSON object");
    return { config: raw as Config };
  } catch (e) {
    return { config: {}, warning: `ignoring ${configPath}: ${(e as Error).message}` };
  }
}

/** Remember a setting, keeping everything else in the file as it was. */
export function saveConfig(patch: Partial<Config>) {
  let current: Record<string, unknown> = {};
  try {
    if (existsSync(configPath)) current = readJson(configPath) as Record<string, unknown>;
  } catch {
    return; // don't clobber a file the user is mid-way through editing
  }
  mkdirSync(configDir, { recursive: true });
  writeFileSync(configPath, JSON.stringify({ ...current, ...patch }, null, 2) + "\n");
}

export function loadCustomThemes(): Record<string, unknown> {
  const dir = join(configDir, "themes");
  const themes: Record<string, unknown> = {};
  if (!existsSync(dir)) return themes;
  for (const file of readdirSync(dir)) {
    if (!file.endsWith(".json")) continue;
    try {
      themes[file.slice(0, -5)] = readJson(join(dir, file));
    } catch {
      // skip broken theme files
    }
  }
  return themes;
}
