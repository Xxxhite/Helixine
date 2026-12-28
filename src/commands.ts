import * as v from "vscode";
import { homedir } from "node:os";
import { dirname, isAbsolute, resolve } from "node:path";
import { reload } from "./preferences";

const definitions = [
  ["write w", "保存当前文件"],
  ["update u", "有改动时保存"],
  ["write-all wa", "保存全部文件"],
  ["quit! q! buffer-close! bc! bclose!", "放弃修改并关闭，未保存时需确认"],
  ["quit q buffer-close bc bclose", "关闭当前标签"],
  ["write-quit wq x write-buffer-close wbc", "保存并关闭"],
  ["quit-all qa buffer-close-all bca bcloseall", "关闭所有标签"],
  ["write-quit-all wqa xa", "保存后关闭所有标签"],
  ["buffer-close-others bco bcloseother", "关闭其他标签"],
  ["buffer-next bn bnext", "下一个标签"],
  ["buffer-previous bp bprev", "上一个标签"],
  ["new n", "新建文件"],
  ["open o edit e", "打开文件或快速查找", "路径"],
  ["vsplit vs", "向右分屏"],
  ["hsplit hs sp", "向下分屏"],
  ["vsplit-new vnew", "向右分屏并新建文件"],
  ["hsplit-new hnew", "向下分屏并新建文件"],
  ["goto g", "跳到指定行，也可直接输入行号", "行号"],
  ["format fmt", "格式化文档"],
  ["sort", "按文本排列多个选区"],
  ["line-ending", "查看或修改换行符", "lf / crlf"],
  ["indent-style", "查看或修改当前缩进", "t / 1–8"],
  ["set-language lang", "设置语言模式", "语言 ID"],
  ["reload rl", "从磁盘重新加载"],
  ["config-reload", "重载 Helixine 键位"],
  ["config-open", "打开配置文件或配置路径设置"],
  [
    "set-option set",
    "设置当前窗口行号",
    "line-number relative / absolute / smart",
  ],
  ["toggle-option toggle", "切换行号", "line-number relative absolute"],
  ["get-option get", "查看行号模式", "line-number"],
  ["clear-register", "清空内部文本寄存器", "寄存器名"],
  ["pwd show-directory", "显示打开相对路径的基准目录"],
  ["help", "查看可用命令"],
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
  box.placeholder = "输入命令或行号，↑ ↓ 选择，Enter 执行，Esc 取消";
  const update = (raw: string) => {
    const typed = raw.trim();
    const items: Item[] = [];
    if (typed) items.push({ label: typed, value: typed, alwaysShow: true });
    else items.push({ label: "输入命令或选择下方项目", value: "" });
    if (!typed)
      for (const value of recent)
        items.push({ label: value, value, description: "最近使用" });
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
    message("未知命令 :" + first + "，输入 :help 查看列表");
    return;
  }
  const name = def.name;
  const arg = number ? raw : raw.slice(first.length).trim();
  if (arg && !def.usage) {
    message(":" + first + " 不接受参数");
    return;
  }
  const root =
    v.workspace.getWorkspaceFolder(doc.uri)?.uri.fsPath ??
    (doc.uri.scheme === "file"
      ? dirname(doc.fileName)
      : v.workspace.workspaceFolders?.[0]?.uri.fsPath);
  if (name === "help") return await commandLine(editor, context);
  if (name !== "clear-register") {
    const index = recent.indexOf(raw);
    if (index >= 0) recent.splice(index, 1);
    recent.unshift(raw);
    recent.length = Math.min(12, recent.length);
  }
  if ((name === "reload" || name === "quit!") && doc.isDirty) {
    const action = name === "reload" ? "重新加载" : "放弃修改并关闭";
    const answer = await v.window.showWarningMessage(
      "当前文件的未保存修改将丢失。",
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
    case "open": {
      if (!arg) {
        await run("workbench.action.quickOpen");
        return;
      }
      const file = arg.replace(/^"(.*)"$/, "$1").replace(/^'(.*)'$/, "$1");
      const path = /^~[\\/]/.test(file)
        ? resolve(homedir(), file.slice(2))
        : file;
      if (!isAbsolute(path) && !root) {
        message("请指定绝对路径");
        return;
      }
      const uri = v.Uri.file(isAbsolute(path) ? path : resolve(root!, path));
      await v.window.showTextDocument(uri, { preview: false });
      return;
    }
    case "pwd":
      message(root ?? "当前没有工作目录");
      return;
    case "vsplit-new":
    case "hsplit-new":
      await run(actions[name.split("-")[0]]);
      await run(actions.new);
      return;
    case "goto": {
      if (!/^[1-9]\d*$/.test(arg)) {
        message("用法  :goto 42");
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
        message("请先用 Alt+s 或 s 创建多个选区");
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
        message("用法  :line-ending lf / crlf");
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
      else message("用法  :indent-style t / 1–8");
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
        message("支持 line-number relative / absolute / smart");
        return;
      }
      if (name === "get-option") {
        message(context.numbers());
        return;
      }
      if (name === "set-option" && values.length !== 1) {
        message("用法  :set line-number relative");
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
