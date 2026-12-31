export type Span = { anchor: number; head: number };
export type Mode = "normal" | "select" | "insert";

const segmenter = new Intl.Segmenter(undefined, { granularity: "grapheme" });
export function step(text: string, at: number, direction: number) {
  if (direction < 0) {
    if (!at) return 0;
    // Adjacent ASCII units are separate graphemes except for CRLF. Keep
    // Unicode boundaries on the segmenter path, including combining marks.
    if (
      text.charCodeAt(at - 1) < 128 &&
      (at === 1 || text.charCodeAt(at - 2) < 128)
    ) {
      return text[at - 1] === "\n" && text[at - 2] === "\r" ? at - 2 : at - 1;
    }
    const left = Math.max(0, at - 128);
    const cluster = segmenter
      .segment(text.slice(left, at))
      .containing(at - left - 1)!;
    if (
      left &&
      (!cluster.index ||
        text[left + cluster.index - 1] === "\u200d" ||
        /\p{Regional_Indicator}/u.test(cluster.segment))
    )
      return segmenter.segment(text).containing(at - 1)!.index;
    return left + cluster.index;
  }
  if (at >= text.length) return text.length;
  if (
    text.charCodeAt(at) < 128 &&
    (at + 1 === text.length || text.charCodeAt(at + 1) < 128)
  ) {
    return text[at] === "\r" && text[at + 1] === "\n" ? at + 2 : at + 1;
  }
  const cluster = segmenter.segment(text.slice(at, at + 128)).containing(0)!;
  // The window may end inside a combining sequence or a surrogate pair.
  if (cluster.segment.length >= 127 && at + 128 < text.length)
    return at + segmenter.segment(text.slice(at)).containing(0)!.segment.length;
  return at + cluster.segment.length;
}

export function graphemeCount(text: string) {
  if (!/[^\x00-\x7f]/.test(text))
    return text.length - (text.match(/\r\n/g)?.length ?? 0);
  let count = 0;
  for (const _ of segmenter.segment(text)) count++;
  return count;
}

export function bounds(s: Span) {
  return [Math.min(s.anchor, s.head), Math.max(s.anchor, s.head)];
}

export function cursor(text: string, s: Span) {
  return s.head > s.anchor ? step(text, s.head, -1) : s.head;
}

export function move(
  text: string,
  s: Span,
  key: string,
  count: number,
  extend: boolean,
  target?: number,
): Span {
  const start = cursor(text, s);
  let pos = start;
  const next = () => step(text, pos, 1);
  const prev = () => step(text, pos, -1);
  const lineStart = () => (pos ? text.lastIndexOf("\n", pos - 1) + 1 : 0);
  function end() {
    const newline = text.indexOf("\n", pos);
    return newline < 0
      ? text.length
      : newline - Number(text[newline - 1] === "\r");
  }
  let anchor = start;
  if (key === "x" || key === "X") {
    const [left, right] = bounds(s);
    pos = left;
    anchor = lineStart();
    pos = right > left ? step(text, right, -1) : left;
    if (
      key === "x" &&
      right > left &&
      left === anchor &&
      text[right - 1] === "\n" &&
      right < text.length
    )
      pos = right;
    for (let n = 0; n < count; n++) pos = step(text, end(), 1);
    return { anchor, head: pos };
  }
  if (/^[wWbBeE]$/.test(key)) {
    const result = moveWord(text, s, key, count);
    if (!extend) return result;
    pos = cursor(text, result);
  } else if (target !== undefined) pos = target;
  else
    for (let n = 0; n < count; n++) {
      if (key === "h") pos = prev();
      else if (key === "l") pos = next();
      else if (key === "gh") pos = lineStart();
      else if (key === "gl") pos = Math.max(lineStart(), step(text, end(), -1));
      else if (key === "gs")
        pos =
          lineStart() +
          (text.slice(lineStart(), end()).match(/^\s*/)?.[0].length ?? 0);
    }
  const selects = ["f", "F", "t", "T"].includes(key);
  if (!extend && !selects) return { anchor: pos, head: pos };
  // Keep the anchor character selected when crossing it in either direction.
  if (extend) anchor = s.head < s.anchor ? step(text, s.anchor, -1) : s.anchor;
  if (pos < anchor) return { anchor: step(text, anchor, 1), head: pos };
  return { anchor, head: step(text, pos, 1) };
}

