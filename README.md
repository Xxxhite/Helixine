# <img src="icon.png" width="40" height="40" align="absmiddle" alt=""> Helixine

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

忘了下一键时，按下 `g`、`m`、`Space` 或 `Ctrl+W` 后稍等片刻，Helixine 会分列显示按键和操作。例如，`Ctrl+W` 后按 `f` 在下方打开选中的文件路径，按 `F` 在右侧打开。输入 `:help` 可以浏览冒号命令。

按 `"` 选择寄存器，或在插入模式按 `Ctrl+R` 插入寄存器内容。稍等即可预览已保存的文本和宏。系统剪贴板只显示名称。

## 更多编辑功能

- **批量编辑**　用 `s` 在选区内按正则匹配，用 `S` 拆分选区。用 `ms`、`mr` 和 `md` 添加、替换或删除成对符号。
- **重复操作**　按 `Q` 开始或结束宏录制，按 `q` 回放，按 `.` 重复上一次插入。宏可以用 `gn`、`gp` 切换文件，跨文件的修改分别撤销。
- **文件选择器**　按 `Space f` 查找工作区文件，`Space b` 切换已打开的文件，`Space g` 查看 Git 变更。在 Helixine 选择器中按 `Ctrl+T` 预览，用空格勾选多个文件，按 `Ctrl+V` 在右侧分屏打开。
- **分屏与跳转**　按 `Ctrl+W v` 向右分屏，`Ctrl+W s` 向下分屏。用 `Ctrl+O` 和 `Ctrl+I` 在跳转记录间往返。
- **冒号命令**　支持路径和选项补全。用 `:vs README.md "src/my file.ts"` 在右侧同时打开两个文件，或用 `:echo "%{buffer_name}:%{cursor_line}"` 查看当前文件名和行号。[命令与参数展开](docs/guide.md#冒号命令)
- **中文输入**　Windows 用户可开启[小狼毫适配](docs/guide.md#windows-小狼毫)。进入普通或选择模式时自动切到英文，返回插入模式时尝试恢复之前的中文状态。

## 配置

在 VS Code 设置中搜索 `@ext:Xxxhite.helixine`。常用选项如下。

| 设置 | 用途 |
| --- | --- |
| `helixine.smartLineNumbers` | 普通和选择模式显示相对行号，插入模式显示绝对行号 |
| `helixine.hints.position` | 在编辑区右下方、光标附近或状态栏显示按键提示，也可关闭 |
| `helixine.hints.delay` | 等待多久再显示提示，默认 300 毫秒 |
| `helixine.hints.detail` | 默认 `full` 显示详细提示，`compact` 精简菜单并隐藏寄存器内容 |
| `helixine.ime.weasel.enabled` | 启用小狼毫中英文切换，默认关闭，需要左 Shift 切换功能 |
| `helixine.configPath` | 指向本地 TOML 文件，保存后自动重载。支持部分 Helix 键位、插入模式组合键和编辑器选项 |

### 固定按键提示浮窗（实验性）

固定浮窗跟随当前编辑器的右下角，即使文件只有一行，菜单也会出现在同一位置。长菜单可滚动。

浮窗默认关闭。在用户设置中打开 `helixine.overlay.enabled`，点击 **Enable and Reload**。保持状态栏可见，并将 `helixine.hints.position` 设为 `bottomRight`。

在普通模式按 `Ctrl+W`，稍等片刻就能看到窗口菜单。接着按 `s` 向下分屏，按 `v` 向右分屏，或按 `Esc` 取消。

![Ctrl+W 后，当前编辑器右下角显示窗口操作和对应按键](docs/images/overlay-window.png)

按 `"` 可以预览寄存器。图中先在 `notes` 上按 `miw` 选中单词，再按 `"ay` 复制到寄存器 `a`。同样用 `miw` 和 `"by` 保存 `about`。在插入模式按 `Ctrl+R` 再按 `a`，即可插入 `notes`。系统剪贴板只显示名称。

![寄存器 a 和 b 分别保存了 notes 和 about](docs/images/overlay-registers.png)

用 `helixine.overlay.preset` 选择外观。上图使用 `minimal`。

| 预设 | 外观 |
| --- | --- |
| `default`（默认） | 字号比编辑器小 1 px，轻微圆角 |
| `minimal` | 13 px 小字，紧凑间距，无模糊 |
| `glass` | 15 px 字号，大圆角，半透明磨砂背景 |
| `classic` | 16 px 大字，直角，靠近编辑器边缘 |

四套预设都跟随主题颜色。可以单独调整[颜色、透明度、模糊、字号和间距](docs/guide.md#实验性固定浮窗)，单项设置优先于预设。连续修改后，点击一次 **Apply and Reload** 即可应用最新设置。

> 浮窗会备份并修改同一安装下所有窗口共享的 CSS 和 HTML 样式链接，可能触发完整性警告。确认后仅当前窗口自动重载，其他窗口需单独重载。停用或卸载扩展前，请关闭开关并点击 **Remove and Reload**。取消确认会恢复之前的开关状态。

## 与原生 Helix 的差异

Helixine 使用 VS Code 的编辑器、窗口和语言服务。文本对象按单词和分隔符匹配，不支持语法树选择。正则表达式采用 JavaScript 语法，Helix 配置仅部分兼容。更多细节见[使用指南](docs/guide.md)。

---

本项目主要由 OpenAI Codex（AI）开发。

[问题反馈](https://github.com/Xxxhite/Helixine/issues) · [MIT](LICENSE) © Xxxhite
