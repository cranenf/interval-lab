# 区间操作实验室 · 移交说明

> 给下一个接手的人 / 智能体：读完这一份就能接手。项目是纯静态站点，没有构建、没有依赖、没有后端，双击 `index.html` 就能跑。

## 1. 一句话目标

把「区间操作」讲清楚的**可视化教学站**：同一道题面下，用同一套帧回放引擎，把暴力 / 分块 / ST 表 / 线段树 / 树状数组 / 莫队 / 可持久化线段树等结构的执行过程逐步画出来，用「访问节点的次数」做统一口径比较代价。

内容主线是两棵对称的树（A 树区间最大、B 树区间和），每棵树四层：静态 → 单点改 → 区间加 → 版本维。页面按「问题树」由浅入深推进，全站只有一条 **25 站**的算法链，上一页 / 下一页就是沿这条链走。

## 2. 目录与文件（当前实际体量）

```
C:\Users\20401\Documents\deepseek-harness\default-workspace\interval-lab\
  index.html        3.7K   开场两幕（项目简介 → 班级平均分情景）
  demo.html         1.3K   独立演示页，?l=a1&a=0 指定关卡与算法
  a1.html … a4.html 各 0.8K  A 树四关（骨架，内容全在 levels.js）
  b1.html … b4.html 各 0.8K  B 树四关
  scene-*.html      8 个「问题变了」过渡页，两关之间一页；scene-kth.html 在 a4 内部（可持久化线段树 → 主席树）
  matrix.html       7.4K   13 个结构 × 6 项能力的适用矩阵
  terms.html        3.2K   七个术语
  about.html        3.1K   关于 / 实现方式 / 刻意不做
  assets/
    levels.js       35.9K  530 行  八关全部文案、伪代码、复杂度、指令集、预设操作、算法清单 + META 表
    algs-a.js       37.6K  789 行  A 树算法（含莫队 + 值域分块、带修莫队、主席树）
    algs-b.js        6.4K  166 行  B 树算法（前缀和、树状数组、双 BIT）
    core.js         88.1K 2132 行  引擎：帧回放、渲染、操作队列、时间轴、缩放、演示页
    style.css       52.9K  748 行  设计系统、三栏布局、各视图、缩放与队列方框、全局进度条
    progress.js      4.4K  110 行  顶栏下方的两行进度条：上面 25 个算法排成一条，下面 8 关的「问题」；点一段跳到那一站的演示页
  README.md         10.6K   74 行  面向使用者的说明（不是开发文档，改动后请同步）
  HANDOFF.md              本文件
```

两关之间的过渡页由 `core.js` 的 `SCENE_GAP` 挂账（按源关卡，双向可翻）；同一关里换问题的过渡页由 `SCENE_MID` 挂账，形如 `{ a4: { at: 1, href: 'scene-kth.html', short: '问第 k 小', title: '最大值 → 第 k 小' } }`，`at` 是「插在这一关第 at 个算法之前」，`buildTop` 里若 `next` 正好是这一关的第 `at` 个、或当前就在第 `at` 个，就把上一页 / 下一页指到这一页。

HTML 骨架统一是：`#topbar` + `.layout > #guide + .stage(#stage-head + #canvas) + #ops` + `#timeline`，脚本顺序固定 `levels.js → progress.js → algs-a.js → algs-b.js → core.js → Lab.boot('aX')`。`progress.js` 只依赖 `LEVELS`，自己去找 `#topbar` 并插在它后面（找不到就插到 body 最前），所以首页这种没有顶栏的页面也能单独引它。

## 3. 怎么跑、怎么验

