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
    await v.extensions.getExtension("Xxxhite.helixine").activate();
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
      await keys("u");
      assert.equal(text(), "cat CAT cat");
      assert.equal(editor.selections.length, 3);
      await keys("d");
      assert.equal(text(), "  ");
    });
    await check(
      "rapid word motions across punctuation",
      "ab,cd ef",
      async () => {
        for (let i = 0; i < 30; i++) {
          place(0);
          await keys("w", "w");
          assert.equal(selection(), ",");
        }
        await keys("d");
        assert.equal(text(), "abcd ef");
      },
    );
    await check("multi-edit", "one\ntwo\nthree", async () => {
      await keys("%", "alt+s", "m", "s", '"');
      assert.equal(text(), '"one"\n"two"\n"three"');
      assert.equal(editor.selections.length, 3);
      await keys("alt+shift+9");
      assert.equal(text(), '"two"\n"three"\n"one"');
    });
    await check("grouped rotation and replay", "b\nA\nz\nD\nA", async () => {
      await keys("%", "alt+s", ")", "Q", "3", "alt+shift+9", "Q");
      assert.equal(text(), "A\nz\nb\nA\nD");
      assert.equal(selection(), "z");
      await keys("q");
      assert.equal(text(), "z\nb\nA\nD\nA");
      await keys("u");
      assert.equal(text(), "A\nz\nb\nA\nD");
    });
    await check("align multiple columns", "a=1:x\nlong=12:y", async () => {
      const pos = (i) => editor.document.positionAt(i);
      editor.selections = [1, 3, 10, 13].map(
        (i) => new v.Selection(pos(i), pos(i + 1)),
      );
      await wait(100);
      await keys("&");
      assert.equal(text(), "a   =1 :x\nlong=12:y");
      assert.equal(selection(), "=");
      await keys("d");
      assert.equal(text(), "a   1 x\nlong12y");
    });
    await check("sort flags and primary", "bbb\na\nCC\nzz", async () => {
      await keys("%", "alt+s", ")");
      assert.equal(editor.selections.length, 4);
      assert.equal(selection(), "a");
      assert.equal(editor === v.window.activeTextEditor, true);
      await run("helixine.command", "sort -r -i");
      assert.equal(text(), "zz\nCC\nbbb\na");
      assert.equal(selection(), "CC");
      await keys(",", "d");
      assert.equal(text(), "zz\n\nbbb\na");
    });
    await check("empty split field", "a\n\nb\n", async () => {
      await keys("%", "alt+s", ")", ",", "d");
      assert.equal(text(), "a\nb\n");
    });
    await check("selection filters and split", "a,,b", async () => {
      const { find } = require(
        require("node:path").join(
          v.extensions.getExtension("Xxxhite.helixine").extensionPath,
          "out",
          "search",
        ),
      );
      const spans = [
        { anchor: 4, head: 3 },
        { anchor: 1, head: 0 },
      ];
      const ranges = [
        { start: 3, end: 4 },
        { start: 0, end: 1 },
      ];
      assert.deepEqual(find(text(), ".", "K", ranges, spans, 1, false), [
        spans[1],
        spans[0],
      ]);
      assert.deepEqual(
        find(text(), "b", "alt+shift+k", ranges, spans, 1, false),
        [spans[1]],
      );
      assert.deepEqual(
        find(
          text(),
          ",",
          "S",
          [{ start: 0, end: 4 }],
          [{ anchor: 0, head: 4 }],
          1,
          false,
        ),
        [
          { anchor: 0, head: 1 },
          { anchor: 2, head: 2 },
          { anchor: 3, head: 4 },
        ],
      );
    });
    await check(
      "many selections, sort and undo",
      Array.from({ length: 600 }, (_, i) => String(1000 - i)).join("\n"),
      async () => {
        const initial = text();
        await keys("%", "alt+s");
        assert.equal(editor.selections.length, 600);
        await run("helixine.command", "sort -r");
        assert.equal(text(), initial.split("\n").sort().reverse().join("\n"));
        assert.equal(editor.selections.length, 600);
        await keys("u");
        assert.equal(text(), initial);
      },
    );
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
      await keys("ctrl+a");
      assert.equal(text(), "v009");
      await keys("l", "v", "2", "l", "escape", "2", "ctrl+a");
      assert.equal(text(), "v011");
    });
    await check(
      "increment selections",
      "0xFF\n0b011\n1_999\n2024-02-29\n23:59:09\nv009",
      async () => {
        await keys("%", "alt+s", "ctrl+a");
        assert.equal(text(), "0x100\n0b100\n2_000\n2024-03-01\n00:00:09\nv009");
        await keys("ctrl+x");
        assert.equal(text(), "0x0ff\n0b011\n1_999\n2024-02-29\n23:59:09\nv009");
        await keys("u");
        assert.equal(text(), "0x100\n0b100\n2_000\n2024-03-01\n00:00:09\nv009");
      },
    );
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
      "replace counts emoji and CRLF as one grapheme each",
      "😄a\r\n好",
      async () => {
        await keys("%", "r", "z");
        assert.equal(text(), "zzzz");
        await keys("u");
        assert.equal(text(), "😄a\n好");
      },
    );
    const colon = (value) => run("helixine.command", value);
    await check("insert entry replay", "abc\ndef", async () => {
      await keys("A", "X", "escape", "g", "j", ".");
      assert.equal(text(), "abcX\ndefX");
      place(0);
      await keys("m", "i", "w", "a", "!", "escape");
      assert.equal(selection(), "abcX!");
    });
    await check(
      "repeat insertion with deletion",
      "one two\nthree four",
      async () => {
        await keys("A", "ctrl+w", "X", "escape", "g", "j", ".");
        assert.equal(text(), "one X\nthree X");
      },
    );
    await check("macro register prompt replay", "cat dog cat", async () => {
      const source = "/cat<ret>rX";
      const doc = editor.document;
      await editor.edit((b) =>
        b.insert(doc.lineAt(0).range.end, "\n" + source),
      );
      place(doc.offsetAt(doc.lineAt(1).range.start));
      await keys("v", "g", "l", '"', "a", "y");
      place(0);
      await keys('"', "a", "q");
      assert.equal(text().split("\n")[0], "cat dog XXX");
      await colon("clear-register a");
      place(0);
      await keys('"', "a", "q");
      assert.equal(text().split("\n")[0], "cat dog XXX");
    });
    await check("chronological edits and branches", "abcd", async () => {
      await keys("d", "d", "u", "r", "X", "alt+u");
      assert.equal(text(), "cd");
      await colon("earlier 1");
      assert.equal(text(), "bcd");
      await colon("later 2");
      assert.equal(text(), "Xcd");
    });
    await check("directory, exclusive write and shell", "hello", async () => {
      const path = require("node:path");
      await colon("cd " + path.dirname(file));
      await colon("w saved copy.txt");
      assert.equal(
        fs.readFileSync(
          path.join(path.dirname(file), "saved copy.txt"),
          "utf8",
        ),
        "hello",
      );
      await colon("q");
      await wait(120);
      assert.equal(v.window.activeTextEditor.document, editor.document);
      editor = v.window.activeTextEditor;
      const extension = v.extensions.getExtension("Xxxhite.helixine");
      const shell = path.join(extension.extensionPath, "out", "shell.js");
      // Windows can load the same module twice under different drive letter casing.
      const loaded = Object.keys(require.cache).find((file) =>
        process.platform === "win32"
          ? file.toLowerCase() === shell.toLowerCase()
          : file === shell,
      );
      assert.ok(loaded, "Expected the active extension's shell module");
      const { pipe } = require(loaded);
      const range = [{ start: 0, end: 5 }];
      const command =
        process.platform === "win32" ? "findstr hello" : "grep hello";
      await pipe(editor, "|", range, () => {}, command);
      assert.equal(text().trim(), "hello");
      await pipe(editor, "!", range, () => {}, "echo before");
      assert.ok(text().startsWith("before"), text());
      await colon("sh echo helixine");
      assert.equal(
        v.window.activeTextEditor.document.getText().trim(),
        "helixine",
      );
      await run("workbench.action.revertAndCloseActiveEditor");
      await wait(120);
    });
    await check(
      "config insert, prefix and search options",
      "foo FOO foo",
      async () => {
        const config = v.workspace
          .getConfiguration("helixine")
          .get("configPath");
        const old = fs.readFileSync(config, "utf8");
        try {
          fs.writeFileSync(
            config,
            '[keys.insert]\nz="normal_mode"\n[keys.normal.space]\nx="select_all"\n[editor.search]\nsmart-case=false\nwrap-around=false\n',
          );
          await colon("config-reload");
          await keys("i", "z", "m", "i", "w", "*", "n");
          assert.equal(editor.selection.start.character, 8);
          await keys("n");
          assert.equal(editor.selection.start.character, 8);
          await keys(" ", "x");
          assert.equal(selection(), text());
        } finally {
          fs.writeFileSync(config, old);
          await colon("config-reload");
        }
      },
    );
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
    await check("separate insert sessions", "abc", async () => {
      await keys("i", "Z", "escape", "i", "Y", "escape", "u");
      assert.equal(text(), "Zabc");
      await keys("i", "escape", "u");
      assert.equal(text(), "abc");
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
    await check(
      "cross-line motions and preferred column",
      "abc\r\nx\r\n123456",
      async () => {
        await keys("4", "l");
        assert.equal(editor.selection.active.line, 1);
        assert.equal(editor.selection.active.character, 0);
        await keys("2", "h", "g", "j", "g", "j");
        assert.equal(editor.selection.active.line, 2);
        assert.equal(editor.selection.active.character, 2);
        await keys("v", "k", "k", "d");
        assert.equal(text(), "ab456");
      },
    );
    await check("navigation keys respect selections", "abc\ndef", async () => {
      await keys("end", "2", "right");
      assert.equal(editor.selection.active.line, 1);
      await keys("v", "up", "end");
      assert.equal(selection().replaceAll("\r\n", "\n"), "c\nd");
      await keys("escape", "home");
      assert.equal(editor.selection.active.character, 0);
    });
    await check(
      "display cells on wide characters",
      "你好X\nabcdef",
      async () => {
        await keys("2", "l", "j");
        assert.equal(editor.selection.active.character, 4);
        await keys("k");
        assert.equal(editor.selection.active.character, 2);
      },
    );
    await check("counted open lines and undo", "  abc\n  def", async () => {
      await keys("2", "o", "X", "escape");
      assert.equal(text(), "  abc\n  X\n  X\n  def");
      assert.equal(editor.selections.length, 2);
      await keys("u");
      assert.equal(text(), "  abc\n  def");
      await keys("U");
      assert.equal(text(), "  abc\n  X\n  X\n  def");
    });
    await check(
      "change and undo restores the whole word",
      "abc def",
      async () => {
        await keys("m", "i", "w", "c", "X", "escape", "u");
        assert.equal(text(), "abc def");
        assert.equal(selection(), "abc");
        await keys("U");
        assert.equal(text(), "X def");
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
    const target = path.join(path.dirname(file), "nav target.txt");
    fs.writeFileSync(target, "zero\nabcdef");
    await check("file target and jump", target + ":2:3", async () => {
      await keys("%", "ctrl+s", "ctrl+s", "g", "f");
      assert.equal(
        v.window.activeTextEditor.document.fileName,
        v.Uri.file(target).fsPath,
      );
      assert.equal(v.window.activeTextEditor.selection.active.line, 1);
      assert.equal(v.window.activeTextEditor.selection.active.character, 2);
      await keys("ctrl+o");
      assert.equal(v.window.activeTextEditor.document, editor.document);
      editor = v.window.activeTextEditor;
      assert.equal(selection(), target + ":2:3");
      await keys("ctrl+i");
      assert.equal(
        v.window.activeTextEditor.document.fileName,
        v.Uri.file(target).fsPath,
      );
      await colon("q");
      await wait(150);
      editor = v.window.activeTextEditor;
    });
    await check("colon location and return", "source", async () => {
      place(2);
      await colon('o "' + target + ':2:3"');
      const dest = v.window.activeTextEditor;
      assert.equal(dest.document.fileName, v.Uri.file(target).fsPath);
      assert.equal(dest.selection.active.line, 1);
      assert.equal(dest.selection.active.character, 2);
      await keys("ctrl+o");
      assert.equal(v.window.activeTextEditor.document, editor.document);
      assert.equal(v.window.activeTextEditor.selection.active.character, 2);
      await keys("ctrl+i");
      await colon("q");
      await wait(150);
    });
    await check("named draft writes only on save", "source", async () => {
      const draft = path.join(path.dirname(file), "new draft.txt");
      await colon("e " + draft);
      const doc = v.window.activeTextEditor.document;
      assert.ok(doc.isUntitled);
      assert.equal(doc.uri.fsPath, v.Uri.file(draft).fsPath);
      assert.ok(!fs.existsSync(draft));
      await v.window.activeTextEditor.edit((b) =>
        b.insert(new v.Position(0, 0), "draft text"),
      );
      await colon("w");
      assert.equal(fs.readFileSync(draft, "utf8"), "draft text");
      await wait(150);
      await run("workbench.action.revertAndCloseActiveEditor");
      await wait(150);
    });
    await check("split and focus", fixture, async () => {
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
      await keys("ctrl+w", "left");
      await waitForGroup(before + 1, 1);
      await keys("ctrl+w", "o");
      await waitForGroup(before, 1);
      for (const split of ["v", "s"]) {
        await keys("ctrl+w", "n", split);
        await waitForGroup(before + 1, 2);
        assert.ok(v.window.activeTextEditor.document.isUntitled);
        assert.equal(v.window.activeTextEditor.document.getText(), "");
        assert.equal(v.window.tabGroups.activeTabGroup.tabs.length, 1);
        await keys("ctrl+w", "q");
        await waitForGroup(before, 1);
      }
      for (const cmd of ["vs", "sp", "hnew", "vnew"]) {
        const blank = cmd.endsWith("new");
        await colon(blank ? cmd : cmd + ' "' + target + ':2:3"');
        await waitForGroup(before + 1, 2);
        const dest = v.window.activeTextEditor;
        assert.equal(v.window.tabGroups.activeTabGroup.tabs.length, 1);
        if (blank) assert.equal(dest.document.getText(), "");
        else {
          assert.equal(dest.document.fileName, v.Uri.file(target).fsPath);
          assert.equal(dest.selection.active.line, 1);
          assert.equal(dest.selection.active.character, 2);
        }
        await keys("ctrl+w", "q");
        await waitForGroup(before, 1);
      }
      for (const split of ["F", "f"]) {
        await keys("%", "ctrl+w", split);
        await waitForGroup(before + 1, 2);
        assert.equal(
          v.window.activeTextEditor.document.fileName,
          v.Uri.file(fixture).fsPath,
        );
        await keys("ctrl+w", "q");
        await waitForGroup(before, 1);
      }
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
