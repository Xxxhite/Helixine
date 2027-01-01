import { registerOverlay } from "./overlay";
import { ModeDisplay } from "./display";
import { vertical, resetColumn } from "./vertical";
import {
  beginInsert,
  checkpoint,
  travel,
  undo,
  documentText,
  forgetDocument,
} from "./timeline";
import * as v from "vscode";
import { insertBoundary, insertKey, insertRegister, openLines } from "./insert";
import { navigate, remember } from "./navigation";
import { search, searchKeys, lastPattern, loadSearch } from "./search";
import { WordLabels } from "./labels";

import { Span, Mode, bounds, cursor, move, step, graphemeCount } from "./core";
import { WeaselInput } from "./weasel";
import type { Numbers } from "./commands";
import { pipes, pipe } from "./shell";
import { plan, pair, normalize } from "./objects";
import { advanced } from "./editing";
import { History } from "./memory";
import { binding, reload, options, watchConfig } from "./preferences";

let weasel: WeaselInput;
const registers = new Map<string, string[]>();
const history = new History(registers);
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
let mode: Mode = "normal";
let count = "";
let prefix = "";
let customPrefix = "";
let insertSequence = "";
let prefixTimeout: ReturnType<typeof setTimeout> | undefined;
function resetMapping() {
  clearTimeout(prefixTimeout);
  insertSequence = "";
  customPrefix = "";
}
async function flushInsert(editor: v.TextEditor) {
  const text = insertSequence;
  resetMapping();
  showMode();
  if (text && editor === v.window.activeTextEditor && mode === "insert")
    await v.commands.executeCommand("default:type", { text });
}