- 直接 `file://` 打开即可；也可以 `python -m http.server`。
- 语法检查：`node --check assets/core.js assets/algs-a.js assets/algs-b.js assets/levels.js`（四个文件都要过）。
- 算法级验证：用 Node `vm` 造沙箱（`ctx.window = ctx` 再 `createContext`，否则 `LEVELS` 读不到），加载 levels.js + algs-a.js + algs-b.js，直接跑 `ALGS[key].run(data, ops, lv)`，把 `answer` 帧和暴力模拟逐条比对。历史上用这个跑过 250 组随机数据 + 40 组区间加/查询。
- 页面级验证：`C:\Users\20401\Documents\deepseek-harness\default-workspace\cdp.mjs`，`launch(url, port)` 起 Edge `--headless=new`，返回 `{ send, goto, shot(path), errors(), close, sleep }`；`send('Runtime.evaluate', …)` 读 DOM / 点按钮，`shot()` 必须传文件路径。注意 `file://` 下 `window.onerror` 只会给 "Script error."，要抓真异常必须 `Runtime.enable` + `Runtime.exceptionThrown`，或直接用 `b.errors()`。
- 截图放 `..\shots\`。

## 4. 架构分层（改代码前必须知道的三件事）

### 4.1 算法是纯函数

```js
ALGS[key].run(data: number[], ops: Op[], lv) => { base: Model, frames: Frame[] }
```

算法不碰 DOM，只吐帧。界面只做两件事：把帧重放到某个下标得到那一刻的模型状态（`stateAt(idx)`），再按 `ref` 统一寻址画出来。所以时间轴可以任意拖动 —— 拖到哪就从头重放帧。

`Op` 形如 `{kind:'query'|'point'|'add', l, r, x, k, ver?}`（第 k 小在 parseCmd 里仍是 `kind:'query'` 且带 `k`）。`ver` 只出现在带 `vers` 标记的算法上（a4.persist / b4.persist）：`q x l r` 解析成 `{kind:'query', ver:x, l, r}`，readQueue 会按 `m` 的条数滚动校验版本号是否存在，`parseCmd(raw, n, allowed, vers)` 靠第 4 个参数分辨三参数查询是「版本 + 区间」还是「区间 + 第 k 小」。

### 4.2 帧协议（全站唯一的「算法 → 界面」接口）

```js
type Ref = { view:'array'|'tree'|'block'|'bit'|'rows'|'st', id:number, c:number }
type Frame = {
  k: 'read'|'write'|'enter'|'leave'|'tag'|'branch'|'create'|'share'|'move'|'ptr'|'answer'|'note'|'var'|'ver'|'chain',
  t?: Ref, t2?: Ref, from?, to?, v?, note?: string,
  line?: number,        // 伪代码行号 → 左栏高亮
  m?: 'build'|'query'|'update'|'answer'|'end',  // 演示页分段锚点
  oi?: number,          // 属于第几条操作（关键，见 4.3）
  opd?: boolean,        // 旧式「一条操作开始」标记（无 oi 时的回退）
  focus?: {l:number, r:number}  // 只高亮数组区间，不改数据、不计访问（ST 建表用）
}
```

- **访问次数口径**：`VISIT_KINDS = {read, write, enter, leave, tag, create, share}`，`isVisit(f)` 只认带 `t` 的这几种。时间轴刻度点、`N / M 步`、输出框步数、对比面板都用这同一个口径。`note / answer / var / ptr / focus` 不计步。
- **可重复贡献**：ST 表区间最大值允许两段重叠，区间和不允许 —— 这是 A/B 两棵树的关键对照点，别把两边写成一样。
- **「当前最大值」盒子**（树形结构右侧那栏）：`renderTree` 画完后调 `bindHudDrag`，按住即可拖动（指针位移除以 `S.zoom` 换成内容坐标），位置存在 `S.hudPos={key,left,top}`，key 是 `关卡id.算法key`，换算法自动复位；双击清掉 `S.hudPos` 回默认位。CSS 里 `.treehud{pointer-events:auto;cursor:grab}`。
- **数组上方的「当前和 / 当前最大值」芯片也能拖**：`renderVars` 走 `placeOrPin(box, L)`——有匹配的 `S.varsPos` 就钉在记录的 left/top，否则回落 `placeVars` 的自动居中。`bindVarsDrag(box, L)` 用 pointerdown 拖（位移除以 `S.zoom` 换成内容坐标，clamp left∈[24, L.W-24]、top∈[-10, L.H-26]），实时写 `S.varsPos = { key: varsKey(), left, top }`，`varsKey()` 就是 `hudKey()`（`关卡id.算法key`，实测 b1.st 页是 `'b1.b1.st'`）；双击清掉 `S.varsPos` 再 `render()` 复位。**两处 `placeVars` 调用（canvas 的 scroll 监听、render 尾部）都必须带 `!(S.varsPos && S.varsPos.key === varsKey())`**，否则每帧重新居中会把拖好的位置拽回去。`.vars` 本来是 `pointer-events:none`，芯片上必须补 `pointer-events:auto;cursor:grab` 才拖得动。
- **同一个读数只显示一处**：`renderVars` 一进门就 `if (S.hudShown) return;`——树形结构（分块外的线段树 / ST 之外的树）右边已经有 `.treehud` 读数盒，再挂一枚芯片就是同一个「当前和」显示两遍（静态区间和的线段树页就是这么被指出来的）。树页的读数盒改读运行变量：`var hk = (S.lv && S.lv.opKey) || 'max'; var hlive = (M.vars && M.vars[hk] != null) ? M.vars[hk] : null;`，有 `hlive` 时显示它、副标题写「正在累加」，没有才回落到 `M.answer`（「已算出的答案」/「查询结束才填上」），这样删掉芯片之后树页的「当前和」仍然是逐帧实时跳的。非树结构（前缀和 / ST 表 / 分块 / 树状数组）没有 `.treehud`，芯片照旧。
- **高亮优先级**：对比模式（`M.chain`）下节点带 `.chainnew`（橙色新链底色），样式表里它排在 `.node.read/.hit/.write` 之后会盖掉高亮，所以后面补了一组 `.node.chainnew.read/.hit/.write/.tagged/.path` 组合规则——查询走过哪些节点必须看得出来。
- **a4 内部过渡页**（scene-kth.html）：a4 有两个算法（可持久化线段树 → 主席树），中间那页引出「区间第 k 小」，挂 `SCENE_MID.a4 = { at: 1 }`；从 a4?lab=1&a=0 点下一页、或从 a4?lab=1&a=1 点上一页都会落到它。
- **版本号**（a4 / b4 可持久化）：版本 1 = 预处理建好的那棵树，每一条 `m x y` 生成下一个版本；节点上的 `ver` 字段就是出生版本，根节点用 vtag 显示。帧 `chain {v, from}` 进入「旧版本 + 新链并排」对比模式（`renderTree` 里 `ch` 分支，旧版走 `roots[from]`、新版按 `born===v` 取），**查询不再发 `{v:null}`**，所以开出来的新链会一直留在画面上，直到下一次修改把 `from` 换成上一个版本；返回建树段时自然消失。主席树的 kth 要同时看两个版本，所以它仍然在查询时退出对比模式。
- **标记永久化**（a4 可持久化线段树）：节点存 `mx`（含自己 tag、不含祖先）与 `tag`，整段覆盖只复制节点并 `mx+=x; tag+=x`，子节点不动；询问累加祖先 tag。原因是 pushdown 会污染共享的旧版本节点。

### 4.3 段（segment）模型 —— 操作队列的基础

`core.js` 里 `buildSegs()` 把整条帧序列切成「预处理 + 一条条操作」：

- `buildBounds(frames)` 给出 `[0, opBounds[0].start-1]` —— 预处理段；
- `opBounds(frames)` 优先按帧上的 `oi` 分组；没有 `oi` 时按 `opd` 标记回退分组（**这条回退路径会按顺序编号，跳过型算法会错位**，见第 7 节）。

预处理段要不要显示：`countVisits > 0`（真的建了东西）或算法在 `OFFLINE` 名单里（`{'a1.mo','a2.mo','b1.mo','b2.mo'}`，莫队的预处理不碰数组、只重排队列）。

离线算法的队列顺序：预处理前按 `oi`（用户输入顺序）摆方框，预处理执行完 `S.moReordered = true`，改按帧里的真实执行顺序（莫队排序后的顺序）摆。

### 4.4 队列状态机

```js
S.segs   // [{kind:'pre'|'op', oi, start, end}]
S.qlist  // 显示顺序的段数组（离线算法会重排）
S.qsel   // 当前选中的下标（0 起）
S.qans   // {oi: value} 已算出的答案，用来填方框右侧小格
S.preDone, S.moReordered
S.tl     // {s, e} 当前这一格的时间轴范围
S.cur    // 帧下标，允许 -1（= 还没预处理：数组有值、结构是空的）
S.queueText / S.queueDirty  // 右栏多行输入框的内容与「改过但未载入」标记
S.onUntil  // 播放到段尾的回调
```

关键函数与语义：

| 函数 | 作用 |
| --- | --- |
| `rebuildQueue()` | 重算 segs / qans / preDone / moReordered，qsel=0，setTL(qlist[0]) |
| `runQueue()` | 入口：`queueDirty` 或未载入 → `loadQueue()`；否则 `execSelected()` |
| `loadQueue()` | 逐行 `parseCmd`，有错报「第 N 行「…」：…」且不动画布；成功则 `resetRun` |
| `execSelected()` | 跑当前选中的那一格：`previewTo(start-1)` → `playUntil(seg.end)`，离线未预处理时拒绝执行 op |
| `afterSeg(seg)` | 段尾收尾：取段内最后一个 `answer` 帧 → 填 `S.qans[oi]` / 报「这个算法不回答」；pre 段置 preDone；qsel 自动 +1（**不自动执行**） |
| `qSelTo(i)` | 上一步 / 下一步 / 点方框：只换选中并预览，不执行；清空第 i 格及之后的答案 |
| `renderQueue()` | 画布右上角那排方框；挂在 `#canvas.parentNode`（.stage）上，所以不随画布缩放 / 滚动 |

