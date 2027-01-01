# Helixine 使用指南

[返回首页](../README.md) · [English](guide.en.md)

## 开始编辑

打开普通文本文件，左下角显示 NORMAL。按 i 输入，Esc 回到普通模式。按 v 扩展选区，再按 v 保留选区返回。输入模式使用绝对行号，另外两种模式使用相对行号，可在设置里关闭 helixine.smartLineNumbers。

| 按键 | 操作 |
| --- | --- |
| h j k l，5j | 移动，数字指定次数 |
| w b e，W B E | 按词移动并选择 |
| x，X，% | 扩选整行、选到行边界、全选 |
| f F t T 后接字符 | 向前或向后查找，t 和 T 停在目标前一格 |
| gg，ge，12G，gh，gs，gl | 文件开头、末行、指定行、行首、首个非空白字符、行尾 |
| i a I A o O | 在选区前后、光标所在行的首尾、选区下方或上方插入。2o 和 2O 同时在两行输入 |
| d c y p P R，r 后接字符 | 删除、修改、复制、后贴、前贴、替换选区、逐字符替换（跨行时换行也会被替换） |
| u U | 撤销、重做 |
| s S K，Alt+s | 正则选择、拆分、保留匹配项、按换行拆分 |
| / n N * | 正则查找、下一个、上一个、查找选区 |
| ; ，英文逗号，Alt+; | 收起选区、只留主选区、翻转方向 |
| Alt+j/k，Alt+m | 移动行、移动到下一个匹配 |
| Alt+o/i | VS Code 智能扩选、缩选 |
| gd gr gi gy | 定义、引用、实现、类型定义 |
| 空格接 f b / s k r a | 打开文件、文本标签列表（显示分组和未保存标记，可按路径过滤）、全局搜索、符号、悬停、重命名、快速修复 |
| :w，:wa，:q，:wq | 保存、全部保存、关闭、保存并关闭 |

例如选中整个文件后按 s，输入 String 并回车，按 c 后输入新的类型名，Esc 退出。整行复制使用 x y，删除使用 x d。默认复制到内部寄存器，系统剪贴板使用 Space y、Space p 或下方的 + 寄存器。

## 模式、按键与操作提示

模式名默认留在左侧，待完成的按键、计数和寄存器显示在右侧。按下 `g`、`m`、空格或 Ctrl+w 后停留 300 毫秒，会显示常用后续按键。连续输入 `gg` 不会弹出提示。提示展开后按 `mi` 的第二个键会立即切换到内部对象列表，Esc 取消。

| 设置 | 默认值 | 说明 |
|---|---|---|
| `helixine.statusBar.alignment` | `left` | 模式名称所在侧，可选 `left` 或 `right` |
| `helixine.statusBar.priority` | `100000` | 在同一侧，优先级越高越靠左 |
| `helixine.keySequence.enabled` | `true` | 显示待完成的按键序列 |
| `helixine.keySequence.alignment` | `right` | 按键序列所在侧 |
| `helixine.keySequence.priority` | `10000` | 按键序列排序优先级 |
| `helixine.hints.enabled` | `true` | 显示后续操作提示，未设置时沿用旧版 `helixine.prefixHints` |
| `helixine.hints.position` | `bottomRight` | 编辑区右下方、光标附近 `cursor`、独立状态栏 `statusBar` 或关闭 `off` |
| `helixine.hints.delay` | `300` | 延迟 0 到 5000 毫秒 |
| `helixine.hints.detail` | `full` | 详细按键菜单和寄存器预览。选 `compact` 可精简菜单并隐藏寄存器内容 |

按 `g`、空格、Ctrl+W、`m`、`z`、`Z`、`[` 或 `]` 查看对应菜单。`mi`、`ma` 和 Ctrl+W 后接 `n` 会展开子菜单。`ms`、`md`、`mr` 提示输入包围符，`mr` 依次提示旧符号和新符号。`f`、`F`、`t`、`T`、`r` 等待单个字符。菜单中的 `C-` 表示 Ctrl。

