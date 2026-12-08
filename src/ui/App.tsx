import { TextAttributes, type ScrollBoxRenderable } from "@opentui/core";
import { useKeyboard, useRenderer, useTerminalDimensions } from "@opentui/react";
import { useEffect, useMemo, useRef, useState } from "react";
import { saveConfig } from "../config";
import { escapeInline } from "../guard";
import { FileHistory, type RevisionView } from "../history";
import type { Action, Keymap } from "../keybinds";
import { FileView } from "./FileView";
import { Help, ThemePicker } from "./Overlays";
import { createSyntaxStyle, resolvePalette, ThemeContext, useTheme, type Mode } from "./theme";
import { Timeline } from "./Timeline";
import { ancestors, buildTree, flatten, Tree, type Row } from "./Tree";

export type AppProps = {
  root: string;
  branch: string;
  files: string[];
  initialPath: string | null;
  initialDir: string | null;
  keymap: Keymap;
  themes: string[];
  theme: string;
  mode: Mode;
  notice?: string;
};

type Overlay = null | { kind: "help" } | { kind: "theme"; cursor: number };

export function App(props: AppProps) {
  const { root, branch, files, keymap, themes, mode } = props;
  const renderer = useRenderer();
  const { width, height } = useTerminalDimensions();

  // Theme
  const [themeName, setThemeName] = useState(props.theme);
  const [overlay, setOverlayState] = useState<Overlay>(null);
  const overlayRef = useRef<Overlay>(null);
  const setOverlay = (o: Overlay) => {
    overlayRef.current = o;
    setOverlayState(o);
  };
  const pick = useRef(0);
  const shownTheme = overlay?.kind === "theme" ? themes[overlay.cursor]! : themeName; // live preview
  const C = useMemo(() => resolvePalette(shownTheme, mode), [shownTheme, mode]);
  const syntaxStyle = useMemo(() => createSyntaxStyle(C), [C]);
  useEffect(() => () => syntaxStyle.destroy(), [syntaxStyle]);

  // File history
  const [path, setPath] = useState<string | null>(props.initialPath);
  const [history, setHistory] = useState<FileHistory | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [index, setIndex] = useState(0);
  const [view, setView] = useState<RevisionView | null>(null);
  const scrollRef = useRef<ScrollBoxRenderable>(null);

  useEffect(() => {
    if (!path) return;
    let current = true;
    FileHistory.at(root, path).then(
      (h) => {
        if (!current) return;
        setLoadError(null);
        setView(null);
        setIndex(h.length - 1);
        setHistory(h);
      },
      (e) => current && (setHistory(null), setLoadError((e as Error).message)),
    );
    return () => {
      current = false;
    };
  }, [root, path]);

  // Load the selected revision; keep showing the previous one until it arrives, then prefetch neighbours.
  useEffect(() => {
    if (!history) return;
    let current = true;
    const i = history.clamp(index);
    history.load(i).then((v) => {
      if (!current) return;
      setView(v);
      history.load(history.clamp(i - 1));
      history.load(history.clamp(i + 1));
    });
    return () => {
      current = false;
    };
  }, [history, index]);

  // Tree
  const tree = useMemo(() => buildTree(files), [files]);
  // Tree state lives in refs so held-down keys see each other's effects before React re-renders.
  const expandedRef = useRef<Set<string>>(null as unknown as Set<string>);
  expandedRef.current ??= (() => {
    const start = props.initialPath ?? (props.initialDir ? props.initialDir + "/x" : "");
    return new Set([...ancestors(start), ...(props.initialDir ? [props.initialDir] : [])]);
  })();
  const cursorRef = useRef(props.initialPath ?? props.initialDir ?? "");
  const [, rerender] = useState(0);
  const rows = flatten(tree, expandedRef.current);
  const cursorOf = (rs: Row[]) => Math.max(0, rs.findIndex((r) => r.path === cursorRef.current));
  const cursor = cursorOf(rows);
  const setCursor = (p: string) => {
    cursorRef.current = p;
    rerender((n) => n + 1);
  };
  const [treeOpen, setTreeOpen] = useState(!props.initialPath || width >= 100);
  const [focus, setFocus] = useState<"tree" | "file">(props.initialPath ? "file" : "tree");
  const treeWidth = Math.min(40, Math.max(22, Math.floor(width * 0.24)));
  const showTree = treeOpen && width >= treeWidth + 30;
  const treeFocused = showTree && focus === "tree";

  const toggleDir = (p: string) => {
    const next = new Set(expandedRef.current);
    if (!next.delete(p)) next.add(p);
    expandedRef.current = next;
    rerender((n) => n + 1);
  };

  const activate = (i: number) => {
    const r = flatten(tree, expandedRef.current)[i];
    if (!r) return;
    setCursor(r.path);
    if (r.dir) toggleDir(r.path);
    else {
      setPath(r.path);
      setFocus("file");
    }
  };

  useKeyboard((key) => {
    const is = (a: Action) => keymap.matches(a, key);
    const overlay = overlayRef.current;

    if (overlay?.kind === "help") return setOverlay(null);
    if (overlay?.kind === "theme") {
      // A ref, not state: held-down keys arrive faster than React re-renders.
      const move = (d: number) => {
        pick.current = (pick.current + d + themes.length) % themes.length;
        setOverlay({ ...overlay, cursor: pick.current });
      };
      if (key.name === "escape" || is("app.quit")) setOverlay(null);
      else if (key.name === "return") {
        const name = themes[pick.current]!;
        saveConfig({ theme: name });
        setThemeName(name);
        setOverlay(null);
      } else if (is("tree.down") || is("view.down")) move(1);
      else if (is("tree.up") || is("view.up")) move(-1);
      return;
    }

    if (is("app.quit")) return renderer.destroy();
    if (is("app.help")) return setOverlay({ kind: "help" });
    if (is("theme.list")) {
      pick.current = Math.max(0, themes.indexOf(themeName));
      return setOverlay({ kind: "theme", cursor: pick.current });
    }
    if (is("tree.toggle")) {
      setTreeOpen(!showTree);
      setFocus(showTree ? "file" : "tree");
      return;
    }
    if (is("tree.focus")) {
      if (!showTree) setTreeOpen(true);
      setFocus(treeFocused ? "file" : "tree");
      return;
    }


    if (treeFocused) {
      const live = flatten(tree, expandedRef.current);
      const c = cursorOf(live);
      const r = live[c];
      if (is("tree.down")) setCursor(live[Math.min(live.length - 1, c + 1)]?.path ?? "");
      else if (is("tree.up")) setCursor(live[Math.max(0, c - 1)]?.path ?? "");
      else if (is("tree.open") && r) {
        if (r.dir && r.open && key.name !== "return") setCursor(live[c + 1]?.path ?? r.path);
        else activate(c);
      } else if (is("tree.close") && r) {
        if (r.dir && r.open) toggleDir(r.path);
        else setCursor(ancestors(r.path).at(-1) ?? r.path);
      }
      return;
    }

    if (!history) return;
    const page = Math.max(1, height - 8);
    const scroll = (d: number) => scrollRef.current?.scrollBy(d);
    const go = (d: number) => setIndex((i) => history.clamp(i + d));
    if (is("timeline.older")) go(-1);
    else if (is("timeline.newer")) go(1);
    else if (is("timeline.oldest")) setIndex(0);
    else if (is("timeline.newest")) setIndex(history.length - 1);
    else if (is("view.down")) scroll(1);
    else if (is("view.up")) scroll(-1);
    else if (is("view.half_page_down")) scroll(Math.floor(page / 2));
    else if (is("view.half_page_up")) scroll(-Math.floor(page / 2));
    else if (is("view.page_down")) scroll(page);
    else if (is("view.page_up")) scroll(-page);
  });

  const commit = history?.commits[history.clamp(index)];
  const hints: [Action, string][] = treeFocused
    ? [["tree.down", "move"], ["tree.open", "open"], ["tree.focus", "file view"], ["theme.list", "themes"], ["app.help", "keys"], ["app.quit", "quit"]]
    : [["timeline.older", "older"], ["timeline.newer", "newer"], ["view.down", "scroll"], ["tree.toggle", "tree"], ["theme.list", "themes"], ["app.help", "keys"], ["app.quit", "quit"]];

  return (
    <ThemeContext.Provider value={C}>
      <box flexDirection="column" width={width} height={height} backgroundColor={C.bg}>
        <box flexDirection="row" height={1} flexShrink={0} backgroundColor={C.panel} paddingLeft={1} paddingRight={1}>
          <text fg={C.accent} attributes={TextAttributes.BOLD}>stump </text>
          <text fg={C.fg} flexGrow={1} wrapMode="none">{path ? escapeInline(path) : ""}</text>
          <text fg={C.dim} wrapMode="none">⎇ {escapeInline(branch)} · read-only</text>
        </box>
        <box flexDirection="row" flexGrow={1}>
          {showTree && (
            <Tree rows={rows} cursor={cursor} openPath={path} focused={treeFocused} width={treeWidth} height={height - 2} onClick={(i) => {
              setFocus("tree");
              activate(i);
            }} />
          )}
          <box flexDirection="column" flexGrow={1}>
            {history && commit && (
              <Timeline commits={history.commits} index={history.clamp(index)} path={history.path} width={width - (showTree ? treeWidth : 0)} onSelect={(i) => setIndex(history.clamp(i))} />
            )}
            {history && commit ? (
              <FileView view={view} path={commit.path} hash={commit.hash} syntaxStyle={syntaxStyle} scrollRef={scrollRef} />
            ) : (
              <box flexGrow={1} alignItems="center" justifyContent="center" flexDirection="column">
                {loadError ? (
                  <text fg={C.error}>{escapeInline(loadError)}</text>
                ) : path ? (
                  <text fg={C.dim}>Loading history…</text>
                ) : (
                  <>
                    <text fg={C.fg} attributes={TextAttributes.BOLD}>Pick a file to see its history</text>
                    <text fg={C.dim}>{keymap.label("tree.down")} to move · {keymap.label("tree.open")} to open</text>
                  </>
                )}
              </box>
            )}
          </box>
        </box>
        <box height={1} flexShrink={0} flexDirection="row" backgroundColor={C.panel} paddingLeft={1} paddingRight={1}>
          <text wrapMode="none" flexGrow={1}>
            {hints.map(([a, label]) => (
              <Key key={a} k={keymap.label(a)} label={label} />
            ))}
          </text>
          {props.notice && <text fg={C.warn} wrapMode="none">{props.notice}</text>}
        </box>
        {overlay?.kind === "help" && <Help keymap={keymap} screen={{ width, height }} />}
        {overlay?.kind === "theme" && <ThemePicker themes={themes} cursor={overlay.cursor} saved={themeName} screen={{ width, height }} />}
      </box>
    </ThemeContext.Provider>
  );
}

function Key({ k, label }: { k: string; label: string }) {
  const C = useTheme();
  return (
    <>
      <span fg={C.accent}>{k}</span>
      <span fg={C.dim}> {label}   </span>
    </>
  );
}