### 4.5 渲染

- 三栏：`grid-template-columns: clamp(340px,27vw,432px) minmax(0,1fr) clamp(322px,24vw,392px)`。
- 画布视图按 `view` 分派：`renderArray / renderTree（zkw 堆式，节点水平居中于覆盖区间）/ renderBlocks / renderBit / renderRows / renderSt`，另加 `renderVars`（数组正上方的变量节点）与 `renderPtrs`（L/R/T 指针）。
- **树状数组是分层的方块树**：`renderBit` 不用一行格子，而是每个 `b[i]` 画成一个 `width = lowbit(i) * L.cw - 4` 的方块，`left = x0 + (i + 1 - lowbit) * L.cw + 2`（左端对齐它管的第一个元素），`top = bitRow(level)`；`level = log2(lowbit(i+1))`，`bitRow(k) = L.arrY - BIT_BOT - k * BIT_PITCH`（`BIT_PITCH = 34`、`BIT_BOT = 62`，定义在 `PREF_*` 常量旁边），所以 lowbit = 1 的一层贴着数组、往上依次 2 / 4 / 8。父节点下标 `j = i + bitLow(i + 1)`（0 基），连线从子方块顶边中点到父方块底边中点。**父节点不一定在上一层**：`b3 → b4` 跳两层、`b6 → b8` 也跳两层，所以终点层数必须算 `var kp = Math.floor(Math.log(bitLow(j + 1)) / Math.LN2);`，写成 `kb + 1` 会让线的末端悬在半空。端点 x 取各自方块的横中点（`x1 = L.x0 + (i + 1 - low + low / 2) * L.cw`、`x2 = L.x0 + (j + 1 - bitLow(j + 1) + bitLow(j + 1) / 2) * L.cw`），三次贝塞尔的两个控制点都放在 `my = (y1 + y2) / 2` 上，于是线在两层之间的空隙里横走、两端垂直落在盒边上。`structBox` 的 bit 分支高度必须是 `62 + (bitLevels(n) - 1) * BIT_PITCH`（`bitLevels(n) = floor(log2 n) + 1`），写死 62 会把上面几层顶到画布外。方块太窄（<40px）时隐藏 `b` 编号，只留数值，`title` 里写着它管哪一段。**方块还要连回原数组**：父边之前先给每个 `b[i]` 拉一根竖直虚线 `M bx arrY L bx (bitRow(level)+26)`（`bx = L.x0 + (bi + 0.5) * L.cw`、`class = 'edge bitlink'`，被高亮时加 `live`），因为 `b[i]` 覆盖段的最后一个元素就是 `a[i]`，比它低层的方块都盖不到第 i 格，竖线不会穿过别的方块；只在 `L.arrY - by > 2` 时画。CSS：`.edge.bitlink{stroke:#c6cde2;stroke-width:1.3;stroke-dasharray:3 3}`、`.edge.bitlink.live{stroke:#4f46e5;stroke-width:2;stroke-dasharray:none}`。
- **分块标记写在数值右侧**：`renderBlocks` 的 `.blocklabel` 现在两行——第一行 `B1 [1,4]`，第二行 `div.bval` 里 `b` 是块值、紧跟 `span.btag` 写 `（+3）`（负数写 `（−2）`，别再拼成 `+-2`）。标签顶部因此从 `arrY - 46` 抬到 `arrY - 58`，两行约 28px，底边落在 `blockbox` 顶边（`arrY - 24`）之上。
- **差分 + 双 BIT 是 `struct: 'dbit'`**：`renderDbit` 把原数组、差分条、两棵 BIT 竖着叠起来。常量 `var DBIT_DIFF = 36, DBIT_GAP = 34;`（挨着 `BIT_*` 定义）。几何：`row1(k) = L.arrY - BIT_BOT - DBIT_DIFF - k * BIT_PITCH`（BIT1，`k` 从 0 贴底）、`row2(k) = row1(LB) - DBIT_GAP - 26 - k * BIT_PITCH`（BIT2，`LB = bitLevels(n) - 1`）、`diffY = L.arrY - DBIT_DIFF + 8`（差分条高 20，`class 'cell dcell'`）。`structBox` 的 dbit 分支高度 `BIT_BOT + DBIT_DIFF + LB * BIT_PITCH + DBIT_GAP + 26 + LB * BIT_PITCH`。连线三段：数组→差分条、差分条→BIT1 的 `b[i]`（都复用 `.edge.bitlink`）、两棵树各自的父子贝塞尔（内部 `treeEdges(arr,rowFn,view)`）；方块由内部 `squares(arr,rowFn,view,cls,lab)` 画，BIT1 用 `lab = 'b'`、BIT2 用 `lab = 'c'` 并加 class `alt`（淡紫底 `#f6f4ff`）。**`alt` 是三个类的选择器，会把 `.cell.read/.write/.hit/.path` 全盖掉**，所以 `.cell.bitc.alt.read/.write/.hit/.tagged/.path` 必须逐条补写，且 `.path` 要排在读/写之前——当前帧的状态色压过「经过」底色，下一帧自然还原。左上角两个 `.treetag` 写 `BIT1 · Σ d[i]` / `BIT2 · Σ i·d[i]`。`setRef` 新增 `case 'bit2'`（写 `M.bit.arr2`）；`doubleBit` 里 `base.rows.items = [{ label: '差分 d', cells: d.slice(1) }]`、`base.bit.arr = b1.slice(1)`、`base.bit.arr2 = b2.slice(1)`，add/pre 的 ref 用 `ref('bit', i-1)` / `ref('bit2', i-1)`。
- 颜色语义固定：蓝=读、橙=写、紫=tag、绿=命中、灰=未触及、虚线=共享、淡蓝=「经过」（`pathMap` 累积）。
- 路径染色 `pathMap(run)`：从当前段起点扫到 `cur`，把 `read/enter/leave/write/tag/share/create` 的 ref 记进 map，切指令时清空。
- `keyOf(t)` 生成 `'view:id[:c]'`，rows 视图必须带列号，否则高亮永远不匹配（修过一次的坑）。

