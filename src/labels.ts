import * as v from "vscode";

const alphabet = "asdfghjklqwertyuiopzxcvbnm";
export class WordLabels {
  private editor?: v.TextEditor;
  private decoration?: v.TextEditorDecorationType;
  private targets = new Map<string, v.Position>();
  private typed = "";
  private version = 0;

  start(editor: v.TextEditor) {
    this.dispose();
    this.editor = editor;
    this.version = editor.document.version;
    this.decoration = v.window.createTextEditorDecorationType({});
    for (const range of editor.visibleRanges) {
      const base = editor.document.offsetAt(range.start);
      for (const match of editor.document
        .getText(range)
        .matchAll(/[\p{L}\p{N}_]+/gu)) {
        const i = this.targets.size;
        if (i >= alphabet.length ** 2) break;
        const label =
          alphabet[Math.floor(i / alphabet.length)] +
          alphabet[i % alphabet.length];
        this.targets.set(label, editor.document.positionAt(base + match.index));
      }
    }
    if (this.targets.size) this.render();
    else this.dispose();
  }

  private render() {
    const items: v.DecorationOptions[] = [];
    for (const [label, pos] of this.targets) {
      if (label.startsWith(this.typed))
        items.push({
          range: new v.Range(pos, pos),
          renderOptions: {
            before: {
              contentText: label.slice(this.typed.length),
              backgroundColor: new v.ThemeColor("editor.findMatchBackground"),
              color: new v.ThemeColor("editor.foreground"),
              fontWeight: "bold",
              margin: "0 0.15em 0 0",
            },
          },
        });
    }
    if (this.decoration) this.editor?.setDecorations(this.decoration, items);
  }

  accept(editor: v.TextEditor, key: string, extend: boolean) {
    if (!this.editor) return false;
    this.typed += key;
    const target = this.targets.get(this.typed);
    if (editor === this.editor && this.version === editor.document.version) {
      if (this.typed.length === 1 && alphabet.includes(key)) {
        this.render();
        return true;
      }
      if (target)
        editor.selection = new v.Selection(
          extend ? editor.selection.anchor : target,
          target,
        );
    }
    this.dispose();
    return true;
  }

  dispose() {
    this.decoration?.dispose();
    this.decoration = undefined;
    this.editor = undefined;
    this.targets.clear();
    this.typed = "";
  }
}
