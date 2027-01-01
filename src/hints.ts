import { step } from "./core";

type Row = [key: string, description: string];

function menu(title: string, rows: Row[]) {
  const width = Math.max(...rows.map(([key]) => key.length));
  return [
    title,
    ...rows.map(([key, description]) => key.padEnd(width) + "  " + description),
  ];
}

const pairs: Row[] = [
  ["( or )", "Parentheses"],
  ["{ or }", "Curly braces"],
  ["< or >", "Angle brackets"],
  ["[ or ]", "Square brackets"],
  ["' \" `", "Quotes"],
];
const objects: Row[] = [
  ["w", "Word"],
  ["W", "WORD"],
  ["p", "Paragraph"],
  ...pairs,
  ["char", "Other paired delimiter"],
];
const delimiters: Row[] = [...pairs, ["char", "Other delimiter"]];
const view: Row[] = [
  ["c, z", "Center view"],
  ["t", "Align view top"],
  ["b", "Align view bottom"],
  ["m", "Align view middle"],
  ["up, k", "Scroll view up"],
  ["down, j", "Scroll view down"],
  ["pageup, C-b", "Move page up"],
  ["pagedown, C-f", "Move page down"],
  ["C-u", "Move half page up"],
  ["space, C-d", "Move half page down"],
  ["/", "Search forward"],
  ["?", "Search backward"],
  ["n", "Select next match"],
  ["N", "Select previous match"],
];

const full: Record<string, string[]> = {
  g: menu("Goto", [
    ["g", "Goto line <n> or file start"],
    ["|", "Goto column <n>"],
    ["e", "Goto last line"],
    ["f", "Open files in selections"],
    ["h", "Goto line start"],
    ["l", "Goto line end"],
    ["s", "Goto first non-blank in line"],
    ["d", "Goto definition"],
    ["D", "Goto declaration"],
    ["y", "Goto type definition"],
    ["r", "Goto references"],
    ["i", "Goto implementation"],
    ["t", "Goto window top"],
    ["c", "Goto window center"],
    ["b", "Goto window bottom"],
    ["a", "Goto last accessed file in group"],
    ["m", "Goto last edit location"],
    ["n", "Goto next buffer"],
    ["p", "Goto previous buffer"],
    ["k", "Move up one logical line"],
    ["j", "Move down one logical line"],
    [".", "Goto last modification"],
    ["w", "Jump to a two-character label"],
  ]),
  " ": menu("Space", [
    ["f", "Open file picker"],
    ["F", "Browse working directory"],
    ["e", "Open Explorer"],
    ["E", "Reveal current file in Explorer"],
    ["b", "Open buffer picker"],
    ["j", "Open jump list"],
    ["s", "Open symbol picker"],
    ["S", "Open workspace symbol picker"],
    ["d", "Open diagnostic picker"],
    ["D", "Show workspace problems"],
    ["g", "Open changed file picker"],
    ["a", "Perform code action"],
    ["'", "Open last picker"],
    ["w", "Window"],
    ["y", "Yank selections to clipboard"],
    ["Y", "Yank main selection to clipboard"],
    ["p", "Paste clipboard after selections"],
    ["P", "Paste clipboard before selections"],
    ["R", "Replace selections from clipboard"],
    ["/", "Search in workspace"],
    ["k", "Show documentation under cursor"],
    ["r", "Rename symbol"],
    ["h", "Select all occurrences"],
    ["c", "Toggle line comment"],
    ["C", "Toggle block comment"],
    ["?", "Open command palette"],
  ]),
  "ctrl+w": menu("Window", [
    ["w, C-w", "Goto next group"],
    ["s, C-s", "Split below"],
    ["v, C-v", "Split right"],
    ["t, C-t", "Toggle split orientation"],
    ["f", "Open selected files below"],
    ["F", "Open selected files to the right"],
    ["q, C-q", "Close group or editor"],
    ["o, C-o", "Join all groups"],
    ["left, h, C-h", "Focus left split"],
    ["down, j, C-j", "Focus split below"],
    ["up, k, C-k", "Focus split above"],
    ["right, l, C-l", "Focus right split"],
    ["L", "Move group right"],
    ["K", "Move group up"],
    ["H", "Move group left"],
    ["J", "Move group down"],
    ["n", "New split scratch buffer"],
    ["W", "Goto previous group"],
    ["m", "Toggle maximized group"],
    ["=", "Equalize group widths"],
    ["+", "Increase view size"],
    ["-", "Decrease view size"],
  ]),
  "ctrl+wn": menu("New split scratch buffer", [
    ["s, C-s", "New untitled file below"],
    ["v, C-v", "New untitled file to the right"],
  ]),
  m: menu("Match", [
    ["m", "Goto matching bracket"],
    ["s", "Add surround"],
    ["r", "Replace surround"],
    ["d", "Delete surround"],
    ["a", "Select around object"],
    ["i", "Select inside object"],
  ]),
  mi: menu("Match inside", objects),
  ma: menu("Match around", objects),
  ms: menu("Add surround", delimiters),
  md: menu("Delete surround", delimiters),
  mr: menu("Replace surround · old delimiter", delimiters),
  newPair: menu("Replace surround · new delimiter", delimiters),
  z: menu("View", view),
  Z: menu("Sticky view", [...view, ["Esc", "Exit sticky view"]]),
  "[": menu("Left bracket", [
    ["d", "Goto previous diagnostic"],
    ["D", "Goto first diagnostic"],
    ["g", "Goto previous change"],
    ["p", "Goto previous paragraph"],
    ["space", "Add newline above"],
  ]),
  "]": menu("Right bracket", [
    ["d", "Goto next diagnostic"],
    ["D", "Goto last diagnostic"],
    ["g", "Goto next change"],
    ["p", "Goto next paragraph"],
    ["space", "Add newline below"],
  ]),
  f: ["Find forward", "Select through the next character typed"],
  F: ["Find backward", "Select back through the character typed"],
  t: ["Till forward", "Stop before the next character typed"],
  T: ["Till backward", "Stop just after the previous match"],
  r: ["Replace", "Type a character to replace each selected character"],
};