## 5. 当前交互约定（别改坏）

1. **顶部上一页 / 下一页**走 25 站算法链（`chainList()`），一律落到对方的演示页；第 25 站之后回首页；顶栏只有这一对翻页按钮。
2. **滚轮缩放**：鼠标在画布上滚动滚轮即缩放（每次 ±10%，50%–200%），以光标下的那一点为锚点 —— 监听挂在 `#canvas.__wheelZoom`（`{ passive: false }` + `preventDefault()`），先把光标位置换算成内容比例 `rx = (scrollLeft + dx) / scrollWidth`，`setZoom(v, anchor)` 在 `render()` + `centerOnArray()` 之后按同一比例回滚，所以放大缩小都是「光标底下不动」。同样处理触控板双指捏合。
3. 进关卡页先落到 `demo.html?l=aX&a=N`：自动演示 + 分段解说 + 操作条 + 缩放条；点「开始操作 →」才进 `aX.html?lab=1&a=N`。
3. 操作页右栏三组：**初始数组**（`n=` 输入框 4–64、随机/递增/全同、`应用数组`）、**操作队列**（多行 textarea、格式说明、上一步/执行/下一步、输出框）、**对比**。
4. 第一次点「执行」= 把多行载入成方框；之后再点 = 跑选中的那一格。执行完自动前进到下一格，但不自动跑。上一步/下一步只换选中。
5. 有预处理的算法，队列最前面有一格「预处理」；`应用数组` 只改数组、**不会**顺手建表（`S.cur` 停在 -1，画布上是「数组有值、结构空」）。
6. 底部时间轴只表示当前这一格：刻度点按段重建，换一格从 0 开始；`⏮ ⏭` 跳本格首尾，`‹ ›` / 方向键单帧，空格播放。
7. 缩放条 50%–200%（− / 滑杆 / +），算法页与演示页都有；缩放后自动把**数组那一行**滚到画布正中。
8. 演示页只自动播放，没有操作队列；方框只在操作页出现。

