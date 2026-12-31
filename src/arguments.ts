import * as v from "vscode";
import { step } from "./core";
import { shellOutput } from "./shell";

export const variables = [
  "cursor_line",
  "cursor_column",
  "buffer_name",
  "selection",
  "line_ending",
];

export async function parseArguments(
  editor: v.TextEditor,
  input: string,
  register: (key: string) => Promise<string[]>,
  shell = false,
  replay = false,
) {
  const doc = editor.document;
  const selection = editor.selection;
  const pos = selection.active;
  const values: string[] = [];
  let i = 0;
  async function expand(): Promise<string> {
    if (input[i] === "%") {
      i++;
      return "%";
    }
    const match = /^(reg|u|sh)?\{/.exec(input.slice(i));
    if (!match) return "%";
    i += match[0].length;
    const start = i;
    let depth = 1;
    while (i < input.length) {
      if (input[i] === "{") depth++;
      if (input[i] === "}" && !--depth) break;
      i++;
    }
    if (depth) throw Error("Unclosed expansion");
    const key = input.slice(start, i++);
    switch (match[1]) {
      case "u": {
        const code = Number.parseInt(key, 16);
        if (
          !/^[\da-f]{1,6}$/i.test(key) ||
          code > 0x10ffff ||
          (code >= 0xd800 && code <= 0xdfff)
        )
          throw Error("Expected a Unicode scalar in hexadecimal");
        return String.fromCodePoint(code);
      }
      case "reg":
        if (Array.from(key).length !== 1)
          throw Error("Expected one register name");
        return (await register(key))[0] ?? "";
      case "sh":
        if (replay) throw Error("Shell expansion is unavailable in macros");
        return shellOutput(editor, key);
    }
    switch (key) {
      case "cursor_line":
        return String(pos.line + 1);
      case "cursor_column":
        return String(
          Array.from(doc.lineAt(pos).text.slice(0, pos.character)).length + 1,
        );
      case "buffer_name":
        return doc.fileName;
      case "line_ending":
        return doc.eol === v.EndOfLine.CRLF ? "\r\n" : "\n";
      case "selection": {
        if (!selection.isEmpty) return doc.getText(selection);
        const line = doc.lineAt(pos);
        return pos.isEqual(line.range.end)
          ? doc.getText(new v.Range(pos, line.rangeIncludingLineBreak.end))
          : line.text.slice(pos.character, step(line.text, pos.character, 1));
      }
      default:
        throw Error("Unknown expansion: " + key);
    }
  }
  while (i < input.length) {
    let token = "",
      quote = "";
    while (i < input.length) {
      const ch = input[i++];
      if (!shell) {
        if (!quote && /\s/.test(ch)) break;
        if (quote && ch === quote) {
          if (input[i] === quote) {
            token += ch;
            i++;
          } else quote = "";
          continue;
        }
        if (!quote && !token && ["'", '"', "\x60"].includes(ch)) {
          quote = ch;
          continue;
        }
        if (
          !quote &&
          ch === "\\" &&
          process.platform !== "win32" &&
          /[ \t]/.test(input[i])
        ) {
          token += input[i++];
          continue;
        }
      }
      token += ch === "%" && (!quote || quote === '"') ? await expand() : ch;
    }
    if (quote) throw Error("Unclosed quote");
    values.push(token);
    while (!shell && i < input.length && /\s/.test(input[i])) i++;
  }
  return values;
}
