import { Span, bounds, step } from "./core";

export type Range = { start: number; end: number };
export type Replacement = Range & { value: string };
export const span = (anchor: number, head = anchor): Span => ({ anchor, head });
export const select = ({ start, end }: Range) => span(start, end);

const pairs = [
  "()",
  "[]",
  "{}",
  "<>",
  "''",
  '""',
  "\x60\x60",
  "（）",
  "【】",
  "「」",
  "“”",
  "‘’",
];
export function pair(key: string) {
  const match = pairs.find((p) => p.includes(key));
  return match ? [...match] : [key, key];
}

export function enclosing(
  text: string,
  pos: number,
  key: string,
  count = 1,
): Range | undefined {
  const [open, close] = pair(key);
  const stack: number[] = [];
  let quoted = "";
  for (let i = 0; i < text.length; i++) {
    const char = text[i];
    if (quoted) {
      if (char === "\\") i++;
      else if (char === quoted || (char === "\n" && quoted !== "\x60"))
        quoted = "";
      continue;
    }
    if (char !== open && char !== close) {
      if (
        ['"', "'", "\x60"].includes(char) &&
        !(
          char === "'" &&
          /\w/.test(text[i - 1] || "") &&
          /\w/.test(text[i + 1] || "")
        )
      )
        quoted = char;
      continue;
    }
    if (open === close) {
      let escapes = 0;
      while (text[i - 1 - escapes] === "\\") escapes++;
      if (escapes % 2) continue;
    }
    if (char === open && (open !== close || !stack.length)) stack.push(i);
    else {
      const start = stack.pop();
      if (start !== undefined && start <= pos && i >= pos && --count === 0)
        return { start, end: i + 1 };
    }
  }
}

export function objectAt(
  text: string,
  pos: number,
  key: string,
  around: boolean,
  count: number,
): Range | undefined {
  if (key === "w" || key === "W") {
    if (pos >= text.length) return;
    if (/\s/u.test(text[pos])) {
      // A long-word object can start immediately after its last character.
      if (key !== "W" || !pos || /\s/u.test(text[pos - 1])) return;
      pos = step(text, pos, -1);
    }
    const word = /[\p{L}\p{M}\p{N}_]/u;
    const isWord = word.test(String.fromCodePoint(text.codePointAt(pos)!));
    const same = (at: number) => {
      const char = String.fromCodePoint(text.codePointAt(at)!);
      return !/\s/u.test(char) && (key === "W" || word.test(char) === isWord);
    };
    let start = pos;
    let end = step(text, pos, 1);
    while (start > 0) {
      const previous = step(text, start, -1);
      if (!same(previous)) break;
      start = previous;
    }
    while (end < text.length && same(end)) end = step(text, end, 1);
    if (around) {
      const beforeSpaces = end;
      while (end < text.length && /[ \t]/.test(text[end])) end++;
      if (end === beforeSpaces)
        while (start && /[ \t]/.test(text[start - 1])) start--;
    }
    return { start, end };
  }
  if (key === "p") {
    let start: number | undefined;
    for (const match of text.matchAll(
      /[^\r\n]+(?:\r?\n(?![ \t]*\r?\n)[^\r\n]+)*/g,
    )) {
      let end = match.index + match[0].length;
      if (end <= pos) continue;
      start ??= match.index;
      if (--count > 0) continue;
      if (around) {
        const trailing = text.slice(end).match(/^\s*/)?.[0] ?? "";
        if (trailing) end += trailing.length;
        else while (start && /[ \t]/.test(text[start - 1])) start--;
      }
      return { start, end };
    }
    return;
  }
  const range = enclosing(text, pos, key, count);
  if (!range || around) return range;
  return { start: range.start + 1, end: range.end - 1 };
}

