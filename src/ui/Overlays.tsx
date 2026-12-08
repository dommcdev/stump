import { TextAttributes } from "@opentui/core";
import { DEFAULT_KEYBINDS, type Action, type Keymap } from "../keybinds";
import { useTheme } from "./theme";

function Dialog({ title, hint, width, height, children }: { title: string; hint: string; width: number; height: number; children: React.ReactNode }) {
  const C = useTheme();
  return (
    <box position="absolute" left={0} top={0} width="100%" height="100%" alignItems="center" justifyContent="center">
      <box
        width={width}
        height={height}
        flexDirection="column"
        overflow="hidden"
        backgroundColor={C.panel}
        border
        borderStyle="rounded"
        borderColor={C.accent}
        paddingLeft={1}
        paddingRight={1}
      >
        <box flexDirection="row" height={1}>
          <text fg={C.fg} attributes={TextAttributes.BOLD} flexGrow={1}>{title}</text>
          <text fg={C.dim}>{hint}</text>
        </box>
        <box height={1} />
        {children}
      </box>
    </box>
  );
}

/** Theme list with live preview; the parent applies the highlighted theme as you move. */
export function ThemePicker({ themes, cursor, saved, screen }: { themes: string[]; cursor: number; saved: string; screen: { width: number; height: number } }) {
  const C = useTheme();
  const height = Math.min(themes.length + 4, Math.max(6, screen.height - 4));
  const rows = height - 4;
  const offset = Math.max(0, Math.min(cursor - Math.floor(rows / 2), themes.length - rows));
  return (
    <Dialog title="Themes" hint="enter save · esc cancel" width={Math.min(44, screen.width - 4)} height={height}>
      {themes.slice(offset, offset + rows).map((name, k) => {
        const i = offset + k;
        const sel = i === cursor;
        return (
          <box key={name} height={1} backgroundColor={sel ? C.accent : C.panel} paddingLeft={1}>
            <text fg={sel ? C.bg : C.fg} wrapMode="none" attributes={sel ? TextAttributes.BOLD : 0}>
              {name}
              {name === saved ? " ●" : ""}
            </text>
          </box>
        );
      })}
    </Dialog>
  );
}

export function Help({ keymap, screen }: { keymap: Keymap; screen: { width: number; height: number } }) {
  const C = useTheme();
  const actions = Object.keys(DEFAULT_KEYBINDS) as Action[];
  const keyW = Math.max(...actions.map((a) => keymap.label(a).length)) + 2;
  const height = Math.min(actions.length + 4, screen.height - 2);
  return (
    <Dialog title="Keybinds" hint="config name · any key to close" width={Math.min(86, screen.width - 4)} height={height}>
      {actions.slice(0, Math.max(0, height - 4)).map((a) => (
        <text key={a} wrapMode="none">
          <span fg={C.accent}>{keymap.label(a).padEnd(keyW)}</span>
          <span fg={C.fg}>{DEFAULT_KEYBINDS[a][1].padEnd(40)}</span>
          <span fg={C.dim}>{a}</span>
        </text>
      ))}
    </Dialog>
  );
}
