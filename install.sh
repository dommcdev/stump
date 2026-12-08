#!/usr/bin/env bash
# Installs stump for the current user (Linux or macOS, x64 or arm64):
#
#   curl -fsSL https://raw.githubusercontent.com/dommcdev/stump/main/install.sh | bash
#
# Run it again to update. STUMP_VERSION=v0.1.0 installs a specific release,
# PREFIX changes where it goes (default ~/.local), and `bash -s -- --uninstall`
# removes it.
set -euo pipefail

repo=dommcdev/stump
prefix="${PREFIX:-$HOME/.local}"
bin="$prefix/bin/stump"

if [[ "${1:-}" == "--uninstall" ]]; then
  rm -f "$bin"
  echo "Removed $bin. Settings in ~/.config/stump were left in place."
  exit 0
fi

case "$(uname -s)" in
  Linux) os=linux ;;
  Darwin) os=darwin ;;
  *) echo "No prebuilt stump for $(uname -s). Run it with Bun instead (see the README)." >&2; exit 1 ;;
esac
case "$(uname -m)" in
  x86_64 | amd64) arch=x64 ;;
  arm64 | aarch64) arch=arm64 ;;
  *) echo "No prebuilt stump for $(uname -m). Run it with Bun instead (see the README)." >&2; exit 1 ;;
esac
# Rosetta reports x86_64; prefer the native build on Apple silicon.
if [[ $os == darwin && $arch == x64 && "$(sysctl -n sysctl.proc_translated 2>/dev/null)" == 1 ]]; then arch=arm64; fi

if [[ -n "${STUMP_VERSION:-}" ]]; then
  url="https://github.com/$repo/releases/download/$STUMP_VERSION/stump-$os-$arch"
else
  url="https://github.com/$repo/releases/latest/download/stump-$os-$arch"
fi

tmp="$(mktemp)"
trap 'rm -f "$tmp"' EXIT
echo "Downloading $url"
curl -fL --progress-bar "$url" -o "$tmp"
install -d "$prefix/bin"
install -m755 "$tmp" "$bin"

echo "Installed stump to $bin."
case ":$PATH:" in
  *":$prefix/bin:"*) ;;
  *) echo "Add $prefix/bin to your PATH to run \`stump\` from a terminal, or run $bin directly." ;;
esac
