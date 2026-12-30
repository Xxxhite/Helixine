# Helixine

**在 VS Code 里用 [Helix](https://helix-editor.com/) 的方式编辑文本。**

[下载最新版本](https://github.com/Xxxhite/Helixine/releases/latest) · [使用指南](docs/guide.md) · [更新日志](CHANGELOG.md) · [English](README.en.md)

Helixine 是一款轻量的模态编辑扩展。它沿用 Helix 的操作顺序，先选中要改的文本，再执行命令。同一条命令可以作用于一个单词、一对括号里的内容，也可以同时作用于几十个选区。

无需安装 Helix。你可以继续使用 VS Code 的代码补全、重命名、调试器和已有的语言扩展。

![Helixine 在选择模式下选中了三个路由对象的 title 字段](docs/images/multiple-selections.png)

上图中，类型声明和三个路由对象都有 `title`。要只选中下面三处，把光标放在第一条路由的 `title` 上，依次按 `miw`、`*`、`v`、`n`、`n`。确认选区后，按 `c` 就能同时修改它们。

## 安装与上手

需要 **VS Code 桌面版 1.95 或更高版本**。目前通过 GitHub Releases 提供安装包。

1. [下载最新的 VSIX](https://github.com/Xxxhite/Helixine/releases/latest)。如果装有其他模态编辑扩展，请先在当前配置文件中禁用它们。
2. 打开 VS Code 的**扩展**视图，点击右上角的 **…**，选择**从 VSIX 安装…**。
3. 选择下载的文件，打开一个可编辑的文本文件。状态栏会显示当前模式。

| 模式 | 常用操作 |
| --- | --- |
| **NORMAL** 普通 | 用 `w` 选词、`x` 选行、`mi(` 选中括号内的内容。按 `y` 复制、`d` 删除、`c` 修改。 |
| **SELECT** 选择 | 按 `v` 进入，移动时扩展选区。再按 `v` 保留选区并返回普通模式。 |
| **INSERT** 插入 | 按 `i` 进入，像平时一样输入文字。按 `Esc` 返回普通模式。 |

> **保存文件**　按 `Esc`，输入 `:w` 并回车。默认键位下，`Ctrl+S` 在普通模式记录跳转位置，在插入模式建立撤销检查点。[自定义键位](docs/guide.md#可选键位配置)

## 跳到屏幕上的任意单词

按 `gw`，可见的单词旁会出现双字母标签。比如下图中，输入 `ac` 就能跳到 `findRoute`。

![按下 gw 后，findRoute 旁显示跳转标签 ac](docs/images/word-jump.png)

忘了下一键时，按下 `g`、`m`、`Space` 或 `Ctrl+W` 后稍等片刻，Helixine 会列出可用操作。输入 `:help` 可以浏览冒号命令。

## 更多编辑功能

- **批量编辑**　用 `s` 在选区内按正则匹配，用 `S` 拆分选区。用 `ms`、`mr` 和 `md` 添加、替换或删除成对符号。
- **重复操作**　按 `Q` 开始或结束宏录制，按 `q` 回放。只想重复上一次插入时，按 `.`。
- **文件与分屏**　用 `Space b` 切换文件，`Ctrl+W v` 向右分屏，`Ctrl+W s` 向下分屏。用 `Ctrl+O` 和 `Ctrl+I` 在跳转记录间往返。
- **中文输入**　Windows 用户可开启[小狼毫适配](docs/guide.md#windows-小狼毫)。进入普通或选择模式时自动切到英文，返回插入模式时尝试恢复之前的中文状态。

## 配置

在 VS Code 设置中搜索 `@ext:Xxxhite.helixine`。常用选项如下。

| 设置 | 用途 |
| --- | --- |
| `helixine.smartLineNumbers` | 普通和选择模式显示相对行号，插入模式显示绝对行号 |
| `helixine.hints.position` | 在编辑区右下方、光标附近或状态栏显示按键提示，也可关闭 |
| `helixine.hints.delay` | 等待多久再显示提示，默认 300 毫秒 |
| `helixine.ime.weasel.enabled` | 启用小狼毫中英文切换，默认关闭，需要左 Shift 切换功能 |
| `helixine.configPath` | 指向本地 TOML 文件，加载部分 Helix 键位和编辑器选项 |

普通按键提示无需额外设置。如果希望短文件中的提示也固定在编辑器右下角，可以选用[实验性固定浮窗](docs/guide.md#实验性固定浮窗)。它默认关闭，启用后会备份并修改当前 VS Code 安装共用的 CSS，可能触发完整性警告。停用或卸载插件前，请先执行 `Helixine: Remove Experimental Overlay` 并完全重启 VS Code。

## 与原生 Helix 的差异

Helixine 使用 VS Code 的编辑器、窗口和语言服务。文本对象按单词和分隔符匹配，不支持语法树选择。正则表达式采用 JavaScript 语法，Helix 配置仅部分兼容。更多细节见[使用指南](docs/guide.md)。

## 反馈与许可

遇到问题时，欢迎[提交 Issue](https://github.com/Xxxhite/Helixine/issues)。请附上 VS Code 版本、操作系统、能复现问题的文本和按键顺序。

**AI 开发声明**　Xxxhite 负责需求、设计取舍和实际使用反馈。主要代码、测试及文档由 OpenAI Codex（AI）完成。

[MIT](LICENSE) © Xxxhite。随扩展分发的 smol-toml 使用 BSD-3-Clause 许可证，详见安装包中的 `out/NOTICE.txt`。
