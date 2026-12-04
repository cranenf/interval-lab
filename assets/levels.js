/* 八个关卡的内容：问题卡 / 讲解 / 伪代码 / 复杂度 / 坑 / 出口 / 算法 / 指令集 */
(function () {
  'use strict';
  window.LEVELS = {

    /* ================= A 树：区间最大 ================= */
    a1: {
      id: 'a1', def: 'a1.seg', tree: 'A', no: 1,
      short: '静态 · 区间最大',
      title: '数组不动，问一段里的最大值',
      lede: '全程没有修改，只有询问。看上去扫一遍就行，但五个结构的代价差了一个量级。',
      n: 8, sizes: [8, 16, 32],
      opKey: 'max', op2: '最大值',
      cmds: ['query'],
      data: [3, 1, 4, 1, 5, 9, 2, 6],
      preset: [{ kind: 'query', l: 1, r: 8 }, { kind: 'query', l: 2, r: 5 }, { kind: 'query', l: 4, r: 7 }],
      algos: [
    { key: 'a1.brute', struct: 'array', name: '暴力', note: '每次扫一遍' },
    { key: 'a1.block', struct: 'blocks', name: '分块', note: '整块 + 散块' },
    { key: 'a1.st', struct: 'st', name: 'ST 表', note: '两段重叠拼答案' },
    { key: 'a1.mo', struct: 'moblk', ptr: true, name: '莫队 + 值域分块', note: '离线排序；最大值靠值域计数维持' },
    { key: 'a1.seg', struct: 'tree', name: '线段树', note: 'O(log n) 拆分区间' }
  ],
      question: { op: '无，数组不变', input: 'a[1..n] 和若干 [l,r]', output: 'max(a[l..r])' },
      explains: [
        { text: '暴力：每个询问从头扫到尾，O(n)。n 变大时它一点也不会变聪明。', to: 'query' },
        { text: 'ST 表：先算好所有长度 2^k 的段的最大值，查询时用两段盖住 [l,r]。', to: 'build' },
        { text: '两段允许重叠，因为 max 重复算不影响结果——这叫「可重复贡献」。', to: 'query' },
        { text: '线段树：每个节点存自己区间的最大值，询问拆成 O(log n) 个节点。', to: 'query' },
        { text: '分块：整块直接取块内最大值，两端散块单独扫，O(√n)。', to: 'query' },
        { text: '莫队：把询问离线排序，让左右指针缓慢滑动，总移动量 O(n√n)。但 max 不像 sum 那样能直接减——删掉的正好是最大值时，一个变量就卡住了，所以这里再加一张值域计数表：每个出现过的数一个节点，节点上写着这个数、下面写着它在窗口里出现了几次；删到 0 节点就消失，从 0 变 1 就冒出一个新节点，删除最大值时从高往低找第一个还有数的值，O(√V) 找回新的最大值。', to: 'build' }
      ],
      code: [
        'query(u, l, r):',
        '  if [L[u], R[u]] ⊆ [l, r]:',
        '    return mx[u]',
        '  mid = (L[u] + R[u]) / 2',
        '  ans = -∞',
        '  if l ≤ mid: ans = max(ans, query(left, l, r))',
        '  if r > mid: ans = max(ans, query(right, l, r))',
        '  return ans'
      ],
      cx: [
        ['结构', '预处理', '单次询问', '带修改'],
        ['暴力', 'O(1)', 'O(n)', 'O(1) 改'],
        ['ST 表', 'O(n log n)', 'O(1)', 'O(n) 重建'],
        ['线段树', 'O(n)', 'O(log n)', 'O(log n)'],
        ['分块', 'O(n)', 'O(√n)', 'O(√n)'],
        ['莫队 + 值域分块', 'O(n√n) 总', '均摊 O(√n) + O(√V)', '不支持']
      ],
      pitfalls: [
        'ST 表的 k 是 floor(log2(len))，漏了这一步会把区间算短',
        '分块最后一块可能不满，循环边界要单独处理',
        '查询写成半开区间 [l,r) 却按闭区间取 max'
      ],
      exit: '数组只要改一个数，ST 表就得整体重建。'
    },

    a2: {
      id: 'a2', def: 'a2.seg', tree: 'A', no: 2,
      short: '单点修改 · 区间最大',
      title: '允许改一个数之后',
      lede: '一次修改会弄坏所有「事先算好」的东西。线段树只重算一条链，分块只重算一个块，莫队把修改当成第三维。',
      n: 8, sizes: [8, 16, 32],
      opKey: 'max', op2: '最大值',
      cmds: ['query', 'point'],
      data: [3, 1, 4, 1, 5, 9, 2, 6],
      preset: [{ kind: 'point', l: 4, x: 8 }, { kind: 'query', l: 1, r: 8 }, { kind: 'point', l: 2, x: 0 }, { kind: 'query', l: 2, r: 5 }],
      algos: [
    { key: 'a2.block', struct: 'blocks', name: '分块', note: '只重算一个块' },
    { key: 'a2.mo', struct: 'moblk', ptr: true, name: '带修莫队', note: 'L / R / T 三指针' },
    { key: 'a2.seg', struct: 'tree', name: '线段树', note: '只重算一条链' }
  ],
      question: { op: 'm x y 单点修改', input: 'a[1..n]，修改与询问交替', output: '每次询问的 max' },
      explains: [
        { text: '线段树：改 a[x] 只影响根到叶子的那一条链，O(log n) 个节点。', to: 'update' },
        { text: '分块：只重算 x 所在的那一个块，代码比线段树短，代价 O(√n)。', to: 'update' },
        { text: '带修莫队：把「第几次修改」当作时间维 T，询问按 (l, r, t) 三维排序。', to: 'build' },
        { text: 'T 往前就执行修改，T 往后就撤销修改——所以修改必须可逆。', to: 'update' },
        { text: '三个指针各走 O(n^(2/3))，总代价 O(n^(5/3))，是唯一能把修改一起离线的写法。', to: 'query' }
      ],
      code: [
        'sort(询问 by (l/B, r/B, t))',
        'while (T < q.t) apply(++T)',
        'while (T > q.t) undo(T--)',
        'while (L > q.l) add(--L)',
        'while (R < q.r) add(++R)',
        'while (L < q.l) del(L++)',
        'while (R > q.r) del(R--)'
      ],
      cx: [
        ['结构', '修改', '询问', '备注'],
        ['线段树', 'O(log n)', 'O(log n)', '标记不用下传'],
        ['分块', 'O(√n)', 'O(√n)', '块大小取 √n'],
        ['带修莫队', 'O(1) 执行', '均摊 O(n^(2/3))', '离线，块取 n^(2/3)']
      ],
      pitfalls: [
        '撤销修改时忘了把值改回去',
        '带修莫队的块大小取 n^(2/3)，不是 √n',
        '线段树先回溯再改值，父节点就会算错'
      ],
      exit: '如果一次要加的是整整一段，而不是一个点？'
    },

    a3: {
      id: 'a3', def: 'a3.lazy', tree: 'A', no: 3,
      short: '区间加 · 区间最大',
      title: '区间加、区间最大：懒标记',
      lede: '一次区间加会碰到 O(n) 个元素，但真正需要「记住」的可能只有 O(log n) 个节点。',
      n: 8, sizes: [8, 16, 32],
      opKey: 'max', op2: '最大值',
      cmds: ['query', 'add'],
      data: [3, 1, 4, 1, 5, 9, 2, 6],
      preset: [{ kind: 'add', l: 2, r: 5, x: 3 }, { kind: 'query', l: 1, r: 8 }, { kind: 'add', l: 1, r: 3, x: -2 }, { kind: 'query', l: 2, r: 6 }],
      algos: [
    { key: 'a3.block', struct: 'blocks', name: '分块 + 块标记', note: '同一个思想的粗粒度版' },
    { key: 'a3.lazy', struct: 'tree', name: '懒标记线段树', note: '整段打标，用时不推' }
  ],
      question: { op: 'm l r x 区间加法', input: 'a[1..n]，加法与询问交替', output: '每次询问的 max' },
      explains: [
        { text: '整段被覆盖时不必往下走：把 +x 记在这个节点上，子树一个都不动。', to: 'update' },
        { text: '节点的 mx 已经含了它自己的标记，查询时再把沿途祖先的标记累加进来。', to: 'update' },
        { text: '什么时候下传？只有「只覆盖一部分」时才 pushdown，先推给孩子再递归。', to: 'update' },
        { text: '区间最大：mx += x；区间和：sum += x·len。同一个骨架，只换聚合方式。', to: 'query' },
        { text: '分块是同一思想的粗粒度版：整块打 tag，散块暴力改。', to: 'query' }
      ],
      code: [
        'update(u, l, r, x):',
        '  if [L,R] ⊆ [l,r]:',
        '    mx[u] += x; tag[u] += x',
        '    return',
        '  pushdown(u)',
        '  if l ≤ mid: update(left, l, r, x)',
        '  if r > mid: update(right, l, r, x)',
        '  mx[u] = max(mx[left], mx[right])'
      ],
      cx: [
        ['结构', '区间加', '区间询问', '备注'],
        ['暴力', 'O(n)', 'O(n)', '基线'],
        ['懒标记线段树', 'O(log n)', 'O(log n)', '标记可叠加'],
        ['分块 + tag', 'O(√n)', 'O(√n)', '整块打标']
      ],
      pitfalls: [
        '区间和写成 mx += x，忘了乘区间长度',
        'pushdown 之后忘了把父节点标记清零',
        '查询时没有把祖先的 tag 带下来'
      ],
      exit: '如果还要能回到任意历史版本呢？'
    },

    a4: {
      id: 'a4', def: 'a4.persist', tree: 'A', no: 4,
      short: '版本 · 可持久化',
      title: '把版本本身变成一维',
      lede: '单点修改只影响一条链。复制这条链、其余指针直接共享旧节点，就得到不会互相污染的版本树。',
      n: 8, sizes: [8, 16],
      opKey: 'max', op2: '最大值',
      cmds: ['point', 'query', 'kth'],
      data: [3, 1, 4, 1, 5, 9, 2, 6],
      preset: [{ kind: 'point', l: 3, x: 9 }, { kind: 'query', ver: 2, l: 1, r: 3 }, { kind: 'query', ver: 1, l: 1, r: 3 }, { kind: 'query', l: 2, r: 8, k: 3 }],
      algos: [
    { key: 'a4.persist', struct: 'tree', name: '可持久化线段树', note: '下标域，路径复制' },
    { key: 'a4.chair', struct: 'tree', name: '主席树', note: '值域，前缀版本相减' }
  ],
      question: { op: 'm x y 单点修改 / q x l r 查第 x 个版本 / q l r k 第 k 小', input: 'a[1..n]，多个版本', output: '某版本的最大值 / 区间第 k 小' },
      explains: [
        { text: '单点改只碰根到叶子的一条链，复制这条链上的 log n 个节点就够了。', to: 'update' },
        { text: '没被碰到的子树直接指向旧版本的节点（虚线），新旧版本共享它们。', to: 'update' },
        { text: '所以绝不能 pushdown：那会改到共享节点，历史版本就被污染了。', to: 'build' },
        { text: '换成「标记永久化」：mx 含自己的 tag 不含祖先，查询时累加祖先 tag。', to: 'query' },
        { text: '把下标域换成值域，每个前缀建一个版本——这就是主席树。', to: 'build' },
        { text: '两个版本相减得到这段区间的计数分布，往下走就能找到第 k 小。', to: 'query' }
      ],
      code: [
        'update(prev, i, x):',
        '  u = 复制(prev)',
        '  if 叶子: mx[u] = x; return u',
        '  if i ≤ mid:',
        '    lc[u] = update(lc[prev], i, x)',
        '  else:',
        '    rc[u] = update(rc[prev], i, x)',
        '  mx[u] = max(mx[lc[u]], mx[rc[u]])',
        '  return u'
      ],
      cx: [
        ['结构', '修改', '询问', '空间'],
        ['普通线段树', 'O(log n)', 'O(log n)', 'O(n)'],
        ['可持久化', 'O(log n)', 'O(log n)', 'O((n+m) log n)'],
        ['主席树（第 k 小）', '建 n 个版本', 'O(log n)', 'O(n log V)']
      ],
      pitfalls: [
        'pushdown 污染共享节点，历史版本全错',
        '复制节点时漏了指向未改子树的指针，新版本会丢一半数据',
        '主席树的版本是「前缀」，不是「区间」，相减才有意义'
      ],
      exit: '同样的引擎，换成「和」就是 B4。'
    },

    /* ================= B 树：区间和 ================= */
    b1: {
      id: 'b1', def: 'b1.prefix', tree: 'B', no: 1,
      short: '静态 · 区间和',
      title: '把 max 换成 sum，最漂亮的结构塌了',
      lede: 'B 树只讲与 A 树的差异。第一处差异就很大：ST 表在这里不能再用两段重叠。',
      n: 8, sizes: [8, 16, 32],
      opKey: 'sum', op2: '区间和',
      cmds: ['query'],
      data: [3, 1, 4, 1, 5, 9, 2, 6],
      preset: [{ kind: 'query', l: 1, r: 8 }, { kind: 'query', l: 2, r: 5 }, { kind: 'query', l: 4, r: 7 }],
      algos: [
    { key: 'b1.prefix', struct: 'rows', name: '前缀和', note: 'O(1) 询问' },
    { key: 'b1.block', struct: 'blocks', name: '分块', note: '整块加和' },
    { key: 'b1.mo', struct: 'moblk', ptr: true, name: '普通莫队', note: '比 max 简单' },
    { key: 'b1.seg', struct: 'tree', name: '线段树', note: '和 A1 同一份代码' },
    { key: 'b1.st', struct: 'st', name: 'ST 表为什么失效', note: '只能切成不重叠的段' }
  ],
      question: { op: '无，数组不变', input: 'a[1..n] 和若干 [l,r]', output: 'a[l] + … + a[r]' },
      explains: [
        { text: '前缀和：s[i] = s[i-1] + a[i]，区间和 = s[r] − s[l-1]，O(1)。', to: 'build' },
        { text: 'ST 表在这里失效：两段重叠会把中间那段算两次，和不能重复贡献。', to: 'query' },
        { text: 'sum 版 ST 表只能把区间切成若干不重叠的 2^k 段拼接，退化到 O(log n)。', to: 'query' },
        { text: '线段树和分块照旧，只是合并从 max 换成 +。', to: 'query' },
        { text: '莫队反而更简单：只需要加减，不需要值域分块维护最大值。', to: 'build' }
      ],
      code: [
        's[0] = 0',
        'for i = 1..n:',
        '  s[i] = s[i-1] + a[i]',
        'query(l, r):',
        '  return s[r] - s[l-1]'
      ],
      cx: [
        ['结构', '预处理', '单次询问', '带修改'],
        ['前缀和', 'O(n)', 'O(1)', 'O(n) 重算'],
        ['ST 表（sum）', 'O(n log n)', 'O(log n)', 'O(n) 重建'],
        ['线段树', 'O(n)', 'O(log n)', 'O(log n)'],
        ['分块', 'O(n)', 'O(√n)', 'O(√n)'],
        ['普通莫队', 'O(n√n) 总', '均摊 O(√n)', '不支持']
      ],
      pitfalls: [
        '前缀和数组 s 从 0 开始，a 从 1 开始，差一位就全错',
        '把 max 版 ST 表直接改成 +，区间会被算重',
        '区间和可能很大，注意用合适的数据类型'
      ],
      exit: '改一个数，前缀和后面一整片都要重算。'
    },

    b2: {
      id: 'b2', def: 'b2.bit', tree: 'B', no: 2,
      short: '单点改 · 区间和',
      title: '树状数组：只在 B 树出现',
      lede: '它比线段树短、比线段树快，但它做不了 A 树的题——因为最大值没有逆运算。',
      n: 8, sizes: [8, 16, 32],
      opKey: 'sum', op2: '区间和',
      cmds: ['query', 'point'],
      data: [3, 1, 4, 1, 5, 9, 2, 6],
      preset: [{ kind: 'point', l: 4, x: 8 }, { kind: 'query', l: 1, r: 8 }, { kind: 'point', l: 2, x: 0 }, { kind: 'query', l: 2, r: 5 }],
      algos: [
    { key: 'b2.block', struct: 'blocks', name: '分块', note: '对照' },
    { key: 'b2.mo', struct: 'moblk', ptr: true, name: '带修莫队', note: '离线处理修改' },
    { key: 'b2.seg', struct: 'tree', name: '线段树', note: '对照' },
    { key: 'b2.bit', struct: 'bit', name: '树状数组', note: 'lowbit 跳跳跳' }
  ],
      question: { op: 'm x y 单点修改', input: 'a[1..n]，修改与询问交替', output: '每次询问的区间和' },
      explains: [
        { text: 'b[i] 管的是 (i − lowbit(i), i] 这一段的和，这个管辖范围是全站最关键的一张图。', to: 'build' },
        { text: '单点改：i += lowbit(i) 往上跳，只碰 O(log n) 个格子。', to: 'update' },
        { text: '前缀和：i −= lowbit(i) 往下跳，同样 O(log n)。', to: 'query' },
        { text: '区间和 = prefix(r) − prefix(l-1)，减法成立是因为「和」可减。', to: 'query' },
        { text: '最大值没有逆运算，减不回去——这正是 A 树里没有树状数组的原因。', to: 'query' }
      ],
      code: [
        'add(i, x):',
        '  while i ≤ n:',
        '    b[i] += x; i += i & -i',
        'sum(i):',
        '  s = 0',
        '  while i > 0:',
        '    s += b[i]; i -= i & -i',
        'range(l, r) = sum(r) - sum(l-1)'
      ],
      cx: [
        ['结构', '修改', '前缀和', '限制'],
        ['树状数组', 'O(log n)', 'O(log n)', '运算要可减'],
        ['线段树', 'O(log n)', 'O(log n)', '无'],
        ['分块', 'O(√n)', 'O(√n)', '无']
      ],
      pitfalls: [
        'i += i & -i 写成 i++，直接退化成 O(n)',
        'lowbit(0) = 0，i = 0 时死循环',
        '区间和忘了一次前缀和，只写了 sum(r)'
      ],
      exit: '如果既要区间加、又要区间和？'
    },

    b3: {
      id: 'b3', def: 'b3.dbit', tree: 'B', no: 3,
      short: '区间加 · 区间和',
      title: '差分 + 双 BIT',
      lede: '区间加本来要碰 O(n) 个数，用差分之后只碰两个；代价是「求和」要再推一层公式。',
      n: 8, sizes: [8, 16],
      opKey: 'sum', op2: '区间和',
      cmds: ['query', 'add'],
      data: [3, 1, 4, 1, 5, 9, 2, 6],
      preset: [{ kind: 'add', l: 2, r: 5, x: 3 }, { kind: 'query', l: 1, r: 8 }, { kind: 'add', l: 1, r: 3, x: -2 }, { kind: 'query', l: 2, r: 6 }],
      algos: [
    { key: 'b3.block', struct: 'blocks', name: '分块 + 块标记', note: '同 A3' },
    { key: 'b3.mo', struct: 'moblk', ptr: true, name: '普通莫队', note: '假设数组不动，区间加一来就崩' },
    { key: 'b3.dbit', struct: 'rows', name: '差分 + 双 BIT', note: '两个树状数组' },
    { key: 'b3.lazy', struct: 'tree', name: '懒标记线段树', note: '同 A3' }
  ],
      question: { op: 'm l r x 区间加法', input: 'a[1..n]，加法与询问交替', output: '每次询问的区间和' },
      explains: [
        { text: '差分 d[i] = a[i] − a[i-1]：区间加变成 d[l] += x、d[r+1] −= x 两个点。', to: 'update' },
        { text: '但要求 Σa，而 a[i] = Σ_{j≤i} d[j]，一次询问里套着一次求和。', to: 'query' },
        { text: '交换求和顺序：Σ_{i≤x} a[i] = (x+1)·Σd[j] − Σ j·d[j]。', to: 'query' },
        { text: '于是要两个树状数组：BIT1 存 d，BIT2 存 j·d。', to: 'build' },
        { text: '区间加仍然只改两个位置，每个位置更新两个 BIT，O(log n)。', to: 'update' }
      ],
      code: [
        'sum(1..x) = (x+1)·S1(x) − S2(x)',
        '  S1 = Σ d[j],  S2 = Σ j·d[j]',
        'rangeSum(l, r) = sum(1..r) − sum(1..l-1)',
        'add(l, r, x):',
        '  d[l]   += x   → S1 += x,   S2 += l·x',
        '  d[r+1] -= x   → S1 -= x,   S2 -= (r+1)·x'
      ],
      cx: [
        ['结构', '区间加', '区间和', '备注'],
        ['差分（只查单点）', 'O(1)', 'O(1) 单点', 'a[i] = 前缀和'],
        ['差分 + 双 BIT', 'O(log n)', 'O(log n)', '两个树状数组'],
        ['懒标记线段树', 'O(log n)', 'O(log n)', '一个结构搞定']
      ],
      pitfalls: [
        'BIT2 存 i·d[i] 还是 (i−1)·d[i]，公式必须和它对应',
        'r + 1 > n 时不要再更新，越界会算错',
        '差分还原时忘了先求前缀和'
      ],
      exit: 'B4 没有新结构，只是把 A4 的引擎搬过来。'
    },

    b4: {
      id: 'b4', def: 'b4.persist', tree: 'B', no: 4,
      short: '版本 · 区间和',
      title: '可持久化：只换个合并函数',
      lede: '同一条路径复制，同一个标记永久化，只把 max 换成 +。这一步走通，说明你抓住的是引擎而不是套路。',
      n: 8, sizes: [8, 16],
      opKey: 'sum', op2: '区间和',
      cmds: ['query', 'point'],
      data: [3, 1, 4, 1, 5, 9, 2, 6],
      preset: [{ kind: 'point', l: 3, x: 9 }, { kind: 'query', ver: 2, l: 1, r: 8 }, { kind: 'point', l: 5, x: 0 }, { kind: 'query', ver: 1, l: 2, r: 6 }],
      algos: [
    { key: 'b4.persist', struct: 'tree', name: '可持久化线段树', note: 'comb 换成 +' }
  ],
      question: { op: 'm x y 单点修改 / q x l r 查第 x 个版本', input: 'a[1..n]，多个版本', output: '某版本上的区间和' },
      explains: [
        { text: '路径复制、共享子树、标记永久化，三件事一个都不用改。', to: 'update' },
        { text: '只有合并方式变了：max(a,b) 变成 a+b。', to: 'query' },
        { text: '若还要 pushdown，就必须复制整棵子树，可持久化就失去意义。', to: 'build' }
      ],
      code: [
        'mx[u] = max(mx[lc], mx[rc])   // A 树',
        'sum[u] = sum[lc] + sum[rc]    // B 树',
        '其余代码完全相同'
      ],
      cx: [
        ['结构', '修改', '询问', '空间'],
        ['可持久化（sum）', 'O(log n)', 'O(log n)', 'O((n+m) log n)']
      ],
      pitfalls: [
        '求和时区间长度要跟着走，不能只加节点值',
        '版本号别和下标的含义搞混'
      ],
      exit: '回首页看算法适用矩阵：每个结构为什么只能做某些题。'
    }
  };

  /* ---------- 每个算法自己的伪代码与复杂度：逐个展开时只显示当前这一个 ---------- */
  var META = {
    'a1.brute': {
      demo: {"d":[4,9,2,7,5,1],"ops":["q 2,5"],"s":[["query","从 L 走到 R，一个一个看，不借任何结构。"],["answer","扫完 4 个数才有答案：一次询问 O(n)。"]]},
      code: ['query(l, r):', '  best = −∞; for i = l..r: best = max(best, a[i])', '  return best'],
      cx: ['—', 'O(n)']
    },
    'a1.st': {
      demo: {"d":[4,9,2,7,5,1],"ops":["q 2,5"],"s":[["build","先把长度 2^k 的区间最值全算出来，存成一张表。"],["query","任意区间用两段 2^k 的块拼起来，取较大者。"],["answer","预处理 O(n log n)，之后每次询问 O(1)。"]]},
      code: ['build(): st[k][i] = max(a[i .. i+2^k−1])', '  st[0][i] = a[i]', '  st[k][i] = max(st[k−1][i], st[k−1][i+2^(k−1)])', 'query(l, r): k = ⌊log2(r−l+1)⌋; return max(st[k][l], st[k][r−2^k+1])'],
      cx: ['O(n log n)', 'O(1)']
    },
    'a1.seg': {
      demo: {"d":[4,9,2,7,5,1],"ops":["q 2,5"],"s":[["build","把数组对半分下去，每个节点记住自己那一段的最大值。"],["query","一次询问被拆成 O(log n) 个整段，取它们的最值。"],["answer","答案就是这些整段里的最大者。"]]},
      code: ['query(u, l, r, ql, qr):', '  if ql ≤ l && r ≤ qr: return mx[u]', '  mid = (l+r)>>1; ans = −∞', '  if ql ≤ mid: ans = max(ans, query(2u, l, mid))', '  if qr > mid: ans = max(ans, query(2u+1, mid+1, r))', '  return ans', '', 'build(u, l, r):', '  mx[u] = max(mx[2u], mx[2u+1])'],
      cx: ['O(n)', 'O(log n)']
    },
    'a1.block': {
      demo: {"d":[4,9,2,7,5,1],"ops":["q 2,5"],"s":[["build","把数组切成 √n 块，每块先算好自己的最大值。"],["query","整块直接读块值，两端的零散元素单独扫。"],["answer","整块 O(1) + 散块 O(√n) = O(√n)。"]]},
      code: ['query(l, r): 整块用块最大值，散块逐个看', '  for 整块 b: ans = max(ans, mx[b])', '  for 散块 i: ans = max(ans, a[i])', '  return ans'],
      cx: ['O(n)', 'O(√n)']
    },
    'a1.mo': {
      demo: {"d":[4,9,2,7,5,1],"ops":["q 2,5","q 1,6"],"s":[["build","离线：先把这些询问按 (⌊l/√n⌋, r) 排好序，再让 L / R 一路滑过去。"],["query","窗口每进一个数，对应数字的节点就 +1；出一个就 −1，减到 0 节点消失，0→1 时冒出新节点。"],["end","删掉的正好是最大值时，从最高非空值域块往下找，O(√V) 找回次大值。"]]},
      code: ['把询问按 (l/√n, r) 排序，离线回答', 'add(i): cnt[a[i]]++；0→1 时新建一个值节点', 'del(i): cnt[a[i]]--；减到 0 时删掉这个值节点', 'answer[q] = 最高的非空值节点；删的是它就从高往低找下一个'],
      cx: ['O(q log q)', 'O(1) 均摊 + O(√V) 取最值']
    },
    'a2.seg': {
      demo: {"d":[4,9,2,7,5,1],"ops":["q 1,6","m 3,9","q 2,4"],"s":[["build","先建树：每个节点是它那一段的最大值。"],["update","单点改只动根到叶子的一条链，沿路重算祖先。"],["query","其他节点一动不动，询问照旧 O(log n)。"]]},
      code: ['update(u, l, r, i, x):', '  if l == r: mx[u] = x; return', '  mid = (l+r)>>1', '  if i ≤ mid: update(2u, l, mid, i, x)', '  else: update(2u+1, mid+1, r, i, x)', '  mx[u] = max(mx[2u], mx[2u+1])', '', 'query(u, l, r, ql, qr):', '  if 完全覆盖: return mx[u]', '  mid = (l+r)>>1', '  ans = −∞', '  if ql ≤ mid: ans = max(ans, query(左))', '  if qr > mid: ans = max(ans, query(右))', '  return ans'],
      cx: ['O(n)', 'O(log n)']
    },
    'a2.block': {
      demo: {"d":[4,9,2,7,5,1],"ops":["q 1,6","m 3,9","q 2,4"],"s":[["build","先分块，算出每块的最大值。"],["update","点改后只需重算这一块的块值。"],["query","询问还是整块读块值、散块扫元素。"]]},
      code: ['update(i, x): a[i] = x; 重算所在块的最大值', 'query(l, r):', '  整块 → ans = max(ans, mx[b])', '  散块 → ans = max(ans, a[i])；return ans'],
      cx: ['O(n)', 'O(√n)']
    },
    'a2.mo': {
      demo: {"d":[4,9,2,7,5,1],"ops":["m 2,8","q 1,6","q 3,6"],"s":[["query","带修莫队多一个时间指针 T，把修改也排进顺序里。"],["end","L、R 管区间，T 管把数组拨到哪个版本。"]]},
      code: ['询问带上「时间」t：排序 by (l/√n, r/√n, t)', '维护 L、R、T 三个指针', '改时间：应用/撤销一次修改', '移动 L/R：加入/删除元素', '到达询问的 (L,R,T) 后取当前最值', 'answer[q] = 当前最值'],
      cx: ['O(n^(5/3)) 总', 'O(n^(2/3)) 均摊']
    },
    'a3.lazy': {
      demo: {"d":[5,3,8,2,6,4],"ops":["m 1,4,10","q 2,5"],"s":[["update","整段被覆盖时不再往下走，只在这个节点打一个 tag。"],["query","往下问的时候把 tag 累加下来，答案照样正确。"],["answer","区间加和询问都保持 O(log n)。"]]},
      code: ['add(u, l, r, ql, qr, x):', '  if 完全覆盖:', '    mx[u] += x; tag[u] += x; return', '  pushdown(u)', '  mid = (l+r)>>1', '  if ql ≤ mid: add(左)', '  if qr > mid: add(右)', '  mx[u] = max(mx[2u], mx[2u+1])', '', 'pushdown(u): 儿子 mx += tag；儿子 tag += tag；tag[u] = 0', '', 'query(u, l, r, ql, qr):', '  if 完全覆盖: return mx[u]', '  pushdown(u); 递归左右取 max', '  return ans'],
      cx: ['O(n)', 'O(log n)']
    },
    'a3.block': {
      demo: {"d":[5,3,8,2,6,4],"ops":["m 1,4,10","q 2,5"],"s":[["update","整块加只记块 tag，散块老实加到每个元素。"],["query","块值 = 块内最大 + tag，读的时候把 tag 加上。"],["answer","O(√n) 完成一次区间加或询问。"]]},
      code: ['add(l, r, x):', '  for 整块 b: tag[b] += x（块最大值也 += x）', '  for 散块 i: a[i] += x; 重算 mx[b]', 'query(l, r):', '  ans = −∞', '  for 整块 b: ans = max(ans, mx[b] + tag[b])', '  for 散块 i: ans = max(ans, a[i] + tag[块(i)])', '  return ans', '  （tag 不往下发，问的时候记得加回来）'],
      cx: ['O(n)', 'O(√n)']
    },
    'a4.persist': {
      demo: {"d":[8,3,6,1,7,2],"ops":["m 3,9","q 1,6"],"s":[["update","一次修改只复制一条链，其余节点和旧版本共用。"],["query","新版本有了新根，旧版本原封不动还在。"],["answer","不 pushdown、标记永久化，历史版本才不会被污染。"]]},
      code: ['update(prev, i, x):', '  u = 复制(prev)   ← 只有这条链上的节点是新的', '  if 叶子: mx[u] = x; return u', '  if i ≤ mid: lc[u] = update(lc[prev], i, x)', '  else:       rc[u] = update(rc[prev], i, x)', '  mx[u] = max(mx[lc[u]], mx[rc[u]])   ← 绝不 pushdown', '  return u', '', 'query(u, l, r, ql, qr): 完全覆盖返回 mx[u] + 祖先 tag 之和'],
      cmds: ['point', 'query'],
      vers: 1,
      cx: ['O(n log n) 建 v1', 'O(log n) 每版本']
    },
    'a4.chair': {
      demo: {"d":[8,3,6,1,7,2],"ops":["q 1,6,3"],"s":[["build","主席树 = 可持久化线段树，但下标域换成值域。"],["query","第 i 个版本 = 前 i 个数各插一次，节点记的是个数。"],["answer","比较两个版本左儿子的个数差，决定往左还是往右。"]]},
      cmds: ['query', 'kth'],
      code: ['build(): 值域线段树，节点存这个值域里的数字个数', '插入(prev, x): 复制一条链，链上每个 cnt + 1', '  版本 v[i] = 插入(v[i−1], a[i])', '', 'kth(l, r, k): a = v[l−1], b = v[r]', '  左半边个数 = cnt[lc[b]] − cnt[lc[a]]', '  if k ≤ 左个数: 两边一起往左走', '  else: k −= 左个数; 两边一起往右走', '  走到叶子，值域下标就是答案', '  return 值域[下标]'],
      cx: ['O(n log n)', 'O(log n) 每次']
    },
    'b1.prefix': {
      demo: {"d":[4,9,2,7,5,1],"ops":["q 2,5"],"s":[["build","前缀和：s[i] = a[1] + … + a[i]，一次预处理好。"],["answer","区间和 = s[r] − s[l−1]，两次减法，O(1)。"]]},
      code: ['build(): s[0] = 0; s[i] = s[i−1] + a[i]', 'query(l, r):', '  return s[r] − s[l−1]'],
      cx: ['O(n)', 'O(1)']
    },
    'b1.st': {
      demo: {"d":[4,9,2,7,5,1],"ops":["q 2,5"],"s":[["build","ST 表存的是长度 2^k 的区间和。"],["query","和不能重叠着拼，只能拆成 O(log n) 段不重叠的块。"],["answer","于是 ST 表在\"和\"上退化成 O(log n)。"]]},
      code: ['build(): st[k][i] = a[i .. i+2^k−1] 的和', '  st[0][i] = a[i]', '  st[k][i] = st[k−1][i] + st[k−1][i+2^(k−1)]', '', 'query(l, r): 和不能重复贡献，只能一段段拼', '  从 l 开始每次跳最长的 2^k 段，累加，直到 l > r'],
      cx: ['O(n log n)', 'O(log n) 多段拼接']
    },
    'b1.seg': {
      demo: {"d":[4,9,2,7,5,1],"ops":["q 2,5"],"s":[["build","同一棵线段树，只把 max 换成 +。"],["query","一次询问拆成 O(log n) 个整段相加。"],["answer","O(log n)，和\"最大\"那棵树一模一样。"]]},
      code: ['query(u, l, r, ql, qr):', '  if ql ≤ l && r ≤ qr: return sum[u]', '  mid = (l+r)>>1; ans = 0', '  if ql ≤ mid: ans += query(2u, l, mid)', '  if qr > mid: ans += query(2u+1, mid+1, r)', '  return ans', '', 'build(u, l, r):', '  sum[u] = sum[2u] + sum[2u+1]'],
      cx: ['O(n)', 'O(log n)']
    },
    'b1.block': {
      demo: {"d":[4,9,2,7,5,1],"ops":["q 2,5"],"s":[["build","分块求和：每块记自己那一块的和。"],["query","整块直接加块和，散块逐个加。"],["answer","O(√n)。"]]},
      code: ['query(l, r): 整块用块和，散块逐个加', '  for 整块 b: ans += sm[b]', '  for 散块 i: ans += a[i]', '  return ans'],
      cx: ['O(n)', 'O(√n)']
    },
    'b1.mo': {
      demo: {"d":[4,9,2,7,5,1],"ops":["q 2,5","q 1,6"],"s":[["query","莫队维护\"当前窗口的和\"，指针滑动时加/减一个元素。"],["end","和是可减的，所以莫队在 B 树里反而更简单。"]]},
      code: ['把询问按 (l/√n, r) 排序，离线回答', 'while 当前区间 ≠ 目标区间: 移动端点，加入/删除元素', 'answer[q] = 当前区间和'],
      cx: ['O(q log q)', 'O(1) 均摊']
    },
    'b2.bit': {
      demo: {"d":[4,9,2,7,5,1],"ops":["m 3,9","q 1,6"],"s":[["build","树状数组：t[i] 管辖 (i − lowbit(i), i] 这一段。"],["update","单点改沿 i += lowbit(i) 往上跳，改 O(log n) 个格子。"],["query","前缀和沿 i −= lowbit(i) 往下跳，加 O(log n) 个格子。"]]},
      code: ['add(i, x): while i ≤ n: t[i] += x; i += i & −i', '', 'sum(i): 前缀和', '  s = 0', '  while i > 0: s += t[i]; i −= i & −i', '  return s', 'query(l, r): return sum(r) − sum(l−1)', '', '单点改：add(i, x − a[i])，然后 a[i] = x', '', 't[i] 管辖 (i − lowbit(i), i] 这一段'],
      cx: ['O(n)', 'O(log n)']
    },
    'b2.seg': {
      demo: {"d":[4,9,2,7,5,1],"ops":["m 3,9","q 1,6"],"s":[["build","线段树存和：每个节点是这一段的元素之和。"],["update","点改后沿链把每个祖先的和重算。"],["answer","更新与询问都是 O(log n)。"]]},
      code: ['update(u, l, r, i, x):', '  if l == r: sum[u] = x; return', '  mid = (l+r)>>1', '  if i ≤ mid: update(2u, l, mid, i, x)', '  else: update(2u+1, mid+1, r, i, x)', '  sum[u] = sum[2u] + sum[2u+1]', '', 'query(u, l, r, ql, qr):', '  if 完全覆盖: return sum[u]', '  mid = (l+r)>>1', '  ans = 0', '  if ql ≤ mid: ans += query(左)', '  if qr > mid: ans += query(右)', '  return ans'],
      cx: ['O(n)', 'O(log n)']
    },
    'b2.block': {
      demo: {"d":[4,9,2,7,5,1],"ops":["m 3,9","q 1,6"],"s":[["build","分块：每块记块和。"],["update","点改只重算这一块的块和。"],["answer","O(√n)。"]]},
      code: ['update(i, x): a[i] = x; 重算所在块的和', 'query(l, r):', '  整块 → ans += sm[b]', '  散块 → ans += a[i]；return ans'],
      cx: ['O(n)', 'O(√n)']
    },
    'b2.mo': {
      demo: {"d":[4,9,2,7,5,1],"ops":["m 3,9","q 1,6"],"s":[["query","带修莫队：T 指针把数组拨到该版本，L、R 统计区间和。"],["end","三个指针一起动，总代价 O(n^(5/3))。"]]},
      code: ['询问带上时间 t：排序 by (l/√n, r/√n, t)', '维护 L、R、T 三个指针', '改时间：应用/撤销一次修改', '移动 L/R：加入/删除元素', '到达询问的 (L,R,T) 后取当前区间和', 'answer[q] = 当前和'],
      cx: ['O(n^(5/3)) 总', 'O(n^(2/3)) 均摊']
    },
    'b3.dbit': {
      demo: {"d":[5,3,8,2,6,4],"ops":["m 2,5,7","q 1,6"],"s":[["update","先差分：区间加 [l,r] += x 变成两个点改。"],["query","两个树状数组维护 Σd[i] 与 Σ i·d[i]。"],["answer","前缀和 = (p+1)·Σd[i] − Σ i·d[i]，两次前缀和相减得区间和。"]]},
      code: ['d[i] = a[i] − a[i−1]（差分）', '', '区间加 [l,r] += x  →  d[l] += x, d[r+1] −= x', '', '前缀和 a[1..p] = Σ d[i]·(p−i+1)', '              = (p+1)·Σd[i] − Σ i·d[i]', '', '所以开两个 BIT：', '  B1 维护 d[i]', '  B2 维护 i·d[i]', '', '区间加: B1.add(l,x) B1.add(r+1,−x) B2.add(l,l·x) B2.add(r+1,−(r+1)·x)', '', '区间和 [l,r] = pre(r) − pre(l−1)', '  pre(p) = (p+1)·B1.sum(p) − B2.sum(p)'],
      cx: ['O(n)', 'O(log n)']
    },
    'b3.lazy': {
      demo: {"d":[5,3,8,2,6,4],"ops":["m 2,5,7","q 1,6"],"s":[["update","同一个懒标记，只是节点的值变成\"这一段的和\"。"],["query","下传 tag 时按段长度补，长度=区间里元素个数。"],["answer","区间加、区间和都 O(log n)。"]]},
      code: ['add(u, l, r, ql, qr, x):', '  if 完全覆盖:', '    sum[u] += x·len; tag[u] += x; return', '  pushdown(u)', '  mid = (l+r)>>1', '  if ql ≤ mid: add(左)', '  if qr > mid: add(右)', '  sum[u] = sum[2u] + sum[2u+1]', '', 'pushdown(u): 儿子 sum += tag·儿子长度; 儿子 tag += tag; tag[u] = 0', '', 'query(u, l, r, ql, qr):', '  if 完全覆盖: return sum[u]', '  pushdown(u); 递归左右累加', '  return ans'],
      cx: ['O(n)', 'O(log n)']
    },
    'b3.block': {
      demo: {"d":[5,3,8,2,6,4],"ops":["m 2,5,7","q 1,6"],"s":[["update","整块加只记 tag，散块加到元素上。"],["query","读整块时用块和 + tag×块长。"],["answer","O(√n)。"]]},
      code: ['add(l, r, x):', '  for 整块 b: tag[b] += x（块和 += x·块长）', '  for 散块 i: a[i] += x; 重算 sm[b]', 'query(l, r):', '  ans = 0', '  for 整块 b: ans += sm[b] + tag[b]·len[b]', '  for 散块 i: ans += a[i] + tag[块(i)]', '  return ans', '  （tag 不往下发，问的时候按长度补回来）'],
      cx: ['O(n)', 'O(√n)']
    },
    'b3.mo': {
      demo: {"d":[3,1,4,1,5,9,2,6],"ops":["q 2,5"],"s":[["build","离线把询问排好序，L / R 两个指针只朝一个方向走。"],["query","窗口扩张就 add、收缩就 del，每次只动一个数。"],["answer","一旦有区间加，窗口里的数全变了，这套加减就不作数——所以这一关它只能垫在最后当反例。"]]},
      code: ['add(i):  sum += a[i]', 'del(i):  sum -= a[i]', 'query(l, r): 把 L / R 挪到 [l, r]，sum 就是答案', '', '——只对「数组不动」成立：', '区间加会让窗口里每个数同时变，add / del 的增量失效'],
      cx: ['O(n√n) 排序', 'O((n+q)·√n)'],
      cmds: ['query']
    },
    'b4.persist': {
      demo: {"d":[8,3,6,1,7,2],"ops":["m 3,9","q 1,6"],"s":[["update","可持久化线段树维护和：每次修改复制一条链。"],["query","根数组里放着每个版本的入口，随便回到哪一版。"],["answer","这就是 B 树上的版本维。"]]},
      code: ['update(prev, i, x):', '  u = 复制(prev)', '  if 叶子: sum[u] = x; return u', '  if i ≤ mid: lc[u] = update(lc[prev], i, x)', '  else:       rc[u] = update(rc[prev], i, x)', '  sum[u] = sum[lc[u]] + sum[rc[u]]', '  return u', '', 'query(u, l, r, ql, qr): 完全覆盖返回 sum[u]'],
      vers: 1,
      cx: ['O(n log n)', 'O(log n)']
    }
  };
  Object.keys(META).forEach(function (k) {
    Object.keys(window.LEVELS).forEach(function (id) {
      (window.LEVELS[id].algos || []).forEach(function (a) {
        if (a.key !== k) return;
        var m = META[k];
        if (m.code) a.code = m.code;
        if (m.cx) a.cx = m.cx;
        if (m.cmds) a.cmds = m.cmds;
        if (m.vers) a.vers = m.vers;
        if (m.demo) a.demo = m.demo;
      });
    });
  });
})();
