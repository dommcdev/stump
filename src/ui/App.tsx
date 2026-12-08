import { TextAttributes, type ScrollBoxRenderable } from "@opentui/core";
import { useKeyboard, useRenderer, useTerminalDimensions } from "@opentui/react";
import { basename } from "node:path";
import { useEffect, useMemo, useRef, useState } from "react";
import { saveConfig } from "../config";
import { changedFiles, listFiles, repoStats, type Commit, type FileStatus } from "../git";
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
  commits: Commit[];
  initialPath: string | null;
  initialDir: string | null;
  keymap: Keymap;
  themes: string[];
  theme: string;
  mode: Mode;
  notice?: string;
};

type Overlay = null | { kind: "help" } | { kind: "theme"; cursor: number };
type Snapshot = { hash: string; files: string[]; changed: Map<string, FileStatus> };
/** `from` is where it was opened: [repo commit, file revision], so closing without scrubbing returns there. */
type OpenFile = { history: FileHistory; index: number; from?: [number, number] };

const TIMELINE_ROWS = 5;

export function App(props: AppProps) {
  const { root, branch, keymap, themes, mode } = props;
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

  // Repository timeline: commits load instantly; line counts for the bars fill in when ready.
  const [commits, setCommits] = useState(props.commits);
  const order = useMemo(() => new Map(props.commits.map((c, i) => [c.hash, i])), [props.commits]);
  const [repoIndex, setRepoIndex] = useState(props.commits.length - 1);
  const clampRepo = (i: number) => Math.max(0, Math.min(commits.length - 1, i));
  useEffect(() => {
    let current = true;
    repoStats(root).then((stats) => {
      if (current) setCommits((cs) => cs.map((c) => ({ ...c, added: stats.get(c.hash)?.[0] ?? 0, removed: stats.get(c.hash)?.[1] ?? 0 })));
    });
    return () => {
      current = false;
    };
  }, [root]);

  // The tree at the selected commit (keeps showing the previous one until it arrives).
  const snapshots = useRef(new Map<string, Promise<Snapshot>>());
  const snapshotAt = (hash: string) => {
    let s = snapshots.current.get(hash);
    if (!s) {
      s = Promise.all([listFiles(root, hash), changedFiles(root, hash)]).then(([files, changed]) => ({ hash, files, changed }));
      snapshots.current.set(hash, s);
    }
    return s;
  };
  const [snapshot, setSnapshot] = useState<Snapshot | null>(null);
  useEffect(() => {
    const c = commits[repoIndex];
    if (!c) return;
    let current = true;
    snapshotAt(c.hash).then((s) => current && setSnapshot(s));
    return () => {
      current = false;
    };
  }, [repoIndex, commits.length]);

  // Tree state lives in refs so held-down keys see each other's effects before React re-renders.
  const tree = useMemo(() => buildTree(snapshot?.files ?? []), [snapshot]);
  const expandedRef = useRef<Set<string>>(null as unknown as Set<string>);
  expandedRef.current ??= (() => {
    const start = props.initialPath ?? (props.initialDir ? props.initialDir + "/x" : "");
    return new Set([...ancestors(start), ...(props.initialDir ? [props.initialDir] : [])]);
  })();
  const cursorRef = useRef(props.initialPath ?? props.initialDir ?? "");
  const lastCursor = useRef(0);
  const [, rerender] = useState(0);
  const rows = flatten(tree, expandedRef.current);
  /** Row of the cursor; if its path doesn't exist at this commit, the nearest folder that does, else the same row. */
  const cursorOf = (rs: Row[]) => {
    const find = (p: string) => rs.findIndex((r) => r.path === p);
    let i = find(cursorRef.current);
    for (const a of ancestors(cursorRef.current).reverse()) if (i < 0) i = find(a);
    return i >= 0 ? i : Math.max(0, Math.min(lastCursor.current, rs.length - 1));
  };
  const cursor = cursorOf(rows);
  lastCursor.current = cursor;
  const setCursor = (p: string) => {
    cursorRef.current = p;
    rerender((n) => n + 1);
  };
  const toggleDir = (p: string) => {
    const next = new Set(expandedRef.current);
    if (!next.delete(p)) next.add(p);
    expandedRef.current = next;
    rerender((n) => n + 1);
  };
  const reveal = (p: string) => {
    expandedRef.current = new Set([...expandedRef.current, ...ancestors(p)]);
    setCursor(p);
  };

  // The open file
  const [screen, setScreen] = useState<"tree" | "file">(props.initialPath ? "file" : "tree");
  const [file, setFile] = useState<OpenFile | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [view, setView] = useState<RevisionView | null>(null);
  const scrollRef = useRef<ScrollBoxRenderable>(null);
  const history = file?.history;
  const index = file ? file.history.clamp(file.index) : 0;
  const setIndex = (f: (i: number) => number) => setFile((o) => (o ? { ...o, index: o.history.clamp(f(o.index)) } : o));

  useEffect(() => {
    if (!props.initialPath) return;
    FileHistory.at(root, props.initialPath).then(
      (h) => setFile({ history: h, index: h.length - 1 }),
      (e) => setError((e as Error).message),
    );
  }, []);

  const openFile = (path: string) => {
    const c = commits[repoIndex];
    if (!c) return;
    setError(null);
    FileHistory.atTime(root, path, order, repoIndex, c.hash).then(
      ({ history, index }) => {
        setView(null);
        setFile({ history, index, from: [repoIndex, index] });
        setScreen("file");
      },
      (e) => setError((e as Error).message),
    );
  };

  /** Back to the tree, at the commit of the revision you were looking at. */
  const closeFile = () => {
    if (history && file) {
      const c = history.commits[index]!;
      const pos = file.from && file.from[1] === index ? file.from[0] : order.get(c.hash);
      if (pos !== undefined) setRepoIndex(pos);
      reveal(c.path);
    }
    setScreen("tree");
  };

  // Load the selected revision; keep showing the previous one until it arrives, then prefetch neighbours.
  useEffect(() => {
    if (!history) return;
    let current = true;
    history.load(index).then((v) => {
      if (!current) return;
      setView(v);
      history.load(history.clamp(index - 1));
      history.load(history.clamp(index + 1));
    });
    return () => {
      current = false;
    };
  }, [history, index]);

  const activate = (i: number) => {
    const r = flatten(tree, expandedRef.current)[i];
    if (!r) return;
    setCursor(r.path);
    if (r.dir) toggleDir(r.path);
    else openFile(r.path);
  };

  const treeHeight = height - 3 - TIMELINE_ROWS;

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
      } else if (is("view.down")) move(1);
      else if (is("view.up")) move(-1);
      return;
    }

    if (is("app.help")) return setOverlay({ kind: "help" });
    if (is("theme.list")) {
      pick.current = Math.max(0, themes.indexOf(themeName));
      return setOverlay({ kind: "theme", cursor: pick.current });
    }

    if (screen === "tree") {
      if (is("app.quit")) return renderer.destroy();
      if (is("timeline.older")) setRepoIndex((i) => clampRepo(i - 1));
      else if (is("timeline.newer")) setRepoIndex((i) => clampRepo(i + 1));
      else if (is("timeline.oldest")) setRepoIndex(0);
      else if (is("timeline.newest")) setRepoIndex(commits.length - 1);
      else {
        const live = flatten(tree, expandedRef.current);
        const c = cursorOf(live);
        const move = (d: number) => setCursor(live[Math.max(0, Math.min(live.length - 1, c + d))]?.path ?? "");
        const page = Math.max(1, treeHeight);
        if (is("view.down")) move(1);
        else if (is("view.up")) move(-1);
        else if (is("view.half_page_down")) move(Math.floor(page / 2));
        else if (is("view.half_page_up")) move(-Math.floor(page / 2));
        else if (is("view.page_down")) move(page);
        else if (is("view.page_up")) move(-page);
        else if (is("tree.open")) activate(c);
      }
      return;
    }

    if (is("file.close")) return closeFile();
    if (!history) return;
    const page = Math.max(1, height - 8);
    const scroll = (d: number) => scrollRef.current?.scrollBy(d);
    if (is("timeline.older")) setIndex((i) => i - 1);
    else if (is("timeline.newer")) setIndex((i) => i + 1);
    else if (is("timeline.oldest")) setIndex(() => 0);
    else if (is("timeline.newest")) setIndex(() => history.length - 1);
    else if (is("view.down")) scroll(1);
    else if (is("view.up")) scroll(-1);
    else if (is("view.half_page_down")) scroll(Math.floor(page / 2));
    else if (is("view.half_page_up")) scroll(-Math.floor(page / 2));
    else if (is("view.page_down")) scroll(page);
    else if (is("view.page_up")) scroll(-page);
  });

  const repoCommit = commits[repoIndex];
  const commit = history?.commits[index];
  const hints: [Action, string][] =
    screen === "tree"
      ? [["timeline.older", "older"], ["timeline.newer", "newer"], ["view.down", "move"], ["tree.open", "open"], ["theme.list", "themes"], ["app.help", "keys"], ["app.quit", "quit"]]
      : [["timeline.older", "older"], ["timeline.newer", "newer"], ["view.down", "scroll"], ["file.close", "back to tree"], ["theme.list", "themes"], ["app.help", "keys"]];

  const centered = (children: React.ReactNode) => (
    <box flexGrow={1} alignItems="center" justifyContent="center" flexDirection="column">
      {children}
    </box>
  );

  let body: React.ReactNode;
  if (screen === "tree") {
    body = !repoCommit
      ? centered(<text fg={C.dim}>This repository has no commits yet.</text>)
      : (
        <>
          <Timeline commits={commits} index={repoIndex} width={width} onSelect={(i) => setRepoIndex(clampRepo(i))} />
          <Tree rows={rows} cursor={cursor} changed={snapshot?.changed ?? new Map()} height={treeHeight} onClick={activate} />
        </>
      );
  } else if (history && commit) {
    body = (
      <>
        <Timeline commits={history.commits} index={index} path={history.path} width={width} onSelect={(i) => setIndex(() => i)} />
        <FileView view={view} path={commit.path} hash={commit.hash} syntaxStyle={syntaxStyle} scrollRef={scrollRef} />
      </>
    );
  } else {
    body = centered(error ? <text fg={C.error}>{escapeInline(error)}</text> : <text fg={C.dim}>Loading history…</text>);
  }

  const notice = error && screen === "tree" ? escapeInline(error) : props.notice;
  return (
    <ThemeContext.Provider value={C}>
      <box flexDirection="column" width={width} height={height} backgroundColor={C.bg}>
        <box flexDirection="row" height={1} flexShrink={0} backgroundColor={C.panel} paddingLeft={1} paddingRight={1}>
          <text fg={C.accent} attributes={TextAttributes.BOLD}>stump </text>
          <text fg={C.fg} flexGrow={1} wrapMode="none">
            {screen === "file" && commit ? escapeInline(commit.path) : escapeInline(basename(root)) + "/"}
          </text>
          <text fg={C.dim} wrapMode="none">⎇ {escapeInline(branch)} · read-only</text>
        </box>
        {body}
        <box height={1} flexShrink={0} flexDirection="row" backgroundColor={C.panel} paddingLeft={1} paddingRight={1}>
          <text wrapMode="none" flexGrow={1}>
            {hints.map(([a, label]) => (
              <Key key={a} k={keymap.short(a)} label={label} />
            ))}
          </text>
          {notice && <text fg={C.warn} wrapMode="none">{notice}</text>}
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
