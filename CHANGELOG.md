# Changelog

## 1.14.0

- Load colon commands, numeric edits and detailed hints on demand. Quick key sequences skip building menus, and ordinary motions skip redundant status bar updates.
- Read nearby lines for common single-selection word and line motions in large files. Opening a line no longer requires a full text copy to locate the insertion point.
- Added Window and register overlay examples to both READMEs. Screenshots load from GitHub to keep the VSIX small.

## 1.13.0

- Expanded all 21 prefix hints with aligned keys, separate split directions and step-by-step surround prompts. Choose `helixine.hints.detail: compact` for shorter hints.
- Preview saved text, macros and search patterns with `"` or Insert mode Ctrl+R. Clipboard registers show labels only.
- Scroll long experimental overlays. Existing users can choose **Apply and Reload** to update the stylesheet.
- Added arrow and page key aliases to View and Sticky view.

## 1.12.0

- Added the new rounded bracket icon to the extension and both READMEs. Keybindings and settings are unchanged.

## 1.11.0

- Toggle the experimental overlay with `helixine.overlay.enabled` or the existing commands. Confirm to apply the change and reload the current window. Cancel to keep the previous state.

## 1.10.0

- Apply experimental overlay settings from a single notification. The action updates the shared CSS and its HTML link, then reloads the current window.

## 1.9.0

- Choose Default, Minimal, Glass or Classic with `helixine.overlay.preset`. All four follow the theme and respect individual appearance settings.

## 1.8.0

This build combines the command, configuration, history, picker, performance and overlay milestones.

- Expand variables, registers and Unicode scalars in commands. Open multiple paths and complete options. Shell expansions require confirmation.
- Watch the configured TOML file and support nested Insert mappings.
- Group verified undo steps during macro playback and repeated insertions. Follow explicit buffer changes.
- Preview and select multiple files in Quick Pick, open them in splits and resize editor groups.
- Reuse document snapshots, speed up long ASCII lines and limit expensive live previews.
- Customize the optional overlay background, opacity, blur, border, spacing and font size. Reapply the overlay manually and restart VS Code to update its styles.

## 1.2.3

- Activate Helixine at VS Code startup so Normal mode and its keybindings are available earlier.
- Load custom mappings and check optional overlay styles without delaying the mode indicator.

## 1.2.2

- Preserve cancelled prefixes and word jump labels during macro playback.
- Honor long line numbers such as `10000gg`. Reject repeat counts above 9999 instead of silently truncating them.
- Merge overlapping edits when joining across blank lines with Alt+Shift+J.
- Keep long combining sequences intact when moving by character.
- Avoid reading the whole document for normal-mode line jumps, selecting all and keeping the primary selection.
- Retry the Weasel helper on a subsequent mode or focus change after an unexpected exit.
- Report missing or modified overlay styles and use standard hints without reinjecting CSS.

## 1.2.1

- Use the user-level editor font at one pixel below the editor size when enabling the overlay.
- Clarify that applying stylesheet changes can require a full VS Code restart.

## 1.2.0

- Add an optional editor-anchored hint overlay with explicit installation and removal commands.
