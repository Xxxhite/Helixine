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
  buffer_picker: " b",
  global_search: " /",
  goto_definition: "gd",
  rename_symbol: " r",
  hover: " k",
  toggle_comments: "ctrl+/",
  select_textobject_inner: "mi",
  select_textobject_around: "ma",
  no_op: "",
};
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
    mappings.clear();
    return;
  }
  try {
    const path = /^~[\\/]/.test(file) ? join(homedir(), file.slice(2)) : file;
    if (!isAbsolute(path)) throw Error("请填写绝对路径");
    const { parse }: typeof import("smol-toml") = require("./toml.cjs");
    const data = parse(await readFile(path, "utf8"));
    const next = new Map<string, string[]>();
    const unknown = new Set<string>();
    for (const mode of ["normal", "select"]) {
      const table = (
        data.keys as Record<string, Record<string, unknown>> | undefined
      )?.[mode];
      for (const [name, value] of Object.entries(table ?? {})) {
        const key =
          name === "space"
            ? " "
            : name.replace(/^A-/, "alt+").replace(/^C-/, "ctrl+");
        const values = Array.isArray(value) ? value : [value];
        if (
          !values.every(
            (item) => typeof item === "string" && Object.hasOwn(commands, item),
          )
        ) {
          unknown.add(name);
          continue;
        }
        next.set(
          mode + "." + key,
          values.flatMap((item) => {
            const command = commands[item as string];
            return command === "escape" || command.startsWith("ctrl+")
              ? [command]
              : Array.from(command);
          }),
        );
      }
    }
    if (version !== generation) return;
    mappings = next;
    if (unknown.size)
      v.window.showWarningMessage(
        "Helixine 已忽略不支持的映射 " + [...unknown].join(", "),
      );
  } catch (error) {
    v.window.showErrorMessage("Helixine 无法加载配置 " + String(error));
  }
}
