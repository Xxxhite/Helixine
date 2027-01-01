function overlaySettings() {
  const settings = {};
  for (const [key, initial, minimum, maximum, description] of [
    ["opacity", 1, 0, 1, "Background opacity multiplier. Text stays opaque."],
    ["blur", 14, 0, 64, "Backdrop blur radius in pixels."],
    ["borderRadius", 6, 0, 48, "Corner radius in pixels."],
    [
      "fontSize",
      0,
      0,
      64,
      "Font size in pixels. Zero follows the editor size minus one.",
    ],
    [
      "padding",
      10,
      0,
      48,
      "Vertical padding in pixels. Horizontal padding adds four pixels.",
    ],
    ["margin", 16, 0, 128, "Distance from the editor edges in pixels."],
  ]) {
    settings["helixine.overlay." + key] = {
      type: key === "opacity" ? "number" : "integer",
      scope: "application",
      default: initial,
      minimum,
      maximum,
      description:
        description +
        " Reapply the experimental overlay and fully restart VS Code.",
    };
  }
  for (const key of ["backgroundColor", "borderColor"]) {
    settings["helixine.overlay." + key] = {
      type: "string",
      scope: "application",
      default: "",
      pattern: "^(?:#[0-9a-fA-F]{6}(?:[0-9a-fA-F]{2})?)?$",
      description:
        (key === "backgroundColor" ? "Background" : "Border") +
        " color (#RRGGBB or #RRGGBBAA). Leave empty for the theme. Reapply the experimental overlay and fully restart VS Code.",
    };
  }
  return settings;
}
const { devDependencies } = require("./package.json");
const base = "abcdefghijklmnopqrstuvwxyz0123456789`-=[]\\;',./";
const shift = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ)!@#$%^&*(~_+{}|:"<>?';
const keys = [...base, ...shift].map((args, i) => ({
  args,
  key: i < base.length ? args : "shift+" + base[i - base.length],
}));
keys.push(
  { key: "space", args: " " },
  ...["left", "right", "up", "down", "home", "end", "pageup", "pagedown"].map(
    (key) => ({ key, args: key }),
  ),
  ...[
    "ctrl+w",
    "ctrl+b",
    "ctrl+f",
    "ctrl+s",
    "ctrl+c",
    "ctrl+v",
    "ctrl+h",
    "ctrl+j",
    "ctrl+k",
    "ctrl+l",
    "ctrl+q",
    "ctrl+t",
    "alt+shift+8",
    "alt+shift+;",
    "alt+x",
    "alt+shift+j",
    "alt+shift+c",
    "alt+shift+k",
    "alt+shift+9",
    "alt+shift+0",
    "alt+,",
    "alt+-",
    "alt+shift+-",
    "alt+`",
    "ctrl+a",
    "ctrl+x",
    "ctrl+o",
    "ctrl+i",
    "ctrl+/",
    "alt+c",
    "alt+.",
    "alt+u",
    "alt+shift+u",
    "alt+shift+1",
    "alt+shift+\\",
    "alt+j",
    "alt+k",
    "alt+d",
    "alt+m",
    "alt+o",
    "alt+i",
    "alt+s",
    "alt+;",
    "ctrl+d",
    "ctrl+u",
    "escape",
  ].map((key) => ({ key, args: key })),
);
const windowOnly = new Set([
  "ctrl+v",
  "ctrl+h",
  "ctrl+j",
  "ctrl+k",
  "ctrl+l",
  "ctrl+q",
  "ctrl+t",
]);
const insertKeys = [
  "tab",
  "shift+tab",
  "ctrl+w",
  "alt+backspace",
  "alt+d",
  "alt+delete",
  "ctrl+u",
  "ctrl+k",
  "ctrl+h",
  "ctrl+d",
  "ctrl+j",
  "ctrl+r",
  "ctrl+x",
  "ctrl+s",
];
const focused =
  "editorTextFocus && !editorReadonly && !renameInputVisible && !inSnippetMode && !suggestWidgetVisible && !isComposing";
function bind(key, args, when) {
  // Never let the host close a tab while deleting a word or entering Window mode.
  const target =
    key === "ctrl+w"
      ? "editorTextFocus && !editorReadonly && !renameInputVisible"
      : focused;
  return { key, args, command: "helixine.key", when: target + " && " + when };
}
const bindings = keys.map(({ key, args }) => {
  if (key === "escape") return bind(key, args, "helixine.mode");
  if (windowOnly.has(key)) return bind(key, args, "helixine.window");
  const condition =
    args.length === 1
      ? "(helixine.mode != insert || helixine.register || helixine.insertSequences)"
      : "helixine.mode != insert";
  const mapped =
    args.length === 1
      ? " || helixine.insertKeys =~ /," + args.codePointAt(0) + ",/"
      : "";
  return bind(key, args, "helixine.mode && (" + condition + mapped + ")");
});
for (const key of insertKeys)
  bindings.push(
    bind(
      key,
      key,
      "helixine.mode == insert" +
        (key === "ctrl+w" ? "" : " && !helixine.register") +
        (key.includes("tab")
          ? " && !editorTabMovesFocus && !inlineSuggestionVisible"
          : ""),
    ),
  );
