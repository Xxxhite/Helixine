const { devDependencies } = require("./package.json");
const base = "abcdefghijklmnopqrstuvwxyz0123456789`-=[]\\;',./";
const shift = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ)!@#$%^&*(~_+{}|:"<>?';
const keys = [...base, ...shift].map((args, i) => ({
  args,
  key: i < base.length ? args : "shift+" + base[i - base.length],
}));
keys.push(
  { key: "space", args: " " },
  ...[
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
const manifest = {
  name: "helixine",
  displayName: "Helixine — Helix for VS Code",
  publisher: "xxxhite",
  version: "0.1.0",
  description: "Selection-first modal editing for VS Code",
  engines: { vscode: "^1.95.0" },
  categories: ["Keymaps"],
  activationEvents: ["onStartupFinished"],
  main: "./out/extension.js",
  scripts: {
    build: "tsc",
    "vscode:prepublish": "npm run build",
    package:
      "vsce package --no-dependencies --allow-missing-repository --skip-license",
  },
  devDependencies,
  contributes: {
    configuration: {
      title: "Helixine",
      properties: {
        "helixine.smartLineNumbers": {
          type: "boolean",
          default: true,
          description: "普通和选择模式显示相对行号，插入模式显示绝对行号。",
        },
      },
    },
    commands: [{ command: "helixine.key", title: "Helixine Key" }],
    menus: { commandPalette: [{ command: "helixine.key", when: "false" }] },
    keybindings: keys.map((x) => ({
      ...x,
      command: "helixine.key",
      when:
        "editorTextFocus && !editorReadonly && !inSnippetMode && !suggestWidgetVisible && !renameInputVisible && helixine.mode" +
        (x.key === "escape" ? "" : " && helixine.mode != insert"),
    })),
  },
};
require("fs").writeFileSync("package.json", JSON.stringify(manifest, null, 2));
