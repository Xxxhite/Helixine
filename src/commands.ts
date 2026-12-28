import * as v from "vscode";
import { homedir } from "node:os";
import { dirname, isAbsolute, resolve } from "node:path";
import { reload } from "./preferences";

const definitions = [
  ["write w", "Save current file"],
  ["update u", "Save if modified"],
  ["write-all wa", "Save all files"],
  [
    "quit! q! buffer-close! bc! bclose!",
    "Discard changes and close (requires confirmation)",
  ],
  ["quit q buffer-close bc bclose", "Close current tab"],
  ["write-quit wq x write-buffer-close wbc", "Save and close"],
  ["quit-all qa buffer-close-all bca bcloseall", "Close all tabs"],
  ["write-quit-all wqa xa", "Save and close all tabs"],
  ["buffer-close-others bco bcloseother", "Close other tabs"],
  ["buffer-next bn bnext", "Next buffer"],
  ["buffer-previous bp bprev", "Previous buffer"],
  ["new n", "New file"],
  ["open o edit e", "Open a file or quick open", "path"],
  ["vsplit vs", "Split right"],
  ["hsplit hs sp", "Split below"],
  ["vsplit-new vnew", "New file in a vertical split"],
  ["hsplit-new hnew", "New file in a horizontal split"],
  ["goto g", "Go to line", "line"],
  ["format fmt", "Format document"],
  ["sort", "Sort selections"],
  ["line-ending", "Show or set line ending", "lf / crlf"],
  ["indent-style", "Show or set indentation", "t / 1–8"],
  ["set-language lang", "Set language", "language ID"],
  ["reload rl", "Reload file from disk"],
  ["config-reload", "Reload key mappings"],
  ["config-open", "Open configuration"],
  [
    "set-option set",
    "Set line numbers for this window",
    "line-number relative / absolute / smart",
  ],
  [
    "toggle-option toggle",
    "Toggle line numbers",
    "line-number relative absolute",
  ],
  ["get-option get", "Show line number mode", "line-number"],
  ["clear-register", "Clear text registers", "register"],
  ["pwd show-directory", "Show current directory"],
  ["help", "List commands"],
  ["read r", "Insert a local text file", "path"],
  ["echo", "Show a message", "text"],
  ["character-info char", "Show the character and Unicode value"],
  ["theme", "Choose a color theme"],
  ["encoding", "Choose file encoding"],
  ["clipboard-yank", "Copy selections to clipboard"],
  ["clipboard-yank-join", "Join selections on clipboard", "separator"],
  ["clipboard-paste-before", "Paste before selections"],
  ["clipboard-paste-after", "Paste after selections"],
  ["clipboard-paste-replace", "Replace selections from clipboard"],
].map(([names, description, usage]) => {
  const aliases = names.split(" ");
  return { name: aliases[0], aliases, description, usage };
});
const recent: string[] = [];
const message = (text: string) => {
  v.window.setStatusBarMessage("Helixine  " + text, 3500);
};
const run = (command: string, ...args: unknown[]) =>
  v.commands.executeCommand(command, ...args);
type Item = v.QuickPickItem & { value: string };

function prompt(): Promise<string | undefined> {
  const box = v.window.createQuickPick<Item>();
  box.title = ":";
  box.placeholder =
    "Type a command or line number. Enter to run, Esc to cancel.";
  const update = (raw: string) => {
    const typed = raw.trim();
    const items: Item[] = [];
    if (typed) items.push({ label: typed, value: typed, alwaysShow: true });
    else items.push({ label: "Choose a command", value: "" });
    if (!typed)
      for (const value of recent)
        items.push({ label: value, value, description: "Recent" });
    for (const def of definitions) {
      const alias = def.aliases.find((name) => name.startsWith(typed));
      if (!alias || def.aliases.includes(typed)) continue;
      items.push({
        label: alias,
        value: alias,
        description: def.description,
        detail: def.usage,
        alwaysShow: true,
      });
    }
    const def = definitions.find((d) =>
      d.aliases.includes(typed.split(/\s/)[0]),
    );
    if (typed && def)
      items[0].description = [def.description, def.usage]
        .filter(Boolean)
        .join("   ");
    box.items = items;
    box.activeItems = items.slice(0, 1);
  };
  return new Promise((resolve) => {
    box.onDidChangeValue(update);
    box.onDidAccept(() => {
      const selected = box.activeItems[0]?.value;
      const command = selected ?? box.value.trim();
      if (
        selected &&
        selected !== box.value.trim() &&
        definitions.some((d) => d.usage && d.aliases.includes(selected))
      ) {
        box.value = selected + " ";
        return;
      }
      if (!command) {
        box.hide();
        return;
      }
      resolve(command);
      box.hide();
    });
    box.onDidHide(() => {
      resolve(undefined);
      box.dispose();
    });
    update("");
    box.show();
  });
}

