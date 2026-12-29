# Helixine

[English](README.en.md) · [下载 VSIX](https://github.com/Xxxhite/Helixine/releases/latest) · [使用指南](docs/guide.md) · [更新日志](CHANGELOG.md)

Helixine 把 [Helix](https://helix-editor.com/) 的「先选择，后操作」带到 VS Code。用键盘选中一个词、一对括号里的内容，或多处匹配的文本，再一次性修改它们。代码补全、跳转到定义和分屏仍由 VS Code 提供，无需安装 Helix。

![在 VS Code 的选择模式下，三条路由的 title 字段同时被选中](docs/images/multiple-selections.png)

## 安装

需要 VS Code 桌面版 1.95 或更高版本。当前通过 GitHub Releases 分发。

1. 从 [最新版本](https://github.com/Xxxhite/Helixine/releases/latest) 下载 `.vsix` 文件。
2. 在当前 VS Code 配置文件中禁用其他模态编辑扩展，避免快捷键冲突。
3. 打开扩展视图，点击右上角的 **…**，选择 **从 VSIX 安装…**，然后选中下载的文件。

打开一个可编辑文件。看到状态栏里的 **NORMAL**，就可以按 `i` 输入文字，按 `Esc` 返回普通模式。保存时输入 `:w` 并回车。默认情况下，`Ctrl+S` 在普通模式记录跳转位置，在插入模式建立撤销检查点。

## 试试多处编辑

假设你想把上图三个路由对象里的 `title` 改成 `label`，同时保留顶部的类型定义。

1. 把光标放在第一条路由的 `title` 上，依次按 `miw` 选中整个单词。
2. 按 `*` 将选区设为搜索词，再按 `v` 进入选择模式。
3. 连按两次 `n`，把接下来两个匹配项加入选区。此时就能看到上图中的三个选区。
4. 按 `c`，输入 `label`，再按 `Esc`。三处文本会一起改变。

## 用键盘跳转

按 `gw` 后，可见的单词旁会出现双字母标签。输入标签就能跳到对应位置。下图中按 `ac` 会跳到 `findRoute`。

![gw 为可见的单词标出双字母跳转标签](docs/images/word-jump.png)

记不住组合键时，按 `g`、`m`、`Space` 或 `Ctrl+W` 后稍等片刻即可查看后续按键。按 `Esc` 取消。

| 按键 | 操作 |
| --- | --- |
| `w` / `b` / `e` | 按词向前、向后移动或移到词尾 |
| `x` / `%` | 选中整行或整个文档 |
| `mi(` / `ma(` | 选中括号内的内容，或连同括号一起选中 |
| `s` / `S` | 用正则表达式选择匹配项或拆分选区 |
| `Space y` / `Space p` | 通过系统剪贴板复制或粘贴 |
| `Q` / `q` / `.` | 开始或结束宏录制、回放宏、重复上次插入 |
| `Ctrl+W v` / `Ctrl+W s` | 向右或向下分屏 |
| `:help` | 浏览可用的冒号命令 |

## 设置

在 VS Code 设置中搜索 `@ext:Xxxhite.helixine`，可以调整模式名称和颜色、行号、按键提示及自定义键位。更多示例见[使用指南](docs/guide.md)。

- **小狼毫（Windows）**　开启 `helixine.ime.weasel.enabled` 后，进入普通或选择模式时会尝试切到英文。如果由扩展切换，回到插入模式时会尝试恢复中文。需要保留小狼毫的左 Shift 中英文切换功能。
- **固定在右下角的提示浮窗**　普通提示开箱即用。可选的实验浮窗会备份并修改此 VS Code 安装共用的 CSS，可能触发完整性警告。启用前请阅读[启用和移除步骤](docs/guide.md#实验性固定浮窗)。停用或卸载插件前应先移除浮窗。

## 与原生 Helix 的差异

Helixine 使用 VS Code 的编辑器、语言服务和撤销机制。文本对象按单词和分隔符匹配，不支持基于语法树的选择。正则表达式使用 JavaScript 语法，只读取部分 Helix TOML 配置。小狼毫适配和实验浮窗默认关闭。

## 项目说明

Xxxhite 负责需求、设计取舍和实际使用反馈。主要代码、测试和文档由 OpenAI Codex（AI）完成。

Helixine 采用 [MIT 许可证](LICENSE)。安装包中的 smol-toml 保留其 BSD-3-Clause 许可，详见包内的 `out/NOTICE.txt`。

[反馈问题](https://github.com/Xxxhite/Helixine/issues)
