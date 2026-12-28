export type Span = { anchor: number; head: number };
export type Mode = "normal" | "select" | "insert";

const segmenter = new Intl.Segmenter(undefined, { granularity: "grapheme" });
export function step(text: string, at: number, direction: number) {
  if (direction < 0) {
    if (!at) return 0;
    return (
      segmenter
        .segment(text.slice(Math.max(0, at - 128), at))
        .containing(Math.min(at, 128) - 1)!.index + Math.max(0, at - 128)
    );
  }
  return (
    at +
    (segmenter.segment(text.slice(at, at + 128)).containing(0)?.segment
      .length ?? 0)
  );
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
  if (s.head > s.anchor && key.toLowerCase() === "w") pos = anchor = s.head;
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
  const kind = (at: number) => {
    const char = String.fromCodePoint(text.codePointAt(at) ?? 32);
    if (/\s/u.test(char)) return 0;
    return key === key.toUpperCase() || /[\p{L}\p{N}_]/u.test(char) ? 1 : 2;
  };
  const word = key.toLowerCase();
  if (target !== undefined) pos = target;
  else
    for (let n = 0; n < count; n++) {
      if (key === "h") pos = Math.max(lineStart(), prev());
      else if (key === "l") pos = Math.min(end(), next());
      else if (key === "gh") pos = lineStart();
      else if (key === "gl") pos = Math.max(lineStart(), step(text, end(), -1));
      else if (key === "gs")
        pos =
          lineStart() +
          (text.slice(lineStart(), end()).match(/^\s*/)?.[0].length ?? 0);
      else if (word === "w") {
        const group = kind(pos);
        while (pos < text.length && kind(pos) === group) pos = next();
        while (pos < text.length && !kind(pos)) pos = next();
      } else if (word === "b") {
        while (pos && !kind(prev())) pos = prev();
        const group = kind(prev());
        while (pos && kind(prev()) === group) pos = prev();
      } else if (word === "e") {
        pos = next();
        while (pos < text.length && !kind(pos)) pos = next();
        const group = kind(pos);
        while (next() < text.length && kind(next()) === group) pos = next();
      }
    }
  const selects =
    ["b", "w", "e"].includes(word) || ["f", "F", "t", "T"].includes(key);
  if (!extend && !selects) return { anchor: pos, head: pos };
  // Keep the anchor character selected when crossing it in either direction.
  if (extend) anchor = s.head < s.anchor ? step(text, s.anchor, -1) : s.anchor;
  if (pos < anchor) return { anchor: step(text, anchor, 1), head: pos };
  return { anchor, head: word === "w" ? pos : step(text, pos, 1) };
}
