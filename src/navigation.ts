import {
  changedFiles,
  newGroup,
  showTarget,
  pickFile,
  selectedFiles,
  pickBuffer,
} from "./files";
import { openPicked, workspaceFiles } from "./picker";
import * as v from "vscode";
const run = (command: string, ...args: unknown[]) =>
  v.commands.executeCommand(command, ...args);
const commands: Record<string, string> = {
  gD: "editor.action.revealDeclaration",
  gn: "workbench.action.nextEditor",
  gp: "workbench.action.previousEditor",
  ga: "workbench.action.openPreviousRecentlyUsedEditorInGroup",
  "g.": "workbench.action.navigateToLastEditLocation",
  gm: "workbench.action.navigateToLastEditLocation",
  "ctrl+b": "cursorPageUp",
  "ctrl+f": "cursorPageDown",
  "ctrl+c": "editor.action.commentLine",
  " c": "editor.action.commentLine",
  " C": "editor.action.blockComment",
  " e": "workbench.view.explorer",
  " E": "workbench.files.action.showActiveFileInExplorer",
  " S": "workbench.action.showAllSymbols",
  " D": "workbench.actions.view.problems",

  " s": "workbench.action.gotoSymbol",
  " /": "workbench.action.findInFiles",
  " ?": "workbench.action.showCommands",
  " h": "editor.action.changeAll",
  "[g": "workbench.action.editor.previousChange",
  "]g": "workbench.action.editor.nextChange",
};
let lastPicker = "";
const windowActions: Record<string, string> = {
  w: "focusNextGroup",
  W: "focusPreviousGroup",
  "=": "evenEditorWidths",
  m: "toggleMaximizeEditorGroup",
  "+": "increaseViewSize",
  "-": "decreaseViewSize",
  v: "splitEditorRight",
  s: "splitEditorDown",
  q: "closeActiveEditor",
  o: "joinAllGroups",
  h: "focusLeftGroup",
  j: "focusBelowGroup",
  k: "focusAboveGroup",
  l: "focusRightGroup",
  H: "moveActiveEditorGroupLeft",
  J: "moveActiveEditorGroupDown",
  K: "moveActiveEditorGroupUp",
  L: "moveActiveEditorGroupRight",
  t: "toggleEditorGroupLayout",
};

type Jump = { uri: v.Uri; selections: v.Selection[] };
type History = { jumps: Jump[]; index: number };
const histories = new WeakMap<v.TabGroup, History>();
function history() {
  const group = v.window.tabGroups.activeTabGroup;
  let state = histories.get(group);
  if (!state) {
    state = { jumps: [], index: 0 };
    histories.set(group, state);
  }
  return state;
}
function capture(editor: v.TextEditor): Jump {
  return { uri: editor.document.uri, selections: [...editor.selections] };
}
function same(a: Jump, b: Jump) {
  return (
    a.uri.toString() === b.uri.toString() &&
    a.selections.length === b.selections.length &&
    a.selections.every(
      (s, i) =>
        s.anchor.isEqual(b.selections[i].anchor) &&
        s.active.isEqual(b.selections[i].active),
    )
  );
}
export function remember(editor: v.TextEditor) {
  const state = history();
  const jumps = state.jumps;
  const here = capture(editor);
  jumps.splice(state.index);
  if (!jumps.length || !same(jumps[jumps.length - 1], here)) jumps.push(here);
  if (jumps.length > 100) jumps.shift();
  state.index = jumps.length;
}
async function jump(editor: v.TextEditor, key: string, count: number) {
  const state = history();
  const { jumps, index } = state;
  const backward = key === "ctrl+o";
  if (key === "ctrl+s") {
    remember(editor);
    return;
  }
  const here = capture(editor);
  const atLast =
    index === jumps.length && index > 0 && same(jumps[index - 1], here);
  let target = index + (backward ? -count - Number(atLast) : count);
  if (key === " j") {
    const items = jumps
      .map((j, i) => ({
        label: v.workspace.asRelativePath(j.uri),
        description:
          "Line " +
          (j.selections[0].active.line + 1) +
          ", column " +
          (j.selections[0].active.character + 1),
        detail: v.workspace.textDocuments
          .find((doc) => doc.uri.toString() === j.uri.toString())
          ?.getText(j.selections[0])
          .slice(0, 100),
        i,
      }))
      .reverse();
    const selected = await v.window.showQuickPick(items, {
      title: "Jump list",
    });
    if (!selected) return;
    target = selected.i;
  }
  if (target < 0 || target >= jumps.length) {
    v.window.setStatusBarMessage(
      backward ? "No earlier jump" : "No later jump",
      1500,
    );
    return;
  }
  if (editor !== v.window.activeTextEditor) return;
  const entry = jumps[target];
  const dest =
    editor.document.uri.toString() === entry.uri.toString()
      ? editor
      : await v.window.showTextDocument(entry.uri, {
          viewColumn: editor.viewColumn,
          preview: false,
        });
  if (index === jumps.length && !atLast) jumps.push(here);
  dest.selections = entry.selections.map(
    (s) =>
      new v.Selection(
        dest.document.validatePosition(s.anchor),
        dest.document.validatePosition(s.active),
      ),
  );
  dest.revealRange(
    dest.selection,
    v.TextEditorRevealType.InCenterIfOutsideViewport,
  );
  state.index = target;
}

