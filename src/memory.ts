import * as v from "vscode";

type InsertStep = { text: string } | { key: string };
const encode = (text: string) => text.replaceAll("<", "<lt>");
const special: Record<string, string> = {
  esc: "escape",
  lt: "<",
  space: " ",
  ret: "\n",
  tab: "\t",
};

export class History {
  constructor(private registers: Map<string, string[]>) {}
  private recording?: { name: string; keys: string[] };
  private pending: string[] = [];
  private entry = "";
  private lengths: number[] = [];
  private active?: {
    document: v.TextDocument;
    start: number;
    end: number;
    valid: boolean;
  };
  private steps: InsertStep[] = [];
  private lastInsert?: { entry: string; steps: InsertStep[] };
  replaying = false;
  get label() {
    return this.recording ? " REC " + this.recording.name : "";
  }
  toggle(name: string) {
    if (this.recording) {
      const { name, keys } = this.recording;
      this.registers.set(name, [keys.join("")]);
      this.recording = undefined;
    } else this.recording = { name, keys: [] };
  }
  key(key: string) {
    if (!this.recording || this.replaying) return;
    const token =
      key === "escape"
        ? "<esc>"
        : key.length === 1
          ? encode(key)
          : "<" + key + ">";
    this.recording.keys.push(token);
  }
  prompt(value?: string) {
    if (!this.recording || this.replaying) return;
    if (value) this.recording.keys.push(encode(value), "<ret>");
    else this.recording.keys.pop();
  }
  answer() {
    if (!this.replaying) return;
    const end = this.pending.indexOf("\n");
    if (end < 0) throw Error("Incomplete macro prompt");
    const answer = this.pending.splice(0, end + 1);
    return answer.slice(0, -1).join("");
  }
  begin(editor: v.TextEditor, entry: string, lengths: number[]) {
    this.steps = [];
    this.entry = entry;
    this.lengths = lengths;
    this.resume(editor);
  }
  private resume(editor: v.TextEditor) {
    const start = editor.document.offsetAt(editor.selection.start);
    this.active = { document: editor.document, start, end: start, valid: true };
  }
  async shortcut(editor: v.TextEditor, key: string, run: () => Promise<void>) {
    const active = this.active;
    if (!active || !active.valid || active.document !== editor.document)
      return run();
    const doc = active.document;
    const text = doc.getText(
      new v.Range(doc.positionAt(active.start), doc.positionAt(active.end)),
    );
    if (text) this.steps.push({ text });
    this.steps.push({ key });
    this.active = undefined;
    this.lengths = [];
    try {
      await run();
    } finally {
      if (editor === v.window.activeTextEditor) this.resume(editor);
    }
  }
  track(event: v.TextDocumentChangeEvent) {
    const active = this.active;
    if (!active || active.document !== event.document || !active.valid) return;
    if (event.reason) {
      active.valid = false;
      return;
    }
    let shift = 0,
      delta = 0;
    // Snippets can update several placeholders in a single change event.
    for (const c of event.contentChanges) {
      const end = c.rangeOffset + c.rangeLength;
      const diff = c.text.length - c.rangeLength;
      if (c.rangeOffset < active.start && end <= active.start) shift += diff;
      else if (c.rangeOffset >= active.start && end <= active.end)
        delta += diff;
      else if (c.rangeOffset <= active.end) {
        active.valid = false;
        return;
      }
    }
    active.start += shift;
    active.end += shift + delta;
    if (active.end - active.start > 100000) active.valid = false;
  }
  finish(editor?: v.TextEditor) {
    const active = this.active;
    this.active = undefined;
    if (!active || !active.valid || editor?.document !== active.document)
      return;
    const doc = active.document;
    const text = doc.getText(
      new v.Range(doc.positionAt(active.start), doc.positionAt(active.end)),
    );
    if (
      this.lengths.length === editor.selections.length &&
      (this.entry === "a" || this.entry === "i")
    ) {
      editor.selections = editor.selections.map((selection, i) => {
        const pos = doc.offsetAt(selection.active);
        const length = this.lengths[i];
        if (!selection.isEmpty || !length) return selection;
        return this.entry === "a"
          ? new v.Selection(
              doc.positionAt(Math.max(0, pos - length - text.length)),
              selection.active,
            )
          : new v.Selection(doc.positionAt(pos + length), selection.active);
      });
    }
    if (this.replaying) return;
    if (text) this.steps.push({ text });
    if (this.steps.length || ["o", "O", "c", "alt+c"].includes(this.entry))
      this.lastInsert = { entry: this.entry, steps: this.steps };
    if (this.recording)
      for (const step of this.steps) {
        if ("key" in step) this.key(step.key);
        else this.recording.keys.push(encode(step.text));
      }
  }
  private replayText(editor: v.TextEditor, text: string) {
    const prepared = ["c", "alt+c", "o", "O"].includes(this.entry);
    return editor.insertSnippet(
      new v.SnippetString().appendText(text),
      undefined,
      { undoStopBefore: !prepared, undoStopAfter: true },
    );
  }
  async repeat(
    editor: v.TextEditor,
    count: number,
    handle: (key: string) => Promise<void>,
  ) {
    const last = this.lastInsert;
    if (!last) return;
    const size = last.steps.reduce(
      (sum, step) => sum + ("text" in step ? step.text.length : 1),
      0,
    );
    if (size * count > 1000000) throw Error("Repeat too large");
    const previous = this.replaying;
    this.replaying = true;
    try {
      for (let i = 0; i < count && editor === v.window.activeTextEditor; i++) {
        await handle(last.entry);
        if (!this.active || this.active.document !== editor.document) return;
        for (const step of last.steps) {
          if (editor !== v.window.activeTextEditor) return;
          if ("key" in step) await handle(step.key);
          else await this.replayText(editor, step.text);
        }
        await handle("escape");
      }
    } finally {
      this.replaying = previous;
    }
  }
  async play(
    name: string,
    count: number,
    editor: v.TextEditor,
    handle: (
      editor: v.TextEditor,
      key: string,
    ) => Promise<v.TextEditor | undefined>,
  ) {
    const source = this.registers.get(name)?.[0];
    if (!source || this.replaying || this.recording) return;
    if (count * source.length > 10000)
      throw Error("Macro exceeds 10,000 steps");
    const keys = Array.from(
      source.matchAll(/<([^<>]+)>|./gsu),
      ([raw, token]) =>
        token
          ? ((Object.hasOwn(special, token) ? special[token] : undefined) ??
            token.replace(/^C-/, "ctrl+").replace(/^A-/, "alt+"))
          : raw,
    );
    this.replaying = true;
    try {
      for (let i = 0; i < count; i++) {
        this.pending = [...keys];
        while (this.pending.length && editor === v.window.activeTextEditor) {
          if (this.active) {
            const end = this.pending.findIndex(
              (k) =>
                k === "escape" ||
                k.startsWith("cursor") ||
                k.startsWith("ctrl+") ||
                k.startsWith("alt+"),
            );
            const text = this.pending
              .splice(0, end < 0 ? this.pending.length : end)
              .join("");
            if (text) await this.replayText(editor, text);
            if (!this.pending.length) break;
          }
          const next = await handle(editor, this.pending.shift()!);
          if (!next) return;
          editor = next;
        }
      }
    } finally {
      this.pending = [];
      this.replaying = false;
    }
  }
}
