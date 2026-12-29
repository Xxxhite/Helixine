import * as v from "vscode";

type Entry = { text: string; at: number; selections: readonly v.Selection[] };
type Timeline = {
  entries: Entry[];
  index: number;
  version: number;
  size: number;
};
const timelines = new WeakMap<v.TextDocument, Timeline>();

// Record completed edits, not every keystroke. Keep native undo available on large files.
export function checkpoint(editor: v.TextEditor) {
  const doc = editor.document;
  let timeline = timelines.get(doc);
  if (timeline?.version === doc.version && editor.selections.length <= 512) {
    timeline.entries[timeline.index].selections = editor.selections;
    return timeline;
  }
  if (
    doc.isClosed ||
    doc.offsetAt(doc.lineAt(doc.lineCount - 1).range.end) > 256000 ||
    editor.selections.length > 512
  ) {
    timelines.delete(doc);
    return;
  }
  if (!timeline) {
    timeline = { entries: [], index: -1, version: -1, size: 0 };
    timelines.set(doc, timeline);
  }
  timeline.version = doc.version;
  const text = doc.getText();
  if (timeline.entries[timeline.index]?.text === text) return timeline;
  timeline.entries.push({
    text,
    at: Date.now(),
    selections: editor.selections,
  });
  timeline.size += text.length;
  while (timeline.entries.length > 64 || timeline.size > 1_000_000)
    timeline.size -= timeline.entries.shift()!.text.length;
  timeline.index = timeline.entries.length - 1;
  return timeline;
}

export async function undo(
  editor: v.TextEditor,
  forward: boolean,
  count: number,
) {
  const doc = editor.document;
  for (let i = 0; i < count && editor === v.window.activeTextEditor; i++) {
    const version = doc.version;
    await v.commands.executeCommand(forward ? "redo" : "undo");
    if (doc.version === version) break;
    const timeline = timelines.get(doc);
    if (!timeline) continue;
    const text = doc.getText();
    const delta = forward ? 1 : -1;
    for (
      let j = timeline.index + delta;
      j >= 0 && j < timeline.entries.length;
      j += delta
    ) {
      if (timeline.entries[j].text !== text) continue;
      timeline.index = j;
      timeline.version = doc.version;
      editor.selections = timeline.entries[j].selections;
      break;
    }
  }
}

export async function travel(
  editor: v.TextEditor,
  forward: boolean,
  arg = "1",
) {
  const match = /^(\d+)\s*([smhd]?)$/.exec(arg || "1");
  if (!match) throw Error("Expected a step count or a duration such as 5m");
  const count = Number(match[1]);
  if (!count) return;
  const unit = match[2];
  const timeline = checkpoint(editor);
  if (!timeline || timeline.entries.length < 2) {
    if (!unit) return undo(editor, forward, Math.min(count, 1000));
    return;
  }
  const { entries, index } = timeline;
  const delta = forward ? 1 : -1;
  let target = Math.min(entries.length - 1, Math.max(0, index + delta * count));
  if (unit) {
    const seconds: Record<string, number> = { s: 1, m: 60, h: 3600, d: 86400 };
    const time = entries[index].at + delta * count * seconds[unit] * 1000;
    target = index;
    while (entries[target + delta] && (time - entries[target].at) * delta > 0)
      target += delta;
  }
  if (target === index) return;
  const entry = entries[target];
  const doc = editor.document;
  const full = new v.Range(
    new v.Position(0, 0),
    doc.lineAt(doc.lineCount - 1).range.end,
  );
  if (await editor.edit((builder) => builder.replace(full, entry.text))) {
    if (doc.getText() !== entry.text) return;
    timeline.index = target;
    timeline.version = doc.version;
    editor.selections = entry.selections;
    editor.revealRange(editor.selection);
  }
}
