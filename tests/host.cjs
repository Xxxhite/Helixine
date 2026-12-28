const v = require("vscode");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const run = v.commands.executeCommand;
const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
exports.run = async () => {
  const result = { passed: [] };
  const file = process.env.HELIXINE_RESULT;
  assert.ok(file);
  let editor;
  const keys = async (...sequence) => {
    for (const key of sequence) await run("helixine.key", key);
  };
  const text = () => editor.document.getText().replaceAll("\r\n", "\n");
  const selection = () => editor.document.getText(editor.selection);
  const place = (offset) => {
    const at = editor.document.positionAt(offset);
    editor.selection = new v.Selection(at, at);
  };
  const close = async () => {
    if (
      editor &&
      editor === v.window.activeTextEditor &&
      editor.document.isUntitled
    )
      await run("workbench.action.revertAndCloseActiveEditor");
  };
  async function check(title, content, fn, language = "plaintext") {
    result.current = title;
    const doc = await v.workspace.openTextDocument({ content, language });
    editor = await v.window.showTextDocument(doc);
    await wait(140);
    await keys("escape");
    await fn();
    result.passed.push(title);
    await close();
  }
  try {
    await v.extensions.getExtension("xxxhite.helixine").activate();
    await check("surround", "foo bar", async () => {
      await keys("m", "i", "w", "m", "s", "(");
      assert.equal(text(), "(foo) bar");
      assert.equal(selection(), "foo");
      await keys("m", "r", "(", "[");
      assert.equal(text(), "[foo] bar");
      await keys("m", "d", "]");
      assert.equal(text(), "foo bar");
    });
    await check("multi-edit", "one\ntwo\nthree", async () => {
      await keys("%", "alt+s", "m", "s", '"');
      assert.equal(text(), '"one"\n"two"\n"three"');
      assert.equal(editor.selections.length, 3);
      await keys("alt+shift+9");
      assert.equal(text(), '"two"\n"three"\n"one"');
    });
    await check("registers", "cat dog", async () => {
      await keys("m", "i", "w", '"', "a", "y");
      place(4);
      await keys("m", "i", "w", "y", '"', "a", "R");
      assert.equal(text(), "cat cat");
    });
    await check("macro and repeat", "X", async () => {
      await keys("Q", "A");
      await run("default:type", { text: "你好" });
      await wait(80);
      await keys("escape", "Q", "2", "q");
      assert.equal(text(), "X你好你好你好");
      await keys(".");
      assert.equal(text(), "X你好你好你好你好");
    });
    await check("numbers", "v009", async () => {
      await keys("2", "ctrl+a");
      assert.equal(text(), "v011");
    });
    await check("TOML", "abc", async () => {
      place(2);
      await keys("H");
      assert.equal(editor.selection.active.character, 0);
      await keys("v", "L");
      assert.equal(selection(), "abc");
      await keys("escape");
    });
    await check("delete without yank", "a12", async () => {
      await keys("y", "l", "alt+d", "p");
      assert.equal(text(), "a2a");
    });
    await check("nested block", "if (a) { foo({x:1}); }", async () => {
      place(14);
      await keys("2", "m", "i", "{");
      assert.equal(selection(), " foo({x:1}); ");
    });
    await check("repeat character search", "a_b_c", async () => {
      await keys("f", "_", "alt+.");
      assert.equal(editor.selection.end.character, 4);
    });
    await check("copy selection across lines", "abc\ndef\nghi", async () => {
      await keys("2", "C", "C");
      assert.equal(editor.selections.length, 3);
      await keys("r", "x");
      assert.equal(text(), "xbc\nxef\nxhi");
    });
    await check(
      "replace preserves emoji and line endings",
      "😄a\r\n好",
      async () => {
        await keys("%", "r", "z");
        assert.equal(text(), "zz\nz");
      },
    );
    const colon = (value) => run("helixine.command", value);
    await check("colon goto and options", "bbb\nccc\naaa", async () => {
      await colon(":2");
      assert.equal(editor.selection.active.line, 1);
      await colon("g 3");
      assert.equal(editor.selection.active.line, 2);
      await colon("set line-number absolute");
      await wait(60);
      assert.equal(editor.options.lineNumbers, v.TextEditorLineNumbersStyle.On);
      await colon("toggle line-number relative absolute");
      await wait(60);
      assert.equal(
        editor.options.lineNumbers,
        v.TextEditorLineNumbersStyle.Relative,
      );
      await colon("set line-number smart");
      await colon("indent-style 2");
      await wait(60);
      assert.equal(editor.options.tabSize, 2);
      await colon("line-ending crlf");
      assert.equal(editor.document.eol, v.EndOfLine.CRLF);
      await keys("%", "alt+s");
      await colon("sort");
      assert.equal(text(), "aaa\nbbb\nccc");
      await colon("q typo");
      assert.equal(editor, v.window.activeTextEditor);
    });
    const path = require("node:path");
    const fixture = path.join(path.dirname(file), "文件 with spaces.txt");
    fs.writeFileSync(fixture, "hello");
    await check("colon open/write/close", "temp", async () => {
      await colon("e " + fixture);
      const other = v.window.activeTextEditor;
      assert.equal(other.document.getText(), "hello");
      await other.edit((b) => b.insert(new v.Position(0, 5), "!"));
      await colon("write");
      assert.equal(fs.readFileSync(fixture, "utf8"), "hello!");
      await other.edit((b) => b.insert(new v.Position(0, 6), "?"));
      await colon("wq");
      await wait(150);
      assert.equal(fs.readFileSync(fixture, "utf8"), "hello!?");
      assert.equal(v.window.activeTextEditor.document, editor.document);
    });
    delete result.current;
  } catch (error) {
    result.error = String(error.stack);
    await close();
  } finally {
    fs.writeFileSync(file, JSON.stringify(result));
  }
};