export async function navigate(
  editor: v.TextEditor,
  key: string,
  count: number,
  extend: boolean,
) {
  if (key === " \'") {
    if (!lastPicker) {
      v.window.setStatusBarMessage("No previous picker", 1500);
      return true;
    }
    key = lastPicker;
  }
  if (
    [" d", " j", " S", " g", " F", " f", " b", " s", " /", " ?"].includes(key)
  )
    lastPicker = key;
  const doc = editor.document;
  const pos = editor.selection.active;
  const visible = editor.visibleRanges[0];
  function goto(target: v.Position) {
    const end = doc.validatePosition(target);
    editor.selection = new v.Selection(
      extend ? editor.selection.anchor : end,
      end,
    );
    editor.revealRange(
      editor.selection,
      v.TextEditorRevealType.InCenterIfOutsideViewport,
    );
  }
  if (key === "gf" || key === "ctrl+wf" || key === "ctrl+wF") {
    const targets = await selectedFiles(editor);
    if (editor !== v.window.activeTextEditor) return true;
    if (!targets.length) {
      if (key === "gf" && editor.selection.isEmpty)
        await run("editor.action.openLink");
      else v.window.setStatusBarMessage("Select an existing file path", 1800);
      return true;
    }
    remember(editor);
    const split =
      key === "gf" ? undefined : key === "ctrl+wF" ? "vsplit" : "hsplit";
    for (const target of targets) await showTarget(target, split);
  } else if (key === " b") {
    const tab = await pickBuffer();
    if (tab.items.length) {
      remember(editor);
      await openPicked(tab);
    }
  } else if (key === " f") await workspaceFiles();
  else if (key === " F") await pickFile(doc);
  else if (key === " g") await changedFiles();
  else if (["ctrl+s", "ctrl+o", "ctrl+i", " j"].includes(key))
    await jump(editor, key, count);
  else if (key.startsWith("ctrl+w")) {
    const arrows: Record<string, string> = {
      left: "h",
      right: "l",
      up: "k",
      down: "j",
    };
    const suffix = key.slice(6).replace("ctrl+", "");
    const action = arrows[suffix] ?? suffix;
    if (action === "q" && v.window.tabGroups.all.length > 1) {
      await v.window.tabGroups.close(v.window.tabGroups.activeTabGroup);
    } else if (action === "nv" || action === "ns") {
      await newGroup(action === "nv" ? "vsplit" : "hsplit");
      await run("workbench.action.files.newUntitledFile");
    } else if (
      ["h", "l", "j", "k"].includes(action) &&
      v.window.tabGroups.all.length === 2
    ) {
      const layout = await v.commands.executeCommand<{ orientation: number }>(
        "vscode.getEditorLayout",
      );
      const axis = action === "h" || action === "l" ? 0 : 1;
      if (layout?.orientation === axis) {
        const target = action === "h" || action === "k" ? "First" : "Second";
        await run("workbench.action.focus" + target + "EditorGroup");
      } else await run("workbench.action." + windowActions[action]);
    } else if (windowActions[action])
      await run("workbench.action." + windowActions[action]);
  } else if ([" d", "[D", "]D", "[d", "]d"].includes(key)) {
    const diagnostics = v.languages
      .getDiagnostics(doc.uri)
      .sort((a, b) => a.range.start.compareTo(b.range.start));
    if (!diagnostics.length) {
      v.window.setStatusBarMessage("No diagnostics", 1800);
      return true;
    }
    if (key === "[d" || key === "]d") {
      const backward = key === "[d";
      if (backward) diagnostics.reverse();
      const i = diagnostics.findIndex((item) =>
        backward
          ? item.range.start.isBefore(pos)
          : item.range.start.isAfter(pos),
      );
      goto(
        diagnostics[(Math.max(0, i) + count - 1) % diagnostics.length].range
          .start,
      );
      return true;
    }
    const selection =
      key === " d"
        ? await v.window.showQuickPick(
            diagnostics.map((d) => ({
              label: d.message,
              description: "Line " + (d.range.start.line + 1),
              range: d.range,
            })),
            { title: "Diagnostics" },
          )
        : key === "[D"
          ? diagnostics[0]
          : diagnostics.at(-1);
    if (selection && editor === v.window.activeTextEditor)
      goto(selection.range.start);
  } else if (key === "g|") goto(new v.Position(pos.line, count - 1));
  else if (visible && ["gt", "gc", "gb"].includes(key)) {
    const top = visible.start.line,
      bottom = visible.end.line;
    goto(
      new v.Position(
        key === "gt"
          ? top
          : key === "gb"
            ? bottom
            : Math.floor((top + bottom) / 2),
        pos.character,
      ),
    );
  } else if (["zz", "zc", "zt", "zb", "zm"].includes(key)) {
    await run("revealLine", {
      lineNumber: pos.line,
      at: key === "zt" ? "top" : key === "zb" ? "bottom" : "center",
    });
  } else if (key === "zj" || key === "zk") {
    await run("editorScroll", {
      to: key === "zj" ? "down" : "up",
      by: "line",
      value: count,
    });
  } else if (key === "[ " || key === "] ") {
    const eol = doc.eol === v.EndOfLine.CRLF ? "\r\n" : "\n";
    await editor.edit((builder) => {
      for (const line of new Set(editor.selections.map((s) => s.active.line))) {
        const range = doc.lineAt(line).range;
        builder.insert(
          key === "[ " ? range.start : range.end,
          eol.repeat(count),
        );
      }
    });
  } else if (key === "[p" || key === "]p") {
    const direction = key === "[p" ? -1 : 1;
    let line = pos.line;
    const valid = (n: number) => n >= 0 && n < doc.lineCount;
    for (let i = 0; i < count; i++) {
      while (valid(line) && !doc.lineAt(line).isEmptyOrWhitespace)
        line += direction;
      while (valid(line) && doc.lineAt(line).isEmptyOrWhitespace)
        line += direction;
    }
    goto(new v.Position(Math.max(0, Math.min(doc.lineCount - 1, line)), 0));
  } else if (commands[key]) {
    if (["gD", "ga", "gm", "g."].includes(key)) remember(editor);
    await run(commands[key]);
  } else return false;
  return true;
}
