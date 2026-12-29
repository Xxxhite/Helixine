import * as v from "vscode";
import { Span, cursor, bounds, displayColumn } from "./core";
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
  numbered: boolean,
) {
  const doc = editor.document;
  const version = doc.version;
  const current = () =>
    v.window.activeTextEditor === editor && version === doc.version;
  const read = (r: Range) => text.slice(r.start, r.end);
  const at = (pos: number) => doc.positionAt(pos);
  const offset = (pos: v.Position) => doc.offsetAt(pos);
  async function replace(edits: Replacement[], padding?: number[]) {
    if (!current() || !edits.length) return;
    const { sorted, spans: result } = plan(edits);
    const ok = await editor.edit((builder) => {
      for (const edit of sorted)
        builder.replace(new v.Range(at(edit.start), at(edit.end)), edit.value);
    });
    if (!ok) return;
    for (const [i, s] of result.entries()) {
      s.anchor += padding?.[i] ?? 0;
      if (spans[i].anchor > spans[i].head) result[i] = span(s.head, s.anchor);
    }
    apply(result);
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
    await replace(ranges.map((r) => ({ ...r, value: open + read(r) + close })));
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
  } else if (
    key === "(" ||
    key === ")" ||
    key === "alt+," ||
    key === "alt+shift+9" ||
    key === "alt+shift+0"
  ) {
    const order = ranges
      .map((_, i) => i)
      .sort((a, b) => ranges[a].start - ranges[b].start);
    const primary = order.indexOf(0);
    if (key === "(" || key === ")" || key === "alt+,") {
      const ordered = order.map((i) => spans[i]);
      if (key === "alt+,") {
        ordered.splice(primary, 1);
        if (ordered.length)
          apply(rotate(ordered, Math.min(primary, ordered.length - 1)));
      } else apply(rotate(ordered, primary + (key === ")" ? count : -count)));
      return true;
    }
    const size = numbered ? count : order.length;
    if (size < 2) return true;
    const edits: Replacement[] = [];
    for (let start = 0; start < order.length; start += size) {
      const group = order.slice(start, start + size);
      const sources = rotate(group, key === "alt+shift+9" ? 1 : -1);
      group.forEach((index, i) => {
        edits[index] = { ...ranges[index], value: read(ranges[sources[i]]) };
      });
    }
    await replace(edits);
  } else if (key === "alt+-" || key === "alt+shift+-")
    apply(merge(spans, key === "alt+shift+-"));
  else if (key === "_")
    apply(
      ranges.map((r, i) => {
        const trimmed = trim(text, r);
        return spans[i].head < spans[i].anchor
          ? span(trimmed.head, trimmed.anchor)
          : trimmed;
      }),
    );
  else if (key === "&") {
    const tabSize = Number(editor.options.tabSize) || 4;
    const rows = new Map<number, number[]>();
    const order = ranges
      .map((_, i) => i)
      .sort((a, b) => ranges[a].start - ranges[b].start);
    for (const index of order) {
      const range = ranges[index];
      const line = at(range.start).line;
      if (at(range.end).line !== line) return true;
      const row = rows.get(line) ?? [];
      row.push(index);
      rows.set(line, row);
    }
    const padding = ranges.map(() => 0);
    const columns = Array.from(rows, ([line, indices]) => ({
      text: doc.lineAt(line).text,
      indices,
      offset: 0,
      column: 0,
    }));
    let active = columns;
    for (let n = 0; active.length > 1; n++) {
      let widest = 0;
      for (const row of active) {
        const pos = at(ranges[row.indices[n]].start).character;
        row.column = displayColumn(
          row.text.slice(row.offset, pos),
          pos - row.offset,
          tabSize,
          row.column,
        );
        row.offset = pos;
        widest = Math.max(widest, row.column);
      }
      for (const row of active) {
        padding[row.indices[n]] = widest - row.column;
        row.column = widest;
      }
      active = active.filter((row) => row.indices.length > n + 1);
    }
    if (padding.some(Boolean))
      await replace(
        ranges.map((r, i) => ({
          ...r,
          value: " ".repeat(padding[i]) + read(r),
        })),
        padding,
      );
  } else if (["~", "\x60", "alt+\x60", "J", "ctrl+a", "ctrl+x"].includes(key)) {
    const edits = ranges.map((original) => {
      let r = original;
      if (key === "J" && !read(r).includes("\n")) {
        const line = at(r.start).line;
        const last = Math.min(doc.lineCount - 1, line + count);
        r = {
          start: offset(doc.lineAt(line).range.start),
          end: offset(doc.lineAt(last).range.end),
        };
      }
      return { ...r, value: transform(read(r), key, count) };
    });
    if (edits.some((r) => r.value !== read(r))) await replace(edits);
  } else return false;
  return true;
}
