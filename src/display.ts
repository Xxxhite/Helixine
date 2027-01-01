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
    "f/F Open below/right",
    "n   New split",
    "hjkl Focus group",
    "w/W Next/previous",
    "m/= Maximize/equalize",
    "+/- Resize",
    "q   Close",
    "o   Only",
  ],
  "ctrl+wn": ["New split", "v   Vertical", "s   Horizontal"],
  "ctrl+r": ["Insert register", "Type a register name"],
  '"': ["Register", "Type a register name"],
};
hints.Z = ["Sticky view", ...hints.z.slice(1), "Esc Exit"];

function compactHints(lines: string[], available: number, width: number) {
  const rows: string[] = [];
  let next = 1;
  while (next < lines.length && rows.length < available) {
    let row = lines[next++].replace(/ +/g, " ");
    while (next < lines.length) {
      const candidate = row + " · " + lines[next].replace(/ +/g, " ");
      if (candidate.length > width) break;
      row = candidate;
      next++;
    }
    rows.push(row);
  }
  if (next < lines.length) rows[rows.length - 1] += " …";
  return rows;
}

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
  private idleMode?: Mode;

  invalidateSettings() {
    this.idleMode = undefined;
  }

  private modeItem?: v.StatusBarItem;
  private keys?: v.StatusBarItem;
  private keysVisible = false;
  private hintBar?: v.StatusBarItem;
  private overlayBar?: v.StatusBarItem;
  private overlayEnabled = false;

  private decoration?: v.TextEditorDecorationType;
  private timer?: ReturnType<typeof setTimeout>;
  private pending?: {
    editor: v.TextEditor;
    lines: string[];
    position: string;
    fallback: string[];
  };

  setOverlay(enabled: boolean) {
    this.hideHints();
    this.overlayEnabled = enabled;
  }

  update(
    mode: Mode,
    count: string,
    prefix: string,
    custom: string,
    register: string,
    recording: string,
    replaying: boolean,
    registers: ReadonlyMap<string, string[]>,
    pattern: string,
  ) {
    // Ordinary motions leave both the mode and the empty key sequence unchanged.
    const idle = !count && !prefix && !custom && !register && !recording;
    if (idle && this.idleMode === mode) return;
    this.idleMode = idle ? mode : undefined;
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
    const fallback =
      prefix.startsWith("mr") && prefix.length > 2
        ? ["Replace surround", "Type the new delimiter"]
        : hints[prefix];
    if (!fallback) return;
    const show = () => {
      this.timer = undefined;
      const lines =
        config.get<string>("hints.detail") === "compact"
          ? fallback
          : (require("./hints") as typeof import("./hints")).hintLines(
              prefix,
              registers,
              pattern,
            );
      this.pending = { editor, lines, position, fallback };
      this.render();
    };
    const delay = visible ? 0 : config.get<number>("hints.delay", 300);
    if (delay) this.timer = setTimeout(show, delay);
    else show();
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
    const { editor, lines, position, fallback } = this.pending;
    if (editor !== v.window.activeTextEditor) return this.hideHints();
    if (this.overlayEnabled && position === "bottomRight") {
      this.overlayBar ??= statusItem(
        undefined,
        "overlay",
        "Overlay Hints",
        "right",
        10001,
      );
      this.overlayBar.accessibilityInformation = {
        label: lines.join("\n"),
      };
      this.overlayBar.text = lines[0] + " · " + lines[1];
      this.overlayBar.tooltip = lines.join("\n");
      this.overlayBar.show();
      return;
    }
    if (
      position !== "statusBar" &&
      this.draw(editor, lines, position === "cursor", fallback)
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
    const summary = fallback
      .slice(1, 4)
      .map((line) => line.replace(/ +/g, " "))
      .join(" · ");
    this.hintBar.text = summary + (lines.length > 4 ? " …" : "");
    this.hintBar.tooltip = lines.join("\n");
    this.hintBar.show();
  }

  private draw(
    editor: v.TextEditor,
    lines: string[],
    nearCursor: boolean,
    fallback: string[],
  ) {
    const cursor = editor.selection.active;
    const visible = editor.visibleRanges;
    const area = nearCursor
      ? visible.find((range) => range.contains(cursor))
      : visible.at(-1);
    if (!area) return false;
    const doc = editor.document;
    const first = area.start.line;
    // The last visible line can be partially hidden behind the scrollbar.
    const last =
      area.end.line > first && area.end.line < doc.lineCount - 1
        ? area.end.line - 1
        : area.end.line;
    const groups = new Set(v.window.visibleTextEditors.map((e) => e.viewColumn))
      .size;
    const settings = v.workspace.getConfiguration("editor", doc);
    const wrap = settings.get<string>("wordWrap", "off");
    const tabSize = Number(editor.options.tabSize) || 4;
    // Wrapped line ends have no public visual column. Prefer shorter rows
    // and keep the longest contiguous block so the menu stays together.
    const maxColumn =
      wrap === "off"
        ? 4096
        : Math.min(
            groups > 1 ? 32 : 64,
            wrap === "on"
              ? Infinity
              : settings.get<number>("wordWrapColumn", 80),
          );
    const below = nearCursor && cursor.line + lines.length <= last;
    const bottom =
      nearCursor && !below && cursor.line - lines.length >= first
        ? cursor.line - 1
        : last;
    const top = below ? cursor.line + 1 : first;
    let rows: { row: v.TextLine; end: number }[] = [];
    let block: typeof rows = [];
    for (let n = 0; n <= bottom - top && rows.length < lines.length; n++) {
      const row = doc.lineAt(below ? top + n : bottom - n);
      const end =
        row.range.end.character > 4096
          ? Infinity
          : displayColumn(row.text, row.text.length, tabSize);
      if (end > maxColumn) {
        block = [];
        continue;
      }
      block.push({ row, end });
      if (block.length > rows.length) rows = block;
    }
    if (!below) rows.reverse();
    if (!rows.length) return false;
    const compact = rows.length < lines.length;
    const short = compact && fallback.length > 2 ? fallback : lines;
    const menu =
      rows.length < short.length
        ? compactHints(short, rows.length, groups > 1 ? 28 : 42)
        : short;
    const width = Math.max(...menu.map((line) => line.length)) + 4;
    const offset = nearCursor || !compact ? 0 : rows.length - menu.length;
    const right = groups > 1 ? Math.floor(48 / groups) : 55;
    const left = nearCursor
      ? `${Math.min(groups > 1 ? 6 : 36, cursor.character + 2)}ch`
      : `max(2ch, calc(${right}vw - ${width}ch))`;
    const items = menu.map((label, i) => {
      const { row, end } = rows[offset + i];
      // Offset from the line end, then compensate for the entire attachment
      // so long lines and the horizontal scroll extent retain their width.
      const margin = `calc(${left} - ${end}ch)`;
      return {
        range: new v.Range(row.range.end, row.range.end),
        renderOptions: {
          after: {
            contentText: ("  " + label).replaceAll(" ", "\u00a0"),
            width: width + "ch",
            margin: `0 calc(${end - width}ch - ${left}) 0 ${margin}`,
            backgroundColor: new v.ThemeColor("editorWidget.background"),
            color: new v.ThemeColor(
              i || rows.length < short.length
                ? "editorWidget.foreground"
                : "textLink.foreground",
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
    clearTimeout(this.timer);
    this.timer = undefined;
    if (!this.pending) return;
    this.pending = undefined;
    this.overlayBar?.hide();
    this.decoration?.dispose();
    this.decoration = undefined;
    this.hintBar?.hide();
  }

  dispose() {
    this.hideHints();
    this.modeItem?.dispose();
    this.keys?.dispose();
    this.hintBar?.dispose();
    this.overlayBar?.dispose();
  }
}