bindings.push({
  key: "ctrl+r",
  command: "helixine.searchRegister",
  when: "helixine.searchPrompt && inQuickOpen",
});
for (const [key, args] of Object.entries({
  "ctrl+v": "right",
  "ctrl+s": "below",
  "ctrl+t": "preview",
  "alt+enter": "background",
  "ctrl+c": "cancel",
})) {
  bindings.push({
    key,
    command: "helixine.picker",
    args,
    when: "helixine.picker && inQuickOpen",
  });
}
for (const [key, direction] of Object.entries({
  "ctrl+p": "Previous",
  "shift+tab": "Previous",
  "ctrl+n": "Next",
  tab: "Next",
})) {
  bindings.push({
    key,
    command: "workbench.action.quickOpenSelect" + direction,
    when: "helixine.picker && inQuickOpen",
  });
}
function modeSettings(mode, color) {
  return {
    [`helixine.statusBar.${mode}Name`]: {
      type: "string",
      default: "",
      description: `Custom label for ${mode} mode. Leave empty to use the full or abbreviated name.`,
    },
    [`helixine.statusBar.${mode}Color`]: {
      type: "string",
      format: "color",
      default: color,
      description: `Text color for ${mode} mode.`,
    },
  };
}

const manifest = {
  name: "helixine",
  displayName: "Helixine — Helix for VS Code",
  publisher: "Xxxhite",
  icon: "icon.png",
  license: "MIT",
  repository: { type: "git", url: "https://github.com/Xxxhite/Helixine.git" },
  version: require("./package.json").version,
  description: "Selection-first modal editing for VS Code",
  engines: { vscode: "^1.95.0" },
  categories: ["Keymaps"],
  activationEvents: ["*"],
  extensionKind: ["ui"],
  main: "./out/extension.js",
  scripts: {
    "test:host": "npm run build && node tests/launch.cjs",
    test: "npm run build && node --test tests/*.test.cjs",
    build: "tsc && node build-native.cjs",
    "vscode:prepublish": "npm run build",
    prepackage: `node -e "require('node:fs').mkdirSync('dist', { recursive: true })"`,
    package:
      "vsce package --out dist --readme-path README.en.md --no-dependencies",
  },
  devDependencies,
  contributes: {
    configuration: {
      title: "Helixine",
      properties: {
        ...overlaySettings(),
        "helixine.configPath": {
          type: "string",
          scope: "application",
          default: "",
          description:
            "Absolute path to a Helix TOML file. Supports common keys.normal, keys.select and keys.insert mappings.",
        },
        "helixine.statusBar.alignment": {
          type: "string",
          enum: ["left", "right"],
          default: "left",
          description: "Side of the status bar for the mode label.",
        },
        "helixine.keySequence.enabled": {
          type: "boolean",
          default: true,
          description:
            "Show pending keys, counts and registers separately from the mode.",
        },
        "helixine.keySequence.alignment": {
          type: "string",
          enum: ["left", "right"],
          default: "right",
          description: "Side of the status bar for pending keys.",
        },
        "helixine.keySequence.priority": {
          type: "integer",
          default: 10000,
          description: "Higher values move the pending keys farther left.",
        },
        "helixine.hints.enabled": {
          type: "boolean",
          default: true,
          description: "Show available commands after a prefix key.",
        },
        "helixine.hints.detail": {
          type: "string",
          enum: ["full", "compact"],
          default: "full",
          description: "Show detailed key menus and register previews, or compact hints without register contents.",
        },
        "helixine.hints.position": {
          type: "string",
          enum: ["bottomRight", "cursor", "statusBar", "off"],
          default: "bottomRight",
          description:
            "Where to show prefix hints. Short files use compact hints. Very long generated lines may trigger a status bar summary.",
        },
        "helixine.hints.delay": {
          type: "integer",
          default: 300,
          minimum: 0,
          maximum: 5000,
          description: "Milliseconds to wait before showing prefix hints.",
        },
        "helixine.statusBar.priority": {
          type: "integer",
          default: 100000,
          description: "Higher values move the mode indicator farther left.",
        },
        "helixine.statusBar.showFullMode": {
          type: "boolean",
          default: true,
          description:
            "Show NORMAL, INSERT and SELECT instead of NOR, INS and SEL.",
        },
        "helixine.statusBar.colored": {
          type: "boolean",
          default: true,
          description: "Color the mode label by editing mode.",
        },
        ...modeSettings("normal", "#89B4FA"),
        ...modeSettings("insert", "#A6E3A1"),
        ...modeSettings("select", "#CBA6F7"),
        "helixine.prefixHints": {
          type: "boolean",
          default: true,
          deprecationMessage: "Use helixine.hints.enabled instead.",
        },
        "helixine.ime.weasel.enabled": {
          type: "boolean",
          default: false,
          scope: "application",
          description:
            "Switch Weasel to English in Normal and Select, and restore the previous input state in Insert (Windows).",
        },
        "helixine.smartLineNumbers": {
          type: "boolean",
          default: true,
          description:
            "Use relative line numbers in Normal and Select, and absolute line numbers in Insert.",
        },
      },
    },
    commands: [
      {
        command: "helixine.enableOverlay",
        title: "Helixine: Enable Experimental Overlay",
      },
      {
        command: "helixine.removeOverlay",
        title: "Helixine: Remove Experimental Overlay",
      },
      { command: "helixine.command", title: "Helixine: Command Line" },
      { command: "helixine.reload", title: "Helixine: Reload Config" },
      { command: "helixine.key", title: "Helixine Key" },
    ],
    menus: { commandPalette: [{ command: "helixine.key", when: "false" }] },
    keybindings: bindings,
  },
};
require("fs").writeFileSync("package.json", JSON.stringify(manifest, null, 2));
