import * as v from "vscode";

type Event = { key: string } | { insert: string };
export class History {
  private recording?: { name: string; events: Event[] };
  private macros = new Map<string, Event[]>();
  private active?: {
    document: v.TextDocument;
    start: number;
    end: number;
    valid: boolean;
  };
  private lastInsert = "";
  replaying = false;
  get label() {
    return this.recording ? " REC " + this.recording.name : "";
  }
  toggle(name: string) {
    if (this.recording) {
      this.macros.set(this.recording.name, this.recording.events);
      this.recording = undefined;
    } else this.recording = { name, events: [] };
  }
  key(key: string) {
    if (!this.replaying) this.recording?.events.push({ key });
  }
  begin(editor: v.TextEditor) {
    const start = editor.document.offsetAt(editor.selection.start);
    this.active = { document: editor.document, start, end: start, valid: true };
  }
  track(event: v.TextDocumentChangeEvent) {
    const active = this.active;
    if (!active || active.document !== event.document || !active.valid) return;
    const changes = event.contentChanges;
    const change = changes.find(
      (c) => c.rangeOffset >= active.start && c.rangeOffset <= active.end,
    );
    if (!change || change.rangeOffset + change.rangeLength > active.end) {
      active.valid = false;
      return;
    }
    const shift = changes
      .filter((c) => c.rangeOffset < active.start)
      .reduce((n, c) => n + c.text.length - c.rangeLength, 0);
    active.start += shift;
    active.end += shift + change.text.length - change.rangeLength;
    if (active.end - active.start > 100000) active.valid = false;
  }
  finish(editor?: v.TextEditor) {
    const active = this.active;
    this.active = undefined;
    if (
      !active ||
      !active.valid ||
      editor?.document !== active.document ||
      this.replaying
    )
      return;
    const doc = active.document;
    const insert = doc.getText(
      new v.Range(doc.positionAt(active.start), doc.positionAt(active.end)),
    );
    if (!insert) return;
    this.lastInsert = insert;
    this.recording?.events.push({ insert });
  }
  async repeat(editor: v.TextEditor, count: number) {
    if (this.lastInsert && this.lastInsert.length * count <= 1000000)
      await editor.insertSnippet(
        new v.SnippetString().appendText(this.lastInsert.repeat(count)),
      );
  }
  async play(
    name: string,
    count: number,
    editor: v.TextEditor,
    handle: (key: string) => Promise<void>,
  ) {
    const events = this.macros.get(name);
    if (!events?.length || this.replaying || this.recording) return;
    if (count * events.length > 10000)
      throw Error("Macro exceeds 10,000 steps");
    this.replaying = true;
    try {
      for (let i = 0; i < count; i++)
        for (const event of events) {
          if (v.window.activeTextEditor !== editor) return;
          if ("key" in event) await handle(event.key);
          else
            await editor.insertSnippet(
              new v.SnippetString().appendText(event.insert),
            );
        }
    } finally {
      this.replaying = false;
    }
  }
}
