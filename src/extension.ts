import { WeaselInput } from "./weasel";
let weasel: WeaselInput;
import * as v from "vscode";
import { Span, Mode, bounds, cursor, move, step } from "./core";

let mode: Mode = "normal";
let count = "";
let prefix = "";
let register: string[] = [];
let status: v.StatusBarItem;
let queue = Promise.resolve();
let lastSearch = "";
const run = (command: string) => v.commands.executeCommand(command);
function showMode() {
  status.text =
    "$(keyboard) " +
    mode.toUpperCase() +
    " " +
    count +
    prefix.replace(" ", "Space ");
  status.show();
}
function refresh() {
  showMode();
  const smart = v.workspace
    .getConfiguration("helixine")
    .get<boolean>("smartLineNumbers", true);
  for (const editor of v.window.visibleTextEditors) {
    editor.options = {
      cursorStyle:
        mode === "insert"
          ? v.TextEditorCursorStyle.Line
          : mode === "select"
            ? v.TextEditorCursorStyle.Underline
            : v.TextEditorCursorStyle.Block,
      ...(smart
        ? {
            lineNumbers:
              mode === "insert"
                ? v.TextEditorLineNumbersStyle.On
                : v.TextEditorLineNumbersStyle.Relative,
          }
        : {}),
    };
  }
}
async function change(next: Mode) {
  mode = next;
  prefix = count = "";
  refresh();
  await Promise.all([
    v.commands.executeCommand("setContext", "helixine.mode", mode),
    weasel.sync(),
  ]);
}
export async function activate(context: v.ExtensionContext) {
  weasel = new WeaselInput(context, () => mode);
  weasel.configure();
  status = v.window.createStatusBarItem(v.StatusBarAlignment.Left, 100);
  context.subscriptions.push(
    status,
    v.window.onDidChangeVisibleTextEditors(refresh),
    v.window.onDidChangeWindowState(() => void weasel.sync()),
    v.window.onDidChangeActiveTextEditor(() => {
      void weasel.sync();
      prefix = count = "";
      refresh();
    }),
    v.workspace.onDidChangeConfiguration((event) => {
      if (event.affectsConfiguration("helixine.ime.weasel.enabled"))
        weasel.configure();
      if (event.affectsConfiguration("helixine")) refresh();
    }),
    v.commands.registerCommand("helixine.key", (key: string) => {
      const editor = v.window.activeTextEditor;
      queue = queue
        .then(async () => {
          if (editor && editor === v.window.activeTextEditor)
            await handle(editor, key);
        })
        .catch((error) => {
          v.window.showErrorMessage("Helixine " + String(error));
        });
      return queue;
    }),
  );
  await change("normal");
}

const delegates: Record<string, string> = {
  u: "undo",
  U: "redo",
  gd: "editor.action.revealDefinition",
  gr: "editor.action.goToReferences",
  gi: "editor.action.goToImplementation",
  gy: "editor.action.goToTypeDefinition",
  " f": "workbench.action.quickOpen",
  " /": "workbench.action.findInFiles",
  " b": "workbench.action.showAllEditors",
  " k": "editor.action.showHover",
  " r": "editor.action.rename",
  " a": "editor.action.quickFix",
  " s": "workbench.action.gotoSymbol",
  " ?": "workbench.action.showCommands",
  "=": "editor.action.formatSelection",
  ">": "editor.action.indentLines",
  "<": "editor.action.outdentLines",
  "alt+j": "editor.action.moveLinesDownAction",
  "alt+k": "editor.action.moveLinesUpAction",
  "alt+o": "editor.action.smartSelect.expand",
  "alt+i": "editor.action.smartSelect.shrink",
  "alt+d": "editor.action.addSelectionToNextFindMatch",
  "alt+m": "editor.action.moveSelectionToNextFindMatch",
};