const actions: Record<string, string> = {
  quit: "workbench.action.closeActiveEditor",
  "quit-all": "workbench.action.closeAllEditors",
  "buffer-close-others": "workbench.action.closeOtherEditors",
  "buffer-next": "workbench.action.nextEditor",
  "buffer-previous": "workbench.action.previousEditor",
  new: "workbench.action.files.newUntitledFile",
  vsplit: "workbench.action.splitEditorRight",
  hsplit: "workbench.action.splitEditorDown",
  format: "editor.action.formatDocument",
  reload: "workbench.action.files.revert",
};
export type Numbers = "smart" | "absolute" | "relative";
interface Context {
  numbers: () => Numbers;
  setNumbers: (mode: Numbers) => void;
  registers: Map<string, string[]>;
}
export async function commandLine(
  editor: v.TextEditor,
  context: Context,
  provided?: string,
): Promise<void> {
  const doc = editor.document;
  const version = doc.version;
  const current = () =>
    editor === v.window.activeTextEditor && doc.version === version;
  const raw = (provided ?? (await prompt()))?.trim().replace(/^:/, "").trim();
  if (!raw || !current()) return;
  const [first, ...rest] = raw.split(/\s+/);
  const number = /^\d+$/.test(raw);
  const def = definitions.find((d) =>
    d.aliases.includes(number ? "goto" : first),
  );
  if (!def) {
    message("Unknown command :" + first + ". Use :help for a list.");
    return;
  }
  const name = def.name;
  const arg = number ? raw : raw.slice(first.length).trim();
  if (arg && !def.usage) {
    message(":" + first + " takes no arguments");
    return;
  }
  const root =
    v.workspace.getWorkspaceFolder(doc.uri)?.uri.fsPath ??
    (doc.uri.scheme === "file"
      ? dirname(doc.fileName)
      : v.workspace.workspaceFolders?.[0]?.uri.fsPath);
  if (name === "help") return await commandLine(editor, context);
  if (name !== "clear-register") context.registers.set(":", [raw]);
  if (name !== "clear-register") {
    const index = recent.indexOf(raw);
    if (index >= 0) recent.splice(index, 1);
    recent.unshift(raw);
    recent.length = Math.min(12, recent.length);
  }
  if ((name === "reload" || name === "quit!") && doc.isDirty) {
    const action = name === "reload" ? "Reload" : "Discard and close";
    const answer = await v.window.showWarningMessage(
      "Unsaved changes will be lost.",
      { modal: true },
      action,
    );
    if (!current() || answer !== action) return;
  }
  if (actions[name]) {
    await run(actions[name]);
    return;
  }
  switch (name) {
    case "quit!":
      await run(
        doc.isDirty
          ? "workbench.action.revertAndCloseActiveEditor"
          : actions.quit,
      );
      return;
    case "write":
    case "update":
    case "write-quit":
      if (name === "update" && !doc.isDirty) return;
      if (!(await doc.save())) return;
      if (
        name === "write-quit" &&
        editor === v.window.activeTextEditor &&
        !doc.isDirty
      )
        await run(actions.quit);
      return;
    case "write-all":
    case "write-quit-all":
      if ((await v.workspace.saveAll(true)) && name === "write-quit-all")
        await run(actions["quit-all"]);
      return;
    case "character-info": {
      const line = doc.lineAt(editor.selection.start);
      const code = line.text.codePointAt(editor.selection.start.character);
      message(
        code === undefined
          ? "End of line"
          : String.fromCodePoint(code) +
              "  U+" +
              code.toString(16).toUpperCase().padStart(4, "0"),
      );
      return;
    }
    case "echo":
      message(arg);
      return;
    case "theme":
      await run("workbench.action.selectTheme");
      return;
    case "encoding":
      await run("workbench.action.editor.changeEncoding");
      return;
    case "clipboard-yank":
    case "clipboard-yank-join":
      await v.env.clipboard.writeText(
        editor.selections
          .map((s) => doc.getText(s))
          .join(name === "clipboard-yank" ? "\n" : arg),
      );
      return;
    case "clipboard-paste-replace":
    case "clipboard-paste-before":
    case "clipboard-paste-after": {
      const value = await v.env.clipboard.readText();
      if (current())
        await editor.edit((b) => {
          for (const s of editor.selections) {
            if (name === "clipboard-paste-replace") b.replace(s, value);
            else
              b.insert(
                name === "clipboard-paste-before" ? s.start : s.end,
                value,
              );
          }
        });
      return;
    }
    case "read":
    case "open": {
      if (!arg) {
        if (name === "read") {
          message("Usage: :read path");
          return;
        }
        await run("workbench.action.quickOpen");
        return;
      }
      const file = arg.replace(/^"(.*)"$/, "$1").replace(/^'(.*)'$/, "$1");
      const path = /^~[\\/]/.test(file)
        ? resolve(homedir(), file.slice(2))
        : file;
      if (!isAbsolute(path) && !root) {
        message("Enter an absolute path");
        return;
      }
      const uri = v.Uri.file(isAbsolute(path) ? path : resolve(root!, path));
      if (name === "read") {
        const value = new TextDecoder("utf-8", { fatal: true }).decode(
          await v.workspace.fs.readFile(uri),
        );
        if (current())
          await editor.edit((b) => {
            for (const s of editor.selections) b.insert(s.active, value);
          });
      } else await v.window.showTextDocument(uri, { preview: false });
      return;
    }
    case "pwd":
      message(root ?? "No working directory");
      return;
    case "vsplit-new":
    case "hsplit-new":
      await run(actions[name.split("-")[0]]);
      await run(actions.new);
      return;
    case "goto": {
      if (!/^[1-9]\d*$/.test(arg)) {
        message("Usage: :goto 42");
        return;
      }
      const pos = doc.lineAt(Math.min(doc.lineCount, Number(arg)) - 1).range
        .start;
      editor.selection = new v.Selection(pos, pos);
      editor.revealRange(
        editor.selection,
        v.TextEditorRevealType.InCenterIfOutsideViewport,
      );
      return;
    }
    case "sort": {
      const selections = editor.selections
        .slice()
        .sort((a, b) => a.start.compareTo(b.start));
      if (selections.length < 2) {
        message("Create multiple selections with Alt+s or s first");
        return;
      }
      const values = selections.map((s) => doc.getText(s)).sort();
      await editor.edit((builder) =>
        selections.forEach((s, i) => builder.replace(s, values[i])),
      );
      return;
    }
    case "line-ending": {
      if (!arg) {
        message(doc.eol === v.EndOfLine.LF ? "lf" : "crlf");
        return;
      }
      if (!/^(lf|crlf)$/i.test(arg)) {
        message("Usage: :line-ending lf / crlf");
        return;
      }
      await editor.edit((b) =>
        b.setEndOfLine(
          arg.toLowerCase() === "lf" ? v.EndOfLine.LF : v.EndOfLine.CRLF,
        ),
      );
      return;
    }
    case "indent-style":
      if (!arg) {
        message(
          editor.options.insertSpaces
            ? editor.options.tabSize + " spaces"
            : "tabs",
        );
        return;
      }
      if (arg === "t" || arg === "tabs")
        editor.options = { insertSpaces: false };
      else if (/^[1-8]$/.test(arg))
        editor.options = { insertSpaces: true, tabSize: Number(arg) };
      else message("Usage: :indent-style t / 1–8");
      return;
    case "set-language":
      if (!arg) await run("workbench.action.editor.changeLanguageMode");
      else await v.languages.setTextDocumentLanguage(doc, arg);
      return;
    case "config-reload":
      await reload();
      return;
    case "config-open": {
      const path = v.workspace
        .getConfiguration("helixine")
        .get<string>("configPath", "")
        .trim();
      if (!path)
        await run("workbench.action.openSettings", "helixine.configPath");
      else
        await v.window.showTextDocument(
          v.Uri.file(path.replace(/^~(?=[\\/])/, homedir())),
        );
      return;
    }
    case "clear-register":
      if (arg) context.registers.delete(arg);
      else context.registers.clear();
      return;
    case "get-option":
    case "set-option":
    case "toggle-option": {
      const [option, ...values] = rest;
      if (
        option !== "line-number" ||
        values.some((v) => !["smart", "relative", "absolute"].includes(v))
      ) {
        message("Supported values: line-number relative / absolute / smart");
        return;
      }
      if (name === "get-option") {
        message(context.numbers());
        return;
      }
      if (name === "set-option" && values.length !== 1) {
        message("Usage: :set line-number relative");
        return;
      }
      if (!values.length) values.push("relative", "absolute");
      const index =
        name === "set-option"
          ? 0
          : (values.indexOf(context.numbers()) + 1) % values.length;
      context.setNumbers(values[index] as Numbers);
      return;
    }
  }
}