function moveWord(
  text: string,
  selection: Span,
  key: string,
  count: number,
): Span {
  const backward = key.toLowerCase() === "b";
  const toStart = key.toLowerCase() === "w";
  const long = key === key.toUpperCase();
  const direction = backward ? -1 : 1;
  const atEnd = (pos: number) => (backward ? pos === 0 : pos === text.length);
  if (atEnd(selection.head)) return selection;

  function kind(pos: number) {
    const char = String.fromCodePoint(text.codePointAt(pos)!);
    if (/[\r\n]/.test(char)) return "newline";
    if (/\s/u.test(char)) return "space";
    return long || /[\p{L}\p{N}_]/u.test(char) ? "word" : "punctuation";
  }

  const start = cursor(text, selection);
  let anchor = backward ? step(text, start, 1) : start;
  let head = backward ? start : step(text, start, 1);
  let previous = start < text.length ? kind(start) : undefined;
  for (let n = 0; n < count && !atEnd(head); n++) {
    // The first boundary starts a fresh selection. The next one ends it.
    let starting = true;
    while (!atEnd(head)) {
      const next = step(text, head, direction);
      const current = kind(backward ? next : head);
      // Helix treats CR as trailing whitespace and LF as a line boundary.
      // Keep the resulting VS Code selection on a complete CRLF.
      if (text.startsWith("\r\n", backward ? next : head)) {
        if (!starting && !toStart) break;
        if (starting || backward) anchor = head;
        head = next;
        previous = "newline";
        if (!backward) break;
        starting = false;
        continue;
      }
      if (starting && current === "newline") {
        anchor = head = next;
        previous = current;
        continue;
      }
      const boundary =
        current !== previous &&
        (current === "newline" ||
          (toStart
            ? current !== "space"
            : previous !== "space" && previous !== "newline"));
      if (boundary && !starting) break;
      if (boundary || (starting && previous === "newline")) anchor = head;
      previous = current;
      head = next;
      starting = false;
    }
  }
  return { anchor, head };
}

// Columns are screen cells, while VS Code positions are UTF-16 offsets.
function cells(char: string, column: number, tabSize: number) {
  if (char === "\t") return tabSize - (column % tabSize);
  return /[\u1100-\u115f\u2329\u232a\u2e80-\ua4cf\uac00-\ud7a3\uf900-\ufaff\ufe10-\ufe19\ufe30-\ufe6f\uff01-\uff60\uffe0-\uffe6\u{20000}-\u{3fffd}\p{Emoji_Presentation}\ufe0f]/u.test(
    char,
  )
    ? 2
    : 1;
}
export function displayColumn(
  text: string,
  offset: number,
  tabSize: number,
  column = 0,
) {
  const end = Math.min(text.length, offset);
  if (!/[^\x20-\x7e]/.test(text.slice(0, end))) return column + end;
  for (const { segment, index } of segmenter.segment(text)) {
    if (index >= offset) break;
    column += cells(segment, column, tabSize);
  }
  return column;
}
export function columnOffset(text: string, target: number, tabSize: number) {
  const end = Math.min(text.length, Math.max(0, target));
  if (!/[^\x20-\x7e]/.test(text.slice(0, end + 1))) return end;
  let column = 0;
  for (const { segment, index } of segmenter.segment(text)) {
    column += cells(segment, column, tabSize);
    if (column > target) return index;
  }
  return text.length;
}
