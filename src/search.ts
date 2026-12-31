import { options } from "./preferences";
import * as v from "vscode";
import { Span, cursor } from "./core";
import { Range, span } from "./objects";

let last = "";
export function lastPattern() {
  return last;
}
let history: string[] = [];
let storage: v.Memento | undefined;
export function loadSearch(state: v.Memento) {
  storage = state;
  history = state.get<string[]>("searches", []);
}
export const searchKeys = new Set([
  "s",
  "S",
  "K",
  "alt+shift+k",
  "alt+s",
  "/",
  "?",
  "n",
  "N",
  "*",
  "alt+shift+8",
]);
const prompts: Record<string, string> = {
  s: "Select",
  S: "Split",
  K: "Keep matching",
  "alt+shift+k": "Remove matching",
  "/": "Search",
  "?": "Reverse search",
};

export function literal(text: string, ranges: Range[], bounded: boolean) {
  const word = /[\p{L}\p{N}_]/u;
  return [
    ...new Set(
      ranges
        .map(({ start, end }) => {
          const value = text.slice(start, end);
          if (!value) return "";
          const left =
            bounded && word.test(value[0]) && !word.test(text[start - 1] ?? "");
          const right =
            bounded && word.test(value.at(-1)!) && !word.test(text[end] ?? "");
          return (
            (left ? "(?<![\\p{L}\\p{N}_])" : "") +
            value.replace(/[.*+?^$()|[\]\\{}]/g, "\\$&") +
            (right ? "(?![\\p{L}\\p{N}_])" : "")
          );
        })
        .filter(Boolean),
    ),
  ].join("|");
}

export function find(
  text: string,
  pattern: string,
  key: string,
  ranges: Range[],
  spans: Span[],
  count: number,
  extend: boolean,
): Span[] {
  const flag = pattern.match(/^\(\?(-?i)\)/);
  const source = pattern.slice(flag?.[0].length ?? 0);
  // Unicode property names in whole-word lookarounds are not search text.
  const smartCase =
    options.smartCase &&
    !/\p{Lu}/u.test(source.replace(/\\[pP]\{[^}]+\}/g, ""));
  const insensitive = flag ? flag[1] === "i" : smartCase;
  const regex = new RegExp(source, insensitive ? "gimu" : "gmu");
  const result: Span[] = [];
  const maxSelections = 10000;
  if (["/", "?", "n", "N"].includes(key)) {
    const backward = key === "?" || key === "N";
    const pos = cursor(text, spans[0]);
    // Keep at most count matches on either side, including wrap-around.
    const direct: Span[] = [];
    const wrapped: Span[] = [];
    let before = 0;
    let after = 0;
    for (const match of text.matchAll(regex)) {
      const left = backward
        ? match.index < ranges[0].start
        : match.index <= pos;
      const index = left ? before++ : after++;
      if (!backward && index >= count) continue;
      const buffer = left === backward ? direct : wrapped;
      buffer[index % count] = span(match.index, match.index + match[0].length);
      if (!backward && direct.length === count) break;
    }
    const total = before + after;
    if (!total || (!options.wrap && direct.length < count)) return [];
    function targetAt(n: number) {
      const offset = (n - 1) % total;
      if (!backward) return direct[offset] ?? wrapped[offset - after];
      if (offset < before) return direct[(before - offset - 1) % count];
      return wrapped[(total - offset - 1) % count];
    }
    // VS Code keeps the primary selection first, even on backwards searches.
    const primary = targetAt(count);
    const selected = [primary];
    if (extend) {
      for (let n = 1; n < Math.min(count, total); n++)
        selected.push(targetAt(count - n));
    }
    for (let i = extend ? 0 : 1; i < spans.length; i++) selected.push(spans[i]);
    return selected;
  }
  const order = ranges
    .map((_, i) => i)
    .sort((a, b) => ranges[a].start - ranges[b].start);
  for (const index of order) {
    const r = ranges[index];
    const value = text.slice(r.start, r.end);
    regex.lastIndex = 0;
    if (key === "K" || key === "alt+shift+k") {
      if (regex.test(value) === (key === "K")) result.push(spans[index]);
      continue;
    }
    let start = r.start;
    for (const m of value.matchAll(regex)) {
      if (result.length >= maxSelections)
        throw new RangeError("Too many selections. Narrow your search.");
      const left = r.start + m.index;
      const end = left + m[0].length;
      if (key === "s") result.push(span(left, end));
      else if (left > start || end > left) result.push(span(start, left));
      start = end;
    }
    if (key !== "s" && start < r.end) result.push(span(start, r.end));
  }
  if (result.length > maxSelections)
    throw new RangeError("Too many selections. Narrow your search.");
  return result;
}

