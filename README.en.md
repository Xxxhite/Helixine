# Helixine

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

If you forget the next key, pause after `g`, `m`, `Space` or `Ctrl+W` to see the available actions. Type `:help` to browse colon commands.

## Editing tools

- **Multiple selections** — Use `s` to select regex matches within a selection or `S` to split it. Add, replace or remove surrounding pairs with `ms`, `mr` and `md`.
- **Macros and repeats** — Press `Q` to start or stop recording and `q` to replay. Press `.` to repeat the last insertion.
- **Files and splits** — Switch files with `Space b`, split right with `Ctrl+W v` or split down with `Ctrl+W s`. Move through jump history with `Ctrl+O` and `Ctrl+I`.
- **Chinese input on Windows** — Optional Weasel integration switches to English in Normal and Select modes. When you enter Insert mode, Helixine tries to restore Chinese if it made the switch.

## Configuration

Search for `@ext:Xxxhite.helixine` in VS Code Settings.

| Setting | Purpose |
| --- | --- |
| `helixine.smartLineNumbers` | Use relative line numbers in Normal and Select modes and absolute numbers in Insert mode |
| `helixine.hints.position` | Show hints near the bottom right, at the cursor or in the status bar, or turn them off |
| `helixine.hints.delay` | Set the delay before hints appear, in milliseconds (default 300) |
| `helixine.ime.weasel.enabled` | Enable Weasel switching with left Shift on Windows (off by default) |
| `helixine.configPath` | Load supported Helix keybindings and editor options from a local TOML file |

Standard hints work out of the box. The optional [experimental overlay](docs/guide.en.md#experimental-overlay) pins hints to the bottom-right corner even in short files. It is off by default. Enabling it backs up and modifies the shared VS Code stylesheet and may trigger an integrity warning. Before disabling or uninstalling Helixine, run `Helixine: Remove Experimental Overlay` and fully restart VS Code.

## Differences from Helix

Helixine uses VS Code’s editor, windows and language services. Text objects rely on words and delimiters. Syntax tree selections are unavailable. Searches use JavaScript regular expressions, and only a subset of Helix configuration is supported. See the [user guide](docs/guide.en.md) for details.

## Feedback and license

When [reporting an issue](https://github.com/Xxxhite/Helixine/issues), please include your OS, VS Code version, a short sample of text and the keys that reproduce the problem.

**AI disclosure** — Xxxhite defined the requirements, made design decisions and provided hands-on feedback. OpenAI Codex, an AI coding agent, produced most of the code, tests and documentation.

[MIT](LICENSE) © Xxxhite. The bundled smol-toml library retains its BSD-3-Clause license in `out/NOTICE.txt`.
