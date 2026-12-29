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
      ? "(helixine.mode != insert || helixine.register)"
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
const manifest = {
  name: "helixine",
  displayName: "Helixine — Helix for VS Code",
  publisher: "xxxhite",
  version: "1.0.0",
  description: "Selection-first modal editing for VS Code",
  engines: { vscode: "^1.95.0" },
  categories: ["Keymaps"],
  activationEvents: ["onStartupFinished"],
  extensionKind: ["ui"],
  main: "./out/extension.js",
  scripts: {
    "test:host": "npm run build && node tests/launch.cjs",
    test: "npm run build && node --test tests/*.test.cjs",
    build: "tsc && node build-native.cjs",
    "vscode:prepublish": "npm run build",
    prepackage: `node -e "require('node:fs').mkdirSync('dist', { recursive: true })"`,
    package:
      "vsce package --out dist --readme-path README.en.md --no-dependencies --allow-missing-repository --skip-license",
  },
  devDependencies,
  contributes: {
    configuration: {
      title: "Helixine",
      properties: {
        "helixine.configPath": {
          type: "string",
          scope: "application",
          default: "",
          description:
            "Absolute path to a Helix TOML file. Supports common keys.normal, keys.select and keys.insert mappings.",
        },
        "helixine.prefixHints": {
          type: "boolean",
          default: true,
          description: "Show key hints in the status bar.",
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
      { command: "helixine.command", title: "Helixine: Command Line" },
      { command: "helixine.reload", title: "Helixine: Reload Config" },
      { command: "helixine.key", title: "Helixine Key" },
    ],
    menus: { commandPalette: [{ command: "helixine.key", when: "false" }] },
    keybindings: bindings,
  },
};
require("fs").writeFileSync("package.json", JSON.stringify(manifest, null, 2));