## 6. 最近一轮做了什么（本轮改动，尚未提交）

> 工作区 `git status`：`README.md`、`assets/algs-a.js`、`assets/core.js`、`assets/style.css` 四个文件已改未提交。
> 已提交的 head：`dd552ee`（「算法页缩放条、l/r 徽章随缩放不再错位、分块建块预处理」），仓库 https://github.com/cranenf/interval-lab

- **缩放重做**：CSS `zoom` 换成 `transform: scale()`。原因：`zoom` 的溢出不计入 `scrollHeight`（160% 时 scrollHeight 只有 680，实际内容 900 高），怎么滚都滚不到数组。新增 `centerOnArray()` 按 `.arraywrap .cell` 的包围盒居中。实测 160% dy=-6px、200% dy=-8px。
- **ST 表**：
  - `setRef` 补 `case 'st'`（之前写帧根本进不了模型）；
  - 建表前 `base.st.tab` 全是 `null`，格子显示「—」；
  - 建表每格发 `write` 帧并带 `focus:{l,r}`，先高亮原数组上它管的那一段，再把最值/和填进格子；
  - `renderSt` 改半透明填充 + 单独画右边界竖线（`.stln`，`left = x0 + i*cw + w`，zIndex 300+i），左右两条边都看得见。
- **操作队列**：把单条查询改成多行 + 方框执行（第 4.4 节）。删掉了 `#pre` 按钮、`preprocess()`、`buildSpan`、`execCmd()`、`finishRun()`。
- **离线算法**：`moRun` / `moMod` 开头补一条「离线：先排序…只是重排队列，不碰数组」的 note，让预处理段成立；`chairRun` 的 `ops.forEach` 开头加 `E.cur = oi`（否则 opd 回退会把段号对错，答案和命令行对不上）。
- **区间最大值 + 莫队**：`max` 不能像 `sum` 那样直接减（删掉的正好是最大值时，一个变量就卡住），所以 `moRun` 维护一张值域计数表 `cnt[v]` + `blkCnt[b]`，add/del O(1)、取最大值从最高非空块往下扫 O(√V)。值域范围按数据动态算（旧实现写死 `V=101`，数据超过 100 就会算错）。这一站因此改名为「莫队 + 值域分块」，画布上贴着数组的是位置块，上面一排是**按值画的计数节点**（上面是数、下面是出现次数；减到 0 节点消失，0→1 冒出新节点，删除最大值时从高往低找第一个还有数的节点）。
- **预设过滤**：`state_init` 先按当前算法 `cmds` 过滤 preset（例如主席树不再带 `m x y`）。
- **前缀和的控制范围方块**（b1.prefix）：`prefixRun` 的 `base.rows.items[0]` 带 `span:true`、`cells` 先填一列 `null`（预处理前 s[] 是空的）。`renderRows` 一进门就判断 `if (R.items[0] && R.items[0].span) { renderPrefix(...); return; }`，旧的行内 `.rng` 小字与 `.prefband` 条带代码已整段删除。`renderPrefix` 每个下标画一枚 `div.pnode`：`left = L.x0 + 2`、`width = Math.max(26, i * L.cw - 4)`（块有多宽就管多少个数，右端正好对齐 a[i] 的右边界）、`top = L.stTop + PREF_BADGE + (ids.length - 1 - ord) * PREF_PITCH`，最短的在最下面贴着数组、逐行叠成楼梯；宽度 ≥56 时块内右侧补 `<span class="prg">1..i</span>`。`s0` 是单独的 `.pbadge`（`顶部 = L.stTop + 2`），因为空前缀不覆盖任何元素。常量 `PREF_H = 20, PREF_PITCH = 24, PREF_BADGE = 22` 定义在 `core.js` 顶部 `fmt` 之后（漏写会直接 `ReferenceError` 让整页渲染中断）。`structBox` 的 rows span 分支必须是 `PREF_BADGE + (cnt0 - 1) * PREF_PITCH + PREF_H`（cnt0 = ceil(n / prefStep(n))），原来写 `k * 46` 会把阶梯压到数组上。**别改成量 `box.offsetTop/offsetHeight`**：`renderRows` 是在 `canvas.appendChild(struct)` 之前调用的，那时结构还没挂进文档，测出来全是 0。抽稀用 `prefStep(n)`（≤8 → 1、≤16 → 2、否则 ceil(n/8)），被高亮的格子强制补画；状态类 empty / path / read / write / hit 直接由 `hl['rows:0:' + i]` 叠上去。
- **队列方框点第二次就执行**（只对「预处理」）：`renderQueue` 的点击回调是 `var wasSel = (S.qsel === i), ranPre = seg.kind === 'pre' && S.preDone; qSelTo(i); if (wasSel && !ranPre && seg.kind === 'pre') execSelected();`。预处理默认就是选中态（`qsel = 0`、`cur = -1`），只靠 qSelTo 点它毫无反应。查询格不这么干——前面没跑完就跳过去会让 `preDone` 和画面状态对不上。

