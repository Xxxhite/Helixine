# Helixine

[简体中文](README.md) · [Download VSIX](https://github.com/Xxxhite/Helixine/releases/latest) · [User guide](docs/guide.en.md) · [Changelog](CHANGELOG.md)

Helixine brings [Helix](https://helix-editor.com/)-style modal editing to VS Code. Select a word, the contents of a pair of parentheses, or several matches, then apply one edit to all your selections. Keep using VS Code for completions, definitions and split editors. No Helix installation is required.

![Three title fields selected together in VS Code Select mode](docs/images/multiple-selections.png)

## Installation

Helixine requires VS Code Desktop 1.95 or later. Builds are distributed through GitHub Releases.

1. Download the `.vsix` file from the [latest release](https://github.com/Xxxhite/Helixine/releases/latest).
2. Disable other modal editing extensions in the same VS Code profile to avoid keybinding conflicts.
3. Open the Extensions view, choose **… → Install from VSIX…** and select the downloaded file.

Open an editable file and look for **NORMAL** in the status bar. Press `i` to type and `Esc` to return to Normal mode. Type `:w` and press Enter to save. By default, `Ctrl+S` records a jump in Normal mode and creates an undo checkpoint in Insert mode.

## Edit several matches at once

To change the three `title` keys in the screenshot to `label` while leaving the type declaration untouched, start on `title` in the first route.

1. Press `miw` to select the word.
2. Press `*` to search for the selected word, then `v` to enter Select mode.
3. Press `n` twice to add the next two matches. You now have the three selections shown above.
4. Press `c`, type `label` and press `Esc`. All three keys change together.

## Jump to a word

Press `gw` to label words in the visible editor, then type a two-letter label to jump there. In the example below, `ac` takes you to `findRoute`.

![Two-letter jump labels on visible words after pressing gw](docs/images/word-jump.png)

Pause after `g`, `m`, `Space` or `Ctrl+W` to see the available commands. Press `Esc` to cancel.

| Keys | Action |
| --- | --- |
| `w` / `b` / `e` | Move to the next word, previous word or word end |
| `x` / `%` | Select a line or the entire document |
| `mi(` / `ma(` | Select inside parentheses or include the delimiters |
| `s` / `S` | Select matches or split selections with a regular expression |
| `Space y` / `Space p` | Copy to or paste from the system clipboard |
| `Q` / `q` / `.` | Toggle macro recording, replay a macro or repeat the last insertion |
| `Ctrl+W v` / `Ctrl+W s` | Split right or down |
| `:help` | Browse available commands |

## Settings

Search for `@ext:Xxxhite.helixine` in Settings to customize mode labels, colors, line numbers, key hints and mappings. See the [user guide](docs/guide.en.md) for details.

- **Weasel on Windows** — Enable `helixine.ime.weasel.enabled` to switch to English in Normal and Select modes. Helixine tries to restore Chinese in Insert mode if it made the switch. This requires Weasel’s left Shift toggle.
- **Fixed bottom-right hints** — Standard hints work out of the box. The optional experimental overlay backs up and modifies the shared VS Code stylesheet, which may trigger an integrity warning. Read the [setup and removal instructions](docs/guide.en.md#experimental-overlay) first. Remove the overlay before disabling or uninstalling Helixine.

## Differences from Helix

Helixine uses VS Code’s editor, language services and undo history. Text objects rely on words and delimiters. Syntax tree selections are unavailable. Searches use JavaScript regular expressions, and only a subset of Helix TOML settings is supported. Weasel integration and the experimental overlay are off by default.

## Development disclosure

Xxxhite defined the requirements, made design decisions and provided hands-on feedback. OpenAI Codex, an AI coding agent, produced most of the code, tests and documentation.

Helixine is distributed under the [MIT license](LICENSE). The bundled smol-toml library retains its BSD-3-Clause license in `out/NOTICE.txt`.

[Report an issue](https://github.com/Xxxhite/Helixine/issues)
