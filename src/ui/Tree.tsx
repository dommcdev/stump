import { TextAttributes } from "@opentui/core";
import { useRef } from "react";
import { escapeInline } from "../guard";
import type { FileStatus } from "../git";
import { useTheme } from "./theme";

type Node = { name: string; path: string; children?: Map<string, Node> };
export type Row = { path: string; name: string; depth: number; dir: boolean; open: boolean };

export function buildTree(files: string[]): Node {
  const root: Node = { name: "", path: "", children: new Map() };
  for (const file of files) {
    let node = root;
    const parts = file.split("/");
    parts.forEach((name, i) => {
      const path = parts.slice(0, i + 1).join("/");
      let child = node.children!.get(name);
      if (!child) {
        child = { name, path, children: i < parts.length - 1 ? new Map() : undefined };
        node.children!.set(name, child);
      }
      node = child;
    });
  }
  return root;
}

/** Visible rows: folders first, then files, each alphabetical; only expanded folders show children. */
export function flatten(root: Node, expanded: Set<string>): Row[] {
  const rows: Row[] = [];
  const walk = (node: Node, depth: number) => {
    const kids = [...node.children!.values()].sort((a, b) => Number(!a.children) - Number(!b.children) || a.name.localeCompare(b.name));
    for (const k of kids) {
      const open = !!k.children && expanded.has(k.path);
      rows.push({ path: k.path, name: k.name, depth, dir: !!k.children, open });
      if (open) walk(k, depth + 1);
    }
  };
  walk(root, 0);
  return rows;
}

/** Folders containing `path`, so it can be revealed. */
export const ancestors = (path: string) => path.split("/").slice(0, -1).map((_, i, a) => a.slice(0, i + 1).join("/"));

type Props = {
  rows: Row[];
  cursor: number;
  changed: Map<string, FileStatus>;
  height: number;
  onClick: (i: number) => void;
};

const STATUS_LABEL: Record<FileStatus, string> = { A: "added", M: "modified", R: "renamed" };

/** The repository's files at one commit. Files that commit changed are colored, and so are the folders holding them. */
export function Tree({ rows, cursor, changed, height, onClick }: Props) {
  const C = useTheme();
  const offset = useRef(0);
  const h = Math.max(1, height);
  // Keep the cursor in view with a little context, without jumping when it moves inside the window.
  const margin = Math.min(3, Math.floor(h / 4));
  if (cursor < offset.current + margin) offset.current = cursor - margin;
  if (cursor >= offset.current + h - margin) offset.current = cursor - h + margin + 1;
  offset.current = Math.max(0, Math.min(offset.current, rows.length - h));
  const visible = rows.slice(offset.current, offset.current + h);

  const touchedDirs = new Set<string>();
  for (const p of changed.keys()) for (const d of ancestors(p)) touchedDirs.add(d);
  const statusColor = (s: FileStatus) => (s === "A" ? C.add : s === "M" ? C.warn : C.secondary);

  return (
    <box flexGrow={1} flexDirection="column" paddingTop={1}>
      {rows.length === 0 && (
        <box paddingLeft={2}>
          <text fg={C.dim}>No files at this commit</text>
        </box>
      )}
      {visible.map((r, k) => {
        const i = offset.current + k;
        const sel = i === cursor;
        const status = r.dir ? undefined : changed.get(r.path);
        const touched = r.dir && touchedDirs.has(r.path);
        const icon = r.dir ? (r.open ? "▾ " : "▸ ") : "  ";
        const fg = status ? statusColor(status) : r.dir ? C.secondary : C.fg;
        return (
          <box key={r.path} height={1} flexDirection="row" paddingLeft={1} backgroundColor={sel ? C.element : C.bg} onMouseDown={() => onClick(i)}>
            <text wrapMode="none" fg={sel ? C.accent : C.bg}>{sel ? "▌" : " "}</text>
            <text wrapMode="none" fg={fg} attributes={sel || status ? TextAttributes.BOLD : 0}>
              {"  ".repeat(r.depth) + icon + escapeInline(r.name) + (r.dir ? "/" : "")}
            </text>
            {touched && !r.open && <text fg={C.warn} wrapMode="none"> •</text>}
            {status && <text fg={C.dim} wrapMode="none">  {STATUS_LABEL[status]}</text>}
          </box>
        );
      })}
    </box>
  );
}