## 7. 已知取舍与踩过的坑（改之前先看这里）

**已修的硬 bug（别再引入）**
- `.cell` 曾是 `position:relative; flex:1`，被当流式块排成斜的一串 → 改 `position:absolute`。
- rows 视图的高亮 key 少了列号（`'rows:ri'` vs `'rows:ri:ci'`）→ 统一 `keyOf(t)`。
- 莫队按排序顺序作答，输出框曾显示"最后一条询问"的答案 → 用 `oi` 归位；`ansBy[q.oi]`。
- 分块 `pushBlock` 曾用 `write` 把块值刷成 0 → 改成 `tag` 帧（块标记清零不是写）。
- 主席树静默忽略 `m x y` 导致答案错 → `cmds` 收窄到 `['query','kth']`，并在算法里给 note 提示。

**当前仍存在的取舍**
- 带修莫队这类「修改行不产生独立段」的算法，方框只显示会出动画的操作 —— 输入框可能 4 行、方框只有 2 格。要修得给跳过型操作补 `oi` 段。
- 莫队的「预处理」段只有 note 帧，进度条 0 个刻度点（但执行完仍是 100%）。

- `.opq` 固定在画布右上角，放大滚动后可能盖住右上角内容（25 页实测无重叠，但 n=32 时要留意）。
- 缩放 < 100% 时是整组（结构 + 数组）居中，不是数组居中 —— 没有溢出，滚不动，属预期。
- 右栏 `#ops` 在 1440×900 下内容高约 833 / 可视 670，内部滚动。
- 页面说明弹窗只在操作页弹（`INTRO_KEY = 'interval-lab.intro.v2'`），演示页不弹。

