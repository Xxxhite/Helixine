# <img src="icon.png" width="40" height="40" align="absmiddle" alt=""> Helixine

**[Helix](https://helix-editor.com/)-style modal editing for Visual Studio Code.**

[Download VSIX](https://github.com/Xxxhite/Helixine/releases/latest) · [User guide](docs/guide.en.md) · [Changelog](CHANGELOG.md) · [简体中文](README.md)

Helixine follows the Helix editing model. Select the text you want to change, then apply a command. The same keystrokes work on a single word, the contents of a pair of parentheses, or dozens of selections at once.

No Helix installation is required. Keep using VS Code’s completions, rename tools, debugger and language extensions.

![Three title fields selected in the route array in Select mode](docs/images/multiple-selections.png)

The example has four occurrences of `title`. To select only the three in the array, place the cursor on the first route’s `title` and press `miw`, `*`, `v`, `n`, `n`. Check the selections, then press `c` to change them together.

## Getting started

Helixine requires **VS Code Desktop 1.95 or later**. Builds are distributed through GitHub Releases.

1. [Download the latest VSIX](https://github.com/Xxxhite/Helixine/releases/latest). Disable other modal editing extensions in the current VS Code profile to avoid keybinding conflicts.
2. Open the **Extensions** view and choose **… → Install from VSIX…**.
3. Select the downloaded file and open an editable text file. The status bar shows your current mode.

| Mode | How to use it |
| --- | --- |
| **NORMAL** | Select a word with `w`, a line with `x` or the contents of parentheses with `mi(`. Press `y` to yank, `d` to delete or `c` to change. |
| **SELECT** | Press `v` to extend selections as you move. Press `v` again to keep the selections and return to Normal mode. |
| **INSERT** | Press `i` to type as usual. Press `Esc` to return to Normal mode. |

> **Saving files** — Press `Esc`, type `:w` and press Enter. By default, `Ctrl+S` records a jump in Normal mode and creates an undo checkpoint in Insert mode. [Customize your keybindings](docs/guide.en.md#settings)

## Jump to a visible word

Press `gw` to display two-letter labels next to words on screen. Type a label to jump there. In the example below, `ac` takes you to `findRoute`.

![The word jump label ac appears next to findRoute after pressing gw](docs/images/word-jump.png)

Pause after `g`, `m`, `Space` or `Ctrl+W` to see each key next to its action. For example, after `Ctrl+W`, press `f` to open selected file paths below or `F` to open them on the right. Type `:help` to browse colon commands.

Press `"` to select a register or `Ctrl+R` in Insert mode to insert its contents. Pause to preview saved text and macros. Clipboard registers show labels only.

## Editing tools

- **Multiple selections** — Use `s` to select regex matches within a selection or `S` to split it. Add, replace or remove surrounding pairs with `ms`, `mr` and `md`.
- **Macros and repeats** — Press `Q` to start or stop recording, `q` to replay and `.` to repeat the last insertion. Macros can switch files with `gn` and `gp`. Undo changes in each file separately.
- **File picker** — Find workspace files with `Space f`, switch open files with `Space b` or browse Git changes with `Space g`. In the Helixine picker, toggle previews with `Ctrl+T`, check multiple files with Space and open them in a right split with `Ctrl+V`.
- **Splits and jumps** — Split right with `Ctrl+W v` or down with `Ctrl+W s`. Move through jump history with `Ctrl+O` and `Ctrl+I`.
- **Colon commands** — Complete paths and options as you type. Use `:vs README.md "src/my file.ts"` to open both files in a right split or `:echo "%{buffer_name}:%{cursor_line}"` to see the current file and line. [Commands and argument expansion](docs/guide.en.md#commands-and-history)
- **Chinese input on Windows** — Optional Weasel integration switches to English in Normal and Select modes. When you enter Insert mode, Helixine tries to restore Chinese if it made the switch.

## Configuration

Search for `@ext:Xxxhite.helixine` in VS Code Settings.

| Setting | Purpose |
| --- | --- |
| `helixine.smartLineNumbers` | Use relative line numbers in Normal and Select modes and absolute numbers in Insert mode |
| `helixine.hints.position` | Show hints near the bottom right, at the cursor or in the status bar, or turn them off |
| `helixine.hints.delay` | Set the delay before hints appear, in milliseconds (default 300) |
| `helixine.hints.detail` | Show detailed hints by default (`full`) or shorter menus without register previews (`compact`) |
| `helixine.ime.weasel.enabled` | Enable Weasel switching with left Shift on Windows (off by default) |
| `helixine.configPath` | Load supported Helix mappings, including Insert mode key sequences, and editor options from a local TOML file. Changes reload on save |

### Fixed hint overlay (experimental)

The overlay pins hints to the bottom-right corner of the active editor, even in a one-line file. Long menus scroll.

The overlay is off by default. Turn on `helixine.overlay.enabled` in User Settings and select **Enable and Reload**. Keep the status bar visible and leave `helixine.hints.position` at `bottomRight`.

In Normal mode, press `Ctrl+W` and pause to see the Window menu. Press `s` to split below, `v` to split right, or `Esc` to cancel.

![The Window menu lists split commands in the bottom-right corner of the editor](docs/images/overlay-window.png)

Press `"` to preview registers. To try the example below, place the cursor on `notes`, press `miw` to select the word, then `"ay` to copy it into register `a`. Repeat with `miw` and `"by` on `about`. In Insert mode, press `Ctrl+R` then `a` to insert `notes`. Clipboard registers show labels only.

![Register a contains notes and register b contains about](docs/images/overlay-registers.png)

Choose a style with `helixine.overlay.preset`. Both screenshots use `minimal`.

| Preset | Appearance |
| --- | --- |
| `default` | One pixel smaller than the editor font, with slightly rounded corners |
| `minimal` | 13 px text, compact spacing and no blur |
| `glass` | 15 px text, rounded corners and a translucent, frosted background |
| `classic` | 16 px text, square corners and a narrow outer margin |

All four presets follow your theme. Individual [color, opacity, blur, font size and spacing settings](docs/guide.en.md#experimental-overlay) override the preset. After making your changes, select **Apply and Reload** once to apply the latest settings.

> Helixine backs up and modifies the shared VS Code stylesheet and its HTML link. This may trigger an integrity warning. Only the current window reloads automatically. Reload other windows separately. Before disabling or uninstalling Helixine, turn off the switch and select **Remove and Reload**. Cancelling restores the previous switch state.

## Differences from Helix

Helixine uses VS Code’s editor, windows and language services. Text objects rely on words and delimiters. Syntax tree selections are unavailable. Searches use JavaScript regular expressions, and only a subset of Helix configuration is supported. See the [user guide](docs/guide.en.md) for details.

---

OpenAI Codex (AI) wrote most of the code, tests and documentation.

[Report an issue](https://github.com/Xxxhite/Helixine/issues) · [MIT](LICENSE) © Xxxhite
