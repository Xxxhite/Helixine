# Helixine

Lightweight, selection-first editing for Visual Studio Code. Disable other modal editing extensions in the same profile before using Helixine.

The status bar shows **NOR** (Normal), **INS** (Insert), or **SEL** (Select). Press **i** to type, **Esc** to return to Normal, and **v** to extend a selection.

**Save with Esc, :w, Enter.** Ctrl+S saves a jump in Normal and creates an undo checkpoint in Insert. Ctrl+W opens window commands in Normal and deletes the previous word in Insert.

## Everyday editing

| Keys | Action |
| --- | --- |
| h j k l / w b e | Move by character, visual line or word |
| gg / ge / gw | Go to the first line, last line or a labeled word |
| x / % | Select a line or the entire document |
| miw / mi( / ma( | Select a word, inside parentheses or including parentheses |
| ms( / mr([ / md[ | Add, replace or remove surrounding characters |
| y / p / d / c | Yank, paste, delete or change |
| Space y / Space p | Copy to or paste from the system clipboard |
| / or ? | Search forward or backward with a live preview |
| * then n / N | Set the search from the selection, then move between matches |
| s / S / K | Select, split or filter by regular expression |
| Q / q / . | Record a macro, replay it or repeat the last insertion |
| Ctrl+W then v or s | Split right or down |
| :help | Browse commands |

In Normal mode, `2w` selects the last motion. Use `v2w` to extend across both. Paste, replace and surround keep the result selected, including any added delimiters.

Search ignores case unless the pattern contains uppercase letters. Use `vn` or `vN` to add a match as a separate selection.

## Insert mode

Use Ctrl+W and Alt+D to delete words, Ctrl+U and Ctrl+K to delete to a line boundary, Ctrl+R followed by a register to insert its contents, and Ctrl+X for completion. Tab skips an adjacent closing delimiter or indents. Suggestions and snippets retain their native controls.

## Settings

- **helixine.smartLineNumbers** switches to absolute numbers in Insert.
- **helixine.prefixHints** shows available keys in the status bar.
- **helixine.configPath** optionally loads common Normal and Select mappings from a local TOML file. Run **Helixine: Reload Config** after editing it.
- **helixine.ime.weasel.enabled** enables Windows Weasel input switching. It requires left Shift to toggle English input and is off by default.

Helixine uses VS Code for language features, windows, and undo history. Text objects are based on delimiters and words. There is no bundled syntax parser or shell command runner.
