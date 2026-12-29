import * as v from "vscode";
import { readFile } from "node:fs/promises";
import { homedir } from "node:os";
import { join, isAbsolute } from "node:path";

import type { Mode } from "./core";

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
  toggle_comments: "ctrl+/",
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
  const insertKeys = Array.from(next.keys())
    .filter((k) => k.startsWith("insert.") && k.length === 8)
    .map((k) => String(k.codePointAt(7)));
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
              : name.replace(/^A-/, "alt+").replace(/^C-/, "ctrl+");
          if (
            value &&
            typeof value === "object" &&
            !Array.isArray(value) &&
            mode !== "insert"
          ) {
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
                  /^:(w|write|wa|write-all|fmt|format|config-reload)$/.test(
                    item,
                  )),
            )
          ) {
            unknown.add(name);
            continue;
          }
          next.set(
            parent + key,
            values.flatMap((item) => {
              const command = commands[item as string] ?? String(item);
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
    v.window.showErrorMessage(
      "Helixine could not load config: " + String(error),
    );
  }
}
