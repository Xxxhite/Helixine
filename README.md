# Helixine

VS Code 上的 Helix 风格编辑器扩展。0.1.2 是体验版。试用前先在当前配置中禁用其他模态编辑插件。

## 开始编辑

打开普通文本文件，左下角显示 NORMAL。按 i 输入，Esc 回到普通模式。按 v 扩展选区，再按 v 保留选区返回。输入模式使用绝对行号，另外两种模式使用相对行号，可在设置里关闭 helixine.smartLineNumbers。

| 按键 | 操作 |
| --- | --- |
| h j k l，5j | 移动，数字指定次数 |
| w b e，W B E | 按词移动并选择 |
| x，X，% | 扩选整行、选到行边界、全选 |
| f F t T 后接字符 | 向前或向后查找，t 和 T 停在目标前一格 |
| gg，ge，12G，gh，gs，gl | 文件开头、末行、指定行、行首、首个非空白字符、行尾 |
| i a I A o O | 在选区前后、行首尾、下方或上方插入 |
| d c y p P R，r 后接字符 | 删除、修改、复制、后贴、前贴、替换选区、替换字符 |
| u U | 撤销、重做 |
| s S K，Alt+s | 正则选择、拆分、保留匹配项、按换行拆分 |
| / n N * | 正则查找、下一个、上一个、查找选区 |
| ; ，英文逗号，Alt+; | 收起选区、只留主选区、翻转方向 |
| Alt+j/k，Alt+d/m | 移动行、添加或移动到下一个匹配，沿用 jasew 的习惯 |
| Alt+o/i | VS Code 智能扩选、缩选 |
| gd gr gi gy | 定义、引用、实现、类型定义 |
| 空格接 f b / s k r a | 打开文件、编辑器列表、全局搜索、符号、悬停、重命名、快速修复 |
| :w，:wa，:q，:wq | 保存、全部保存、关闭、保存并关闭 |

例如选中整个文件后按 s，输入 String 并回车，按 c 后输入新的类型名，Esc 退出。整行复制使用 x y，删除使用 x d。复制只写入内部寄存器，系统剪贴板使用 Ctrl+C 和 Ctrl+V。

## 范围

当前只接管可编辑文本区的常规美式键盘按键，补全、重命名、代码片段期间让出按键。模式在窗口内共享。未启用小狼毫适配时，普通模式请使用英文输入法。未实现宏、Tree-sitter、TOML、Shell 管道和全部原生选区语义。正则使用 JavaScript 语法。首版未针对超大文件优化。

## Windows 小狼毫

在 VS Code 用户设置中搜索 `helixine.ime.weasel.enabled`，也可以在用户 settings.json 中添加以下配置。默认关闭，保存后立即生效。

```json
{
  "helixine.ime.weasel.enabled": true
}
```

启用后，进入 Normal 或 Select 时尝试将小狼毫切到英文。只有扩展曾成功切换到英文，进入 Insert 才会尝试恢复中文。手动切回中文后可按 Esc 重新同步。普通和选择模式同时拦截识别为小狼毫的组字，避免候选词写入文档。关闭开关会卸载拦截并尝试恢复状态。

仅处理前台 VS Code 窗口。通过 Windows TSF 识别小狼毫，简体中文布局只配置小狼毫时可按布局辅助识别。识别失败时放行输入。切换依赖小狼毫的左 Shift 中英文切换功能。扩展会等待模式键松开，再模拟一次左 Shift 点按并检查切换结果。如果你禁用了左 Shift 切换，请关闭此选项。辅助程序只交换模式指令和状态，不接收文档或按键内容。

## 构建

Windows 构建小狼毫辅助程序需要系统自带的 .NET Framework 4.x C# 编译器。使用 Node.js 22 或更新版本。运行 npm ci，再运行 npm run package。通过 VS Code 的 Install from VSIX 安装。manifest.cjs 用于生成 package.json 中的键位，修改后运行 node manifest.cjs。
