import {
  readFile,
  writeFile,
  rename,
  unlink,
  mkdir,
  stat,
} from "node:fs/promises";
import { join } from "node:path";
import { createHash, randomUUID } from "node:crypto";
import * as v from "vscode";

const begin = "/* Helixine overlay: begin */";
const end = "/* Helixine overlay: end */";
const originalFont = "font: 14px/1.5 var(--monaco-monospace-font);";
function renderOverlay(style?: {
  margin: number;
  padding: number;
  radius: number;
  border: string;
  background: string;
  blur: number;
  font: string;
}) {
  const margin = style?.margin ?? 16;
  const padding = style?.padding ?? 10;
  const background =
    style?.background ?? "var(--vscode-editorWidget-background)";
  return `
${begin}
@supports (position-anchor: --helixine-editor) {
  .editor-group-container.active .editor-instance .monaco-editor > .overflow-guard > .monaco-scrollable-element {
    anchor-name: --helixine-editor;
  }
  .editor-group-container.active .editor-instance .monaco-editor > .overflow-guard > .minimap {
    anchor-name: --helixine-map;
  }
  .statusbar-item[id$="helixine.overlay"] {
    position: fixed !important;
    display: block;
    position-anchor: --helixine-editor;
    top: auto !important;
    left: auto !important;
    bottom: calc(anchor(bottom, 20px) + ${margin}px) !important;
    right: calc(min(anchor(--helixine-map left, anchor(right, 20px)), anchor(right, 20px) + 128px) + ${margin}px) !important;
    max-height: calc(anchor-size(height, 70vh) - ${2 * margin}px);
    max-width: calc(anchor-size(width, 70vw) - ${2 * margin}px);
    ${
      style
        ? `overflow: auto;
    scrollbar-width: thin;
    scrollbar-color: var(--vscode-scrollbarSlider-background) transparent;
    pointer-events: auto;`
        : `overflow: hidden;
    pointer-events: none;`
    }
    z-index: 10000;
    height: auto !important;
    padding: ${padding}px ${padding + 4}px !important;
    border: 1px solid ${style?.border ?? "var(--vscode-widget-border, #8888)"};
    border-radius: ${style ? style.radius + "px !important" : "6px"};
    box-shadow: 0 4px 14px var(--vscode-widget-shadow);
    color: var(--vscode-editorWidget-foreground);
    background: ${style ? "transparent !important" : background};
    background-image: linear-gradient(${background}, ${background}) !important;
    backdrop-filter: blur(${style?.blur ?? 14}px);
    opacity: 1 !important;
    ${style?.font ?? originalFont}
  }
  .statusbar-item[id$="helixine.overlay"] > a { display: none !important; }
  .statusbar-item[id$="helixine.overlay"]::after {
    content: attr(aria-label);
    white-space: ${style ? "pre-wrap" : "pre"};
  }
  .statusbar-item[id$="helixine.overlay"]::first-line {
    color: var(--vscode-textLink-foreground);
    font-weight: bold;
  }
}
${end}
`;
}

function checksum(css: string) {
  return createHash("sha256").update(css).digest("hex");
}

const presets = {
  default: {
    opacity: 1,
    blur: 14,
    borderRadius: 6,
    fontSize: 0,
    padding: 10,
    margin: 16,
  },
  minimal: {
    opacity: 0.96,
    blur: 0,
    borderRadius: 2,
    fontSize: 13,
    padding: 6,
    margin: 10,
  },
  glass: {
    opacity: 0.72,
    blur: 24,
    borderRadius: 14,
    fontSize: 15,
    padding: 12,
    margin: 18,
  },
  classic: {
    opacity: 1,
    blur: 10,
    borderRadius: 0,
    fontSize: 16,
    padding: 8,
    margin: 4,
  },
};