async function handle(editor: v.TextEditor, input: string) {
  if (!input) return;
  const doc = editor.document;
  const offset = (p: v.Position) => doc.offsetAt(p);
  const at = (n: number) => doc.positionAt(n);
  const apply = (result: Span[]) => {
    if (!result.length) return;
    editor.selections = result.map(
      (s) => new v.Selection(at(s.anchor), at(s.head)),
    );
    const active = editor.selection.active;
    if (!editor.visibleRanges.some((range) => range.contains(active)))
      editor.revealRange(new v.Range(active, active));
  };
  const point = (head: number) => ({ anchor: head, head });
  const spans = editor.selections.map((s) => ({
    anchor: offset(s.anchor),
    head: offset(s.active),
  }));
  if (input === "escape") {
    if (mode === "normal" && !prefix && !count) apply([point(spans[0].head)]);
    await change("normal");
    return;
  }
  if (mode === "insert") {
    await v.commands.executeCommand("default:type", { text: input });
    return;
  }
  if (!prefix && /^\d$/.test(input) && (count || input !== "0")) {
    count = (count + input).slice(0, 4);
    showMode();
    return;
  }
  if (!prefix && ["g", " ", "f", "F", "t", "T", "r"].includes(input)) {
    prefix = input;
    showMode();
    return;
  }
  const key = prefix + input;
  const pending = prefix;
  const times = Number(count) || 1;
  const numbered = !!count;
  prefix = count = "";
  showMode();
  if (key === "ctrl+d" || key === "ctrl+u") {
    const visible = editor.visibleRanges[0];
    const lines = visible
      ? Math.max(1, Math.floor((visible.end.line - visible.start.line) / 2))
      : 10;
    await v.commands.executeCommand("cursorMove", {
      to: key === "ctrl+d" ? "down" : "up",
      by: "line",
      value: lines * times,
      select: mode === "select",
    });
    return;
  }
  if (delegates[key]) {
    await run(delegates[key]);
    return;
  }
  if (key === "v") return change(mode === "select" ? "normal" : "select");
  if (key === "o" || key === "O") {
    await run(
      key === "o"
        ? "editor.action.insertLineAfter"
        : "editor.action.insertLineBefore",
    );
    return change("insert");
  }
  const text = doc.getText();
  const version = doc.version;
  const current = () =>
    editor === v.window.activeTextEditor && doc.version === version;
  const ranges = spans.map((s) => {
    const [start, end] = bounds(s);
    return { start, end: end === start ? step(text, start, 1) : end };
  });
  if (key === "%") return apply([{ anchor: 0, head: text.length }]);
  if (key === ",") return apply([spans[0]]);
  if (key === ";") return apply(spans.map((s) => point(cursor(text, s))));
  if (key === "alt+;")
    return apply(spans.map((s) => ({ head: s.anchor, anchor: s.head })));
  if (["i", "a", "I", "A"].includes(key)) {
    apply(
      ranges.map(({ start, end }) => {
        const line = doc.lineAt(at(start));
        if (key === "I")
          return point(
            offset(
              line.range.start.with(
                undefined,
                line.firstNonWhitespaceCharacterIndex,
              ),
            ),
          );
        if (key === "A") return point(offset(line.range.end));
        return point(key === "a" ? end : start);
      }),
    );
    return change("insert");
  }
  if (["s", "S", "K", "/", "n", "N", "*", "alt+s"].includes(key)) {
    const pattern =
      key === "alt+s"
        ? "\\r?\\n"
        : key === "*"
          ? text
              .slice(ranges[0].start, ranges[0].end)
              .replace(/[.*+?^$()|[\]\\{}]/g, "\\$&")
          : ["n", "N"].includes(key)
            ? lastSearch
            : await v.window.showInputBox({
                prompt: "Helixine " + key + "  正则表达式",
              });
    if (!pattern || !current()) return;
    const regex = new RegExp(pattern, "gu");
    const result: Span[] = [];
    if (["/", "n", "N", "*"].includes(key)) {
      lastSearch = pattern;
      const matches = Array.from(text.matchAll(regex));
      if (!matches.length) return;
      const pos = ranges[0].start;
      const match =
        key === "N"
          ? matches.reverse().find((m) => m.index < pos)
          : matches.find((m) => m.index > pos);
      const found = match ?? matches[0];
      result.push({ anchor: found.index, head: found.index + found[0].length });
    } else
      for (const { start, end } of ranges) {
        const value = text.slice(start, end);
        let anchor = start;
        for (const m of value.matchAll(regex)) {
          const left = start + m.index;
          const right = left + m[0].length;
          if (key === "K") {
            result.push({ anchor: start, head: end });
            break;
          }
          if (key === "s") result.push({ anchor: left, head: right });
          else if (left > anchor) result.push({ anchor, head: left });
          anchor = right;
        }
        if (["S", "alt+s"].includes(key) && anchor < end)
          result.push({ anchor, head: end });
      }
    return apply(result);
  }
  if (["d", "c", "y", "p", "P", "R"].includes(key) || pending === "r") {
    if (["d", "c", "y"].includes(key)) {
      register = ranges.map((r) => text.slice(r.start, r.end));
      if (key === "y") return change("normal");
    }
    if (["p", "P", "R"].includes(key) && !register.length) return;
    const edits = ranges
      .map(({ start, end }, index) => {
        let value = "";
        if (pending === "r")
          value = input.repeat(Array.from(text.slice(start, end)).length);
        if (["p", "P", "R"].includes(key)) {
          value = register[index % register.length].repeat(times);
          if (value.endsWith("\n") && key !== "R") {
            const line = doc.lineAt(
              at(key === "p" ? step(text, end, -1) : start),
            );
            start = end = offset(
              key === "p" ? line.rangeIncludingLineBreak.end : line.range.start,
            );
            if (
              key === "p" &&
              line.rangeIncludingLineBreak.isEqual(line.range)
            ) {
              value =
                (doc.eol === v.EndOfLine.CRLF ? "\r\n" : "\n") +
                value.replace(/\r?\n$/, "");
            }
          } else if (key === "p") start = end;
          if (key === "P") end = start;
        }
        return { start, end, value, index };
      })
      .sort((a, b) => a.start - b.start);
    const result: Span[] = [];
    let delta = 0;
    const ok = await editor.edit((builder) => {
      for (const edit of edits) {
        builder.replace(new v.Range(at(edit.start), at(edit.end)), edit.value);
        result[edit.index] = point(edit.start + delta);
        delta += edit.value.length - (edit.end - edit.start);
      }
    });
    if (ok) {
      apply(result);
      await change(key === "c" ? "insert" : "normal");
    }
    return;
  }
  if (key === ":") {
    const command = await v.window.showInputBox({
      prompt: ":",
      placeHolder: "w / q / wq / wa",
    });
    if (!current()) return;
    if (command === "wa") await v.workspace.saveAll();
    if (command === "w" || command === "wq") if (!(await doc.save())) return;
    if (
      (command === "q" || command === "wq") &&
      editor === v.window.activeTextEditor
    )
      await run("workbench.action.closeActiveEditor");
    return;
  }
  const find = ["f", "F", "t", "T"].includes(pending);
  if (
    !find &&
    ![
      "h",
      "j",
      "k",
      "l",
      "w",
      "b",
      "e",
      "W",
      "B",
      "E",
      "x",
      "X",
      "gg",
      "ge",
      "G",
      "gh",
      "gl",
      "gs",
      "0",
    ].includes(key)
  )
    return;
  apply(
    spans.map((s) => {
      const pos = cursor(text, s);
      const location = at(pos);
      let target: number | undefined;
      if (
        key === "j" ||
        key === "k" ||
        key === "gg" ||
        key === "G" ||
        key === "ge"
      ) {
        const vertical = key === "j" || key === "k";
        const line = vertical
          ? location.line + (key === "j" ? times : -times)
          : numbered
            ? times - 1
            : key === "gg"
              ? 0
              : doc.lineCount - 1;
        target = offset(
          new v.Position(
            Math.max(0, Math.min(doc.lineCount - 1, line)),
            vertical ? location.character : 0,
          ),
        );
      }
      if (find) {
        const forward = pending === pending.toLowerCase();
        target = pos;
        for (let i = 0; i < times; i++) {
          target = forward
            ? text.indexOf(input, target + 1)
            : target
              ? text.lastIndexOf(input, target - 1)
              : -1;
          if (target < 0) return s;
        }
        if (pending === "t" || pending === "T")
          target = step(text, target, forward ? -1 : 1);
      }
      return move(
        text,
        s,
        find ? pending : key === "0" ? "gh" : key,
        times,
        mode === "select",
        target,
      );
    }),
  );
}

export function deactivate() {
  return weasel?.dispose();
}