export function matching(text: string, pos: number) {
  const keys = pairs.filter((p) => p.includes(text[pos]));
  const candidates = (keys.length ? keys : pairs.slice(0, 3))
    .map((p) => enclosing(text, pos, p[0]))
    .filter((r): r is Range => !!r);
  const range = candidates.sort((a, b) => b.start - a.start)[0];
  return range ? (pos === range.end - 1 ? range.start : range.end - 1) : pos;
}

// Build edits against the same document snapshot. Reject overlapping changes
// before touching the editor and preserve the original primary selection.
export function plan(replacements: Replacement[]) {
  const sorted = replacements
    .map((edit, index) => ({ ...edit, index }))
    .sort((a, b) => a.start - b.start);
  const spans: Span[] = [];
  let delta = 0,
    previousEnd = 0;
  for (const { start, end, value, index } of sorted) {
    if (start < previousEnd || start > end)
      throw Error("Overlapping selections. No changes made.");
    spans[index] = span(start + delta, start + delta + value.length);
    previousEnd = end;
    delta += value.length - (end - start);
  }
  return { sorted, spans };
}

// Merge intersecting selections without changing primary order or direction.
// Adjacent matches remain separate so that a subsequent edit targets each one.
export function normalize(spans: Span[]) {
  if (spans.length < 2) return spans;
  // Regex matches and most edit plans already arrive in document order.
  let ordered = true;
  for (let i = 1; i < spans.length; i++) {
    const previous = spans[i - 1],
      current = spans[i];
    const start = Math.min(current.head, current.anchor);
    if (
      start < Math.max(previous.head, previous.anchor) ||
      start === Math.min(previous.head, previous.anchor)
    ) {
      ordered = false;
      break;
    }
  }
  if (ordered) return spans;
  const sorted = spans
    .map((s, index) => {
      const [start, end] = bounds(s);
      return { start, end, index };
    })
    .sort((a, b) => a.start - b.start);
  const groups: typeof sorted = [];
  for (const range of sorted) {
    const last = groups.at(-1);
    if (last && (range.start < last.end || range.start === last.start)) {
      last.end = Math.max(range.end, last.end);
      last.index = Math.min(range.index, last.index);
    } else groups.push(range);
  }
  if (groups.length === spans.length) return spans;
  return groups
    .sort((a, b) => a.index - b.index)
    .map(({ start, end, index }) =>
      spans[index].head < spans[index].anchor
        ? span(end, start)
        : span(start, end),
    );
}

export function merge(spans: Span[], adjacent: boolean) {
  const sorted = spans
    .map((s, index) => ({ range: bounds(s), index }))
    .sort((a, b) => a.range[0] - b.range[0]);
  const output: Span[] = [];
  let primary = 0;
  for (const {
    range: [start, end],
    index,
  } of sorted) {
    const last = output.at(-1);
    if (last && (!adjacent || start <= last.head))
      last.head = Math.max(last.head, end);
    else output.push(span(start, end));
    if (index === 0) primary = output.length - 1;
  }
  return rotate(output, primary);
}

export function rotate<T>(values: T[], steps: number) {
  const index = ((steps % values.length) + values.length) % values.length;
  return values.slice(index).concat(values.slice(0, index));
}

export function transform(text: string, key: string, amount: number) {
  if (key === "~")
    return Array.from(text, (c) =>
      c === c.toUpperCase() ? c.toLowerCase() : c.toUpperCase(),
    ).join("");
  if (key === "\x60") return text.toLowerCase();
  if (key === "alt+\x60") return text.toUpperCase();
  if (key === "J") return text.replace(/[ \t]*\r?\n[ \t]*/g, " ");
  const { increment }: typeof import("./increment") = require("./increment");
  return increment(text, key === "ctrl+a" ? amount : -amount);
}

export function trim(text: string, range: Range) {
  let { start, end } = range;
  while (start < end && /\s/.test(text[start])) start = step(text, start, 1);
  while (start < end && /\s/.test(text[end - 1])) end = step(text, end, -1);
  return span(start, end);
}
