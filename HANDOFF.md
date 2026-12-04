# 区间操作实验室 · 移交说明

> 给下一个接手的人 / 智能体：读完这一份就能接手。项目是纯静态站点，没有构建、没有依赖、没有后端，双击 `index.html` 就能跑。

## 1. 一句话目标

把「区间操作」讲清楚的**可视化教学站**：同一道题面下，用同一套帧回放引擎，把暴力 / 分块 / ST 表 / 线段树 / 树状数组 / 莫队 / 可持久化线段树等结构的执行过程逐步画出来，用「访问节点的次数」做统一口径比较代价。

内容主线是两棵对称的树（A 树区间最大、B 树区间和），每棵树四层：静态 → 单点改 → 区间加 → 版本维。页面按「问题树」由浅入深推进，全站只有一条 **26 站**的算法链，上一页 / 下一页就是沿这条链走。

## 2. 目录与文件（当前实际体量）

```
C:\Users\20401\Documents\deepseek-harness\default-workspace\interval-lab\
  index.html        3.7K   开场两幕（项目简介 → 班级平均分情景）
  demo.html         1.3K   独立演示页，?l=a1&a=0 指定关卡与算法
  a1.html … a4.html 各 0.8K  A 树四关（骨架，内容全在 levels.js）
  b1.html … b4.html 各 0.8K  B 树四关
  matrix.html       7.4K   13 个结构 × 6 项能力的适用矩阵
  terms.html        3.2K   七个术语
  about.html        3.1K   关于 / 实现方式 / 刻意不做
  assets/
    levels.js       35.8K  527 行  八关全部文案、伪代码、复杂度、指令集、预设操作、算法清单 + META 表
    algs-a.js       34.2K  743 行  A 树算法（含莫队 + 值域分块、带修莫队、主席树）
    algs-b.js        6.9K  169 行  B 树算法（前缀和、树状数组、双 BIT、b3 莫队反例）
    core.js         77.7K 1910 行  引擎：帧回放、渲染、操作队列、时间轴、缩放、演示页
    style.css       46.2K  652 行  设计系统、三栏布局、各视图、缩放与队列方框
  README.md         10.6K   74 行  面向使用者的说明（不是开发文档，改动后请同步）
  HANDOFF.md              本文件
```

HTML 骨架统一是：`#topbar` + `.layout > #guide + .stage(#stage-head + #canvas) + #ops` + `#timeline`，脚本顺序固定 `levels.js → algs-a.js → algs-b.js → core.js → Lab.boot('aX')`。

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

`Op` 形如 `{kind:'query'|'point'|'add', l, r, x, k}`（第 k 小在 parseCmd 里仍是 `kind:'query'` 且带 `k`）。

### 4.2 帧协议（全站唯一的「算法 → 界面」接口）

```js
type Ref = { view:'array'|'tree'|'block'|'bit'|'rows'|'st', id:number, c:number }
type Frame = {
  k: 'read'|'write'|'enter'|'leave'|'tag'|'branch'|'create'|'share'|'move'|'ptr'|'answer'|'note'|'var'|'ver',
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
- **标记永久化**（a4 可持久化线段树）：节点存 `mx`（含自己 tag、不含祖先）与 `tag`，整段覆盖只复制节点并 `mx+=x; tag+=x`，子节点不动；询问累加祖先 tag。原因是 pushdown 会污染共享的旧版本节点。

### 4.3 段（segment）模型 —— 操作队列的基础

`core.js` 里 `buildSegs()` 把整条帧序列切成「预处理 + 一条条操作」：

- `buildBounds(frames)` 给出 `[0, opBounds[0].start-1]` —— 预处理段；
- `opBounds(frames)` 优先按帧上的 `oi` 分组；没有 `oi` 时按 `opd` 标记回退分组（**这条回退路径会按顺序编号，跳过型算法会错位**，见第 7 节）。

预处理段要不要显示：`countVisits > 0`（真的建了东西）或算法在 `OFFLINE` 名单里（`{'a1.mo','a2.mo','b1.mo','b2.mo','b3.mo'}`，莫队的预处理不碰数组、只重排队列）。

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
- 颜色语义固定：蓝=读、橙=写、紫=tag、绿=命中、灰=未触及、虚线=共享、淡蓝=「经过」（`pathMap` 累积）。
- 路径染色 `pathMap(run)`：从当前段起点扫到 `cur`，把 `read/enter/leave/write/tag/share/create` 的 ref 记进 map，切指令时清空。
- `keyOf(t)` 生成 `'view:id[:c]'`，rows 视图必须带列号，否则高亮永远不匹配（修过一次的坑）。

## 5. 当前交互约定（别改坏）

1. **顶部上一页 / 下一页**走 26 站算法链（`chainList()`），一律落到对方的演示页；第 26 站之后回首页；顶栏只有这一对翻页按钮。
2. 进关卡页先落到 `demo.html?l=aX&a=N`：自动演示 + 分段解说 + 操作条 + 缩放条；点「开始操作 →」才进 `aX.html?lab=1&a=N`。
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
- `.opq` 固定在画布右上角，放大滚动后可能盖住右上角内容（26 页实测无重叠，但 n=32 时要留意）。
- 缩放 < 100% 时是整组（结构 + 数组）居中，不是数组居中 —— 没有溢出，滚不动，属预期。
- 右栏 `#ops` 在 1440×900 下内容高约 833 / 可视 670，内部滚动。
- 页面说明弹窗只在操作页弹（`INTRO_KEY = 'interval-lab.intro.v2'`），演示页不弹。

## 8. 验证记录（本轮）

- 26 个算法页初始化：`方框数 == qlist 长度`、0 JS 异常；`S.cur = -1`（未预处理）。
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
