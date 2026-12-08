// Themes use opencode's JSON format (https://opencode.ai/docs/themes): `defs` names colors,
// `theme` maps semantic keys to a color, a def name, an ANSI number, or { dark, light }.
import { pathToFiletype, RGBA, SyntaxStyle, type ThemeTokenStyle } from "@opentui/core";
import { createContext, useContext } from "react";
import { loadCustomThemes } from "../config";
import { BUILTIN_THEMES } from "../themes";

export type Mode = "dark" | "light";
type ColorValue = string | number | { dark: ColorValue; light: ColorValue };
type ThemeJson = { defs?: Record<string, ColorValue>; theme: Record<string, ColorValue> };

export const DEFAULT_THEME = "stump";

let allThemes: Record<string, ThemeJson> = {};

/** Built-in themes plus ~/.config/stump/themes/*.json (custom files win). */
export function loadThemes() {
  const custom = loadCustomThemes();
  const valid = (t: unknown): t is ThemeJson => typeof t === "object" && t !== null && "theme" in t;
  allThemes = Object.fromEntries(Object.entries({ ...BUILTIN_THEMES, ...custom }).filter(([, t]) => valid(t))) as Record<string, ThemeJson>;
  return Object.keys(allThemes).sort((a, b) => (a === DEFAULT_THEME ? -1 : b === DEFAULT_THEME ? 1 : a.localeCompare(b)));
}

export const hasTheme = (name: string) => name in allThemes;

function ansi(code: number): RGBA {
  const base = ["#000000", "#800000", "#008000", "#808000", "#000080", "#800080", "#008080", "#c0c0c0",
    "#808080", "#ff0000", "#00ff00", "#ffff00", "#0000ff", "#ff00ff", "#00ffff", "#ffffff"];
  if (code < 16) return RGBA.fromHex(base[code]!);
  if (code < 232) {
    const i = code - 16;
    const v = (x: number) => (x === 0 ? 0 : x * 40 + 55);
    return RGBA.fromInts(v(Math.floor(i / 36)), v(Math.floor(i / 6) % 6), v(i % 6));
  }
  const g = (code - 232) * 10 + 8;
  return RGBA.fromInts(g, g, g);
}

function resolver(json: ThemeJson, mode: Mode) {
  const defs = json.defs ?? {};
  const resolve = (c: ColorValue, depth = 0): RGBA => {
    if (depth > 16) throw new Error("color reference loop");
    if (typeof c === "number") return ansi(c);
    if (typeof c === "object") return resolve(c[mode], depth + 1);
    if (c === "transparent" || c === "none") return RGBA.fromInts(0, 0, 0, 0);
    if (c.startsWith("#")) return RGBA.fromHex(c);
    const next = defs[c] ?? json.theme[c];
    if (next === undefined) throw new Error(`unknown color "${c}"`);
    return resolve(next, depth + 1);
  };
  return (key: string, fallback: string): RGBA => {
    const v = json.theme[key];
    if (v === undefined) return key === fallback ? RGBA.fromHex("#808080") : resolve(json.theme[fallback] ?? "#808080");
    try {
      return resolve(v);
    } catch {
      return RGBA.fromHex("#808080");
    }
  };
}

export type Palette = ReturnType<typeof resolvePalette>;

export function resolvePalette(name: string, mode: Mode) {
  const json = allThemes[name] ?? allThemes[DEFAULT_THEME]!;
  const c = resolver(json, mode);
  const p = {
    bg: c("background", "background"),
    panel: c("backgroundPanel", "background"),
    element: c("backgroundElement", "backgroundPanel"),
    fg: c("text", "text"),
    dim: c("textMuted", "text"),
    border: c("border", "textMuted"),
    borderSubtle: c("borderSubtle", "border"),
    accent: c("primary", "text"),
    secondary: c("secondary", "primary"),
    add: c("diffAdded", "success"),
    addBg: c("diffAddedBg", "backgroundPanel"),
    addGutterBg: c("diffAddedLineNumberBg", "diffAddedBg"),
    del: c("diffRemoved", "error"),
    warn: c("warning", "text"),
    error: c("error", "text"),
    lineNumber: c("textMuted", "text"),
    syntax: [] as ThemeTokenStyle[],
  };
  p.syntax = syntaxRules(c, p);
  return p;
}

