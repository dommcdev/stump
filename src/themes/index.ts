// Built-in themes. All but stump.json are copied from opencode (MIT, see LICENSE-opencode).
// Format: https://opencode.ai/docs/themes

import stump from "./stump.json" with { type: "json" };
import aura from "./aura.json" with { type: "json" };
import ayu from "./ayu.json" with { type: "json" };
import carbonfox from "./carbonfox.json" with { type: "json" };
import catppuccin from "./catppuccin.json" with { type: "json" };
import catppuccin_frappe from "./catppuccin-frappe.json" with { type: "json" };
import catppuccin_macchiato from "./catppuccin-macchiato.json" with { type: "json" };
import cobalt2 from "./cobalt2.json" with { type: "json" };
import cursor from "./cursor.json" with { type: "json" };
import dracula from "./dracula.json" with { type: "json" };
import everforest from "./everforest.json" with { type: "json" };
import flexoki from "./flexoki.json" with { type: "json" };
import github from "./github.json" with { type: "json" };
import gruvbox from "./gruvbox.json" with { type: "json" };
import kanagawa from "./kanagawa.json" with { type: "json" };
import lucent_orng from "./lucent-orng.json" with { type: "json" };
import material from "./material.json" with { type: "json" };
import matrix from "./matrix.json" with { type: "json" };
import mercury from "./mercury.json" with { type: "json" };
import monokai from "./monokai.json" with { type: "json" };
import nightowl from "./nightowl.json" with { type: "json" };
import nord from "./nord.json" with { type: "json" };
import one_dark from "./one-dark.json" with { type: "json" };
import opencode from "./opencode.json" with { type: "json" };
import orng from "./orng.json" with { type: "json" };
import osaka_jade from "./osaka-jade.json" with { type: "json" };
import palenight from "./palenight.json" with { type: "json" };
import rosepine from "./rosepine.json" with { type: "json" };
import solarized from "./solarized.json" with { type: "json" };
import synthwave84 from "./synthwave84.json" with { type: "json" };
import tokyonight from "./tokyonight.json" with { type: "json" };
import vercel from "./vercel.json" with { type: "json" };
import vesper from "./vesper.json" with { type: "json" };
import zenburn from "./zenburn.json" with { type: "json" };

export const BUILTIN_THEMES: Record<string, unknown> = {
  "stump": stump,
  "aura": aura,
  "ayu": ayu,
  "carbonfox": carbonfox,
  "catppuccin": catppuccin,
  "catppuccin-frappe": catppuccin_frappe,
  "catppuccin-macchiato": catppuccin_macchiato,
  "cobalt2": cobalt2,
  "cursor": cursor,
  "dracula": dracula,
  "everforest": everforest,
  "flexoki": flexoki,
  "github": github,
  "gruvbox": gruvbox,
  "kanagawa": kanagawa,
  "lucent-orng": lucent_orng,
  "material": material,
  "matrix": matrix,
  "mercury": mercury,
  "monokai": monokai,
  "nightowl": nightowl,
  "nord": nord,
  "one-dark": one_dark,
  "opencode": opencode,
  "orng": orng,
  "osaka-jade": osaka_jade,
  "palenight": palenight,
  "rosepine": rosepine,
  "solarized": solarized,
  "synthwave84": synthwave84,
  "tokyonight": tokyonight,
  "vercel": vercel,
  "vesper": vesper,
  "zenburn": zenburn,
};
