import { markBoundary } from "./timeline";
import * as v from "vscode";
import { Span, bounds, step } from "./core";
import { plan, span } from "./objects";

export async function openLines(
  editor: v.TextEditor,
  spans: Span[],
  below: boolean,
  count: number,
) {
  const doc = editor.document;
  const text = doc.getText();
  const eol = doc.eol === v.EndOfLine.CRLF ? "\r\n" : "\n";

  const edits = [];
  const cursors: Span[] = [];
  const positions: number[] = [];
  for (const selection of spans) {
    const [start, end] = bounds(selection);
    const line = doc.lineAt(
      doc.positionAt(below && end > start ? step(text, end, -1) : start),
    );

    const indent = line.text.slice(0, line.firstNonWhitespaceCharacterIndex);
    const pos = doc.offsetAt(below ? line.range.end : line.range.start);
    const chunk = below ? eol + indent : indent + eol;
    positions.push(below ? chunk.length : indent.length);
    edits.push({ start: pos, end: pos, value: chunk.repeat(count) });
  }
  const { sorted, spans: inserted } = plan(edits);
  const ok = await editor.edit(
    (builder) => {
      for (const edit of sorted)
        builder.insert(doc.positionAt(edit.start), edit.value);
    },
    { undoStopBefore: true, undoStopAfter: false },
  );
  if (!ok || editor !== v.window.activeTextEditor) return [];
  for (const [i, range] of inserted.entries()) {
    const stride = edits[i].value.length / count;
    for (let n = 0; n < count; n++)
      cursors.push(span(range.anchor + positions[i] + n * stride));
  }
  return cursors;
}

const actions: Record<string, string> = {
  "ctrl+w": "deleteWordLeft",
  "alt+backspace": "deleteWordLeft",
  "alt+d": "deleteWordRight",
  "alt+delete": "deleteWordRight",
  "ctrl+h": "deleteLeft",
  "ctrl+d": "deleteRight",

  "ctrl+x": "editor.action.triggerSuggest",
};
export async function insertBoundary(editor: v.TextEditor) {
  // Keep distinct Insert sessions separate in the host's typing undo group.
  const applied = await editor.edit(
    (builder) => builder.insert(editor.selection.active, ""),
    {
      undoStopBefore: true,
      undoStopAfter: false,
    },
  );
  if (applied) markBoundary(editor);
}
export async function insertKey(editor: v.TextEditor, key: string) {
  if (key === "tab" || key === "shift+tab") {
    const doc = editor.document;
    if (
      key === "tab" &&
      editor.selections.every(
        (s) =>
          s.isEmpty &&
          /[)\]}\x60'"]/.test(
            doc.lineAt(s.active).text.charAt(s.active.character),
          ),
      )
    ) {
      editor.selections = editor.selections.map((s) => {
        const pos = s.active.translate(0, 1);
        return new v.Selection(pos, pos);
      });
    } else await v.commands.executeCommand("tab");
    return;
  }
  if (key === "ctrl+w") await v.commands.executeCommand("hideSuggestWidget");
  if (key === "ctrl+j") {
    await v.commands.executeCommand("default:type", { text: "\n" });
    return;
  }
  if (key === "ctrl+s") return insertBoundary(editor);
  if (key === "ctrl+k" || key === "ctrl+u") {
    const doc = editor.document;
    const ranges = editor.selections
      .map((selection) => {
        const pos = selection.active;
        const line = doc.lineAt(pos);
        return key === "ctrl+k"
          ? new v.Range(
              pos,
              line.range.end.isEqual(pos)
                ? line.rangeIncludingLineBreak.end
                : line.range.end,
            )
          : new v.Range(
              !pos.character && pos.line
                ? doc.lineAt(pos.line - 1).range.end
                : line.range.start,
              pos,
            );
      })
      .sort((a, b) => a.start.compareTo(b.start));
    const merged: v.Range[] = [];
    for (const range of ranges) {
      const last = merged.at(-1);
      if (last?.intersection(range))
        merged[merged.length - 1] = last.union(range);
      else merged.push(range);
    }
    await editor.edit((builder) => {
      for (const range of merged) builder.delete(range);
    });
    return;
  }
  if (
    /^cursor(?:Left|Right|Down|Up|Home|End|WordRight|WordLeft|PageUp|PageDown)$/.test(
      key,
    )
  )
    await v.commands.executeCommand(key);
  else if (Object.hasOwn(actions, key))
    await v.commands.executeCommand(actions[key]);
  else if (key.length === 1)
    await v.commands.executeCommand("default:type", { text: key });
}
export async function insertRegister(editor: v.TextEditor, values: string[]) {
  if (!values.length || editor !== v.window.activeTextEditor) return;
  await editor.edit((builder) => {
    editor.selections.forEach((selection, i) =>
      builder.replace(selection, values[i % values.length]),
    );
  });
}
