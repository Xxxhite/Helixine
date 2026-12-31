import * as v from "vscode";
import { exec } from "node:child_process";
import { workingDirectory } from "./files";
import { plan, Range, Replacement } from "./objects";
import { Span } from "./core";

export const pipes = new Map([
  ["|", "Replace selections with output"],
  ["alt+shift+\\", "Send selections to stdin"],
  ["!", "Insert output before selections"],
  ["alt+shift+1", "Append output after selections"],
  ["$", "Keep selections on exit code 0"],
]);

function execute(command: string, cwd: string, input: string, filter = false) {
  return new Promise<string | undefined>((resolve, reject) => {
    const child = exec(
      command,
      {
        cwd,
        windowsHide: true,
        timeout: 10000,
        maxBuffer: 1024 * 1024,
        encoding: "utf8",
      },
      (error, stdout, stderr) => {
        if (!error) resolve(stdout);
        else if (filter && !error.killed && typeof error.code === "number")
          resolve(undefined);
        else reject(new Error((stderr.trim() || error.message).slice(0, 500)));
      },
    );
    // Selection text is data only. Never interpolate it into the command.
    child.stdin?.on("error", (error) => {
      if ((error as NodeJS.ErrnoException).code !== "EPIPE") reject(error);
    });
    child.stdin?.end(input);
  });
}

function shellDirectory(editor: v.TextEditor) {
  if (!v.workspace.isTrusted)
    throw Error("Shell commands require a trusted workspace");
  const cwd = workingDirectory(editor.document);
  if (!cwd) throw Error("Use :cd to choose a directory first");
  return cwd;
}

export async function shellOutput(editor: v.TextEditor, command: string) {
  const cwd = shellDirectory(editor);
  const action = "Run";
  if (
    (await v.window.showWarningMessage(
      "Run shell expansion?",
      { modal: true, detail: command },
      action,
    )) !== action
  )
    throw Error("Shell expansion cancelled");
  return (await execute(command, cwd, ""))?.trimEnd() ?? "";
}

export async function runShell(editor: v.TextEditor, command: string) {
  if (!command) throw Error("Usage: :sh command");
  const output = await execute(command, shellDirectory(editor), "");
  if (output?.trim()) {
    const result = await v.workspace.openTextDocument({ content: output });
    await v.window.showTextDocument(result, { preview: true });
  } else v.window.setStatusBarMessage("Shell command completed", 1800);
}

export async function pipe(
  editor: v.TextEditor,
  key: string,
  ranges: Range[],
  apply: (result: Span[]) => void,
  provided?: string,
) {
  const doc = editor.document;
  const version = doc.version;
  const current = () =>
    editor === v.window.activeTextEditor && doc.version === version;
  const cwd = shellDirectory(editor);
  const command =
    provided ??
    (await v.window.showInputBox({
      title: pipes.get(key),
      prompt: cwd,
      placeHolder: "Shell command",
    }));
  if (!command?.trim() || !current()) return;
  if (ranges.length > 1) {
    const answer = await v.window.showWarningMessage(
      "Run this command " + ranges.length + " times?",
      { modal: true, detail: command },
      "Run",
    );
    if (answer !== "Run") return;
  }
  const text = doc.getText();
  const edits: Replacement[] = [];
  const kept: Span[] = [];
  let size = 0;
  for (const { start, end } of ranges) {
    if (!current()) return;
    const insert = key === "!" || key === "alt+shift+1";
    const output = await execute(
      command,
      cwd,
      insert ? "" : text.slice(start, end),
      key === "$",
    );
    if (key === "$") {
      if (output !== undefined) kept.push({ anchor: start, head: end });
      continue;
    }
    if (key === "alt+shift+\\" || output === undefined) continue;
    const value = output.replace(
      /\r?\n/g,
      doc.eol === v.EndOfLine.CRLF ? "\r\n" : "\n",
    );
    size += value.length;
    if (size > 4_000_000) throw Error("Combined output too large");
    const at = key === "!" ? start : end;
    edits.push({ start: insert ? at : start, end: insert ? at : end, value });
  }
  if (!current()) return;
  if (key === "$") {
    if (kept.length) apply(kept);
    else v.window.setStatusBarMessage("No selections matched", 1800);
  }
  if (!edits.length) return;
  const { sorted, spans } = plan(edits);
  if (
    await editor.edit((builder) => {
      for (const edit of sorted)
        builder.replace(
          new v.Range(doc.positionAt(edit.start), doc.positionAt(edit.end)),
          edit.value,
        );
    })
  )
    apply(spans);
}
