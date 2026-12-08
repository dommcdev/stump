# stump

Scrub through a file's git history in your terminal. Pick a file, drag through
every version of it on a timeline, and see exactly which lines each commit
changed. stump only reads your repository; it never touches your working tree,
index, or branches.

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
bun src/index.tsx path/to/file
```

## Use

Run it inside any git repository:

```sh
stump              # browse the repository's files
stump src/app.ts   # jump straight to one file's history
```

| Key | Does |
| --- | --- |
| `←` `→` / `h` `l` | older / newer revision |
| `g` `G` | oldest / newest revision |
| `j` `k`, `ctrl+d` `ctrl+u` | scroll |
| `t`, `tab` | show the file tree, switch focus to it |
| `T` | pick a theme (live preview) |
| `?` | list every keybind |
| `q` | quit |

You can also click or drag on the timeline.

## Features

- **Timeline** of every commit that touched the file, with bar height showing
  how much it changed, so big rewrites stand out. Follows renames.
- **Changed lines highlighted** for the selected commit.
- **File tree** of the repository.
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
    "tree.toggle": "none"     // "none" unbinds
  }
}
```

Press `?` in stump to see every keybind name. Themes use
[opencode's theme format](https://opencode.ai/docs/themes): drop a
`<name>.json` file into `~/.config/stump/themes/` and select it with `T`.

## License

stump is [MIT-licensed](LICENSE).
