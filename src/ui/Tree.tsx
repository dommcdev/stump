import { TextAttributes } from "@opentui/core";
import { useRef } from "react";
import { escapeInline } from "../guard";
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
  openPath: string | null;
  focused: boolean;
  width: number;
  height: number;
  onClick: (i: number) => void;
};

export function Tree({ rows, cursor, openPath, focused, width, height, onClick }: Props) {
  const C = useTheme();
  const offset = useRef(0);
  const h = Math.max(1, height - 1);
  // Keep the cursor in view with a little context, without jumping when it moves inside the window.
  const margin = Math.min(2, Math.floor(h / 4));
  if (cursor < offset.current + margin) offset.current = cursor - margin;
  if (cursor >= offset.current + h - margin) offset.current = cursor - h + margin + 1;
  offset.current = Math.max(0, Math.min(offset.current, rows.length - h));
  const visible = rows.slice(offset.current, offset.current + h);
  const inner = width - 2;

  return (
    <box
      width={width}
      flexShrink={0}
      flexDirection="column"
      backgroundColor={C.panel}
      border={["right"]}
      borderStyle="single"
      borderColor={focused ? C.accent : C.border}
    >
      <box height={1} paddingLeft={1}>
        <text fg={focused ? C.accent : C.dim} wrapMode="none" attributes={TextAttributes.BOLD}>Files</text>
      </box>
      {rows.length === 0 && (
        <box paddingLeft={1}>
          <text fg={C.dim}>No committed files</text>
        </box>
      )}
      {visible.map((r, k) => {
        const i = offset.current + k;
        const sel = i === cursor;
        const current = r.path === openPath;
        const icon = r.dir ? (r.open ? "▾ " : "▸ ") : "  ";
        let label = "  ".repeat(r.depth) + icon + escapeInline(r.name) + (r.dir ? "/" : "");
        if (label.length > inner) label = label.slice(0, inner - 1) + "…";
        return (
          <box
            key={r.path}
            height={1}
            paddingLeft={1}
            backgroundColor={sel ? (focused ? C.element : C.panel) : C.panel}
            onMouseDown={() => onClick(i)}
          >
            <text
              wrapMode="none"
              fg={current ? C.accent : r.dir ? C.secondary : C.fg}
              attributes={current || (sel && focused) ? TextAttributes.BOLD : 0}
            >
              {label}
            </text>
          </box>
        );
      })}
    </box>
  );
}