// The stylesheet is shared across workspaces. Only use user-level settings.
function overlayBlock() {
  const style = v.workspace.getConfiguration("helixine.overlay");
  const name =
    style.inspect<keyof typeof presets>("preset")?.globalValue ?? "default";
  if (!Object.hasOwn(presets, name)) throw Error("Invalid overlay preset");
  const preset = presets[name];
  function number(key: keyof typeof preset, max: number) {
    const value = style.inspect<number>(key)?.globalValue ?? preset[key];
    if (
      !Number.isFinite(value) ||
      value < 0 ||
      value > max ||
      (key !== "opacity" && !Number.isInteger(value))
    )
      throw Error("Invalid overlay " + key);
    return value;
  }
  function color(key: string, fallback: string) {
    const value = style.inspect<string>(key)?.globalValue;
    if (!value) return fallback;
    if (
      typeof value !== "string" ||
      !/^#[0-9a-f]{6}([0-9a-f]{2})?$/i.test(value)
    )
      throw Error("Invalid overlay " + key);
    return value;
  }
  const margin = number("margin", 128);
  const padding = number("padding", 48);
  const opacity = number("opacity", 1);
  const blur = number("blur", 64);
  const radius = number("borderRadius", 48);
  const border = color("borderColor", "var(--vscode-widget-border, #8888)");
  const base = color(
    "backgroundColor",
    "var(--vscode-editorWidget-background)",
  );
  const background =
    opacity === 1
      ? base
      : "color-mix(in srgb, " + base + " " + opacity * 100 + "%, transparent)";
  const editor = v.workspace.getConfiguration("editor");
  const family = editor.inspect<string>("fontFamily");
  const size = editor.inspect<number>("fontSize");
  const pixels = size?.globalValue ?? size?.defaultValue ?? 14;
  const fontSize =
    number("fontSize", 64) ||
    (Number.isFinite(pixels) ? Math.max(1, pixels - 1) : 14);
  const names = (family?.globalValue ?? family?.defaultValue ?? "")
    .split(",")
    .map((name) => name.trim().replace(/^(['"])(.*)\1$/, "$2"))
    .filter((name) => /^[\p{L}\p{M}\p{N} ._-]+$/u.test(name))
    .filter((name) => name !== "monospace")
    .map((name) => `"${name}"`);
  names.push("monospace");
  const css = renderOverlay({
    margin,
    padding,
    radius,
    border,
    background,
    blur,
    font: `font: ${fontSize}px/1.5 ${names.join(", ")} !important;`,
  });
  return css.replace(
    begin,
    begin + "\n/* style " + checksum(css.trim()) + " */",
  );
}

function isOverlay(value: string) {
  const marker = /\n\/\* style ([0-9a-f]{64}) \*\//.exec(value);
  if (marker) return checksum(value.replace(marker[0], "")) === marker[1];
  // Accept unmodified 1.2.x overlays so users can update or remove them.
  return (
    value.replace(
      /font: \d+(?:\.\d+)?px\/1\.5 (?:"[\p{L}\p{M}\p{N} ._-]+", )*monospace !important;/u,
      originalFont,
    ) === renderOverlay().trim()
  );
}

export const stylesheet = join(
  v.env.appRoot,
  "out",
  "vs",
  "workbench",
  "workbench.desktop.main.css",
);

// Remove only our delimited block. A backup may predate another extension's changes.
function withoutOverlay(source: string) {
  const start = source.indexOf(begin);
  const finish = source.indexOf(end);
  if (start < 0 && finish < 0) return source;
  if (
    start < 0 ||
    finish < start ||
    start !== source.lastIndexOf(begin) ||
    finish !== source.lastIndexOf(end)
  )
    throw Error("Inconsistent Helixine CSS markers. No changes made.");
  const after = finish + end.length;
  if (!isOverlay(source.slice(start, after)))
    throw Error(
      "The Helixine CSS block was modified externally. No changes made.",
    );
  return (
    source.slice(0, source[start - 1] === "\n" ? start - 1 : start) +
    source.slice(after + Number(source[after] === "\n"))
  );
}

async function replaceFile(
  path: string,
  source: string,
  result: string,
  storage: string,
) {
  if (source === result) return;
  const id = randomUUID();
  const suffix = path === stylesheet ? ".css" : ".html";
  await mkdir(storage, { recursive: true });
  await writeFile(join(storage, "workbench-" + id + suffix + ".bak"), source, {
    flag: "wx",
  });
  const temp = path + "." + id + ".tmp";
  const { mode } = await stat(path);
  try {
    await writeFile(temp, result, { flag: "wx", mode });
    if ((await readFile(path, "utf8")) !== source)
      throw Error("The workbench file changed. Please retry.");
    await rename(temp, path);
  } finally {
    await unlink(temp).catch(() => {});
  }
}

// Only version the existing link. Preserve other extensions' workbench patches.
async function versionLink(enable: boolean, storage: string) {
  for (const host of ["electron-browser", "electron-sandbox"]) {
    const path = join(
      v.env.appRoot,
      "out/vs/code",
      host,
      "workbench/workbench.html",
    );
    let html: string;
    try {
      html = await readFile(path, "utf8");
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code === "ENOENT") continue;
      throw error;
    }
    const link =
      /(<link\b[^>]*?\shref="\.\.\/\.\.\/\.\.\/workbench\/workbench\.desktop\.main\.css)(?:\?helixine=[a-f0-9-]{36})?"/g;
    if (html.match(link)?.length !== 1) return false;
    const query = enable ? "?helixine=" + randomUUID() : "";
    await replaceFile(
      path,
      html,
      html.replace(link, "$1" + query + '"'),
      storage,
    );
    return true;
  }
  return false;
}

export async function updateOverlay(
  enable: boolean,
  storage: string,
  refresh = false,
) {
  const source = await readFile(stylesheet, "utf8");
  const clean = withoutOverlay(source);
  if (refresh && clean === source)
    throw Error(
      "Overlay styles are missing. Run Helixine: Enable Experimental Overlay.",
    );
  const result = enable ? clean + overlayBlock() : clean;
  await replaceFile(stylesheet, source, result, storage);
  try {
    return await versionLink(enable, storage);
  } catch (error) {
    // Do not leave the stylesheet half-updated if the HTML write fails.
    await replaceFile(stylesheet, result, source, storage);
    throw error;
  }
}

export async function registerOverlay(
  context: v.ExtensionContext,
  activate: (enabled: boolean) => void,
  hideHints: () => void,
) {
  const key = "overlayStylesheet";
  let busy = false;
  let enabled = false;
  let prompting = false;
  let timer: ReturnType<typeof setTimeout> | undefined;
  function setting() {
    return v.workspace
      .getConfiguration("helixine.overlay")
      .inspect<boolean>("enabled")?.globalValue;
  }
  async function syncSetting() {
    if ((setting() ?? false) !== enabled) {
      await v.workspace
        .getConfiguration("helixine.overlay")
        .update("enabled", enabled, v.ConfigurationTarget.Global);
    }
  }
  async function reloadWindow(supported: boolean) {
    if (supported) {
      await v.commands.executeCommand("workbench.action.reloadWindow");
    } else {
      void v.window.showInformationMessage(
        "Helixine: Styles updated. Fully restart VS Code to refresh this workbench layout.",
      );
    }
  }
  async function promptRefresh(upgrade = false) {
    if (!enabled || prompting || busy) return;
    prompting = true;
    try {
      const action = "Apply and Reload";
      hideHints();
      const choice = await v.window.showInformationMessage(
        upgrade
          ? "Helixine: Update shared VS Code CSS and its HTML link to scroll long hint menus?"
          : "Helixine: Overlay settings changed. Update shared VS Code CSS and its HTML link?",
        action,
      );
      if (choice !== action || !enabled || busy) return;
      busy = true;
      try {
        const reload = await updateOverlay(
          true,
          context.globalStorageUri.fsPath,
          true,
        );
        await reloadWindow(reload);
      } finally {
        busy = false;
      }
    } catch (error) {
      if (!(error instanceof v.CancellationError))
        void v.window.showErrorMessage("Helixine overlay: " + String(error));
    } finally {
      prompting = false;
    }
  }
  async function change(enable: boolean) {
    if (busy) return;
    clearTimeout(timer);
    busy = true;
    try {
      hideHints();
      const action = enable ? "Enable and Reload" : "Remove and Reload";
      const detail = enable
        ? "This experimental feature modifies the shared VS Code stylesheet and its HTML link and may trigger an installation integrity warning. A backup will be saved. Remove the overlay before uninstalling Helixine."
        : "This removes Helixine's CSS and its stylesheet link version from this VS Code installation.";
      const approved = await v.window.showWarningMessage(
        enable
          ? "Helixine: Enable experimental overlay?"
          : "Helixine: Remove experimental overlay?",
        { modal: true, detail: detail + "\n\n" + stylesheet },
        action,
      );
      if (approved !== action) {
        await syncSetting();
        return;
      }
      const reload = await updateOverlay(
        enable,
        context.globalStorageUri.fsPath,
      );
      enabled = enable;
      await context.globalState.update(key, enable ? stylesheet : undefined);
      await syncSetting();
      if (!enable) activate(false);
      await reloadWindow(reload);
    } catch (error) {
      if (error instanceof v.CancellationError) return;
      void v.window.showErrorMessage("Helixine overlay: " + String(error));
      await syncSetting().catch((reason) =>
        console.warn("Helixine: Cannot sync overlay setting", reason),
      );
    } finally {
      busy = false;
    }
  }
  context.subscriptions.push(
    v.workspace.onDidChangeConfiguration((event) => {
      // Application settings broadcast to every window sharing this installation.
      if (!v.window.state.focused) return;
      if (event.affectsConfiguration("helixine.overlay.enabled")) {
        const requested = setting() ?? false;
        if (!busy && requested !== Boolean(context.globalState.get(key)))
          void change(requested);
        return;
      }
      if (!enabled || !event.affectsConfiguration("helixine.overlay")) return;
      clearTimeout(timer);
      timer = setTimeout(promptRefresh, 650);
    }),
    {
      dispose: () => {
        enabled = false;
        clearTimeout(timer);
      },
    },
    v.commands.registerCommand("helixine.enableOverlay", () => change(true)),
    v.commands.registerCommand("helixine.removeOverlay", () => change(false)),
  );
  const saved = context.globalState.get<string>(key);
  const requested = setting();
  if (saved || requested === true) {
    try {
      const text = await readFile(stylesheet, "utf8");
      if (busy || context.globalState.get(key) !== saved) return;
      if (withoutOverlay(text) !== text) {
        enabled = true;
        activate(true);
        if (!saved) await context.globalState.update(key, stylesheet);
        if (requested === false) await change(false);
        else {
          await syncSetting();
          const block = text.slice(text.indexOf(begin), text.indexOf(end));
          if (
            v.window.state.focused &&
            block.includes("overflow: hidden;") &&
            !context.globalState.get("scrollHintOffered")
          ) {
            await context.globalState.update("scrollHintOffered", true);
            void promptRefresh(true);
          }
        }
      } else if (saved) {
        await context.globalState.update(key, undefined);
        await syncSetting();
        void v.window.showInformationMessage(
          "Helixine: Overlay styles are missing. Using standard hints. Run Helixine: Enable Experimental Overlay to restore them.",
        );
      } else await change(true);
    } catch (error) {
      void v.window.showWarningMessage(
        "Helixine: Using standard hints. " + String(error),
      );
    }
  }
}
