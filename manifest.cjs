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
  version: "0.2.1",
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
    package:
      "vsce package --no-dependencies --allow-missing-repository --skip-license",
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
            "可选的 Helix TOML 绝对路径，读取 keys.normal 和 keys.select 的常用命令。",
        },
        "helixine.prefixHints": {
          type: "boolean",
          default: true,
          description: "在状态栏显示组合键提示。",
        },
        "helixine.ime.weasel.enabled": {
          type: "boolean",
          default: false,
          scope: "application",
          description:
            "Windows 小狼毫：普通和选择模式切换英文并拦截组字，插入模式恢复此前的中文状态。",
        },
        "helixine.smartLineNumbers": {
          type: "boolean",
          default: true,
          description: "普通和选择模式显示相对行号，插入模式显示绝对行号。",
        },
      },
    },
    commands: [
      { command: "helixine.command", title: "Helixine: Command Line" },
      { command: "helixine.reload", title: "Helixine: Reload Config" },
      { command: "helixine.key", title: "Helixine Key" },
    ],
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