用 `"ay` 把选区复制到寄存器 a，按 `"` 暂停查看，再按 Esc 取消。插入模式用 Ctrl+R 后接 `a` 插入文本。多选区只预览第一项，`(+N)` 表示还有 N 项。换行和制表符显示为 ↵ 和 ⇥。搜索、命令和宏也可能出现在预览中，分享屏幕时可切换为 `compact`。预览不会读取系统剪贴板。

固定浮窗内容过长时可用滚轮查看。旧版浮窗需在升级提示中选择 **Apply and Reload**，也可重新执行启用命令。普通编辑区提示在行数不足时会自动精简，状态栏提示可悬停查看详情。

编辑区提示会临时覆盖部分代码，按 Esc 或完成按键后消失。分屏时只在活动编辑器显示。短文件使用紧凑提示，位置靠近最后一个可见文本行。定位会受窗口宽度、折行和水平滚动影响。自动折行时优先使用短行；若没有可用行，则使用状态栏摘要。将鼠标停在摘要上可查看完整提示。窄窗口建议使用 `statusBar`。

### 实验性固定浮窗

在用户设置中打开 `helixine.overlay.enabled`（默认关闭），点击 **Enable and Reload**。关闭时点击 **Remove and Reload**。确认后当前窗口自动重载，取消则恢复原状态。此开关不通过设置同步跨设备传递。旧版已启用的浮窗会自动沿用。

在用户设置中选择 `helixine.overlay.preset`，例如 `"helixine.overlay.preset": "glass"`。四种预设都跟随主题颜色。已单独设置的外观参数优先，重置对应设置后即可恢复预设值。

| 预设 | 字号 | 不透明度 | 模糊 | 圆角 | 内边距 | 距边缘 |
| --- | --- | --- | --- | --- | --- | --- |
| `default`（默认） | 自动 | 100% | 14 | 6 | 10 | 16 |
| `minimal`（紧凑） | 13 | 96% | 0 | 2 | 6 | 10 |
| `glass`（磨砂） | 15 | 72% | 24 | 14 | 12 | 18 |
| `classic`（经典） | 16 | 100% | 10 | 0 | 8 | 4 |

以下是用户级设置示例。背景不透明度只影响底色，取值 0 到 1，和颜色自身的 alpha 相乘。颜色可用 `#RRGGBB` 或 `#RRGGBBAA`，留空跟随主题。其余尺寸单位为像素。

```json
{
  "helixine.overlay.backgroundColor": "#1e2030",
  "helixine.overlay.opacity": 0.85,
  "helixine.overlay.blur": 20,
  "helixine.overlay.borderColor": "#ffffff20",
  "helixine.overlay.borderRadius": 8,
  "helixine.overlay.fontSize": 0,
  "helixine.overlay.padding": 10,
  "helixine.overlay.margin": 16
}
```

字号为 0 时跟随用户级编辑器字号并减 1。左右内边距比上下多 4px。修改这些设置不会自动写入安装目录。已启用浮窗时，连续修改会合并为一条通知。点击 **Apply and Reload** 应用最新设置并重载当前窗口。忽略通知会保留已应用的外观。

也可以用命令 `Helixine: Enable Experimental Overlay` 启用。保留 `helixine.hints.position` 为 `bottomRight`，按 g 等待 300 毫秒。浮窗以活动 Monaco 编辑区为锚点，短文件也可以在空白区域显示完整菜单。需要显示 VS Code 状态栏。

启用、修改和移除时，插件会备份并更新安装目录内的 `workbench.desktop.main.css` 和 `workbench.html` 中的样式链接。其他窗口需单独重载。若无法识别链接，请按提示完全重启。备份保存在扩展的全局存储目录。样式文件由同一安装下的窗口共享，可能触发安装完整性警告。该功能依赖 VS Code 内部布局和 CSS 锚点定位。在当前 Windows 版 1.151.1 测试过，其他版本、主题和布局可能有差异。更新或其他样式扩展覆盖补丁后，重新加载会回到默认提示；不会自动重新注入。

