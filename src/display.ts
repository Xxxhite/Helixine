import * as v from "vscode";
import { displayColumn, Mode } from "./core";

const hints: Record<string, string[]> = {
  g: [
    "Goto",
    "g   File start",
    "e   File end",
    "h/l Line start/end",
    "w   Word jump",
    "f   Open path",
    "d   Definition",
    "r   References",
    "i   Implementation",
    "y   Type definition",
    "n/p Next/prev buffer",
  ],
  " ": [
    "Space",
    "f   Files",
    "F   Directory",
    "b   Buffers",
    "/   Global search",
    "s   Symbols",
    "k   Hover",
    "r   Rename",
    "a   Code actions",
    "d   Diagnostics",
    "j   Jump list",
    "w   Window",
  ],
  m: [
    "Match",
    "m   Matching pair",
    "i   Inside object",
    "a   Around object",
    "s   Add surround",
    "r   Replace surround",
    "d   Delete surround",
  ],
  mi: [
    "Inside object",
    "w   Word",
    "W   WORD",
    "p   Paragraph",
    "( [ {  Delimiter",
  ],
  ma: [
    "Around object",
    "w   Word",
    "W   WORD",
    "p   Paragraph",
    "( [ {  Delimiter",
  ],
  ms: ["Add surround", "Type a delimiter"],
  md: ["Delete surround", "Type a delimiter"],
  mr: ["Replace surround", "Type the old delimiter"],
  f: ["Find forward", "Type a character"],
  F: ["Find backward", "Type a character"],
  t: ["Till forward", "Type a character"],
  T: ["Till backward", "Type a character"],
  r: ["Replace", "Type a character"],
  z: ["View", "z   Center", "t   Top", "b   Bottom", "j/k Scroll down/up"],
  "[": [
    "Previous",
    "d   Diagnostic",
    "g   Change",
    "p   Paragraph",
    "Space  Blank line",
  ],
  "]": [
    "Next",
    "d   Diagnostic",
    "g   Change",
    "p   Paragraph",
    "Space  Blank line",
  ],
  "ctrl+w": [
    "Window",
    "v/s Split right/down",
    "f/F Open path in split",
    "n   New split",
    "hjkl Focus group",
    "w   Next group",
    "q   Close",
    "o   Only",
  ],
  "ctrl+wn": ["New split", "v   Vertical", "s   Horizontal"],
  "ctrl+r": ["Insert register", "Type a register name"],
  '"': ["Register", "Type a register name"],
};
hints.Z = ["Sticky view", ...hints.z.slice(1), "Esc Exit"];

function statusItem(
  item: v.StatusBarItem | undefined,
  id: string,
  name: string,
  alignment: string,
  priority: number,
) {
  const side =
    alignment === "right"
      ? v.StatusBarAlignment.Right
      : v.StatusBarAlignment.Left;
  if (item && item.alignment === side && item.priority === priority)
    return item;
  item?.dispose();
  const next = v.window.createStatusBarItem("helixine." + id, side, priority);
  next.name = "Helixine " + name;
  return next;
}

export class ModeDisplay {
  private modeItem?: v.StatusBarItem;
  private keys?: v.StatusBarItem;
  private keysVisible = false;
  private hintBar?: v.StatusBarItem;
  private decoration?: v.TextEditorDecorationType;
  private timer?: ReturnType<typeof setTimeout>;
  private pending?: { editor: v.TextEditor; lines: string[]; position: string };

  update(
    mode: Mode,
    count: string,
    prefix: string,
    custom: string,
    register: string,
    recording: string,
    replaying: boolean,
  ) {
    const config = v.workspace.getConfiguration("helixine");
    this.modeItem = statusItem(
      this.modeItem,
      "mode",
      "Mode",
      config.get("statusBar.alignment", "left"),
      config.get("statusBar.priority", 100000),
    );
    const item = this.modeItem;
    const title = mode.toUpperCase();
    const customName = config
      .get<string>("statusBar." + mode + "Name", "")
      .trim();
    const label =
      (customName ||
        (config.get("statusBar.showFullMode", true)
          ? title
          : title.slice(0, 3))) + recording;
    const tooltip = "Helixine · " + title;
    const color = config.get("statusBar.colored", true)
      ? config.get<string>("statusBar." + mode + "Color")
      : undefined;
    if (
      item.text !== label ||
      item.tooltip !== tooltip ||
      item.color !== color
    ) {
      item.text = label;
      item.tooltip = tooltip;
      item.color = color;
      item.show();
    }

    const sequence =
      (register ? '"' + register + " " : "") +
      count +
      (custom + prefix).replace(/^ /, "Space ").replace("ctrl+", "C-");
    if (sequence && !replaying && config.get("keySequence.enabled", true)) {
      this.keys = statusItem(
        this.keys,
        "keys",
        "Pending Keys",
        config.get("keySequence.alignment", "right"),
        config.get("keySequence.priority", 10000),
      );
      this.keys.text = sequence.trimEnd();
      this.keys.show();
      this.keysVisible = true;
    } else if (this.keysVisible) {
      this.keys?.hide();
      this.keysVisible = false;
    }

    const visible = this.pending && !this.timer;
    this.hideHints();
    const editor = v.window.activeTextEditor;
    if (!editor || !prefix || replaying) return;
    const position = config.get<string>("hints.position", "bottomRight");
    const enabled = config.inspect<boolean>("hints.enabled");
    if (
      position === "off" ||
      !(
        enabled?.workspaceValue ??
        enabled?.globalValue ??
        config.get("prefixHints", true)
      )
    )
      return;
    const lines =
      prefix.startsWith("mr") && prefix.length > 2
        ? ["Replace surround", "Type the new delimiter"]
        : hints[prefix];
    if (!lines) return;
    this.pending = { editor, lines, position };
    const delay = visible ? 0 : config.get<number>("hints.delay", 300);
    if (!delay) this.render();
    else
      this.timer = setTimeout(() => {
        this.timer = undefined;
        this.render();
      }, delay);
  }

