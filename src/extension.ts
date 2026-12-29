import * as v from "vscode";
import { insertKey, insertRegister } from "./insert";
import { navigate, remember } from "./navigation";
import { search, searchKeys, lastPattern } from "./search";
import { WordLabels } from "./labels";

import { Span, Mode, bounds, cursor, move, step } from "./core";
import { WeaselInput } from "./weasel";
import { commandLine, Numbers } from "./commands";
import { plan, pair } from "./objects";
import { advanced } from "./editing";
import { History } from "./memory";
import { binding, reload } from "./preferences";

let weasel: WeaselInput;
const history = new History();
const registers = new Map<string, string[]>();
let registerName = "";
async function readRegister(editor: v.TextEditor, name: string) {
  switch (name) {
    case "+":
    case "*":
      return [await v.env.clipboard.readText()];
    case "#":
      return editor.selections.map((_, i) => String(i + 1));
    case "%":
      return [editor.document.fileName];
    case ".":
      return editor.selections.map((s) => {
        if (!s.isEmpty) return editor.document.getText(s);
        const line = editor.document.lineAt(s.active);
        const col = s.active.character;
        return line.text.slice(col, step(line.text, col, 1));
      });
    case "/":
      return lastPattern() ? [lastPattern()] : [];
    case "_":
      return [];
    default:
      return registers.get(name === '"' ? "" : name) ?? [];
  }
}
const hints: Record<string, string> = {
  m: "i inner · a around · m match · s surround · r replace · d delete",
  mi: "w word · W WORD · p paragraph · delimiter",
  ma: "w word · W WORD · p paragraph · delimiter",
  ms: "Add surround",
  md: "Delete surround",
  mr: "Replace surround",
  g: "g top · e end · w jump · d definition · r references · i implementation",
  " ": "f files · b buffers · / search · k hover · r rename · a actions · s symbols",
  z: "z center · t top · b bottom · j/k scroll",
  Z: "View · Esc to exit",
  "[": "Previous · d diagnostic · g change · p paragraph · Space blank line",
  "]": "Next · d diagnostic · g change · p paragraph · Space blank line",
  "ctrl+w": "Window · v/s split · h/j/k/l focus · w next · q close · o only",
  "ctrl+wn": "New split · v vertical · s horizontal",
  "ctrl+r": "Insert register",
};
let mode: Mode = "normal";
let count = "";
let prefix = "";