export async function search(
  editor: v.TextEditor,
  text: string,
  key: string,
  ranges: Range[],
  spans: Span[],
  count: number,
  extend: boolean,
  apply: (result: Span[]) => void,
  provided?: string,
  record?: (pattern?: string) => void,
  readRegister?: (name: string) => Promise<string[]>,
) {
  const version = editor.document.version;
  const current = () =>
    editor === v.window.activeTextEditor && version === editor.document.version;
  if (key === "*" || key === "alt+shift+8") {
    last = literal(text, ranges, key === "*");
    if (last) v.window.setStatusBarMessage("Search: " + last, 1800);
    return;
  }
  const results = (pattern: string) =>
    find(text, pattern, key, ranges, spans, count, extend);
  if (["n", "N", "alt+s"].includes(key)) {
    const pattern = key === "alt+s" ? "\\r?\\n" : last;
    if (pattern) apply(results(pattern));
    else v.window.setStatusBarMessage("No previous search", 1800);
    return;
  }
  if (provided !== undefined) {
    if (key === "/" || key === "?") last = provided;
    apply(results(provided));
    return;
  }
  const box = v.window.createQuickPick<v.QuickPickItem>();
  box.title = prompts[key];
  box.placeholder = "Regular expression";
  box.items = history.map((label) => ({ label }));
  let awaitingRegister = false;
  let closed = false;
  const register = v.commands.registerCommand("helixine.searchRegister", () => {
    awaitingRegister = true;
    clearTimeout(timer);
    box.title = "Insert register";
  });
  await v.commands.executeCommand("setContext", "helixine.searchPrompt", true);
  const viewport = editor.visibleRanges[0];
  let accepted = false;
  let timer: ReturnType<typeof setTimeout> | undefined;
  function preview(value: string) {
    if (!current()) return false;
    try {
      const list = value ? results(value) : [];
      apply(list.length ? list : spans);
      box.title = prompts[key] + (value && !list.length ? " · No matches" : "");
      return list.length > 0;
    } catch (error) {
      box.title =
        prompts[key] +
        " · " +
        (error instanceof RangeError
          ? error.message
          : "Invalid regular expression");
      apply(spans);
      return false;
    }
  }
  await new Promise<void>((resolve) => {
    let previous = "";
    box.onDidChangeValue(async (value) => {
      if (awaitingRegister && readRegister) {
        awaitingRegister = false;
        box.title = prompts[key];
        let index = 0;
        while (index < previous.length && previous[index] === value[index])
          index++;
        const name = value[index];
        const base = previous;
        if (name) {
          const [insert = ""] = await readRegister(name);
          if (!closed && box.value === value)
            box.value = base.slice(0, index) + insert + base.slice(index);
        }
        return;
      }
      previous = value;
      clearTimeout(timer);
      box.activeItems = [];
      if (text.length > 2000000 || spans.length > 2000) {
        box.title = prompts[key] + " · Press Enter to search";
        return;
      }
      timer = setTimeout(() => preview(value), text.length > 256000 ? 200 : 70);
    });
    box.onDidAccept(() => {
      clearTimeout(timer);
      const value = box.activeItems[0]?.label ?? box.value;
      if (!value) {
        box.hide();
        return;
      }
      if (!preview(value)) return;
      if (key === "/" || key === "?") last = value;
      const i = history.indexOf(value);
      if (i >= 0) history.splice(i, 1);
      history.unshift(value);
      if (history.length > 24) history.pop();
      void storage?.update("searches", history.slice());
      record?.(value);
      accepted = true;
      box.hide();
    });
    box.onDidHide(() => {
      clearTimeout(timer);
      closed = true;
      register.dispose();
      void v.commands.executeCommand(
        "setContext",
        "helixine.searchPrompt",
        false,
      );
      if (!accepted) record?.();
      if (!accepted && current()) {
        apply(spans);
        if (viewport)
          editor.revealRange(viewport, v.TextEditorRevealType.AtTop);
      }
      box.dispose();
      resolve();
    });
    box.show();
  });
}
