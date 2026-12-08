import { TextAttributes, type BoxRenderable, type MouseEvent, type RGBA } from "@opentui/core";
import { useMemo, useRef } from "react";
import type { Commit } from "../git";
import { escapeInline } from "../guard";
import { useTheme } from "./theme";

const BARS = " ▁▂▃▄▅▆▇█";
const LEVELS = 16; // two rows of eighths

type Cell = { top: string; bot: string; fg: RGBA; bg?: RGBA };

/** Where commits land on a track `cols` wide. Every commit gets a bar when they fit; otherwise each column is a bucket. */
function layout(n: number, cols: number) {
  if (n <= cols) {
    const step = n > 1 ? (cols - 1) / (n - 1) : 0;
    const half = step >= 8 ? 1 : 0; // 3-wide bars when there's room, so a short history doesn't look empty
    const colOf = (i: number) => Math.round(i * step);
    const indexAt = (col: number) => (step ? Math.round(col / step) : 0);
    return {
      colOf,
      indexAt,
      range: (col: number) => {
        const i = indexAt(col);
        return Math.abs(colOf(i) - col) <= half ? ([i, i + 1] as const) : null;
      },
    };
  }
  const start = (col: number) => Math.floor((col * n) / cols);
  return {
    colOf: (i: number) => Math.min(cols - 1, Math.floor((i * cols) / n)),
    range: (col: number) => [start(col), start(col + 1)] as const,
    indexAt: (col: number) => Math.min(n - 1, start(col)),
  };
}

/**
 * Whole-history scrubber: one bar per commit (or bucket of commits), height = lines changed (sqrt scale).
 * Everything up to the selection is "played" in the accent color, so the position reads at a glance
 * no matter how many commits there are.
 */
export function Timeline({ commits, index, path, width, onSelect }: { commits: Commit[]; index: number; path?: string; width: number; onSelect: (i: number) => void }) {
  const C = useTheme();
  const trackRef = useRef<BoxRenderable>(null);
  const n = commits.length;
  const cols = Math.max(1, width - 2);
  const { colOf, range, indexAt } = layout(n, cols);
  // Unknown counts are binary files (file view: show a small bar) or still loading (repo view: flat).
  const size = (c: Commit) => (c.added === null ? (path === undefined ? 0 : 1) : c.added + (c.removed ?? 0));
  const sel = colOf(index);

  // Each column's height is the total churn of the commits in it, so busy stretches stand out.
  const totals = useMemo(() => {
    const t: (number | null)[] = [];
    for (let col = 0; col < cols; col++) {
      const r = range(col);
      if (!r || r[0] >= r[1]) t.push(null);
      else {
        let sum = 0;
        for (let i = r[0]; i < r[1]; i++) sum += size(commits[i]!);
        t.push(sum);
      }
    }
    return t;
  }, [commits, cols]);
  // Scale to the 95th percentile so one huge import doesn't flatten everything else.
  const sorted = totals.filter((t): t is number => t !== null).sort((a, b) => a - b);
  const max = Math.max(1, sorted[Math.floor((sorted.length - 1) * 0.95)] ?? 1);
  const level = (s: number) => Math.max(1, Math.min(LEVELS, Math.round(Math.sqrt(s / max) * LEVELS)));

  const cells: Cell[] = [];
  for (let col = 0; col < cols; col++) {
    const r = range(col);
    const total = totals[col];
    if (!r || total === null || total === undefined) {
      cells.push({ top: " ", bot: "─", fg: col < sel ? C.secondary : C.border });
      continue;
    }
    const here = r[0] <= index && index < r[1];
    const l = level(total);
    cells.push({
      top: l > 8 ? BARS[l - 8]! : " ",
      bot: BARS[Math.min(8, l)]!,
      fg: here ? C.accent : col < sel ? C.secondary : C.border,
      bg: here ? C.element : undefined,
    });
  }

  const row = (pick: (c: Cell) => string) => {
    // Merge neighbouring cells with the same colors into one span.
    const spans: { s: string; fg: RGBA; bg?: RGBA }[] = [];
    for (const c of cells) {
      const last = spans.at(-1);
      if (last && last.fg === c.fg && last.bg === c.bg) last.s += pick(c);
      else spans.push({ s: pick(c), fg: c.fg, bg: c.bg });
    }
    return (
      <text wrapMode="none">
        {spans.map((sp, i) => (
          <span key={i} fg={sp.fg} bg={sp.bg}>{sp.s}</span>
        ))}
      </text>
    );
  };

  // Pointer row: caret under the selection with "12 of 40" beside it, endpoint dates when there's room.
  const tag = `▲ ${index + 1} of ${n}`;
  const tagStart = sel + tag.length <= cols ? sel : Math.max(0, sel - tag.length + 1);
  const tagText = tagStart === sel ? tag : `${index + 1} of ${n} ▲`;
  const first = commits[0]!.date;
  const last = commits.at(-1)!.date;
  const showFirst = tagStart > first.length + 1;
  const showLast = tagStart + tag.length < cols - last.length - 1;
  const before = showFirst ? first + " ".repeat(tagStart - first.length) : " ".repeat(tagStart);
  const afterLen = cols - tagStart - tag.length;
  const after = showLast ? " ".repeat(afterLen - last.length) + last : "";

  const scrub = (e: MouseEvent) => {
    const box = trackRef.current;
    if (!box) return;
    const col = Math.max(0, Math.min(cols - 1, e.x - box.x));
    onSelect(indexAt(col));
  };

  const c = commits[index]!;
  return (
    <box flexDirection="column" paddingLeft={1} paddingRight={1} border={["bottom"]} borderStyle="single" borderColor={C.border} flexShrink={0}>
      <box ref={trackRef} flexDirection="column" onMouseDown={scrub} onMouseDrag={scrub}>
        {row((x) => x.top)}
        {row((x) => x.bot)}
      </box>
      <text wrapMode="none">
        <span fg={C.dim}>{before}</span>
        <span fg={C.accent} attributes={TextAttributes.BOLD}>{tagText}</span>
        <span fg={C.dim}>{after}</span>
      </text>
      <text fg={C.fg} wrapMode="none">
        <span fg={C.secondary}>{c.short}</span>
        <span fg={C.dim}>  {c.date}  </span>
        <span>{escapeInline(c.author)}</span>
        {c.added === null ? (
          path !== undefined && <span fg={C.dim}>  │  binary</span>
        ) : (
          <>
            <span fg={C.dim}>  │  </span>
            <span fg={C.add}>+{c.added}</span> <span fg={C.del}>−{c.removed}</span>
          </>
        )}
        <span fg={C.dim}>  │  </span>
        <span attributes={TextAttributes.BOLD}>{escapeInline(c.subject)}</span>
        {path !== undefined && c.path !== path && <span fg={C.warn}>  (as {escapeInline(c.path)})</span>}
      </text>
    </box>
  );
}