## 8. 验证记录（本轮）

- 25 个算法页初始化：`方框数 == qlist 长度`、0 JS 异常；`S.cur = -1`（未预处理）。
- 执行链抽查：a1 分块查询 9 / 4 步、a1 暴力 9 / 8 步、a2 带修莫队 9 / 9 步、a3 懒线段树「区间加后查询」9 / 1 步、a4 主席树 `q 2 8 3` → 2（并且 `q 1 8` 会提示「这个算法不回答：…只回答第 k 小」）。
- 莫队重排：a1 的「莫队 + 值域分块」预处理前 `[q1,8, q2,5, q4,7]` → 预处理后 `[q2,5, q1,8, q4,7]`。
- 演示页 60 / 80 / 100 / 150 / 200% 下 l/r 徽章与格子中心偏差 0。
- ST 表：21 格 / 21 条右边线，边界误差 ≤1px；b1 ST 建表求和结果 `3 1 4 1 5 9 2 6 / 4 5 5 6 14 11 8 / 9 11 19 17 / 22 31` 正确。
- 视口 1440×900、1280×800、1100×760、900×800、700×820：无横向溢出（1100 以下进入纵向堆叠属既有响应式设计）。

## 9. 下一步可以做什么（可选，不是待办）

- 把「跳过型操作」也做成方框（补 `oi` 段），让输入行数与方框数一致。
- 对比面板目前只在右栏，可考虑与队列方框联动（每格显示各算法代价）。
- 队列支持拖拽排序 / 删除单行 / 保存到 localStorage。
- 把 `HANDOFF.md` 里的开发说明并进 README 的「开发」一节。

## 10. 约定与红线

- 纯静态：**不引入构建、不引入依赖、不用模板字符串**（老浏览器 / file:// 直开要能跑）。
- 回复与界面文案用简体中文；代码标识符、命令、日志保持原样。
- 未经明确要求**不要 git commit / push**；仓库 token 见对话记录，**不要写进任何文件**（仓库是 public）。
