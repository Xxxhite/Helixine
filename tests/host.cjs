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
      assert.equal(selection(), "(foo)");
      await keys("m", "r", "(", "[");
      assert.equal(text(), "[foo] bar");
      assert.equal(selection(), "[foo]");
      await keys("m", "d", "]");
      assert.equal(text(), "foo bar");
    });
    await check("word counts and pasted ranges", "one two three", async () => {
      await keys("2", "w");
      assert.equal(selection(), "two ");
      await keys("y", "p");
      assert.equal(selection(), "two ");
      await keys("d");
      assert.equal(text(), "one two three");
      place(0);
      await keys("v", "2", "w");
      assert.equal(selection(), "one two ");
    });
    await check("smart case and wrapped matches", "cat CAT cat", async () => {
      await keys("m", "i", "w", "*", "v", "3", "n");
      assert.equal(editor.selections.length, 3);
      assert.equal(editor.selection.start.character, 0);
      await keys("r", "X");
      assert.equal(text(), "XXX XXX XXX");
      await keys("d");
      assert.equal(text(), "  ");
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
    await check("insert register and mode cursors", "word tail", async () => {
      await keys("m", "i", "w", '"', "a", "y", "A", "ctrl+r", "a");
      assert.equal(text(), "word tailword");
      await wait(60);
      assert.equal(editor.options.cursorStyle, v.TextEditorCursorStyle.Line);
      await keys("escape", "v");
      await wait(60);
      assert.equal(
        editor.options.cursorStyle,
        v.TextEditorCursorStyle.Underline,
      );
      await keys("escape");
      await wait(60);
      assert.equal(editor.options.cursorStyle, v.TextEditorCursorStyle.Block);
    });
    await check("insert Ctrl shortcuts", "alpha beta", async () => {
      await keys("A", "ctrl+w");
      assert.equal(text(), "alpha ");
      place(3);
      await keys("ctrl+k");
      assert.equal(text(), "alp");
      await keys("ctrl+u");
      assert.equal(text(), "");
      await keys("a", "b", "ctrl+h", "ctrl+j", "c");
      assert.equal(text(), "a\nc");
      await keys("escape");
    });
    await check("insert undo checkpoint", "x", async () => {
      await keys("A", "a", "ctrl+s", "b", "escape", "u");
      await wait(90);
      assert.equal(text(), "xa");
    });
    await check(
      "whole words, counts, reverse and selection",
      "ab abc ab ab",
      async () => {
        await keys("m", "i", "w", "*");
        assert.equal(editor.selection.start.character, 0);
        await keys("2", "n");
        assert.equal(editor.selection.start.character, 10);
        await keys("N");
        assert.equal(editor.selection.start.character, 7);
        await keys("v", "n", "escape");
        assert.deepEqual(
          editor.selections.map((s) => editor.document.getText(s)),
          ["ab", "ab"],
        );
      },
    );
    await check(
      "jump list and paragraph navigation",
      "abc\n\ndef\n\nghi",
      async () => {
        await keys("l", "ctrl+s", "]", "p");
        assert.equal(editor.selection.active.line, 2);
        await keys("ctrl+o");
        assert.equal(editor.selection.active.character, 1);
        await keys("ctrl+i");
        assert.equal(editor.selection.active.line, 2);
        await keys("[", "p");
        assert.equal(editor.selection.active.line, 0);
        await keys("3", "g", "|");
        assert.equal(editor.selection.active.character, 2);
      },
    );
    await check("word labels and sticky view", "one two three", async () => {
      await keys("g", "w", "a", "s");
      assert.equal(editor.selection.active.character, 4);
      await keys("Z", "z", "escape", "l");
      assert.equal(editor.selection.active.character, 5);
    });
    await check("visual and logical movement", "a\nb\nc", async () => {
      await keys("j");
      assert.equal(editor.selection.active.line, 1);
      await keys("g", "j");
      assert.equal(editor.selection.active.line, 2);
      await keys("g", "k", "[", " ");
      assert.equal(text(), "a\n\nb\nc");
    });
    await check("special registers and smart tab", "abc)", async () => {
      await keys("m", "i", "w", "*", "a", "tab");
      assert.equal(editor.selection.active.character, 4);
      await keys("ctrl+r", "#", "escape");
      assert.equal(text(), "abc)1");
    });
    await check("character register and command history", "a", async () => {
      await colon("echo hello");
      await keys("A", "ctrl+r", ":", "escape");
      assert.equal(text(), "aecho hello");
    });
    await check("join and select separator", "one\n  two", async () => {
      await keys("alt+shift+j");
      assert.equal(text(), "one two");
      assert.equal(selection(), " ");
    });
    await check("new file content commands", "temp", async () => {
      await colon("read " + fixture);
      assert.equal(text(), "hello!?temp");
    });
    await check("split and focus", "abc", async () => {
      async function waitForGroup(count, column) {
        const ready = () =>
          v.window.tabGroups.all.length === count &&
          v.window.activeTextEditor?.viewColumn === column;
        for (let i = 0; i < 60 && !ready(); i++) await wait(50);
        assert.equal(v.window.tabGroups.all.length, count);
        assert.equal(v.window.activeTextEditor?.viewColumn, column);
      }
      const before = v.window.tabGroups.all.length;
      await keys("ctrl+w", "v");
      await waitForGroup(before + 1, 2);
      await keys("ctrl+w", "h");
      await waitForGroup(before + 1, 1);
      await keys("ctrl+w", "o");
      await waitForGroup(before, 1);
      editor = v.window.activeTextEditor;
    });
    delete result.current;
  } catch (error) {
    result.error = String(error.stack);
    await close();
  } finally {
    fs.writeFileSync(file, JSON.stringify(result));
  }
};
