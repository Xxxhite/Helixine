import * as v from "vscode";
import { Span, cursor, bounds } from "./core";
import {
  Range,
  Replacement,
  plan,
  span,
  select,
  matching,
  enclosing,
  objectAt,
  pair,
  merge,
  rotate,
  transform,
  trim,
} from "./objects";

export async function advanced(
  editor: v.TextEditor,
  text: string,
  spans: Span[],
  ranges: Range[],
  key: string,
  count: number,
  apply: (result: Span[]) => void,
) {
  const doc = editor.document;
  const version = doc.version;
  const current = () =>
    v.window.activeTextEditor === editor && version === doc.version;
  const read = (r: Range) => text.slice(r.start, r.end);
  const at = (pos: number) => doc.positionAt(pos);
  const offset = (pos: v.Position) => doc.offsetAt(pos);
  async function replace(edits: Replacement[], selectInside = false) {
    if (!current() || !edits.length) return;
    const { sorted, spans: result } = plan(edits);
    const ok = await editor.edit((builder) => {
      for (const edit of sorted)
        builder.replace(new v.Range(at(edit.start), at(edit.end)), edit.value);
    });
    if (ok)
      apply(
        selectInside
          ? result.map((s) => span(s.anchor + 1, s.head - 1))
          : result,
      );
  }
  if (/^m[ia][ftc]$/.test(key)) {
    v.window.setStatusBarMessage(
      "Helixine Use mi{ to select a block. Syntax objects are unavailable.",
      2000,
    );
    return true;
  }
  if (key === "mm") {
    apply(spans.map((s) => span(matching(text, cursor(text, s)))));
  } else if (key.startsWith("mi") || key.startsWith("ma")) {
    apply(
      spans.map((s) => {
        const range = objectAt(
          text,
          cursor(text, s),
          key[2],
          key[1] === "a",
          count,
        );
        return range ? select(range) : s;
      }),
    );
  } else if (key.startsWith("ms")) {
    const [open, close] = pair(key[2]);
    await replace(
      ranges.map((r) => ({ ...r, value: open + read(r) + close })),
      true,
    );
  } else if (key.startsWith("mr") || key.startsWith("md")) {
    const [open, close] = key[1] === "r" ? pair(key[3]) : ["", ""];
    const unique = new Map<number, Range>();
    for (const s of spans) {
      const range = enclosing(text, cursor(text, s), key[2], count);
      if (range) unique.set(range.start, range);
    }
    const edits = [...unique.values()].flatMap(({ start, end }) => [
      { start, end: start + 1, value: open },
      { start: end - 1, end, value: close },
    ]);
    if (edits.length && current()) {
      const ok = await editor.edit((builder) => {
        for (const r of edits)
          builder.replace(new v.Range(at(r.start), at(r.end)), r.value);
      });
      if (ok)
        apply(
          spans.map((s) => {
            const adjust = (pos: number) =>
              pos - (open ? 0 : edits.filter((e) => e.start < pos).length);
            return span(adjust(s.anchor), adjust(s.head));
          }),
        );
    }
  } else if (key === "C" || key === "alt+shift+c") {
    const extra: Span[] = [];
    for (const s of spans) {
      const left = at(s.anchor),
        right = at(s.head);
      for (let n = 1; n <= count; n++) {
        const delta = key === "C" ? n : -n;
        if (
          Math.min(left.line, right.line) + delta < 0 ||
          Math.max(left.line, right.line) + delta >= doc.lineCount
        )
          break;
        if (
          doc.lineAt(left.line + delta).text.length < left.character ||
          doc.lineAt(right.line + delta).text.length < right.character
        )
          continue;
        extra.push(
          span(offset(left.translate(delta)), offset(right.translate(delta))),
        );
      }
    }
    const unique = new Map<string, Span>();
    for (const selection of [...spans, ...extra])
      unique.set(bounds(selection).join(","), selection);
    apply([...unique.values()]);
  } else if (key === "(" || key === ")")
    apply(rotate(spans, key === ")" ? count : -count));
  else if (key === "alt+shift+9" || key === "alt+shift+0") {
    const values = rotate(
      ranges.map(read),
      key === "alt+shift+9" ? count : -count,
    );
    await replace(ranges.map((r, i) => ({ ...r, value: values[i] })));
  } else if (key === "alt+,") apply(spans.slice(1));
  else if (key === "alt+-" || key === "alt+shift+-")
    apply(merge(spans, key === "alt+shift+-"));
  else if (key === "_") apply(ranges.map((r) => trim(text, r)));
  else if (key === "&") {
    const max = Math.max(...ranges.map((r) => at(r.start).character));
    if (new Set(ranges.map((r) => at(r.start).line)).size !== ranges.length)
      return true;
    await replace(
      ranges.map((r) => ({
        ...r,
        value: " ".repeat(max - at(r.start).character) + read(r),
      })),
    );
  } else if (["~", "\x60", "alt+\x60", "J", "ctrl+a", "ctrl+x"].includes(key)) {
    const edits = ranges.map((original, i) => {
      let r = original;
      if (key === "J" && !read(r).includes("\n")) {
        const line = at(r.start).line;
        const last = Math.min(doc.lineCount - 1, line + count);
        r = {
          start: offset(doc.lineAt(line).range.start),
          end: offset(doc.lineAt(last).range.end),
        };
      }
      if (key.startsWith("ctrl+") && spans[i].head === spans[i].anchor) {
        const line = doc.lineAt(at(r.start));
        const base = offset(line.range.start);
        const number = Array.from(line.text.matchAll(/-?\d+/g)).find(
          (m) => base + m.index + m[0].length > r.start,
        );
        if (number)
          r = {
            start: base + number.index,
            end: base + number.index + number[0].length,
          };
      }
      return { ...r, value: transform(read(r), key, count) };
    });
    if (edits.some((r) => r.value !== read(r))) await replace(edits);
  } else return false;
  return true;
}
