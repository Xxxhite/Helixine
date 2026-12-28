import * as v from "vscode";

const actions: Record<string, string> = {
  "ctrl+w": "deleteWordLeft",
  "alt+backspace": "deleteWordLeft",
  "alt+d": "deleteWordRight",
  "alt+delete": "deleteWordRight",
  "ctrl+h": "deleteLeft",
  "ctrl+d": "deleteRight",

  "ctrl+x": "editor.action.triggerSuggest",
};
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
  if (key === "ctrl+s") {
    // A zero-length edit creates an undo boundary without changing the document.
    await editor.edit(
      (builder) => builder.insert(editor.selection.active, ""),
      { undoStopBefore: true, undoStopAfter: true },
    );
    return;
  }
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
  if (actions[key]) await v.commands.executeCommand(actions[key]);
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