let status: v.StatusBarItem;
let queue = Promise.resolve();
const labels = new WordLabels();
let lastFind: string[] = [];
const run = (command: string) => v.commands.executeCommand(command);
function showMode() {
  status.text =
    mode.slice(0, 3).toUpperCase() +
    " " +
    count +
    prefix.replace(" ", "Space ").replace("ctrl+", "C-") +
    history.label +
    (registerName ? ' "' + registerName : "") +
    (prefix && v.workspace.getConfiguration("helixine").get("prefixHints", true)
      ? "  " + (hints[prefix] ?? "")
      : "");
  status.show();
}
let lineNumbers: Numbers | undefined;
const commands = {
  registers,
  numbers: () =>
    lineNumbers ??
    (v.workspace.getConfiguration("helixine").get("smartLineNumbers", true)
      ? "smart"
      : "absolute"),
  setNumbers: (value: Numbers) => {
    lineNumbers = value;
    refresh();
  },
};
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
      ...(smart || lineNumbers
        ? {
            lineNumbers:
              lineNumbers === "absolute" ||
              ((lineNumbers ?? "smart") === "smart" && mode === "insert")
                ? v.TextEditorLineNumbersStyle.On
                : v.TextEditorLineNumbersStyle.Relative,
          }
        : {}),
    };
  }
}
async function clearContexts() {
  await Promise.all(
    ["helixine.register", "helixine.window"].map((name) =>
      v.commands.executeCommand("setContext", name, false),
    ),
  );
}
async function change(next: Mode) {
  const editor = v.window.activeTextEditor;
  if (mode === "insert" && next !== "insert") history.finish(editor);
  if (next === "insert" && mode !== "insert" && editor) history.begin(editor);
  mode = next;
  prefix = count = "";
  refresh();
  await Promise.all([
    v.commands.executeCommand("setContext", "helixine.mode", mode),
    history.replaying ? undefined : weasel.sync(),
  ]);
}
export async function activate(context: v.ExtensionContext) {
  await reload();
  weasel = new WeaselInput(context, () => mode);
  weasel.configure();
  status = v.window.createStatusBarItem(v.StatusBarAlignment.Left, 10000);
  status.name = "Helixine Mode";
  status.tooltip = "Helixine";
  context.subscriptions.push(
    status,
    labels,
    v.workspace.onDidChangeTextDocument((event) => history.track(event)),
    v.commands.registerCommand("helixine.reload", reload),
    v.commands.registerCommand("helixine.command", async (value?: string) => {
      const editor = v.window.activeTextEditor;
      if (editor)
        await commandLine(
          editor,
          commands,
          typeof value === "string" ? value : undefined,
        );
    }),
    v.window.onDidChangeVisibleTextEditors(refresh),
    v.window.onDidChangeWindowState(() => void weasel.sync()),
    v.window.onDidChangeActiveTextEditor(() => {
      labels.dispose();
      void clearContexts();
      registerName = "";
      void weasel.sync();
      prefix = count = "";
      refresh();
    }),
    v.workspace.onDidChangeConfiguration((event) => {
      if (event.affectsConfiguration("helixine.configPath")) void reload();
      if (event.affectsConfiguration("helixine.ime.weasel.enabled"))
        weasel.configure();
      if (event.affectsConfiguration("helixine")) refresh();
    }),
    v.commands.registerCommand("helixine.key", (key: string) => {
      const editor = v.window.activeTextEditor;
      queue = queue
        .then(async () => {
          if (editor && editor === v.window.activeTextEditor) {
            const mapping = prefix ? undefined : binding(mode, key);
            for (const part of mapping ?? [key]) {
              if (editor !== v.window.activeTextEditor) break;
              await handle(editor, part);
            }
          }
        })
        .catch((error) => {
          console.error("Helixine command failed", error);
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
  " k": "editor.action.showHover",
  " r": "editor.action.rename",
  " a": "editor.action.quickFix",
  "=": "editor.action.formatSelection",
  ">": "editor.action.indentLines",
  "<": "editor.action.outdentLines",
  "alt+j": "editor.action.moveLinesDownAction",
  "alt+k": "editor.action.moveLinesUpAction",
  "ctrl+/": "editor.action.commentLine",

  "alt+o": "editor.action.smartSelect.expand",
  "alt+i": "editor.action.smartSelect.shrink",
  "alt+m": "editor.action.moveSelectionToNextFindMatch",
};

async function handle(editor: v.TextEditor, input: string, repeated = false) {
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
  if (labels.accept(editor, input, mode === "select")) return;
  if (mode !== "insert" && !prefix && input === "Q" && !history.replaying) {
    history.toggle(registerName || "@");
    count = registerName = "";
    showMode();
    return;
  }
  if (!repeated && mode !== "insert" && input !== "escape") history.key(input);
  if (input === "escape") {
    registerName = "";
    if (prefix) {
      prefix = count = "";
      showMode();
      await clearContexts();
      return;
    }
    await change("normal");
    if (!history.replaying) history.key("escape");
    return;
  }
  if (mode === "insert") {
    if (prefix === "ctrl+r") {
      prefix = "";
      showMode();
      await clearContexts();
      await insertRegister(editor, await readRegister(editor, input));
      return;
    }
    if (input === "ctrl+r") {
      prefix = input;
      showMode();
      await v.commands.executeCommand("setContext", "helixine.register", true);
      return;
    }
    await insertKey(editor, input);
    return;
  }
  if (!prefix && /^\d$/.test(input) && (count || input !== "0")) {
    count = (count + input).slice(0, 4);
    showMode();
    return;
  }
  if (prefix === '"') {
    registerName = input === '"' ? "" : input;
    prefix = "";
    showMode();
    return;
  }
  if (
    (!prefix && ["z", "Z", "[", "]", "ctrl+w"].includes(input)) ||
    (prefix === "ctrl+w" && input === "n") ||
    (prefix === " " && input === "w")
  ) {
    prefix = prefix === " " ? "ctrl+w" : prefix + input;
    showMode();
    if (prefix === "ctrl+w")
      await v.commands.executeCommand("setContext", "helixine.window", true);
    return;
  }
  if (prefix === "mr" || prefix === "md") {
    const [open, close] = pair(input);
    const content = open === close ? doc.getText() : "";
    if (content && spans.some((s) => content[cursor(content, s)] === open)) {
      prefix = count = "";
      showMode();
      v.window.setStatusBarMessage("Cursor on ambiguous surround pair", 1800);
      return;
    }
  }
  if (
    (!prefix &&
      ["g", " ", "f", "F", "t", "T", "r", "m", '"'].includes(input)) ||
    (prefix === "m" && ["i", "a", "s", "d", "r"].includes(input)) ||
    prefix === "mr"
  ) {
    prefix += input;
    showMode();
    return;
  }
  if (prefix.startsWith("m") && input.length !== 1) {
    prefix = count = "";
    showMode();
    return;
  }
  const noYank = !prefix && (input === "alt+d" || input === "alt+c");
  const useClipboard =
    prefix === " " && ["y", "Y", "p", "P", "R"].includes(input);
  let key = noYank ? input.slice(-1) : useClipboard ? input : prefix + input;
  const pending = prefix;
  const times = Number(count) || 1;
  const numbered = !!count;
  const name = noYank ? "_" : useClipboard ? "+" : registerName;
  registerName = "";
  prefix = count = "";
  showMode();
  if (pending.startsWith("ctrl+w")) await clearContexts();
  if (pending === "Z" || pending === "z") {
    if (pending === "Z") {
      prefix = "Z";
      showMode();
    }
    if (
      ["/", "?", "n", "N", "ctrl+d", "ctrl+u", "ctrl+b", "ctrl+f"].includes(
        input,
      )
    )
      key = input;
    else if (input === " ") key = "ctrl+d";
    else key = "z" + input;
  }
  if (key === "gw") {
    remember(editor);
    labels.start(editor);
    return;
  }
  if (await navigate(editor, key, times, mode === "select")) return;
  if (["gg", "ge", "G", "gd", "gi", "gy", "gr"].includes(key)) remember(editor);
  if (key === "gj" || key === "gk") key = key[1];
  else if (
    (key === "j" || key === "k") &&
    mode === "normal" &&
    editor.selections.every((s) => s.isEmpty)
  ) {
    await v.commands.executeCommand("cursorMove", {
      to: key === "j" ? "down" : "up",
      by: "wrappedLine",
      value: times,
    });
    return;
  }
  if (key === "q") {
    if (history.replaying) return;
    try {
      await history.play(name || "@", times, editor, (k) => handle(editor, k));
    } finally {
      await weasel.sync();
    }
    return;
  }
  if (key === "alt+." && lastFind.length) {
    prefix = lastFind[0];
    count = String(times);
    return handle(editor, lastFind[1], true);
  }
  if (key === ".") return history.repeat(editor, times);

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
  // Common collapsed cursor motions only need the current line.
  if (
    mode === "normal" &&
    ["h", "l", "gh", "gl", "gs", "0", "j", "k"].includes(key) &&
    editor.selections.every((s) => s.isEmpty)
  ) {
    apply(
      editor.selections.map(({ active }) => {
        const line = doc.lineAt(active);
        if (key === "j" || key === "k") {
          const target = Math.max(
            0,
            Math.min(
              doc.lineCount - 1,
              active.line + (key === "j" ? times : -times),
            ),
          );
          return point(offset(new v.Position(target, active.character)));
        }
        const moved = move(
          line.text,
          point(active.character),
          key === "0" ? "gh" : key,
          times,
          false,
        );
        return point(offset(line.range.start) + moved.head);
      }),
    );
    return;
  }
  if (key.startsWith(":"))
    return commandLine(editor, commands, key.slice(1) || undefined);
  if (key === "alt+shift+j") {
    const edits: v.Range[] = [];
    for (const sel of editor.selections) {
      const last = Math.min(
        doc.lineCount - 1,
        sel.isEmpty ? sel.start.line + times : sel.end.line,
      );
      for (let n = sel.start.line; n < last; n++) {
        const line = doc.lineAt(n),
          next = doc.lineAt(n + 1);
        const start = line.range.start.with(
          undefined,
          line.text.trimEnd().length,
        );
        const end = next.range.start.with(
          undefined,
          next.firstNonWhitespaceCharacterIndex,
        );
        if (!edits.some((r) => r.start.line === n))
          edits.push(new v.Range(start, end));
      }
    }
    edits.sort((a, b) => a.start.compareTo(b.start));
    let delta = 0;
    const result = edits.map((range) => {
      const anchor = offset(range.start) + delta;
      delta += 1 - (offset(range.end) - offset(range.start));
      return { anchor, head: anchor + 1 };
    });
    if (
      edits.length &&
      (await editor.edit((builder) => {
        for (const range of edits) builder.replace(range, " ");
      }))
    )
      apply(result);
    return;
  }
  const text = doc.getText();
  const version = doc.version;
  const current = () =>
    editor === v.window.activeTextEditor && doc.version === version;
  const ranges = spans.map((s) => {
    const [start, end] = bounds(s);
    return { start, end: end === start ? step(text, start, 1) : end };
  });
  if (await advanced(editor, text, spans, ranges, key, times, apply)) return;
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
  if (searchKeys.has(key)) {
    await search(
      editor,
      text,
      key,
      ranges,
      spans,
      times,
      mode === "select",
      apply,
    );
    return;
  }
  if (key === "Y" && useClipboard) {
    await v.env.clipboard.writeText(text.slice(ranges[0].start, ranges[0].end));
    return;
  }
  if (key === "alt+shift+;")
    return apply(
      ranges.map(({ start, end }) => ({ anchor: start, head: end })),
    );
  if (key === "alt+x")
    return apply(
      ranges.map(({ start, end }, i) => {
        const first = doc.lineAt(at(start)),
          last = doc.lineAt(at(step(text, end, -1)));
        const anchor =
          offset(first.range.start) === start
            ? start
            : offset(first.rangeIncludingLineBreak.end);
        const head =
          offset(last.range.end) <= end ? end : offset(last.range.start);
        return head > anchor ? { anchor, head } : spans[i];
      }),
    );
  if (["d", "c", "y", "p", "P", "R"].includes(key) || pending === "r") {
    const clipboard = name === "+" || name === "*";
    let register = registers.get(name) || [];
    if (["d", "c", "y"].includes(key)) {
      register = ranges.map((r) => text.slice(r.start, r.end));
      if (clipboard) await v.env.clipboard.writeText(register.join("\n"));
      else if (!["_", "%", "#", ".", "/"].includes(name))
        registers.set(name, register);
      if (key === "y") return change("normal");
    } else if (pending !== "r") {
      register = await readRegister(editor, name);
    }
    if (!current()) return;
    if (["p", "P", "R"].includes(key) && !register.length) return;
    const { sorted, spans: result } = plan(
      ranges.map(({ start, end }, index) => {
        let value = "";
        if (pending === "r") {
          if (input.length !== 1)
            throw Error("Expected a single replacement character");
          for (let pos = start; pos < end; pos = step(text, pos, 1)) {
            const char = text.slice(pos, step(text, pos, 1));
            value += char.includes("\n") ? char : input;
          }
        }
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
        const eol = doc.eol === v.EndOfLine.CRLF ? "\r\n" : "\n";
        return { start, end, value: value.replace(/\r?\n/g, eol) };
      }),
    );
    const ok = await editor.edit((builder) => {
      for (const edit of sorted)
        builder.replace(new v.Range(at(edit.start), at(edit.end)), edit.value);
    });
    if (ok) {
      apply(result);
      await change(key === "c" ? "insert" : "normal");
    }
    return;
  }
  const find = ["f", "F", "t", "T"].includes(pending);
  if (find) lastFind = [pending, input];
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
              : doc.lineCount - 1 - Number(text.endsWith("\n"));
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