function preview(value: string) {
  const line = value
    .slice(0, 160)
    .replace(/\r\n?|\n/g, "↵")
    .replaceAll("\t", "⇥")
    .replace(/[\p{Cc}\p{Bidi_Control}\u2028\u2029]/gu, "�")
    .replaceAll("$(", "$ (");
  let end = 0;
  for (let i = 0; i < 36 && end < line.length; i++) {
    const next = step(line, end, 1);
    if (next > 150 || (i === 35 && next < line.length)) break;
    end = next;
  }
  return end < line.length || value.length > 160
    ? line.slice(0, end) + "…"
    : line || "<empty>";
}

export function hintLines(
  prefix: string,
  registers: ReadonlyMap<string, string[]>,
  pattern: string,
) {
  if (prefix.startsWith("mr") && prefix.length > 2) return full.newPair;
  if (prefix !== '"' && prefix !== "ctrl+r") return full[prefix];
  const rows: Row[] = [];
  const special: Row[] = [
    ["_", "<empty>"],
    ["#", "<selection indices>"],
    [".", "<selection contents>"],
    ["%", "<document path>"],
    ["+", "<system clipboard>"],
    ["*", "<system clipboard>"],
  ];
  const values = new Map(registers);
  if (pattern) values.set("/", [pattern]);
  for (const name of [...values.keys()].sort()) {
    if (special.some(([key]) => key === name)) continue;
    const entries = values.get(name)!;
    if (!entries.length) continue;
    const more = entries.length > 1 ? " (+" + (entries.length - 1) + ")" : "";
    rows.push([
      name === " " ? "space" : preview(name || '"'),
      preview(entries[0]) + more,
    ]);
  }
  return menu(prefix === '"' ? "Select register" : "Insert register", [
    ...rows,
    ...special,
  ]);
}
