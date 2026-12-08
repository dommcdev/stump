// Keybinds use opencode's syntax: comma-separated keys, modifiers joined with "+", "none" to disable.
// Override any of these in ~/.config/stump/config.json under "keybinds".
import type { KeyEvent } from "@opentui/core";

export const DEFAULT_KEYBINDS = {
  "app.quit": ["q", "Quit"],
  "app.help": ["?", "Show keybinds"],
  "theme.list": ["shift+t", "Pick a theme"],
  "tree.toggle": ["t", "Show/hide the file tree"],
  "tree.focus": ["tab", "Switch focus between tree and file"],
  "timeline.older": ["left,h", "Older revision"],
  "timeline.newer": ["right,l", "Newer revision"],
  "timeline.oldest": ["home,g", "Oldest revision"],
  "timeline.newest": ["end,shift+g", "Newest revision"],
  "view.down": ["down,j", "Scroll down"],
  "view.up": ["up,k", "Scroll up"],
  "view.half_page_down": ["ctrl+d", "Scroll down half a page"],
  "view.half_page_up": ["ctrl+u", "Scroll up half a page"],
  "view.page_down": ["pagedown,space", "Scroll down a page"],
  "view.page_up": ["pageup", "Scroll up a page"],
  "tree.down": ["down,j", "Tree: next item"],
  "tree.up": ["up,k", "Tree: previous item"],
  "tree.open": ["return,right,l", "Tree: open file / expand folder"],
  "tree.close": ["left,h", "Tree: collapse folder / go to parent"],
} as const satisfies Record<string, readonly [string, string]>;

export type Action = keyof typeof DEFAULT_KEYBINDS;

type Stroke = { name: string; ctrl: boolean; shift: boolean; meta: boolean };

const ALIASES: Record<string, string> = { enter: "return", esc: "escape", pgup: "pageup", pgdown: "pagedown", del: "delete" };

function parseStroke(text: string): Stroke | null {
  const parts = text.trim().split("+");
  if (text.trim() === "+") return { name: "+", ctrl: false, shift: false, meta: false };
  let name = parts.pop()?.trim() ?? "";
  if (!name) return null;
  const mods = new Set(parts.map((p) => p.trim().toLowerCase()));
  let shift = mods.has("shift");
  if (/^[A-Z]$/.test(name)) {
    shift = true;
    name = name.toLowerCase();
  }
  name = ALIASES[name.toLowerCase()] ?? (name.length > 1 ? name.toLowerCase() : name);
  return { name, ctrl: mods.has("ctrl"), shift, meta: mods.has("alt") || mods.has("meta") || mods.has("option") };
}

export function parseBinding(value: string): Stroke[] {
  if (value.trim() === "none" || value.trim() === "") return [];
  return value.split(/,(?!$)/).map(parseStroke).filter((s): s is Stroke => s !== null);
}

export type Keymap = { matches(action: Action, key: KeyEvent): boolean; label(action: Action): string };

export function createKeymap(overrides: Record<string, unknown> = {}): { keymap: Keymap; warnings: string[] } {
  const warnings: string[] = [];
  const table = new Map<Action, Stroke[]>();
  for (const [action, [def]] of Object.entries(DEFAULT_KEYBINDS) as [Action, readonly [string, string]][]) {
    const o = overrides[action];
    table.set(action, parseBinding(typeof o === "string" ? o : o === false ? "none" : def));
  }
  for (const k of Object.keys(overrides)) if (!(k in DEFAULT_KEYBINDS)) warnings.push(`unknown keybind "${k}"`);

  const strokeMatches = (s: Stroke, key: KeyEvent) => {
    if (key.name !== s.name && key.sequence !== s.name) return false;
    if (!!key.ctrl !== s.ctrl || !!key.meta !== s.meta) return false;
    // Shift only matters for letters and named keys; symbols like "?" already imply it.
    const shiftMatters = /^[a-z]$/.test(s.name) || s.name.length > 1;
    return !shiftMatters || !!key.shift === s.shift;
  };

  const show = (s: Stroke) => {
    const pretty: Record<string, string> = { left: "←", right: "→", up: "↑", down: "↓", return: "enter" };
    let n = pretty[s.name] ?? s.name;
    if (s.shift && /^[a-z]$/.test(n)) n = n.toUpperCase();
    else if (s.shift) n = `shift+${n}`;
    return (s.ctrl ? "ctrl+" : "") + (s.meta ? "alt+" : "") + n;
  };

  return {
    warnings,
    keymap: {
      matches: (action, key) => table.get(action)!.some((s) => strokeMatches(s, key)),
      label: (action) => table.get(action)!.map(show).join("/") || "—",
    },
  };
}