  reposition(editor: v.TextEditor) {
    if (
      this.pending?.editor === editor &&
      !this.timer &&
      this.pending.position !== "statusBar"
    )
      this.render();
  }

  private render() {
    if (!this.pending) return;
    const { editor, lines, position } = this.pending;
    if (editor !== v.window.activeTextEditor) return this.hideHints();
    if (
      position !== "statusBar" &&
      this.draw(editor, lines, position === "cursor")
    ) {
      this.hintBar?.hide();
      return;
    }
    this.decoration?.dispose();
    this.decoration = undefined;
    this.hintBar ??= statusItem(
      undefined,
      "hints",
      "Key Hints",
      "right",
      10001,
    );
    const summary = lines
      .slice(1, 4)
      .map((line) => line.replace(/ +/g, " "))
      .join(" · ");
    this.hintBar.text = summary + (lines.length > 4 ? " …" : "");
    this.hintBar.tooltip = lines.join("\n");
    this.hintBar.show();
  }

  private draw(editor: v.TextEditor, lines: string[], nearCursor: boolean) {
    const visible = editor.visibleRanges;
    const cursor = editor.selection.active;
    const area = nearCursor
      ? visible.find((range) => range.contains(cursor))
      : visible.at(-1);
    if (!area || v.window.visibleTextEditors.length > 1) return false;
    const last = area.end.line - 1;
    const first = area.start.line + 1;
    let start = last - lines.length + 1;
    if (nearCursor) {
      start = cursor.line + 1;
      if (start + lines.length - 1 > last) start = cursor.line - lines.length;
    }
    if (start < first) return false;
    const doc = editor.document;
    const tabSize = Number(editor.options.tabSize) || 4;
    const width = Math.max(...lines.map((line) => line.length)) + 4;
    // Scan a few rows above the bottom if a long line blocks the menu.
    const limit = nearCursor ? start : Math.max(first, start - 5);
    const rows: v.TextLine[] = [];
    for (
      let i = start + lines.length - 1;
      i >= limit && rows.length < lines.length;
      i--
    ) {
      const row = doc.lineAt(i);
      if (row.text.length > 44) rows.length = 0;
      else rows.unshift(row);
    }
    if (rows.length !== lines.length) return false;
    const ends = rows.map((row) =>
      displayColumn(row.text, row.text.length, tabSize),
    );
    const target = Math.max(...ends) + 2;
    if (target > 46) return false;
    const column = nearCursor
      ? Math.max(target, Math.min(cursor.character, 46))
      : target;
    const items = rows.map((row, i) => {
      // The API exposes visible lines but no editor width. Leave room for
      // sidebars and the minimap, and never place the hint over source text.
      const gap = column - ends[i];
      const margin = nearCursor
        ? `${gap}ch`
        : `max(${gap}ch, calc(55vw - ${width + ends[i]}ch))`;
      return {
        range: new v.Range(row.range.end, row.range.end),
        renderOptions: {
          after: {
            contentText: ("  " + lines[i]).replaceAll(" ", "\u00a0"),
            width: width + "ch",
            margin: "0 0 0 " + margin,
            backgroundColor: new v.ThemeColor(
              i
                ? "editorWidget.background"
                : "editorSuggestWidget.selectedBackground",
            ),
            color: new v.ThemeColor(
              i
                ? "editorWidget.foreground"
                : "editorSuggestWidget.selectedForeground",
            ),
          },
        },
      };
    });
    this.decoration ??= v.window.createTextEditorDecorationType({});
    editor.setDecorations(this.decoration, items);
    return true;
  }

  hideHints() {
    if (!this.pending) return;
    clearTimeout(this.timer);
    this.timer = undefined;
    this.pending = undefined;
    this.decoration?.dispose();
    this.decoration = undefined;
    this.hintBar?.hide();
  }

  dispose() {
    this.hideHints();
    this.modeItem?.dispose();
    this.keys?.dispose();
    this.hintBar?.dispose();
  }
}
