# stump

Scrub through your git history in the terminal. Move through time to see the
repository's files as they were at any commit, including files deleted long
ago, then open one and step through every version of it, with each commit's
changed lines highlighted. stump only reads your repository; it never touches
your working tree, index, or branches.

## Install

Linux and macOS:

```sh
curl -fsSL https://raw.githubusercontent.com/dommcdev/stump/main/install.sh | bash
```

This puts a single binary at `~/.local/bin/stump`. Run it again to update, or
add `bash -s -- --uninstall` to remove it. On Windows, download
`stump-windows-x64.exe` from the [latest release](https://github.com/dommcdev/stump/releases/latest).

**Or run from source** with [Bun](https://bun.sh) 1.3+:

```sh
git clone https://github.com/dommcdev/stump && cd stump
bun install
bun src/index.tsx       # run it on its own history
bun test                # run the tests
```

## Use

Run it inside any git repository:

```sh
stump              # the repository's files, scrubbable through time
stump src/app.ts   # jump straight to one file's history
```

stump has two screens. The **tree** shows every file at the selected commit,
with the files that commit changed highlighted. Press `enter` on a file to open
it as it was then. The **file** screen steps through that file's own
revisions; press `q` to go back to the tree at the revision you were viewing.

| Key | Does |
| --- | --- |
| `←` `→` / `h` `l` | older / newer commit |
| `g` `G` | oldest / newest commit |
| `j` `k`, `ctrl+d` `ctrl+u` | move (tree) or scroll (file) |
| `enter` | open a file, expand or collapse a folder |
| `q` / `esc` | back to the tree; quit from the tree |
| `T` | pick a theme (live preview) |
| `?` | list every keybind |

You can also click files, or click and drag on the timeline.

## Features

- **Timeline** of commits, with bar height showing how much changed, so busy
  stretches and big rewrites stand out.
- **Time travel for the whole tree**, so deleted files are one scrub away.
- **Changed files and lines highlighted** for the selected commit. File
  history follows renames.
- **Syntax highlighting** for 30+ languages (grammars download on first use).
- **30+ built-in themes**, including Catppuccin, Tokyo Night, Gruvbox, Nord,
  Dracula, and Solarized, in dark and light variants.
- Safe on any file: binary files and terminal escape codes are never dumped to
  your screen.

## Configure

Settings live in `~/.config/stump/config.json`. Every field is optional:

```jsonc
{
  "theme": "tokyonight",
  "mode": "light",            // default: follows your terminal
  "keybinds": {
    "timeline.older": "left,n",
    "timeline.newer": "right,m",
    "app.quit": "q,ctrl+c",
    "theme.list": "none"      // "none" unbinds
  }
}
```

Press `?` in stump to see every keybind name. Themes use
[opencode's theme format](https://opencode.ai/docs/themes): drop a
`<name>.json` file into `~/.config/stump/themes/` and select it with `T`.

## License

stump is [MIT-licensed](LICENSE).