关闭或卸载插件前，请先关闭开关或执行 `Helixine: Remove Experimental Overlay`，并确认移除。此操作只移除 Helixine 加入的样式和链接版本号。仅关闭提示或更换提示位置不会移除样式。

## 三种模式

状态栏默认显示蓝色 NORMAL、绿色 INSERT、紫色 SELECT。打开 VS Code 设置，搜索 `helixine.statusBar`，可分别调整名称和文字颜色。修改立即生效，光标沿用主题颜色。自定义名称优先于缩写设置。

```json
{
  "helixine.statusBar.normalName": "NORMAL",
  "helixine.statusBar.normalColor": "#89B4FA",
  "helixine.statusBar.insertName": "INSERT",
  "helixine.statusBar.insertColor": "#A6E3A1",
  "helixine.statusBar.selectName": "SELECT",
  "helixine.statusBar.selectColor": "#CBA6F7"
}
```
普通模式使用方块光标，插入模式使用竖线，选择模式使用下划线。Esc 取消正在输入的前缀或退出当前模式，普通模式下保留已有选区。用分号收起选区，英文逗号只保留主选区。

| 插入模式 | 操作 |
| --- | --- |
| Ctrl+w、Alt+Backspace、Alt+d | 删除前一个词、前一个词、后一个词 |
| Ctrl+h、Ctrl+d | 删除前一个字符、后一个字符 |
| Ctrl+u、Ctrl+k | 删除至行首、行尾 |
| Ctrl+j、Ctrl+x | 换行、调出补全 |
| Ctrl+r 后接寄存器名 | 插入寄存器内容。双引号为默认寄存器，+ 为剪贴板，# 为选区序号，% 为文件名，/ 为搜索式，: 为上次命令 |
| Tab、Shift+Tab | 跳过紧邻的右括号或引号，否则执行缩进。Shift+Tab 直接缩进 |

## 移动与连续编辑

- 普通和选择模式下，方向键对应 h、j、k、l。h 和 l 可以经过换行符跨到相邻行。Home 和 End 对应 gh 和 gl，PageUp 和 PageDown 对应 Ctrl+b 和 Ctrl+f。
- 实际行移动按显示宽度处理中文、Tab 和常见 emoji。组合字形的显示宽度可能与特定字体不同。
- 试试 `2o`，输入一段文字后按 Esc。两行会一起更新，按一次 u 撤销，按 U 重做。新行沿用参考行的缩进。插件在历史记录的容量范围内合并开行或修改选区与后续连续输入的撤销步骤。

## 搜索、跳转和窗口

`Space f` 在工作区选文件，`Space F` 从工作目录逐层浏览，`Space b` 选已打开的标签，`Space g` 选 Git 变更。用方向键或 Ctrl+N/P 移动，空格勾选多项，Enter 打开。Ctrl+V 向右分屏，Ctrl+S 向下分屏，Alt+Enter 在后台打开，Ctrl+T 开关编辑器预览，Esc 取消。目录需单独进入。本地文件超过 1 MiB 时跳过预览。没有工作区、没有文件或工作区超过 5000 个候选时，Space f 使用 VS Code 快速打开，按键由宿主接管。

按 Ctrl+W 后，`W` 聚焦上一组，`m` 切换最大化，`=` 均分宽度，`+` 和 `-` 调整当前视图大小。

超过 200 万 UTF-16 单元或 2000 个选区时，按 Enter 才执行正则搜索。单次正则选择或拆分超过 10000 个结果时，请先缩小范围。

