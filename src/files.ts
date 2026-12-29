import * as v from "vscode";
import { homedir } from "node:os";
import { dirname, isAbsolute, resolve, sep } from "node:path";
import { writeFile } from "node:fs/promises";

let directory: string | undefined;
export function workingDirectory(doc: v.TextDocument) {
  return (
    directory ??
    v.workspace.getWorkspaceFolder(doc.uri)?.uri.fsPath ??
    (doc.uri.scheme === "file"
      ? dirname(doc.fileName)
      : v.workspace.workspaceFolders?.[0]?.uri.fsPath)
  );
}

export function fileUri(input: string, root?: string) {
  const file = input.replace(/^"(.*)"$/, "$1").replace(/^'(.*)'$/, "$1");
  const path = /^~([\\/]|$)/.test(file)
    ? resolve(homedir(), file.slice(2))
    : file;
  if (!isAbsolute(path) && !root)
    throw Error("Enter an absolute path or use :cd first");
  return v.Uri.file(isAbsolute(path) ? path : resolve(root!, path));
}

export async function changeDirectory(uri: v.Uri) {
  if (!((await v.workspace.fs.stat(uri)).type & v.FileType.Directory))
    throw Error("Not a directory");
  directory = uri.fsPath;
  v.window.setStatusBarMessage(directory, 2500);
}

export async function writeAs(editor: v.TextEditor, uri: v.Uri) {
  const doc = editor.document;
  if (doc.uri.toString() === uri.toString()) return doc.save();
  if (!v.workspace.isTrusted)
    throw Error("Writing a new path requires a trusted workspace");
  const version = doc.version;
  // Exclusive creation prevents overwriting an existing file or a symlink.
  await writeFile(uri.fsPath, doc.getText(), { encoding: "utf8", flag: "wx" });
  if (editor === v.window.activeTextEditor && doc.version === version) {
    await v.window.showTextDocument(uri, {
      preview: false,
      selection: editor.selection,
    });
  }
  return true;
}

export async function paths(
  root: string | undefined,
  input: string,
  foldersOnly: boolean,
) {
  const split = Math.max(input.lastIndexOf("/"), input.lastIndexOf("\\")) + 1;
  const prefix = input.slice(0, split);
  const partial = input.slice(split).toLowerCase();
  const entries = await v.workspace.fs.readDirectory(
    fileUri(prefix || ".", root),
  );
  return entries
    .filter(
      ([name, type]) =>
        (!foldersOnly || type & v.FileType.Directory) &&
        name.toLowerCase().startsWith(partial),
    )
    .sort(([a], [b]) => a.localeCompare(b))
    .slice(0, 150)
    .map(
      ([name, type]) =>
        prefix + name + (type & v.FileType.Directory ? sep : ""),
    );
}

export async function pickFile(doc: v.TextDocument) {
  const root = workingDirectory(doc);
  if (!root) return v.commands.executeCommand("workbench.action.quickOpen");
  let path = root;
  while (true) {
    const entries = await v.workspace.fs.readDirectory(v.Uri.file(path));
    const items = entries
      .map(([name, type]) => ({
        label: name,
        directory: !!(type & v.FileType.Directory),
        iconPath: new v.ThemeIcon(
          type & v.FileType.Directory ? "folder" : "file",
        ),
      }))
      .sort(
        (a, b) =>
          Number(b.directory) - Number(a.directory) ||
          a.label.localeCompare(b.label),
      );
    items.unshift({
      label: "..",
      directory: true,
      iconPath: new v.ThemeIcon("arrow-up"),
    });
    const item = await v.window.showQuickPick(items, { title: path });
    if (!item) return;
    path = resolve(path, item.label);
    if (!item.directory)
      return v.window.showTextDocument(v.Uri.file(path), { preview: false });
  }
}

type Change = { uri: v.Uri };
type Git = {
  getAPI(version: 1): {
    repositories: {
      state: {
        indexChanges: Change[];
        workingTreeChanges: Change[];
        untrackedChanges: Change[];
        mergeChanges: Change[];
      };
    }[];
  };
};

export async function changedFiles() {
  const git = await v.extensions.getExtension<Git>("vscode.git")?.activate();
  if (!git) return v.commands.executeCommand("workbench.view.scm");
  const items = new Map<string, v.Uri>();
  for (const { state } of git.getAPI(1).repositories) {
    for (const change of [
      ...state.indexChanges,
      ...state.workingTreeChanges,
      ...state.mergeChanges,
      ...(state.untrackedChanges ?? []),
    ])
      items.set(change.uri.toString(), change.uri);
  }
  if (!items.size) {
    v.window.setStatusBarMessage("No changed files", 2000);
    return;
  }
  const pick = await v.window.showQuickPick(
    [...items.values()].map((uri) => ({
      label: v.workspace.asRelativePath(uri),
      uri,
    })),
    { title: "Changed files" },
  );
  if (!pick) return;
  try {
    await v.window.showTextDocument(pick.uri, { preview: false });
  } catch {
    await v.commands.executeCommand("workbench.view.scm");
  }
}
