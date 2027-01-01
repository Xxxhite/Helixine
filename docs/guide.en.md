# Helixine user guide

[Overview](../README.en.md) · [简体中文](guide.md)

The status bar shows **NORMAL**, **INSERT**, or **SELECT**. Press **i** to type, **Esc** to return to Normal, and **v** to extend a selection.

Search Settings for `helixine.statusBar` to change each mode label and text color. For example, set `helixine.statusBar.selectName` to `VISUAL` and `helixine.statusBar.selectColor` to `#FF9966`. Changes take effect immediately. Custom names override abbreviations. The cursor keeps its theme color.

**Save with Esc, :w, Enter.** Ctrl+S saves a jump in Normal and creates an undo checkpoint in Insert. Ctrl+W opens window commands in Normal and deletes the previous word in Insert.

## Everyday editing

Line jumps accept five or more digits, for example `10000gg`. Other commands reject repeat counts above 9999.

Ctrl+A and Ctrl+X adjust each selection by the count. Select the entire integer (decimal, `0b`, `0o`, or `0x`), date, or time. A cursor alone targets one character. Dates change by days and times or combined date and time values change by minutes. For example, `2024-02-29 23:59:10` becomes `2024-03-01 00:00:10`.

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
| Ctrl+W then nv or ns | Open a blank document in a new group to the right or below |
| Ctrl+W then an arrow key | Focus the adjacent group |
| gf / Ctrl+W then f or F | Open paths here, below or to the right. Select paths containing spaces in full. Multiple selections and `:line:column` are supported. |
| Space b | Filter open text tabs by path or group. A dot marks unsaved changes. |
| Space j / Ctrl+O / Ctrl+I | Pick a jump or move backward and forward within the current group, restoring all selections |
| :help | Browse commands |

In Normal mode, `2w` selects the last motion. Use `v2w` to extend across both. The r command replaces each selected grapheme, including line breaks. Use Alt+S before r to split lines. Paste, replace and surround keep the result selected, including any added delimiters.