| 按键 | 操作 |
| --- | --- |
| /、?、n、N | 向前和反向搜索、下一个、上一个。搜索时预览，Esc 取消，回车确认。小写搜索忽略大小写，含大写时区分大小写 |
| `vn` / `vN` | 将下一个或上一个匹配加入选区，`v2n` 追加两个匹配 |
| *、Alt+* | 从选区设置搜索内容，前者检测词边界，后者匹配子串。按 n 跳转 |
| gw | 按可见单词前的两个字母跳转，Esc 取消 |
| j、k、gj、gk | 开启自动换行时，普通模式空光标按视觉行移动。gj 和 gk 按实际行移动，经过短行后恢复目标显示列 |
| gt、gc、gb | 视口顶部、中间、底部 |
| gn、gp、ga、g.、gD | 下个文件、上个文件、最近使用、最近编辑、声明 |
| zz、zt、zb、zj、zk | 当前行居中、置顶、置底、向下或向上滚动。大写 Z 保持视图模式直到 Esc |
| gf、Ctrl+w 后接 f 或 F | 在当前组、下方分屏或右侧分屏打开路径。支持多选和 `:行:列`，含空格的路径请完整选中 |
| Ctrl+w 后接方向键、nv 或 ns | 按方向切换组、在右侧或下方新建空白文档 |
| Ctrl+w 后接 v、s、h/j/k/l、w、q、o | 右分屏、下分屏、切换方向、下一组、分屏时关闭当前组（单组时关闭标签）、合并组 |
| [d、]d、[D、]D | 上个、下个、首个、末个文件诊断 |
| [g、]g、[p、]p | 上下修改点、上下段落 |
| [ 或 ] 后接空格 | 上方、下方添加空行 |
| 空格接 j、d、D、S、e、g、单引号 | 跳转列表、当前文件诊断、问题面板、工作区符号、文件树、Git 改动文件列表、重开选择器 |
| 空格接 y、Y、p、P、R | 复制全部选区、复制主选区、在后方粘贴、在前方粘贴、替换选区 |

## 冒号命令

`:o`、`:vs` 和 `:hs` 支持路径补全，可在同一编辑器组中打开多个文件。含空格的路径用引号括起，末尾可加 `:行:列`。例如，`:vs README.md "src/my file.ts:12:3"` 会在右侧新组打开两个文件，并定位到第二个文件的第 12 行第 3 列。路径不存在时先打开具名草稿，执行 `:w` 才写入磁盘。相对路径按 `:cd` 设置的目录解析，未设置时使用工作区或当前文件目录。

命令行支持参数展开。试试 `:echo "%{buffer_name}:%{cursor_line}:%{cursor_column}"`。行列从 1 开始，列按字素簇计数。`%{selection}` 读取主选区，`%{line_ending}` 读取换行符，`%reg{a}` 读取寄存器，`%u{4E2D}` 得到「中」。双引号允许展开，单引号和反引号保留原文，`%%` 输入百分号。Shell 命令的引号原样交给系统。`%sh{...}` 仅在信任的工作区确认后执行，宏回放禁止 Shell 展开。

输入 `:set `、`:toggle `、`:get ` 后可选择行号、搜索选项及 `cursor-shape.normal`、`cursor-shape.select`、`cursor-shape.insert`。例如 `:toggle cursor-shape.normal block underline`。选项修改只在当前窗口生效。排序、缩进、换行符和语言 ID 也提供参数候选。

在 Normal 或 Select 模式按 `:`，直接输入命令或行号。用方向键浏览最近输入和候选项，回车执行，Esc 取消。按工作区保存最近 12 条普通命令和 24 条搜索。Shell 和 echo 命令不写入持久历史。输入 `:help` 重新查看可用命令。

