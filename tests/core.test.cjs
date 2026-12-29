const test = require("node:test");
const assert = require("node:assert/strict");
const { move, step, graphemeCount } = require("../out/core");
const {
  span,
  objectAt,
  enclosing,
  matching,
  plan,
  transform,
  trim,
  merge,
  normalize,
  rotate,
} = require("../out/objects");

test("CRLF and graphemes stay intact", () => {
  const mixed = "a\r\n你e\u0301👨‍👩‍👧z";
  assert.equal(graphemeCount(mixed), 6);
  assert.equal(graphemeCount("a\r\nb"), 3);
  let position = 0;
  for (const { segment, index } of new Intl.Segmenter().segment(mixed)) {
    position = step(mixed, position, 1);
    assert.equal(position, index + segment.length);
    assert.equal(step(mixed, position, -1), index);
  }
  for (const value of ["\r\n", "😄", "👨‍👩‍👧", "e\u0301", "你"]) {
    assert.equal(step(value, 0, 1), value.length);
    assert.equal(step(value, value.length, -1), 0);
  }
});
test("w advances through a CRLF boundary", () => {
  const text = "one two\r\nthree";
  const first = move(text, span(0), "w", 1, false);
  assert.deepEqual(first, span(0, 4));
  assert.deepEqual(move(text, first, "w", 1, false), span(4, 9));
});
test("repeated line selections include complete line breaks", () => {
  const text = "甲\r\n乙\r\n丙";
  assert.deepEqual(move(text, span(0, 3), "x", 1, false), span(0, 6));
});
test("inner and outer objects handle nesting and quotes", () => {
  const text = 'foo(a, ("x)" + b))';
  const pos = text.indexOf("b");
  assert.equal(matching(text, 3), text.length - 1);
  assert.deepEqual(objectAt(text, pos, "(", false, 1), {
    start: 8,
    end: text.length - 2,
  });
  assert.deepEqual(objectAt(text, pos, ")", true, 2), {
    start: 3,
    end: text.length,
  });
  assert.equal(enclosing("(", 0, "("), undefined);
  assert.deepEqual(enclosing('"a\\"b"', 4, '"'), { start: 0, end: 6 });
});
test("Chinese word objects and surrounding whitespace", () => {
  assert.deepEqual(objectAt("hi 中文_2  end", 4, "w", true, 1), {
    start: 3,
    end: 9,
  });
  assert.deepEqual(trim(" \r\n你好 ", { start: 0, end: 6 }), span(3, 5));
});
test("multi edits retain the primary range after length changes", () => {
  const a = { start: 4, end: 6, value: "" };
  const b = { start: 0, end: 2, value: "你好!" };
  assert.deepEqual(plan([a, b]).spans, [span(5), span(0, 3)]);
  assert.throws(() => plan([a, a]), /Overlapping/);
});
test("rotate and merge overlapping or adjacent selections", () => {
  assert.deepEqual(
    normalize([span(8, 5), span(0, 2), span(2, 6), span(7, 9)]),
    [span(9, 2), span(0, 2)],
  );
  assert.deepEqual(rotate([1, 2, 3], -1), [3, 1, 2]);
  assert.deepEqual(merge([span(2, 1), span(0, 1), span(4, 5)], true), [
    span(0, 2),
    span(4, 5),
  ]);
});
test("numeric edits preserve precision and leading zeros", () => {
  assert.equal(transform("9_999", "ctrl+a", 1), "10_000");
  assert.equal(transform("0x0A", "ctrl+x", 12), "0x00");
  assert.equal(transform("0o10", "ctrl+x", 1), "0o07");
  assert.equal(
    transform("2024-03-01 00:00:22", "ctrl+x", 1),
    "2024-02-29 23:59:22",
  );
  assert.equal(transform("2024-02-30", "ctrl+a", 1), "2024-02-30");
  assert.equal(transform("11:59 PM", "ctrl+a", 1), "12:00 AM");
  assert.equal(transform("009", "ctrl+a", 2), "011");
  assert.equal(transform("9007199254740993", "ctrl+x", 1), "9007199254740992");
});

test("select keeps the anchor character when changing direction", () => {
  const left = move("abcd", span(2), "h", 1, true);
  assert.deepEqual(left, span(3, 1));
  const back = move("abcd", left, "l", 1, true);
  assert.deepEqual(back, span(2, 3));
  assert.deepEqual(move("abcd", back, "l", 1, true), span(2, 4));
});

test("shipped UI strings and command hints are English", () => {
  const fs = require("node:fs");
  for (const file of [
    "package.json",
    ...fs
      .readdirSync("out")
      .filter((name) => name.endsWith(".js"))
      .map((name) => "out/" + name),
  ]) {
    assert.doesNotMatch(fs.readFileSync(file, "utf8"), /\p{Script=Han}/u, file);
  }
});
