import * as v from "vscode";

type Entry = {
  group?: symbol;
  text: string;
  at: number;
  selections: readonly v.Selection[];
  intermediate?: string;
  boundaries?: number;
  before?: readonly v.Selection[];
};
type Timeline = {
  entries: Entry[];
  index: number;
  version: number;
  size: number;
  pending?: Pick<Entry, "before" | "intermediate">;
};
const timelines = new WeakMap<v.TextDocument, Timeline>();

// Reuse only the latest snapshot. Editing or switching documents invalidates it.
let snapshot:
  { doc: v.TextDocument; version: number; text: string } | undefined;
export function documentText(doc: v.TextDocument) {
  if (snapshot?.doc === doc && snapshot.version === doc.version)
    return snapshot.text;
  const text = doc.getText();
  snapshot =
    text.length <= 8000000 ? { doc, version: doc.version, text } : undefined;
  return text;
}
export function forgetDocument(doc: v.TextDocument) {
  if (snapshot?.doc === doc) snapshot = undefined;
  timelines.delete(doc);
}

// A change or open-line command can produce two native undo stops: the
// preparatory edit and typing. Only join them when the exact state matches.
export function beginInsert(
  editor: v.TextEditor,
  before?: readonly v.Selection[],
) {
  const doc = editor.document;
  const timeline = timelines.get(doc);
  if (!timeline) return;
  const intermediate =
    timeline.version === doc.version ? undefined : doc.getText();
  timeline.pending = { before, intermediate };
}

// An empty edit separates Insert sessions. VS Code can keep that boundary
// as an undo step of its own when no subsequent typing joined it.
export function markBoundary(editor: v.TextEditor) {
  const timeline = timelines.get(editor.document);
  if (!timeline) return;
  const entry = timeline.entries[timeline.index];
  entry.boundaries = (entry.boundaries ?? 0) + 1;
}

// Record completed edits, not every keystroke. Keep native undo available on large files.
export function checkpoint(editor: v.TextEditor, group?: symbol) {
  const doc = editor.document;
  let timeline = timelines.get(doc);
  if (timeline?.version === doc.version && editor.selections.length <= 512) {
    timeline.pending = undefined;
    timeline.entries[timeline.index].selections = editor.selections;
    return timeline;
  }
  if (
    doc.isClosed ||
    doc.lineCount > 256001 ||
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
  const text = documentText(doc);
  const pending = timeline.pending;
  timeline.pending = undefined;
  if (timeline.entries[timeline.index]?.text === text) return timeline;
  const intermediate =
    pending?.intermediate === text ? undefined : pending?.intermediate;
  timeline.entries.push({
    text,
    group,
    intermediate,
    before: pending?.before,
    at: Date.now(),
    selections: editor.selections,
  });
  timeline.size += text.length + (intermediate?.length ?? 0);
  while (
    timeline.entries.length > 1 &&
    (timeline.entries.length > 64 || timeline.size > 1_000_000)
  ) {
    const oldest = timeline.entries.shift()!;
    timeline.size -= oldest.text.length + (oldest.intermediate?.length ?? 0);
  }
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
    const timeline = timelines.get(doc);
    const command = forward ? "redo" : "undo";
    const state = timeline?.entries[timeline.index];
    let remaining = state?.boundaries ?? 0;
    do {
      await v.commands.executeCommand(command);
      if (editor !== v.window.activeTextEditor) return;
    } while (doc.version === version && remaining-- > 0);
    if (doc.version === version) break;
    if (!timeline) continue;
    const delta = forward ? 1 : -1;
    const entry = timeline.entries[timeline.index];
    const intermediate = forward
      ? timeline.entries[timeline.index + 1]?.intermediate
      : entry.intermediate;
    if (
      intermediate !== undefined &&
      doc.getText() === intermediate &&
      editor === v.window.activeTextEditor
    )
      await v.commands.executeCommand(forward ? "redo" : "undo");
    const text = doc.getText();
    for (
      let j = timeline.index + delta;
      j >= 0 && j < timeline.entries.length;
      j += delta
    ) {
      if (timeline.entries[j].text !== text) continue;
      // Follow only contiguous, verified steps from this macro in this document.
      const group = forward ? timeline.entries[j].group : entry.group;
      const adjacent = forward ? timeline.entries[j + 1] : timeline.entries[j];
      if (
        group &&
        adjacent?.group === group &&
        j === timeline.index + delta &&
        (forward || j > 0)
      )
        i--;
      timeline.index = j;
      timeline.version = doc.version;
      editor.selections =
        (!forward && entry.before) || timeline.entries[j].selections;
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