| 命令 | 操作 |
| --- | --- |
| `:w`、`:u`、`:wa` | 保存、仅有改动时保存、保存全部 |
| `:q`、`:bc`、`:q!` | 关闭当前标签，强制丢弃未保存修改前需确认 |
| `:wq`、`:x`、`:wbc` | 保存成功后关闭当前标签 |
| `:qa`、`:wqa`、`:bco` | 关闭全部、保存并关闭全部、关闭其他标签 |
| `:e`、`:o "src/main.ts:12:3"`、`:n` | 快速打开、按行列打开文件、新建。行列从 1 开始，Ctrl+o 返回原位置 |
| `:cd 目录`、`Space F` | 设置本窗口的工作目录、从该目录浏览文件。打开、读取、另存命令会列出路径候选 |
| `:w 路径` | 在受信任工作区新建 UTF-8 副本并打开，保留原文档，不覆盖已有文件 |
| `:reg` | 查看当前文本和宏寄存器 |
| `:earlier 2`、`:later 5m` | 在本窗口编辑记录间按步数或时间跳转，也可使用 s、h、d |
| `:set search.smart-case false`、`:toggle search.wrap-around` | 设置智能大小写和循环搜索 |
| `:pwd`、`:bn`、`:bp` | 显示相对路径基准目录、下一个或上一个标签 |
| `:vs [路径]`、`:hs [路径]`（也可用 `:sp`） | 在右侧或下方打开文件。省略路径时分屏查看当前文档 |
| `:vnew`、`:hnew` | 在右侧或下方单独打开空白文档 |
| `:42`、`:g 42`、`:goto 42` | 跳到第 42 行 |
| `:fmt`、`:rl`、`:lang java` | 使用已有格式化器、重新加载、设置语言 |
| `:sort` | 按选区内容排序。先按 %、Alt+s 拆分多行，再用 `:sort -i -r` 忽略大小写并降序排列。也支持 `--insensitive` 和 `--reverse` |
| `:line-ending lf`、`:indent-style 4` | 当前文档换行符、当前编辑器缩进 |
| `:set line-number relative` | 当前窗口使用相对行号，也可选 absolute 或 smart |
| `:toggle line-number`、`:get line-number` | 切换相对和绝对行号、查看行号设置 |
| `:config-open`、`:config-reload` | 打开或重载自定义键位 |
| `:clear-register a` | 清除内部文本寄存器 a，省略名称则清除全部内部文本寄存器 |

另支持 :read 路径、:echo 文本、:char、:theme、:encoding 和 :clipboard-yank 等剪贴板命令。文件和窗口操作使用 VS Code 标签页语义。命令只支持表中所列参数。使用 `/` 搜索，使用空格后接 `/` 全局搜索。不支持 Vim 风格替换命令。

## 外部命令

在受信任的工作区输入 `:sh 命令`，输出会在新文档显示。普通模式下用竖线将选区作为标准输入并用输出替换，Alt 加竖线仅发送。用 `!` 或 `Alt+!` 把输出插在选区前后，`$` 保留退出码为零的选区。使用系统默认 Shell，Windows 默认使用 cmd.exe。每条命令限时 10 秒，标准输出和错误输出各限 1 MiB。多选区会在执行前确认次数。命令具有本机用户权限，外部副作用无法通过编辑器撤销。宏不能启动 Shell。

## 选区与包围符

普通模式下 `2w` 只选中第二次移动的范围，`v2w` 则从原位置连续扩选。粘贴、替换或添加包围符后，编辑结果保持选中。例如 `miwms(` 选中整个带括号的单词，接着按 `d` 会连同括号一起删除。

| 按键 | 操作 |
| --- | --- |
| `miw` / `maw` | 选择单词内部或连同相邻空白，`W` 按空白分词，`p` 选择段落 |
| `mi(` / `ma(` | 选中括号内文本或连同括号，支持数字指定嵌套层级 |
| `mm` | 跳转到配对符号 |
| `ms(` / `mr([` / `md[` | 给选区加圆括号、改成方括号、删除方括号 |
| `C` / `Alt+Shift+c` | 向下或向上复制选区 |
| `(` / `)` | 切换主选区，加 Alt 按文档顺序轮换内容。加数字按组轮换，例：`3 Alt+(` 每三个选区向左轮换一位 |
| `Alt+,` / `Alt+-` / `Alt+_` | 移除主选区、合并全部、合并相邻选区 |
| `_` / `&` | 收掉两端空白、按显示宽度对齐同一行中的多列选区，支持中文和 Tab |
| `Alt+Shift+k` | 排除正则匹配的选区 |
| `Alt+d` / `Alt+c` | 删除或修改，保留原寄存器 |
| `Ctrl+a` / `Ctrl+x` | 增减完整选区内的整数、日期或时间，支持计数和多选区 |
| `~` / `J` | 切换大小写、合并行 |
| `Ctrl+o` / `Ctrl+i` | 后退和前进，按编辑器组独立记录，恢复全部选区，到达边界时停下 |

