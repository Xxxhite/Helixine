import * as v from "vscode";
import { Span, columnOffset, displayColumn, step } from "./core";

type Goal = { version: number; spans: Span[]; columns: number[] };
const goals = new WeakMap<v.TextEditor, Goal>();

export function resetColumn(editor: v.TextEditor) {
  goals.delete(editor);
}

export function vertical(
  editor: v.TextEditor,
  spans: Span[],
  delta: number,
  extend: boolean,
) {
  const doc = editor.document;
  const tabSize = Number(editor.options.tabSize) || 4;
  const previous = goals.get(editor);
  const reuse =
    previous?.version === doc.version &&
    previous.spans.length === spans.length &&
    spans.every(
      ({ head, anchor }, i) =>
        previous.spans[i].head === head && previous.spans[i].anchor === anchor,
    );
  // Forward selections end just after the block cursor, including on a newline.
  function edge(offset: number, direction: number) {
    const pos = doc.positionAt(offset);
    const line = doc.lineAt(pos);
    if (direction < 0 && !pos.character && pos.line)
      return doc.lineAt(pos.line - 1).range.end;
    if (direction > 0 && pos.isEqual(line.range.end))
      return line.rangeIncludingLineBreak.end;
    return pos.with(undefined, step(line.text, pos.character, direction));
  }
  const columns: number[] = [];
  const result = spans.map(({ anchor, head }, i) => {
    const pos = head > anchor ? edge(head, -1) : doc.positionAt(head);
    const goal = reuse
      ? previous.columns[i]
      : displayColumn(doc.lineAt(pos).text, pos.character, tabSize);
    columns.push(goal);
    const line = doc.lineAt(
      Math.max(0, Math.min(doc.lineCount - 1, pos.line + delta)),
    );
    const target = doc.offsetAt(
      new v.Position(line.lineNumber, columnOffset(line.text, goal, tabSize)),
    );
    if (!extend) return { anchor: target, head: target };
    const fixed = anchor > head ? doc.offsetAt(edge(anchor, -1)) : anchor;
    if (target < fixed)
      return { anchor: doc.offsetAt(edge(fixed, 1)), head: target };
    return { anchor: fixed, head: doc.offsetAt(edge(target, 1)) };
  });
  goals.set(editor, { version: doc.version, columns, spans: result });
  return result;
}