// Tree-sitter scopes → theme colors, following opencode's mapping.
function syntaxRules(c: ReturnType<typeof resolver>, p: Omit<Palette, "syntax">): ThemeTokenStyle[] {
  const s = (key: string) => c(key, "text");
  const rule = (scope: string[], foreground: RGBA, style: Omit<ThemeTokenStyle["style"], "foreground"> = {}) => ({
    scope,
    style: { foreground, ...style },
  });
  const keyword = s("syntaxKeyword");
  return [
    rule(["default"], p.fg),
    rule(["comment", "comment.documentation"], s("syntaxComment"), { italic: true }),
    rule(["string", "symbol", "character.special", "character"], s("syntaxString")),
    rule(["number", "boolean", "constant", "float"], s("syntaxNumber")),
    rule(["keyword.return", "keyword.conditional", "keyword.repeat", "keyword.coroutine"], keyword, { italic: true }),
    rule(["keyword.type"], s("syntaxType"), { bold: true, italic: true }),
    rule(["keyword.function", "function.method"], s("syntaxFunction")),
    rule(["keyword"], keyword, { italic: true }),
    rule(["keyword.import", "string.escape", "string.regexp", "tag.attribute", "keyword.export"], keyword),
    rule(["operator", "keyword.operator", "punctuation.delimiter", "keyword.conditional.ternary"], s("syntaxOperator")),
    rule(["variable", "variable.parameter", "function.method.call", "function.call", "property", "parameter", "field"], s("syntaxVariable")),
    rule(["variable.member", "function", "constructor"], s("syntaxFunction")),
    rule(["type", "module", "class", "namespace"], s("syntaxType")),
    rule(["type.definition"], s("syntaxType"), { bold: true }),
    rule(["punctuation", "punctuation.bracket"], s("syntaxPunctuation")),
    rule(["variable.builtin", "type.builtin", "function.builtin", "module.builtin", "constant.builtin", "variable.super"], p.error),
    rule(["keyword.directive", "keyword.modifier", "keyword.exception"], keyword, { italic: true }),
    rule(["punctuation.special", "tag.delimiter"], s("syntaxOperator")),
    rule(["markup.heading", "markup.heading.2", "markup.heading.3", "markup.heading.4", "markup.heading.5", "markup.heading.6"], s("markdownHeading"), { bold: true }),
    rule(["markup.heading.1"], s("markdownHeading"), { bold: true, underline: true }),
    rule(["markup.bold", "markup.strong"], s("markdownStrong"), { bold: true }),
    rule(["markup.italic"], s("markdownEmph"), { italic: true }),
    rule(["markup.list"], s("markdownListItem")),
    rule(["markup.quote"], s("markdownBlockQuote"), { italic: true }),
    rule(["markup.raw", "markup.raw.block", "markup.raw.inline"], s("markdownCode")),
    rule(["markup.link", "markup.link.url", "string.special", "string.special.url"], s("markdownLink"), { underline: true }),
    rule(["markup.link.label", "label"], s("markdownLinkText")),
    rule(["comment.error"], p.error, { italic: true, bold: true }),
    rule(["comment.warning"], p.warn, { italic: true, bold: true }),
    rule(["comment.todo", "comment.note"], c("info", "text"), { italic: true, bold: true }),
    rule(["attribute", "annotation"], p.warn),
    rule(["tag"], p.error),
    rule(["markup.strikethrough", "markup.list.unchecked", "debug"], p.dim),
    rule(["markup.list.checked"], c("success", "text")),
    rule(["diff.plus"], p.add),
    rule(["diff.minus"], p.del),
  ];
}

export const createSyntaxStyle = (p: Palette) => SyntaxStyle.fromTheme(p.syntax);

export const ThemeContext = createContext<Palette>(null as unknown as Palette);
export const useTheme = () => useContext(ThemeContext);

// Extensions OpenTUI doesn't map but parsers-config.ts has grammars for.
const EXTRA_FILETYPES: Record<string, string> = { nix: "nix", tf: "hcl", tfvars: "hcl", hcl: "hcl" };

/** Tree-sitter filetype for a path. Unknown or unavailable grammars fall back to plain text. */
export function filetypeFor(path: string): string | undefined {
  return pathToFiletype(path) ?? EXTRA_FILETYPES[path.split(".").pop()?.toLowerCase() ?? ""];
}