**数值编辑**　光标只作用于当前字符。要把 `v009` 改成 `v011`，选中 `009` 后按 `2 Ctrl+a`。支持十进制和 `0b`、`0o`、`0x` 前缀，保留数字分组。选中 `2024-02-29` 加一得到 `2024-03-01`。时间和日期时间按分钟增减，秒数不变，例如 `2024-12-31 23:59:30` 加一得到 `2025-01-01 00:00:30`。无效日期和混合文本保持原样。

## 寄存器与重复操作

- `"ay` 复制到寄存器 a，`"ap` 粘贴。`"+y` 和 `"+p` 使用系统剪贴板。
- `Q` 开始录制，再按 `Q` 停止。`q` 回放一次，`3q` 回放三次。试试 `Q` → `A` → 输入文字 → `Esc` → `j` → `Q`，然后按 `q` 在下一行重复。
- `.` 按上次进入插入模式的方式重复连续输入，包括 `i a I A o O c`。`Alt+.` 重复字符查找、配对跳转和方括号导航。
- 宏与文本寄存器共用本窗口内存。可录制搜索和简单冒号命令，回放仅允许跳行、排序、格式化等部分命令。用 gn、gp、:bn、:bp 等明确切换标签后可以继续回放。不要依赖鼠标切换、弹窗操作或编辑范围外的补全修改。宏和计数重复会在同一文档的历史范围内合并撤销，跨文件修改分别撤销。搜索框按 Ctrl+r 再按寄存器名可插入内容。
- `u/U` 使用 VS Code 撤销和重做。`Alt+u/Alt+U` 按时间浏览编辑记录，包含撤销后产生的分支。单文档最多保留 64 个状态，总计约 100 万 UTF-16 单元。超过 25.6 万单元或 512 个选区时，按步数跳转回退到宿主撤销与重做，按时间跳转不可用。

## 可选键位配置

要读取 TOML，请将用户设置 `helixine.configPath` 指向一个本地文件的绝对路径，保存会触发重载。若文件监视不可用，可手动执行 `Helixine: Reload Config`。留空时不加载 TOML。支持已接管按键的嵌套映射和部分命令数组。例如下面的 Insert 映射让 jk 返回普通模式，单独按 j 时最多等待约 500 毫秒。

```toml
[keys.normal]
H = "goto_line_start"
# 可选：将普通模式的 Ctrl+s 改回保存
"C-s" = ":write"
L = "goto_line_end"

[keys.select]
L = "goto_line_end"

[keys.insert]
"C-h" = "delete_char_backward"

[keys.insert.j]
k = "normal_mode"

[keys.normal.space]
x = "select_all"

[editor.search]
smart-case = true
wrap-around = true

[editor.cursor-shape]
insert = "bar"
normal = "block"
select = "underline"
```

## 范围

只接管可编辑文本区的常规美式键盘按键，补全、重命名和代码片段期间让出按键。模式在窗口内共享。Ctrl+w 在补全弹窗打开时仍可删除单词。插件提示使用英语，VS Code 自带的对话框跟随宿主语言。未启用小狼毫适配时，普通模式请使用英文输入法。正则使用 JavaScript 语法。包围符按文本匹配，复杂注释和字符串可能干扰配对。没有内置语法解析、函数文本对象或完整原生配置支持。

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

Windows 构建小狼毫辅助程序需要系统自带的 .NET Framework 4.x C# 编译器。使用 Node.js 22 或更新版本。运行 npm ci，再运行 npm run package。安装包生成在 `dist/` 目录。通过 VS Code 的 Install from VSIX 安装。manifest.cjs 用于生成 package.json 中的键位，修改后运行 node manifest.cjs。

运行 `npm test` 检查编辑逻辑，`npm run test:host` 在独立的 VS Code 窗口验证实际编辑操作，需要本机安装 VS Code 并配置 code 命令。