const display = new ModeDisplay();
let queue = Promise.resolve();
const labels = new WordLabels();
let lastMotion: string[] = [];
let macroNavigation = false;
const run = (command: string) => v.commands.executeCommand(command);
function showMode() {
  display.update(
    mode,
    count,
    prefix,
    customPrefix,
    registerName,
    history.label,
    history.replaying,
    registers,
    lastPattern(),
  );
}
let lineNumbers: Numbers | undefined;
let commandState: v.Memento;
let loadedCommands: typeof import("./commands") | undefined;
function commandLine(
  ...args: Parameters<typeof import("./commands").commandLine>
) {
  if (!loadedCommands) {
    loadedCommands = require("./commands") as typeof import("./commands");
    loadedCommands.loadCommands(commandState);
  }
  return loadedCommands.commandLine(...args);
}
const commands = {
  setSelections,
  registers,
  readRegister,
  refresh,
  replaying: () => history.replaying,
  numbers: () =>
    lineNumbers ??
    options.numbers ??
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
  const numbers = lineNumbers ?? options.numbers;
  const smart = v.workspace
    .getConfiguration("helixine")
    .get<boolean>("smartLineNumbers", true);
  for (const editor of v.window.visibleTextEditors) {
    editor.options = {
      cursorStyle:
        options.cursors[mode] ??
        (mode === "insert"
          ? v.TextEditorCursorStyle.Line
          : mode === "select"
            ? v.TextEditorCursorStyle.Underline
            : v.TextEditorCursorStyle.Block),
      ...(smart || numbers
        ? {
            lineNumbers:
              numbers === "absolute" ||
              ((numbers ?? "smart") === "smart" && mode === "insert")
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
async function change(
  next: Mode,
  entry = "",
  lengths: number[] = [],
  before?: v.Selection[],
) {
  const editor = v.window.activeTextEditor;
  if (mode === "insert" && next !== "insert") history.finish(editor);
  if (next === "insert" && mode !== "insert" && editor) {
    beginInsert(editor, before);
    history.begin(editor, entry, lengths);
  }
  resetMapping();
  mode = next;
  prefix = count = "";
  refresh();
  await Promise.all([
    v.commands.executeCommand("setContext", "helixine.mode", mode),
    history.replaying ? undefined : weasel.sync(),
  ]);
}
export async function activate(context: v.ExtensionContext) {
  commandState = context.workspaceState;
  weasel = new WeaselInput(context, () => mode);
  context.subscriptions.push(
    display,
    watchConfig(() => void reload().then(refresh)),
    new v.Disposable(() => clearTimeout(prefixTimeout)),
    v.window.onDidChangeTextEditorVisibleRanges((event) =>
      display.reposition(event.textEditor),
    ),
    v.window.onDidChangeTextEditorSelection((event) =>
      display.reposition(event.textEditor),
    ),
    labels,
    v.workspace.onDidCloseTextDocument(forgetDocument),
    v.workspace.onDidChangeTextDocument((event) => history.track(event)),
    v.commands.registerCommand("helixine.reload", async () => {
      await reload();
      refresh();
    }),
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
    v.window.onDidChangeWindowState((state) => {
      if (state.focused) showMode();
      else display.hideHints();
      void weasel.sync();
    }),
    v.window.onDidChangeActiveTextEditor(() => {
      labels.dispose();
      resetMapping();
      void clearContexts();
      registerName = "";
      void weasel.sync();
      prefix = count = "";
      refresh();
    }),
    v.workspace.onDidChangeConfiguration((event) => {
      if (event.affectsConfiguration("helixine.configPath"))
        void reload().then(refresh);
      if (event.affectsConfiguration("helixine.ime.weasel.enabled"))
        weasel.configure();
      if (event.affectsConfiguration("helixine")) {
        display.invalidateSettings();
        refresh();
      }
    }),
    v.commands.registerCommand("helixine.key", (key: string) => {
      const editor = v.window.activeTextEditor;
      queue = queue
        .then(async () => {
          if (editor && editor === v.window.activeTextEditor) {
            let sequence = customPrefix + key;
            let mapping = prefix ? undefined : binding(mode, sequence);
            if (customPrefix && mode === "insert" && !mapping) {
              await flushInsert(editor);
              sequence = key;
              mapping = binding(mode, key);
            }
            if (mapping?.[0] === "prefix") {
              customPrefix = sequence + " ";
              if (mode === "insert") {
                if (key.length === 1) insertSequence += key;
                clearTimeout(prefixTimeout);
                prefixTimeout = setTimeout(() => {
                  queue = queue
                    .then(async () => {
                      if (customPrefix === sequence + " ")
                        await flushInsert(editor);
                    })
                    .catch((error) =>
                      console.warn("Helixine: pending input failed", error),
                    );
                }, 500);
              }
              showMode();
              return;
            }
            if (customPrefix) {
              if (
                !mapping &&
                key !== "escape" &&
                customPrefix.length === 2 &&
                [" ", "g", "m", "z", "Z", "[", "]"].includes(customPrefix[0])
              )
                mapping = [customPrefix[0], key];
              resetMapping();
              showMode();
              if (!mapping) return;
            }
            for (const part of mapping ?? [key]) {
              if (editor !== v.window.activeTextEditor) break;
              if (mode !== "insert" || part === "ctrl+s") checkpoint(editor);
              if (
                mode === "insert" &&
                !prefix &&
                part.length > 1 &&
                part.startsWith(":")
              ) {
                await commandLine(editor, commands, part.slice(1));
              } else await handle(editor, part);
              if (mode !== "insert" && editor === v.window.activeTextEditor)
                checkpoint(editor);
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
  // Enable keybindings before waiting for optional configuration or UI files.
  const ready = v.commands.executeCommand("setContext", "helixine.mode", mode);
  refresh();
  loadSearch(context.workspaceState);
  weasel.configure();
  // Preserve custom mappings even when the first key arrives during TOML loading.
  queue = reload()
    .then(refresh)
    .catch((error) => {
      console.warn("Helixine: startup configuration failed", error);
    });
  void registerOverlay(
    context,
    (enabled) => {
      display.setOverlay(enabled);
      if (prefix) showMode();
    },
    () => display.hideHints(),
  );
  await ready;
}

const movementKeys: Record<string, string> = {
  left: "h",
  right: "l",
  up: "k",
  down: "j",
  home: "gh",
  end: "gl",
  pageup: "ctrl+b",
  pagedown: "ctrl+f",
};
const delegates: Record<string, string> = {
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

function sameSelections(a: readonly v.Selection[], b: readonly v.Selection[]) {
  return (
    a.length === b.length &&
    a.every(
      (s, i) => s.anchor.isEqual(b[i].anchor) && s.active.isEqual(b[i].active),
    )
  );
}

// The host can echo an older selection after a newer setter has returned.
// Serialize only changes that actually move a selection, including macro steps.
function setSelections(editor: v.TextEditor, selections: v.Selection[]) {
  if (sameSelections(editor.selections, selections)) return Promise.resolve();
  return new Promise<void>((resolve) => {
    const listener = v.window.onDidChangeTextEditorSelection((event) => {
      if (event.textEditor !== editor) return;
      if (
        event.kind === v.TextEditorSelectionChangeKind.Mouse ||
        event.kind === v.TextEditorSelectionChangeKind.Keyboard ||
        sameSelections(event.selections, selections)
      )
        finish();
    });
    // Some hosts coalesce updates or clamp a selection without sending an echo.
    const timeout = setTimeout(finish, 80);
    function finish() {
      clearTimeout(timeout);
      listener.dispose();
      resolve();
    }
    editor.selections = selections;
  });
}

async function handle(editor: v.TextEditor, input: string, repeated = false) {
  let settled: Promise<void> | undefined;
  const apply = (result: Span[]) => {
    if (!result.length || editor !== v.window.activeTextEditor) return;
    const at = (n: number) => editor.document.positionAt(n);
    settled = setSelections(
      editor,
      normalize(result).map((s) => new v.Selection(at(s.anchor), at(s.head))),
    );
    const active = editor.selection.active;
    if (!editor.visibleRanges.some((range) => range.contains(active)))
      editor.revealRange(new v.Range(active, active));
  };
  await dispatch(editor, input, repeated, apply);
  await settled;
}

async function dispatch(
  editor: v.TextEditor,
  input: string,
  repeated: boolean,
  apply: (result: Span[]) => void,
) {
  if (!input) return;
  const doc = editor.document;
  const offset = (p: v.Position) => doc.offsetAt(p);
  const at = (n: number) => doc.positionAt(n);
  const point = (head: number) => ({ anchor: head, head });
  const spans = editor.selections.map((s) => ({
    anchor: offset(s.anchor),
    head: offset(s.active),
  }));
  if (labels.accept(editor, input, mode === "select")) {
    if (!repeated) history.key(input);
    return;
  }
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
      if (!repeated && mode !== "insert") history.key("escape");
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
    if (
      input.startsWith("cursor") ||
      input.startsWith("ctrl+") ||
      input.startsWith("alt+")
    )
      await history.shortcut(editor, input, () => insertKey(editor, input));
    else await insertKey(editor, input);
    return;
  }
  if (!prefix && /^\d$/.test(input) && (count || input !== "0")) {
    count += input;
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
    const content = open === close ? documentText(doc) : "";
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
  if (!prefix && Object.hasOwn(movementKeys, key)) key = movementKeys[key];
  const pending = prefix;
  const times = Number(count) || 1;
  const numbered = !!count;
  const name = noYank ? "_" : useClipboard ? "+" : registerName;
  registerName = "";
  prefix = count = "";
  showMode();
  if (pending.startsWith("ctrl+w")) await clearContexts();
  const lineJump = key === "gg" || key === "G" || key === "ge";
  if (times > 9999 && !lineJump) {
    v.window.setStatusBarMessage("Repeat count exceeds 9999", 2500);
    return;
  }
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
    else if (input === "up" || input === "down")
      key = "z" + movementKeys[input];
    else if (input === "pageup" || input === "pagedown")
      key = movementKeys[input];
    else key = "z" + input;
  }
  if (key === "gw") {
    remember(editor);
    labels.start(editor);
    return;
  }
  if (pending === "[" || pending === "]" || (pending === "m" && input === "m"))
    lastMotion = [pending, input];
  if (history.replaying && ["gn", "gp", "ga", "ctrl+o", "ctrl+i"].includes(key))
    macroNavigation = true;
  if (await navigate(editor, key, times, mode === "select")) return;
  if (["gg", "ge", "G", "gd", "gi", "gy", "gr"].includes(key)) remember(editor);
  if (lineJump) {
    resetColumn(editor);
    const last = doc.lineCount - 1;
    const end = last > 0 && doc.lineAt(last).text === "" ? last - 1 : last;
    const line =
      key === "ge" ? end : numbered ? times - 1 : key === "gg" ? 0 : end;
    const target = offset(doc.lineAt(Math.min(last, line)).range.start);
    if (mode === "select") {
      const text = documentText(doc);
      apply(spans.map((s) => move(text, s, key, times, true, target)));
    } else apply([point(target)]);
    return;
  }
  if (["j", "k", "gj", "gk"].includes(key)) {
    const down = key.endsWith("j");
    const wrap = v.workspace
      .getConfiguration("editor", doc)
      .get("wordWrap", "off");
    if (
      key.length === 1 &&
      wrap !== "off" &&
      mode === "normal" &&
      editor.selections.every((s) => s.isEmpty)
    ) {
      resetColumn(editor);
      await v.commands.executeCommand("cursorMove", {
        to: down ? "down" : "up",
        by: "wrappedLine",
        value: times,
      });
    } else
      apply(vertical(editor, spans, down ? times : -times, mode === "select"));
    return;
  }
  resetColumn(editor);
  if (key === "q") {
    if (history.replaying) return;
    try {
      const group = Symbol("macro");
      await history.play(name || "@", times, editor, async (current, key) => {
        macroNavigation = false;
        if (mode !== "insert") checkpoint(current, group);
        await handle(current, key);
        const next = v.window.activeTextEditor;
        if (!next || (next !== current && !macroNavigation)) return;
        if (mode !== "insert") checkpoint(next, group);
        return next;
      });
    } finally {
      await weasel.sync();
    }
    return;
  }
  if (key === "alt+." && lastMotion.length) {
    prefix = lastMotion[0];
    count = String(times);
    return handle(editor, lastMotion[1], true);
  }
  if (key === ".") {
    try {
      const group = Symbol("repeat");
      await history.repeat(editor, times, async (k) => {
        await handle(editor, k, true);
        if (mode !== "insert" && editor === v.window.activeTextEditor)
          checkpoint(editor, group);
      });
    } finally {
      if (!history.replaying) await weasel.sync();
    }
    return;
  }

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
  if (key === "u" || key === "U") return undo(editor, key === "U", times);
  if (key === "alt+u" || key === "alt+shift+u")
    return travel(editor, key === "alt+shift+u", String(times));
  if (delegates[key]) {
    await run(delegates[key]);
    return;
  }
  if (key === "v") return change(mode === "select" ? "normal" : "select");
  if (key === "o" || key === "O") {
    const positions = await openLines(editor, spans, key === "o", times);
    if (!positions.length) return;
    apply(positions);
    return change("insert", key);
  }
  // Limit horizontal motion to the lines reachable with this count.
  if (
    mode === "normal" &&
    ["h", "l", "gh", "gl", "gs", "0"].includes(key) &&
    editor.selections.every((s) => s.isEmpty)
  ) {
    apply(
      editor.selections.map(({ active }) => {
        const line = doc.lineAt(active);
        if (key === "h" || key === "l") {
          // Stay on the current line for ordinary horizontal movement.
          if (
            times === 1 &&
            ((key === "h" && active.character > 0) ||
              (key === "l" && active.character < line.text.length))
          ) {
            return point(
              offset(line.range.start) +
                step(line.text, active.character, key === "h" ? -1 : 1),
            );
          }
          const left =
            key === "h" ? Math.max(0, active.line - times) : active.line;
          const right =
            key === "l"
              ? Math.min(doc.lineCount - 1, active.line + times)
              : active.line;
          const start = doc.lineAt(left).range.start;
          const slice = doc.getText(
            new v.Range(start, doc.lineAt(right).range.end),
          );
          const origin = offset(start);
          return point(
            origin +
              move(slice, point(offset(active) - origin), key, times, false)
                .head,
          );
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
  if (key.startsWith(":")) {
    const value = key.slice(1) || history.answer();
    if (
      history.replaying &&
      value &&
      !/^(?:\d+|g|goto|sort|set|toggle|get|echo|char|fmt|format|indent-style|line-ending|bn|bp|buffer-next|buffer-previous)(?:\s|$)/.test(
        value,
      )
    )
      throw Error("This command cannot run from a macro");
    if (
      history.replaying &&
      value &&
      /^(bn|bp|buffer-next|buffer-previous)$/.test(value)
    )
      macroNavigation = true;
    return commandLine(editor, commands, value, (value) =>
      history.prompt(value),
    );
  }
  if (key === "alt+shift+j") {
    const joins = new Map<number, v.Range>();
    for (const sel of editor.selections) {
      const last = Math.min(
        doc.lineCount - 1,
        sel.isEmpty ? sel.start.line + times : sel.end.line,
      );
      for (let n = sel.start.line; n < last; n++) {
        if (joins.has(n)) continue;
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
        joins.set(n, new v.Range(start, end));
      }
    }
    const edits: v.Range[] = [];
    for (const range of [...joins.values()].sort((a, b) =>
      a.start.compareTo(b.start),
    )) {
      const previous = edits.at(-1);
      // A whitespace-only line belongs to both adjacent joins.
      if (previous && range.start.isBeforeOrEqual(previous.end))
        edits[edits.length - 1] = previous.union(range);
      else edits.push(range);
    }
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
  if (key === ",") return apply([spans[0]]);
  if (key === "%")
    return apply([
      { anchor: 0, head: offset(doc.lineAt(doc.lineCount - 1).range.end) },
    ]);
  // Work on whole nearby lines. If a motion reaches a slice boundary,
  // retry on the complete document so counts and blank lines stay correct.
  if (spans.length === 1 && /^[wWbBeExX;]$/.test(key) && doc.lineCount > 1000) {
    const selection = editor.selection;
    if (selection.end.line - selection.start.line <= 8) {
      const first = Math.max(0, selection.start.line - 2);
      const last = Math.min(doc.lineCount - 1, selection.end.line + 2);
      const range = new v.Range(
        doc.lineAt(first).range.start,
        doc.lineAt(last).range.end,
      );
      const origin = offset(range.start);
      const slice = doc.getText(range);
      const local = {
        anchor: spans[0].anchor - origin,
        head: spans[0].head - origin,
      };
      const moved =
        key === ";"
          ? point(cursor(slice, local))
          : move(slice, local, key, times, mode === "select");
      const [left, right] = bounds(moved);
      if (
        (first === 0 || left > 0) &&
        (last === doc.lineCount - 1 || right < slice.length)
      ) {
        return apply([
          { anchor: moved.anchor + origin, head: moved.head + origin },
        ]);
      }
    }
  }
  const text = documentText(doc);
  const version = doc.version;
  const current = () =>
    editor === v.window.activeTextEditor && doc.version === version;
  const ranges = spans.map((s) => {
    const [start, end] = bounds(s);
    return { start, end: end === start ? step(text, start, 1) : end };
  });
  if (pipes.has(key)) {
    if (history.replaying)
      throw Error("Shell commands cannot run from a macro");
    return pipe(editor, key, ranges, apply);
  }
  if (await advanced(editor, text, spans, ranges, key, times, apply, numbered))
    return;
  if (key === ";") return apply(spans.map((s) => point(cursor(text, s))));
  if (key === "alt+;")
    return apply(spans.map((s) => ({ head: s.anchor, anchor: s.head })));
  if (["i", "a", "I", "A"].includes(key)) {
    const targets = ranges.map(({ start, end }, i) => {
      const line = doc.lineAt(at(cursor(text, spans[i])));
      if (key === "I")
        return point(
          offset(line.range.start) + line.firstNonWhitespaceCharacterIndex,
        );
      if (key === "A") return point(offset(line.range.end));
      return point(key === "a" ? end : start);
    });
    const before = targets.map(({ head }, i) => {
      if (key === "a")
        return new v.Selection(at(ranges[i].start), at(step(text, head, 1)));
      if (key === "i") return new v.Selection(at(ranges[i].end), at(head));
      return new v.Selection(at(head), at(head));
    });
    if (
      key === "a" &&
      text.endsWith("\n") &&
      targets.some((s) => s.head === text.length)
    ) {
      const eol = doc.eol === v.EndOfLine.CRLF ? "\r\n" : "\n";
      if (
        !(await editor.edit((b) => b.insert(at(text.length), eol), {
          undoStopBefore: true,
          undoStopAfter: false,
        }))
      )
        return;
    } else if (!history.replaying) {
      await insertBoundary(editor);
      if (!current()) return;
    }
    apply(targets);
    return change(
      "insert",
      key,
      ranges.map((r) => r.end - r.start),
      before,
    );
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
      ["n", "N", "*", "alt+s", "alt+shift+8"].includes(key)
        ? undefined
        : history.answer(),
      (value) => history.prompt(value),
      (name) => readRegister(editor, name),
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
          if (graphemeCount(input) !== 1)
            throw Error("Expected a single replacement character");
          value = input.repeat(graphemeCount(text.slice(start, end)));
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
    const ok = await editor.edit(
      (builder) => {
        for (const edit of sorted)
          builder.replace(
            new v.Range(at(edit.start), at(edit.end)),
            edit.value,
          );
      },
      { undoStopBefore: true, undoStopAfter: key !== "c" },
    );
    if (ok) {
      apply(result);
      await change(key === "c" ? "insert" : "normal", noYank ? "alt+c" : key);
    }
    return;
  }
  const find = ["f", "F", "t", "T"].includes(pending);
  if (find) lastMotion = [pending, input];
  if (
    !find &&
    ![
      "h",
      "l",
      "w",
      "b",
      "e",
      "W",
      "B",
      "E",
      "x",
      "X",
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
      let target: number | undefined;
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
