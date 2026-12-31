import * as v from "vscode";

export interface FileItem extends v.QuickPickItem {
  uri: v.Uri;
  column?: v.ViewColumn;
  directory?: boolean;
}
type Action = "open" | "right" | "below" | "cancel" | "preview" | "background";
export async function chooseFiles<T extends FileItem>(
  title: string,
  items: T[],
) {
  const box = v.window.createQuickPick<T>();
  box.title = title;
  box.canSelectMany = true;
  box.ignoreFocusOut = true;
  box.matchOnDescription = true;
  box.matchOnDetail = true;
  box.placeholder =
    "Enter open · Ctrl+V right · Ctrl+S below · Ctrl+T preview · Alt+Enter background";
  box.items = items;
  const initial = items.find((item) => !item.directory) ?? items[0];
  if (initial) box.activeItems = [initial];
  const origin = v.window.activeTextEditor;
  const originalTabs = new Set(v.window.tabGroups.activeTabGroup.tabs);
  let temporaryTab: v.Tab | undefined;
  let timer: ReturnType<typeof setTimeout> | undefined;
  let preview = false,
    closed = false;
  let pending = Promise.resolve();
  const selected = () =>
    box.selectedItems.length ? box.selectedItems : box.activeItems;
  const show = (uri: v.Uri, temporary: boolean) => {
    pending = pending
      .then(async () => {
        if (closed || (temporary && !preview)) return;
        if (
          temporary &&
          uri.scheme === "file" &&
          (await v.workspace.fs.stat(uri)).size > 1024 * 1024
        )
          return;
        if (
          closed ||
          (temporary && (!preview || box.activeItems[0]?.uri !== uri))
        )
          return;
        await v.window.showTextDocument(uri, {
          preserveFocus: true,
          preview: temporary,
        });
        if (temporary) {
          const tab = v.window.tabGroups.activeTabGroup.activeTab;
          if (
            tab?.isPreview &&
            !originalTabs.has(tab) &&
            tab.input instanceof v.TabInputText &&
            tab.input.uri.toString() === uri.toString()
          )
            temporaryTab = tab;
        }
      })
      .catch(() => {
        box.title = title + " · Preview unavailable";
      });
  };
  function schedule() {
    clearTimeout(timer);
    const item = box.activeItems[0];
    box.title = title + (preview ? " · Preview" : "");
    if (preview && item && !item.directory)
      timer = setTimeout(() => show(item.uri, true), 170);
  }
  const handlers: v.Disposable[] = [];
  try {
    const answer = await new Promise<{
      items: readonly T[];
      split?: "right" | "below";
    }>((resolve) => {
      function accept(action: Action) {
        if (closed) return;
        if (action === "preview") {
          preview = !preview;
          schedule();
          if (!preview && origin && !origin.document.isClosed)
            show(origin.document.uri, false);
          return;
        }
        const picks = selected().slice();
        if (action === "background") {
          for (const item of picks) if (!item.directory) show(item.uri, false);
          return;
        }
        if (action !== "cancel" && !picks.length) return;
        if (
          action !== "cancel" &&
          picks.length > 1 &&
          picks.some((item) => item.directory)
        ) {
          box.title = "Choose one directory or multiple files";
          return;
        }
        closed = true;
        resolve({
          items: action === "cancel" ? [] : picks,
          split: action === "right" || action === "below" ? action : undefined,
        });
        box.hide();
      }
      handlers.push(
        box.onDidHide(() => accept("cancel")),
        box.onDidAccept(() => accept("open")),
        box.onDidChangeActive(schedule),
        v.commands.registerCommand("helixine.picker", (action: Action) =>
          accept(action),
        ),
      );
      void v.commands.executeCommand("setContext", "helixine.picker", true);
      box.show();
    });
    await pending;
    if (
      temporaryTab?.isPreview &&
      !temporaryTab.isDirty &&
      v.window.tabGroups.all.some((g) => g.tabs.includes(temporaryTab!))
    )
      await v.window.tabGroups.close(temporaryTab, true);
    if (
      origin &&
      !origin.document.isClosed &&
      v.window.activeTextEditor !== origin
    )
      await v.window.showTextDocument(origin.document, {
        viewColumn: origin.viewColumn,
        preserveFocus: false,
      });
    return answer;
  } finally {
    clearTimeout(timer);
    for (const h of handlers) h.dispose();
    box.dispose();
    await v.commands.executeCommand("setContext", "helixine.picker", false);
  }
}

export async function openPicked(
  result: Awaited<ReturnType<typeof chooseFiles>>,
) {
  const { items, split } = result;
  if (!items.length) return;
  if (split)
    await v.commands.executeCommand(
      split === "right"
        ? "workbench.action.newGroupRight"
        : "workbench.action.newGroupBelow",
    );
  const column = v.window.tabGroups.activeTabGroup.viewColumn;
  for (const item of items)
    await v.window.showTextDocument(item.uri, {
      preview: false,
      viewColumn: split ? column : (item.column ?? column),
    });
}

export async function workspaceFiles() {
  if (!v.workspace.workspaceFolders?.length)
    return v.commands.executeCommand("workbench.action.quickOpen");
  const files = await v.workspace.findFiles("**/*", undefined, 5001);
  if (files.length > 5000 || !files.length)
    return v.commands.executeCommand("workbench.action.quickOpen");
  const items = files.map((uri) => ({
    label: v.workspace.asRelativePath(uri),
    uri,
  }));
  return openPicked(await chooseFiles("Workspace files", items));
}