Use % then Alt+S to split a document into lines. Run `:sort -i -r` for descending case-insensitive order. The long flags are `--insensitive` and `--reverse`. Press ( or ) to change the primary selection. Alt+( and Alt+) rotate contents in document order. A count sets the group size, so 3 Alt+( rotates each group of three one place left. Use & to align multiple columns by display width.

Search ignores case unless the pattern contains uppercase letters. Use `vn` or `vN` to add a match as a separate selection.

Arrow keys follow h, j, k and l. Horizontal motion crosses line breaks. Use gj and gk to keep the preferred display column across short lines. Home and End follow gh and gl.

Use 2o or 2O to type on two new lines at once. New lines inherit indentation. Within the history limits, undo groups opening a line or changing a selection with the following continuous input.

## Insert mode

Use Ctrl+W and Alt+D to delete words, Ctrl+U and Ctrl+K to delete to a line boundary, Ctrl+R followed by a register to insert its contents, and Ctrl+X for completion. Tab skips an adjacent closing delimiter or indents. Suggestions and snippets retain their native controls.

## Pickers and splits

Use `Space f` for workspace files, `Space F` for the current directory, `Space b` for buffers or `Space g` for Git changes. Move with Ctrl+N/P or the arrows. Check files with Space, then press Enter to open them together. Ctrl+V opens a group to the right, Ctrl+S opens one below, Alt+Enter opens in the background and Ctrl+T toggles editor preview. Local files larger than 1 MiB skip preview. Enter directories individually. If the workspace is missing, empty or has over 5,000 candidates, Space f falls back to VS Code Quick Open with its own shortcuts.

After Ctrl+W, press `W` to focus the previous group, `m` to toggle maximization, `=` to distribute widths or `+` / `-` to resize the current view.

For documents over two million UTF-16 units or more than 2,000 selections, press Enter to run a search. Narrow your search if a regex selection or split would exceed 10,000 results.

## Commands and history

Try `:echo "%{buffer_name}:%{cursor_line}:%{cursor_column}"`. Line and grapheme column numbers start at one. Use `%{selection}` for the primary selection, `%{line_ending}` for the line separator, `%reg{a}` for a register and `%u{41}` for a Unicode scalar. Double quotes expand values. Single quotes and backticks keep them literal. Type `%%` for a percent sign. Shell commands preserve quotes. Shell expansion with `%sh{...}` requires confirmation in a trusted workspace and is blocked during macro playback.

Use `:set`, `:get` and `:toggle` for line numbers, search preferences and cursor shapes. Try `:toggle cursor-shape.normal block underline`. Changes are local to the window. The prompt also suggests sort flags, indentation, line endings and language IDs.

Macros can follow explicit buffer changes such as `gn`, `gp`, `:bn` and `:bp`. Replay and counted insertions group verified undo steps per document within history limits. Mouse-driven changes, dialogs and edits outside the recorded insertion range may not replay.

Open a file with `:o "src/my file.ts:12:3"` and return with Ctrl+O. Use `:vs` for a right split or `:hs` / `:sp` for a lower split. Each accepts multiple paths with optional one-based line and column numbers. Quote paths containing spaces. For example, `:vs README.md "src/my file.ts"` opens both files in one new group. A missing file opens as a named draft until you save with `:w`. Without a path, split commands show the current file. Use `:vnew` or `:hnew` for a blank split.

Use `:cd` and Space F to browse a directory. `:w path` creates a UTF-8 copy without overwriting files. `:reg` shows macros and text registers. In a search prompt, press Ctrl+R followed by a register name. Search and command history are stored per workspace. Shell and echo commands stay in memory only.

Alt+U (unshifted) and Alt+Shift+U visit earlier and later edits. Try `:earlier 2` or `:later 5m`. History is limited to 64 snapshots per document and approximately one million UTF-16 units in total per document. Large documents use native undo and redo for step counts.

In trusted workspaces, `:sh` runs a system shell command. Use `|` to filter selections, Alt+| to send input, ! or Alt+! to insert output, and $ to keep successful matches. Commands run with your user permissions. Undo cannot reverse external side effects. Multiple selections require confirmation. Each command has a 10-second timeout and a 1 MiB output limit per stream.

## Key hints and registers

Pause after `g`, Space, Ctrl+W, `m`, `z`, `Z`, `[` or `]` to see a menu. Try `mi`, `ma` or Ctrl+W followed by `n` for a submenu. The surround prompts (`ms`, `md`, `mr`) list delimiters. Replace prompts for the old delimiter first, then the new one. The keys `f`, `F`, `t`, `T` and `r` wait for one character.

Use `"ay` to yank into register a. Press `"` and pause to preview it, then Esc to cancel. In Insert mode, press Ctrl+R followed by `a` to insert it. For multiple selections the preview shows the first entry and the remaining count. Line breaks appear as ↵ and tabs as ⇥. Search patterns, commands and macros can appear in previews. Use `compact` when sharing your screen. Previews never read the system clipboard.

## Experimental overlay

Scroll long menus with the mouse wheel. If upgrading an existing overlay, choose **Apply and Reload** when prompted or run the enable command again to refresh the stylesheet.

Set `helixine.overlay.preset` to `default` (adaptive font size), `minimal` (compact, no blur), `glass` (rounded, frosted background) or `classic` (larger text, square corners). All four follow the theme. Explicit appearance settings override the preset. Reset individual settings to restore preset values.

Off by default. Keep the status bar visible and `helixine.hints.position` set to `bottomRight`. Turn on `helixine.overlay.enabled` or run **Helixine: Enable Experimental Overlay**. Choose **Enable and Reload** to reload this window. Cancel to restore the previous state. Existing installations keep their enabled state. The switch is excluded from Settings Sync. Pause after g to see the menu anchored to the active Monaco editor, even in a short file.

Under `helixine.overlay`, set `backgroundColor` and `borderColor` to #RRGGBB or #RRGGBBAA, or leave them blank to follow the theme. The `opacity` multiplier (0–1) affects the background only. Set `blur`, `borderRadius`, `padding`, `margin` and `fontSize` in pixels. Horizontal padding adds four pixels. A font size of zero follows the user-level editor size minus one pixel. After enabling the overlay, choose **Apply and Reload** to apply the latest settings and reload this window. Dismiss the notification to keep the current appearance. Editing settings alone never modifies the stylesheet.

Helixine backs up the shared `workbench.desktop.main.css` and `workbench.html` in extension global storage before changing the overlay CSS and stylesheet link. Reload other windows separately. If the link is unsupported, fully restart VS Code. These changes can trigger an integrity warning. Tested on Windows with VS Code 1.151.1. Internal layout changes, themes or updates may affect positioning or remove the patch. Helixine never reinstalls it automatically.

Before disabling or uninstalling, turn off the switch or run **Helixine: Remove Experimental Overlay**, then choose **Remove and Reload**. This removes only the Helixine block and its link version. Hiding hints does not remove the patch.

## Settings

- **helixine.smartLineNumbers** switches to absolute numbers in Insert.
- **helixine.statusBar.alignment** and **helixine.statusBar.priority** position the mode label. Higher priorities appear farther left on the same side.
- **helixine.keySequence.enabled**, **alignment** and **priority** control the separate pending keys indicator on the right.
- **helixine.hints.enabled** controls prefix hints. Existing **helixine.prefixHints** settings still apply until you set the new option.
- **helixine.hints.delay** defaults to 300 ms. Pause after g, m, Space or Ctrl+W to see commands. Press Esc to cancel.
- **helixine.hints.detail** defaults to `full`. Choose `compact` for shorter menus without register previews. In menus, `C-` means Ctrl.
- **helixine.hints.position** accepts `bottomRight` (default), `cursor`, `statusBar` and `off`. Hints temporarily overlay code in the active editor, including split views. Short files use compact hints near the last visible line. Placement varies with wrapping, horizontal scrolling and window width. When wrapping is enabled, hints prefer short rows. If no suitable lines are visible, hints appear in the status bar. Hover for the full list.
- **helixine.configPath** optionally loads common Normal, Select and Insert mappings, cursor shapes, line numbers and search options from a local TOML file. Saving reloads mappings automatically. If file watching is unavailable, run **Helixine: Reload Config**.

Nested Insert bindings wait up to 500 ms for the next key. For example, this maps jk to Normal mode.

```toml
[keys.insert.j]
k = "normal_mode"
```
- **helixine.ime.weasel.enabled** enables Windows Weasel input switching. It requires left Shift to toggle English input and is off by default.

Helixine uses VS Code for language features, windows, and undo history. Text objects are based on delimiters and words. There is no bundled syntax parser.
