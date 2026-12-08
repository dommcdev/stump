// History service: tracks a file's revisions and turns a selection into git queries.
import { relative, resolve } from "node:path";
import { realpathSync } from "node:fs";
import { currentBranch, fileLog, GitError, lineChanges, readBlob, repoRoot, type Commit, type LineChanges } from "./git";
import { classify, type Classified } from "./guard";

export type RevisionView =
  | { ok: true; content: Classified; changes: LineChanges }
  | { ok: false; error: string };

export class FileHistory {
  private cache = new Map<number, Promise<RevisionView>>();

  private constructor(
    readonly root: string,
    readonly path: string,
    readonly branch: string,
    readonly commits: Commit[],
  ) {}

  static async open(file: string, cwd = process.cwd()): Promise<FileHistory> {
    const root = await repoRoot(cwd);
    const path = relative(root, resolve(realpathSync(cwd), file));
    if (path.startsWith("..")) throw new GitError(`${file} is outside the repository at ${root}`);
    return FileHistory.at(root, path);
  }

  /** History of `path` (relative to the repository root) up to `rev`. */
  static async at(root: string, path: string, rev = "HEAD"): Promise<FileHistory> {
    const [branch, commits] = await Promise.all([currentBranch(root), fileLog(root, path, rev)]);
    if (commits.length === 0) throw new GitError(`${path} has no committed history`);
    return new FileHistory(root, path, branch, commits);
  }

  /**
   * History of `path` as it was at repository commit `pos` (an index into `order`, oldest first),
   * plus the revision to show. Prefers the full history from HEAD so you can keep scrubbing forward;
   * falls back to history ending at that commit when HEAD's history doesn't reach it (e.g. the path
   * was deleted and later reused).
   */
  static async atTime(root: string, path: string, order: Map<string, number>, pos: number, hash: string) {
    const latestBefore = (h: FileHistory) => {
      let best = -1;
      h.commits.forEach((c, i) => {
        const p = order.get(c.hash);
        if (p !== undefined && p <= pos && h.commits[i]!.path === path) best = i;
      });
      return best;
    };
    try {
      const full = await FileHistory.at(root, path);
      const i = latestBefore(full);
      if (i >= 0) return { history: full, index: i };
    } catch {
      // not reachable from HEAD by this path
    }
    const past = await FileHistory.at(root, path, hash);
    return { history: past, index: past.length - 1 };
  }

  get length() {
    return this.commits.length;
  }

  /** Clamp a requested index to the available revisions (FR-10: stop at either endpoint). */
  clamp(i: number) {
    return Math.max(0, Math.min(this.commits.length - 1, i));
  }

  load(i: number): Promise<RevisionView> {
    let view = this.cache.get(i);
    if (!view) {
      view = this.fetch(i);
      this.cache.set(i, view);
    }
    return view;
  }

  private async fetch(i: number): Promise<RevisionView> {
    const c = this.commits[i]!;
    const prevPath = this.commits[i - 1]?.path ?? c.path;
    try {
      const [bytes, changes] = await Promise.all([
        readBlob(this.root, c.hash, c.path),
        i === 0 ? Promise.resolve({ added: new Set<number>(), removedAfter: new Set<number>() }) : lineChanges(this.root, c.hash, c.path, prevPath),
      ]);
      return { ok: true, content: classify(bytes, c.path), changes };
    } catch (e) {
      this.cache.delete(i); // allow retry
      return { ok: false, error: (e as Error).message };
    }
  }
}
