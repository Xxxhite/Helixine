import * as v from "vscode";
import { watch, type FSWatcher } from "node:fs";
import { basename, dirname } from "node:path";
import { readFile } from "node:fs/promises";
import { homedir } from "node:os";
import { join, isAbsolute } from "node:path";

import type { Mode } from "./core";

const insertMoves = new Map(
  Object.entries({
    move_char_left: "cursorLeft",
    move_char_right: "cursorRight",
    move_line_down: "cursorDown",
    move_line_up: "cursorUp",
    goto_line_start: "cursorHome",
    goto_line_end: "cursorEnd",
    goto_line_end_newline: "cursorEnd",
    page_up: "cursorPageUp",
    page_down: "cursorPageDown",
    move_next_word_start: "cursorWordRight",
    move_prev_word_start: "cursorWordLeft",
  }),
);
const commands: Record<string, string> = {
  move_char_left: "h",
  move_char_right: "l",
  move_line_down: "j",
  move_line_up: "k",
  move_next_word_start: "w",
  move_prev_word_start: "b",
  move_next_word_end: "e",
  goto_file_start: "gg",
  goto_last_line: "ge",
  goto_line_start: "gh",
  goto_line_end: "gl",
  extend_line: "x",
  select_all: "%",
  collapse_selection: ";",
  keep_primary_selection: ",",
  delete_selection: "d",
  change_selection: "c",
  yank: "y",
  paste_after: "p",
  paste_before: "P",
  insert_mode: "i",
  append_mode: "a",
  select_mode: "v",
  normal_mode: "escape",
  undo: "u",
  redo: "U",
  file_picker: " f",
  changed_file_picker: " g",
  file_picker_in_current_directory: " F",
  buffer_picker: " b",
  global_search: " /",
  goto_definition: "gd",
  rename_symbol: " r",
  hover: " k",
  toggle_comments: "ctrl+c",
  select_textobject_inner: "mi",
  select_textobject_around: "ma",
  goto_word: "gw",
  goto_next_buffer: "gn",
  goto_previous_buffer: "gp",
  command_mode: ":",
  search: "/",
  rsearch: "?",
  search_next: "n",
  search_prev: "N",
  search_selection: "*",
  select_regex: "s",
  split_selection: "S",
  keep_selections: "K",
  save_selection: "ctrl+s",
  jump_forward: "ctrl+i",
  jump_backward: "ctrl+o",
  match_brackets: "mm",
  surround_add: "ms",
  surround_delete: "md",
  surround_replace: "mr",
  record_macro: "Q",
  replay_macro: "q",
  repeat_last_motion: "alt+.",
  delete_selection_noyank: "alt+d",
  change_selection_noyank: "alt+c",
  insert_at_line_start: "I",
  insert_at_line_end: "A",
  open_below: "o",
  open_above: "O",
  earlier: "alt+u",
  later: "alt+shift+u",
  delete_word_backward: "ctrl+w",
  delete_word_forward: "alt+d",
  delete_char_backward: "ctrl+h",
  delete_char_forward: "ctrl+d",
  insert_newline: "ctrl+j",
  kill_to_line_start: "ctrl+u",
  kill_to_line_end: "ctrl+k",
  completion: "ctrl+x",
  page_up: "ctrl+b",
  page_down: "ctrl+f",
  goto_line_end_newline: "gl",
  goto_first_nonwhitespace: "gs",
  goto_line_start_nonwhitespace: "gs",
  move_next_long_word_start: "W",
  move_prev_long_word_start: "B",
  move_next_long_word_end: "E",
  move_line_down_vertical: "gj",
  move_line_up_vertical: "gk",
  goto_reference: "gr",
  goto_implementation: "gi",
  goto_type_definition: "gy",
  join_selections: "J",
  join_selections_space: "alt+shift+j",
  split_selection_on_newline: "alt+s",
  remove_selections: "alt+shift+k",
  replace_with_yanked: "R",
  yank_to_clipboard: " y",
  paste_clipboard_after: " p",
  paste_clipboard_before: " P",
  rotate_selections_forward: ")",
  rotate_selections_backward: "(",
  switch_case: "~",
  increment: "ctrl+a",
  decrement: "ctrl+x",
  goto_next_diag: "]d",
  goto_prev_diag: "[d",
  jump_view: " j",
  symbol_picker: " s",
  workspace_symbol_picker: " S",
  code_action: " a",
  hsplit: "ctrl+w s",
  vsplit: "ctrl+w v",
  goto_window_left: "ctrl+w h",
  goto_window_right: "ctrl+w l",
  goto_window_up: "ctrl+w k",
  goto_window_down: "ctrl+w j",
  no_op: "",
};
export const options = {
  smartCase: true,
  wrap: true,
  numbers: undefined as "relative" | "absolute" | undefined,
  cursors: {} as Partial<Record<Mode, v.TextEditorCursorStyle>>,
};
const styles: Record<string, v.TextEditorCursorStyle> = {
  block: v.TextEditorCursorStyle.Block,
  bar: v.TextEditorCursorStyle.Line,
  underline: v.TextEditorCursorStyle.Underline,
};
interface Config {
  search?: { "smart-case"?: boolean; "wrap-around"?: boolean };
  "line-number"?: string;
  "cursor-shape"?: Partial<Record<Mode, string>>;
}
function setOptions(editor: Config = {}) {
  options.smartCase = editor.search?.["smart-case"] !== false;
  options.wrap = editor.search?.["wrap-around"] !== false;
  const numbers = editor["line-number"];
  options.numbers =
    numbers === "relative" || numbers === "absolute" ? numbers : undefined;
  options.cursors = {};
  for (const mode of ["normal", "insert", "select"] as const) {
    const shape = editor["cursor-shape"]?.[mode];
    if (shape && Object.hasOwn(styles, shape))
      options.cursors[mode] = styles[shape];
  }
}
async function install(next: Map<string, string[]>) {
  mappings = next;
  const sequences = Array.from(next.entries()).some(
    ([key, actions]) => key.startsWith("insert.") && actions[0] === "prefix",
  );
  const insertKeys = Array.from(next.keys())
    .filter((k) => k.startsWith("insert.") && k.length === 8)
    .map((k) => String(k.codePointAt(7)));
  await v.commands.executeCommand(
    "setContext",
    "helixine.insertSequences",
    sequences,
  );
  await v.commands.executeCommand(
    "setContext",
    "helixine.insertKeys",
    "," + insertKeys.join(",") + ",",
  );
}
let mappings = new Map<string, string[]>();
let generation = 0;
export function binding(mode: Mode, key: string) {
  return mappings.get(mode + "." + key);
}
export function watchConfig(changed: () => void) {
  let watcher: FSWatcher | undefined;
  let timer: ReturnType<typeof setTimeout> | undefined;
  function reset() {
    watcher?.close();
    clearTimeout(timer);
    const file = v.workspace
      .getConfiguration("helixine")
      .get<string>("configPath", "")
      .trim()
      .replace(/^~(?=[\\/])/, homedir());
    if (!isAbsolute(file)) return;
    const report = (err: Error) =>
      console.warn("Helixine: config watcher", err);
    try {
      watcher = watch(dirname(file), { persistent: false }, (_, name) => {
        if (name && name !== basename(file)) return;
        clearTimeout(timer);
        timer = setTimeout(changed, 160);
      });
      watcher.on("error", report);
    } catch (error) {
      report(error as Error);
    }
  }
  reset();
  const listener = v.workspace.onDidChangeConfiguration((e) => {
    if (e.affectsConfiguration("helixine.configPath")) reset();
  });
  return new v.Disposable(() => {
    clearTimeout(timer);
    watcher?.close();
    listener.dispose();
  });
}
export async function reload() {
  const version = ++generation;
  const file = v.workspace
    .getConfiguration("helixine")
    .get<string>("configPath", "")
    .trim();
  if (!file) {
    setOptions();
    await install(new Map());
    return;
  }
  try {
    const path = /^~[\\/]/.test(file) ? join(homedir(), file.slice(2)) : file;
    if (!isAbsolute(path)) throw Error("Enter an absolute path");
    const { parse }: typeof import("smol-toml") = require("./toml.cjs");
    const data = parse(await readFile(path, "utf8"));
    const next = new Map<string, string[]>();
    const unknown = new Set<string>();
    for (const mode of ["normal", "select", "insert"]) {
      const table = (
        data.keys as Record<string, Record<string, unknown>> | undefined
      )?.[mode];
      function collect(table: Record<string, unknown>, parent: string) {
        for (const [name, value] of Object.entries(table)) {
          const key =
            name === "space"
              ? " "
              : name === "esc"
                ? "escape"
                : name === "minus"
                  ? "-"
                  : name === "semicolon"
                    ? ";"
                    : name.replace(/^A-/, "alt+").replace(/^C-/, "ctrl+");
          if (value && typeof value === "object" && !Array.isArray(value)) {
            next.set(parent + key, ["prefix"]);
            collect(value as Record<string, unknown>, parent + key + " ");
            continue;
          }
          const values = Array.isArray(value) ? value : [value];
          if (
            !values.every(
              (item) =>
                typeof item === "string" &&
                (Object.hasOwn(commands, item) ||
                  /^:(?:(?:w|write|wa|write-all|fmt|format|config-reload|bn|bp|vs|hs|new)|(?:set|toggle|get|goto|sort|echo) [^%\r\n]+)$/.test(
                    item,
                  )),
            )
          ) {
            unknown.add(parent + name);
            continue;
          }
          next.set(
            parent + key,
            values.flatMap((item) => {
              const movement = insertMoves.get(String(item));
              if (mode === "insert" && movement) return [movement];
              const command = commands[item as string] ?? String(item);
              if (command.startsWith("ctrl+w "))
                return ["ctrl+w", command.slice(7)];
              return command === "escape" || /^(ctrl\+|alt\+|:)/.test(command)
                ? [command]
                : Array.from(command);
            }),
          );
        }
      }
      collect(table ?? {}, mode + ".");
    }
    if (version !== generation) return;
    setOptions(data.editor as Config | undefined);
    await install(next);
    if (unknown.size)
      v.window.showWarningMessage(
        "Helixine ignored unsupported mappings: " + [...unknown].join(", "),
      );
  } catch (error) {
    if (version !== generation) return;
    v.window.showErrorMessage(
      "Helixine could not load " + file + ": " + String(error),
    );
  }
}
