import {
  readFile,
  writeFile,
  rename,
  unlink,
  mkdir,
  stat,
} from "node:fs/promises";
import { join } from "node:path";
import { randomUUID } from "node:crypto";
import * as v from "vscode";

const begin = "/* Helixine overlay: begin */";
const end = "/* Helixine overlay: end */";
const block = `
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
    bottom: calc(anchor(bottom, 20px) + 16px) !important;
    right: calc(min(anchor(--helixine-map left, anchor(right, 20px)), anchor(right, 20px) + 128px) + 16px) !important;
    max-height: calc(anchor-size(height, 70vh) - 32px);
    max-width: calc(anchor-size(width, 70vw) - 32px);
    overflow: hidden;
    pointer-events: none;
    z-index: 10000;
    height: auto !important;
    padding: 10px 14px !important;
    border: 1px solid var(--vscode-widget-border, #8888);
    border-radius: 6px;
    box-shadow: 0 4px 14px var(--vscode-widget-shadow);
    color: var(--vscode-editorWidget-foreground);
    background: var(--vscode-editorWidget-background);
    background-image: linear-gradient(var(--vscode-editorWidget-background), var(--vscode-editorWidget-background)) !important;
    backdrop-filter: blur(14px);
    opacity: 1 !important;
    font: 14px/1.5 var(--monaco-monospace-font);
  }
  .statusbar-item[id$="helixine.overlay"] > a { display: none !important; }
  .statusbar-item[id$="helixine.overlay"]::after {
    content: attr(aria-label);
    white-space: pre;
  }
  .statusbar-item[id$="helixine.overlay"]::first-line {
    color: var(--vscode-textLink-foreground);
    font-weight: bold;
  }
}
${end}
`;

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
  if (source.slice(start, after) !== block.trim())
    throw Error(
      "The Helixine CSS block was modified externally. No changes made.",
    );
  return (
    source.slice(0, source[start - 1] === "\n" ? start - 1 : start) +
    source.slice(after + Number(source[after] === "\n"))
  );
}

export async function updateOverlay(enable: boolean, storage: string) {
  const source = await readFile(stylesheet, "utf8");
  const clean = withoutOverlay(source);
  const result = enable ? clean + block : clean;
  if (result === source) return;
  const id = randomUUID();
  if (enable) {
    await mkdir(storage, { recursive: true });
    await writeFile(join(storage, "workbench-" + id + ".css.bak"), source, {
      flag: "wx",
    });
  }
  const temp = stylesheet + "." + id + ".tmp";
  const { mode } = await stat(stylesheet);
  try {
    await writeFile(temp, result, { flag: "wx", mode });
    if ((await readFile(stylesheet, "utf8")) !== source)
      throw Error("The stylesheet changed. Please retry.");
    await rename(temp, stylesheet);
  } finally {
    await unlink(temp).catch(() => {});
  }
}

export async function registerOverlay(
  context: v.ExtensionContext,
  activate: (enabled: boolean) => void,
) {
  const key = "overlayStylesheet";
  if (context.globalState.get(key) === stylesheet) {
    const installed = await readFile(stylesheet, "utf8").then(
      (text) => text.includes(block),
      () => false,
    );
    activate(installed);
  }
  let busy = false;
  async function change(enable: boolean) {
    if (busy) return;
    busy = true;
    try {
      const action = enable ? "Enable Overlay" : "Remove Overlay";
      const detail = enable
        ? "This experimental feature modifies the shared VS Code stylesheet and may trigger an installation integrity warning. A backup will be saved. Remove the overlay before uninstalling Helixine."
        : "This removes only Helixine's CSS from this VS Code installation.";
      const approved = await v.window.showWarningMessage(
        "Helixine: " + action + "?",
        { modal: true, detail: detail + "\n\n" + stylesheet },
        action,
      );
      if (approved !== action) return;
      await updateOverlay(enable, context.globalStorageUri.fsPath);
      await context.globalState.update(key, enable ? stylesheet : undefined);
      if (!enable) activate(false);
      const reload = "Reload Window";
      if (
        (await v.window.showInformationMessage(
          "Helixine: Reload any open windows to apply this change.",
          reload,
        )) === reload
      )
        await v.commands.executeCommand("workbench.action.reloadWindow");
    } catch (error) {
      v.window.showErrorMessage("Helixine overlay: " + String(error));
    } finally {
      busy = false;
    }
  }
  context.subscriptions.push(
    v.commands.registerCommand("helixine.enableOverlay", () => change(true)),
    v.commands.registerCommand("helixine.removeOverlay", () => change(false)),
  );
}
