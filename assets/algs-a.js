/* A 树算法：区间最大；B 树在 algs-b.js */
(function () {
  'use strict';
  var ALGS = window.ALGS = window.ALGS || {};

  var OPS = {
    max: { id: -Infinity, comb: function (a, b) { return Math.max(a, b); }, tagv: function (v, x) { return v + x; }, unit: function (v, len) { return v; } },
    sum: { id: 0, comb: function (a, b) { return a + b; }, tagv: function (v, x, len) { return v + x * len; }, unit: function (v) { return v; } }
  };
  window.OPS = OPS;

  function Emit() { this.frames = []; this.line = 0; this.m = null; this.cur = null; this.dom_ = null; }
  /* 整棵树的区间范围：建树时根节点要到最后才出生，画布靠它给每个先出世的节点算层号 */
  Emit.prototype.dom = function (l, r) { this.dom_ = [l, r]; };
  Emit.prototype.e = function (k, o) {
    o = o || {}; o.k = k;
    if (o.line == null) o.line = this.line;
    if (o.note == null) o.note = '';
    if (o.m == null && this.m) o.m = this.m;
    if (this.cur != null && o.oi == null) o.oi = this.cur;
    if (o.dom == null && this.dom_) o.dom = this.dom_;
    this.frames.push(o); return o;
  };
  Emit.prototype.mark = function (m) { this.m = m; };

  function emptyModel(data) {
    return {
      arr: data.slice(), delta: {}, answer: null, vars: {},
      tree: { nodes: {}, root: null, roots: {}, active: 0, total: 0 },
      block: { blocks: [] },
      bit: { arr: [] },
      rows: { items: [] },
      ptr: { L: null, R: null, T: null },
      axis: null
    };
  }

  function ref(view, id, c) { return { view: view, id: id, c: c }; }
  function rng(l, r) { return '[' + (l + 1) + ',' + (r + 1) + ']'; }

  /* ---------- 线段树（单点改） ---------- */
  function segPoint(data, ops, lv) {
    var op = OPS[lv.opKey];
    var E = new Emit();
    var n = data.length;
    E.dom(0, n - 1);
    var lc = [], rc = [], val = [], cnt = 0;
    function build(l, r, p) {
      var u = cnt++;
      if (l === r) { val[u] = data[l]; }
      else { var m = (l + r) >> 1; lc[u] = build(l, m, u); rc[u] = build(m + 1, r, u); val[u] = op.comb(val[lc[u]], val[rc[u]]); }
      E.line = 0;
      E.e('create', { t: ref('tree', u), l: l, r: r, v: val[u], p: p, lc: l === r ? -1 : lc[u], rc: l === r ? -1 : rc[u], ver: 0, note: l === r ? '叶子 ' + rng(l, r) + ' 直接取数组值' : '合并两个子节点 → ' + val[u] });
      return u;
    }
    E.mark('build');
    var root = build(0, n - 1, null);
    var base = emptyModel(data);
    base.tree.root = null; base.tree.roots[0] = root;

    E.mark('query');
    function query(l, r) {
      var res = op.id;
      if (lv.opKey === 'sum') E.e('var', { name: 'sum', v: 0, note: '当前和从 0 开始，碰到整段覆盖就加上去' });
      function go(u, nl, nr) {
        if (l <= nl && nr <= r) {
          E.line = 3;
          E.e('enter', { t: ref('tree', u), note: '整段覆盖 ' + rng(nl, nr) + '，直接取 ' + val[u] });
          res = op.comb(res, val[u]);
          if (lv.opKey === 'sum') E.e('var', { name: 'sum', v: res, note: '目前和 = ' + res });
          if (nl === nr) E.e('read', { t: ref('array', nl), v: data[nl], note: '读数组 a[' + (nl + 1) + ']' , line: 3});
          return;
        }
        E.line = 5;
        E.e('read', { t: ref('tree', u), note: '访问 ' + rng(nl, nr) + '，只能往下走' });
        var m = (nl + nr) >> 1;
        if (l <= m) go(lc[u], nl, m);
        if (r > m) go(rc[u], m + 1, nr);
      }
      go(root, 0, n - 1);
      E.line = 8;
      return res;
    }

    E.mark('update');
    function update(i, v) {
      function go(u, nl, nr) {
        E.line = 10;
        E.e('read', { t: ref('tree', u), note: '点改的影响范围只有一条链，正走到 ' + rng(nl, nr) });
        if (nl === nr) {
          E.e('write', { t: ref('tree', u), from: val[u], to: v, note: '叶子改成 ' + v, line: 11 });
          E.e('write', { t: ref('array', nl), from: data[nl], to: v, note: '数组 a[' + (nl + 1) + '] = ' + v, line: 11 });
          val[u] = v; data[nl] = v;
          return;
        }
        var m = (nl + nr) >> 1;
        if (i <= m) go(lc[u], nl, m); else go(rc[u], m + 1, nr);
        var nv = op.comb(val[lc[u]], val[rc[u]]);
        E.e('write', { t: ref('tree', u), from: val[u], to: nv, note: '回溯：重新合并 → ' + nv, line: 13 });
        val[u] = nv;
      }
      go(root, 0, n - 1);
    }

    ops.forEach(function (o, oi) {
      E.line = 0;
      if (o.kind === 'query') {
        E.e('note', { note: '查询 ' + rng(o.l - 1, o.r - 1), opd: true, m: 'query' });
        var ans = query(o.l - 1, o.r - 1);
        E.e('answer', { v: ans, note: '答案 = ' + ans, line: 8 });
      } else if (o.kind === 'point') {
        E.e('note', { note: '单点改 a[' + o.l + '] = ' + o.x, opd: true, m: 'update' });
        update(o.l - 1, o.x);
      }
    });
    return { base: base, frames: E.frames };
  }

  /* ---------- 线段树（区间加 + 懒标记） ---------- */
  function segLazy(data, ops, lv) {
    var op = OPS[lv.opKey];
    var E = new Emit();
    var n = data.length;
    E.dom(0, n - 1);
    var lc = [], rc = [], val = [], tag = [], cnt = 0;

    function build(l, r, p) {
      var u = cnt++;
      if (l === r) val[u] = data[l];
      else { var m = (l + r) >> 1; lc[u] = build(l, m, u); rc[u] = build(m + 1, r, u); val[u] = op.comb(val[lc[u]], val[rc[u]]); }
      E.line = 0;
      E.e('create', { t: ref('tree', u), l: l, r: r, v: val[u], p: p, lc: l === r ? -1 : lc[u], rc: l === r ? -1 : rc[u], ver: 0, note: l === r ? '叶子' : '建节点 ' + rng(l, r) + ' → ' + val[u] });
      return u;
    }
    E.mark('build');
    var root = build(0, n - 1, null);
    tag = new Array(cnt).fill(0);
    var base = emptyModel(data); base.tree.roots[0] = root;

    function apply(u, x, nl, nr) {
      var len = nr - nl + 1;
      var nv = lv.opKey === 'sum' ? val[u] + x * len : val[u] + x;
      E.line = 6;
      E.e('write', { t: ref('tree', u), from: val[u], to: nv, note: '整段加 ' + x + '：' + val[u] + ' → ' + nv + (lv.opKey === 'sum' ? '（长度 ' + len + '）' : '') });
      E.line = 7;
      E.e('tag', { t: ref('tree', u), from: tag[u], to: tag[u] + x, note: '先记下 +' + x + '，子节点欠着', m: 'tag' });
      val[u] = nv; tag[u] += x;
    }
    function push(u, nl, nr) {
      if (!tag[u] || nl === nr) return;
      var m = (nl + nr) >> 1, t = tag[u];
      E.line = 9;
      E.e('tag', { t: ref('tree', u), from: t, to: 0, note: '要往下走了，先把 +' + t + ' 下传', m: 'push' });
      tag[u] = 0;
      apply(lc[u], t, nl, m); apply(rc[u], t, m + 1, nr);
    }
    function update(ql, qr, x) {
      function go(u, nl, nr) {
        if (ql <= nl && nr <= qr) { apply(u, x, nl, nr); return; }
        push(u, nl, nr);
        E.line = 3;
        E.e('read', { t: ref('tree', u), note: '只覆盖了一部分，继续往下: ' + rng(nl, nr) });
        var m = (nl + nr) >> 1;
        if (ql <= m) go(lc[u], nl, m);
        if (qr > m) go(rc[u], m + 1, nr);
        E.line = 5;
        E.e('write', { t: ref('tree', u), from: val[u], to: op.comb(val[lc[u]], val[rc[u]]), note: '回溯合并 → ' + op.comb(val[lc[u]], val[rc[u]]) });
        val[u] = op.comb(val[lc[u]], val[rc[u]]);
      }
      go(root, 0, n - 1);
    }
    function query(ql, qr) {
      var res = op.id;
      if (lv.opKey === 'sum') E.e('var', { name: 'sum', v: 0, note: '当前和从 0 开始，碰到整段覆盖就加上去' });
      function go(u, nl, nr) {
        if (ql <= nl && nr <= qr) {
          E.line = 12;
          E.e('enter', { t: ref('tree', u), note: '整段覆盖 ' + rng(nl, nr) + '，取 ' + val[u] + (tag[u] ? '（含标记 +' + tag[u] + '）' : '') });
          res = op.comb(res, val[u]);
          if (lv.opKey === 'sum') E.e('var', { name: 'sum', v: res, note: '目前和 = ' + res });
          return;
        }
        push(u, nl, nr);
        E.line = 14;
        E.e('read', { t: ref('tree', u), note: '访问 ' + rng(nl, nr) });
        var m = (nl + nr) >> 1;
        if (ql <= m) go(lc[u], nl, m);
        if (qr > m) go(rc[u], m + 1, nr);
      }
      go(root, 0, n - 1);
      return res;
    }

    ops.forEach(function (o, oi) {
      if (o.kind === 'query') {
        E.line = 12; E.mark('query');
        E.e('note', { note: '查询 ' + rng(o.l - 1, o.r - 1), opd: true });
        var a = query(o.l - 1, o.r - 1);
        E.e('answer', { v: a, note: '答案 = ' + a, line: 12 });
      } else if (o.kind === 'add') {
        E.line = 6; E.mark('update');
        E.e('note', { note: '区间加 ' + x_(o), opd: true });
        update(o.l - 1, o.r - 1, o.x);
      } else if (o.kind === 'point') {
        E.mark('update');
        E.e('note', { note: '单点加', opd: true });
        update(o.l - 1, o.l - 1, o.x);
      }
    });
    return { base: base, frames: E.frames };
  }
  function x_(o) { return 'a[' + o.l + '..' + o.r + '] += ' + o.x; }

  /* ---------- 分块 ---------- */
  function blockRun(data, ops, lv) {
    var op = OPS[lv.opKey];
    var E = new Emit();
    var n = data.length, B = Math.max(1, Math.round(Math.sqrt(n)));
    var blocks = [];
    for (var i = 0; i < n; i += B) {
      var r = Math.min(n - 1, i + B - 1);
      var v = op.id === -Infinity ? -Infinity : 0;
      for (var j = i; j <= r; j++) v = op.comb(v, data[j]);
      blocks.push({ l: i, r: r, v: v, tag: 0 });
    }
    var base = emptyModel(data);
    /* 块值一开始是空的，靠建块帧一格一格填，动画才看得见 */
    base.block.blocks = blocks.map(function (b) { return { l: b.l, r: b.r, v: null, tag: 0 }; });
    function bidx(i) { return Math.floor(i / B); }

    E.mark('build');
    blocks.forEach(function (b, bi) {
      var v = op.id === -Infinity ? -Infinity : 0;
      for (var j = b.l; j <= b.r; j++) {
        E.e('read', { t: ref('array', j), note: '预处理 · 块 B' + (bi + 1) + '：读 a[' + (j + 1) + '] = ' + data[j] });
        v = op.comb(v, data[j]);
      }
      E.e('write', {
        t: ref('block', bi), from: null, to: v,
        note: '块 B' + (bi + 1) + ' ' + rng(b.l, b.r) + ' 的' + (lv.opKey === 'max' ? '最大值' : '和') + ' = ' + v
      });
    });

    function pushBlock(bi) {
      var b = blocks[bi];
      if (!b || !b.tag) return;
      E.e('note', { note: '散块要读写了：先把块 B' + (bi + 1) + ' 的标记 +' + b.tag + ' 下放' });
      for (var t = b.l; t <= b.r; t++) {
        E.e('write', { t: ref('array', t), from: data[t], to: data[t] + b.tag, note: 'a[' + (t + 1) + '] += ' + b.tag });
        data[t] += b.tag;
      }
      E.e('tag', { t: ref('block', bi), from: b.tag, to: 0, note: '块 B' + (bi + 1) + ' 标记清零' });
      b.tag = 0;
    }

    function fullRange(q) {
      var i = 0;
      while (i < blocks.length && !(q.l <= blocks[i].l && blocks[i].r <= q.r)) i++;
      return i;
    }
    E.mark('query');
    function query(ql, qr) {
      var res = lv.opKey === 'sum' ? 0 : -Infinity, i = ql;
      if (lv.opKey === 'sum') E.e('var', { name: 'sum', v: 0, note: '当前和从 0 开始，一块一块加上去' });
      while (i <= qr && i % B !== 0) { pushBlock(bidx(i)); E.e('read', { t: ref('array', i), note: '左端散块逐个看 a[' + (i + 1) + ']' }); res = op.comb(res, data[i]); if (lv.opKey === 'sum') E.e('var', { name: 'sum', v: res, note: '目前和 = ' + res }); i++; }
      while (i + B - 1 <= qr) {
        var bi = bidx(i);
        E.e('read', { t: ref('block', bi), note: '整块 B' + (bi + 1) + ' 直接取 ' + blocks[bi].v });
        res = op.comb(res, blocks[bi].v); if (lv.opKey === 'sum') E.e('var', { name: 'sum', v: res, note: '目前和 = ' + res }); i += B;
      }
      while (i <= qr) { pushBlock(bidx(i)); E.e('read', { t: ref('array', i), note: '右端散块 a[' + (i + 1) + ']' }); res = op.comb(res, data[i]); if (lv.opKey === 'sum') E.e('var', { name: 'sum', v: res, note: '目前和 = ' + res }); i++; }
      return res;
    }
    E.mark('update');
    function update(ql, qr, x) {
      var i = ql, touched = {};
      while (i <= qr && i % B !== 0) {
        pushBlock(bidx(i));
        E.e('write', { t: ref('array', i), from: data[i], to: data[i] + x, note: '散块直接改 a[' + (i + 1) + ']' });
        data[i] += x; touched[bidx(i)] = 1; i++;
      }
      while (i + B - 1 <= qr) {
        var bi = bidx(i);
        var nv = lv.opKey === 'sum' ? blocks[bi].v + x * (blocks[bi].r - blocks[bi].l + 1) : blocks[bi].v + x;
        E.e('tag', { t: ref('block', bi), from: blocks[bi].tag, to: blocks[bi].tag + x, note: '整块 B' + (bi + 1) + ' 记标记 +' + x, m: 'tag' });
        E.e('write', { t: ref('block', bi), from: blocks[bi].v, to: nv, note: '整块' + (lv.opKey === 'sum' ? '和' : '最大值') + ' → ' + nv });
        blocks[bi].tag += x; blocks[bi].v = nv; i += B;
      }
      while (i <= qr) { pushBlock(bidx(i)); E.e('write', { t: ref('array', i), from: data[i], to: data[i] + x, note: '右端散块' }); data[i] += x; touched[bidx(i)] = 1; i++; }
      Object.keys(touched).forEach(function (k) {
        var bi = Number(k), b = blocks[bi], v = op.id, t;
        for (t = b.l; t <= b.r; t++) v = op.comb(v, data[t]);
        E.e('write', { t: ref('block', bi), from: b.v, to: v, note: '散块改完，重算块 B' + (bi + 1) + ' = ' + v });
        b.v = v;
      });
    }

    ops.forEach(function (o, oi) {
      if (o.kind === 'query') {
        E.line = 3;
        E.e('note', { note: '查询 ' + rng(o.l - 1, o.r - 1), opd: true });
        var a = query(o.l - 1, o.r - 1);
        E.e('answer', { v: a, note: '答案 = ' + a });
      } else if (o.kind === 'add') {
        E.line = 8;
        E.e('note', { note: '区间加 ' + x_(o), opd: true });
        update(o.l - 1, o.r - 1, o.x);
      } else if (o.kind === 'point') {
        var pp = o.l - 1, dx = o.x - data[pp];
        E.e('note', { note: '单点改 a[' + o.l + '] ' + data[pp] + ' → ' + o.x, opd: true });
        update(pp, pp, dx);
      }
    });
    return { base: base, frames: E.frames };
  }

  /* ---------- 可持久化线段树（下标域 · 单点改） ---------- */
  function persistRun(data, ops, lv) {
    var op = OPS[lv.opKey];
    var E = new Emit();
    var n = data.length;
    E.dom(0, n - 1);
    var lc = [], rc = [], val = [], born = [], cnt = 0, ver = 1, roots = [];
    /* id 必须在外层先分配：节点是后序出生的，父节点当时还不存在，
       以前一律传 p:null，于是每建一个节点就被当成新根，整棵树来回重挂 */
    function mkNode(u, l, r, v, p, L, R, b) {
      lc[u] = L; rc[u] = R; val[u] = v; born[u] = b;
      E.line = 1;
      E.e('create', { t: ref('tree', u), l: l, r: r, v: v, p: p, lc: L, rc: R, ver: b, note: b === 1 ? '建 v1 的节点 ' + rng(l, r) : '复制并改写节点 ' + rng(l, r) });
      return u;
    }
    E.mark('build');
    function build(l, r, p) {
      var u = cnt++;
      if (l === r) return mkNode(u, l, r, data[l], p, -1, -1, 1);
      var m = (l + r) >> 1;
      var L = build(l, m, u), R = build(m + 1, r, u);
      return mkNode(u, l, r, op.comb(val[L], val[R]), p, L, R, 1);
    }
    roots[1] = build(0, n - 1, null);
    /* 修父指针：create 时 p 未知，重建一遍 */
    var base = emptyModel(data);
    base.tree.vers = 1;
    base.tree.roots[1] = roots[1];
    base.tree.active = 1;   /* 建树阶段以 v1 为当前版本：节点一个个出生都能看见 */

    E.mark('update');
    function update(prevRoot, i, nv, verId) {
      function go(u0, nl, nr, p) {
        var u = cnt++;
        if (nl === nr) {
          E.e('write', { t: ref('array', nl), from: data[nl], to: nv, note: 'a[' + (nl + 1) + '] 改成 ' + nv + '，历史版本里的旧值不受影响' });
          data[nl] = nv;
          return mkNode(u, nl, nr, nv, p, -1, -1, verId);
        }
        var m = (nl + nr) >> 1;
        if (i <= m) {
          var l2 = go(lc[u0], nl, m, u);
          E.line = 3;
          E.e('read', { t: ref('tree', lc[u0]), note: '左边变了，右边的节点原样共享（虚线）' });
          return mkNode(u, nl, nr, op.comb(val[l2], val[rc[u0]]), p, l2, rc[u0], verId);
        } else {
          var r2 = go(rc[u0], m + 1, nr, u);
          E.line = 4;
          E.e('read', { t: ref('tree', lc[u0]), note: '左边没动，直接指向旧版本的节点' });
          return mkNode(u, nl, nr, op.comb(val[lc[u0]], val[r2]), p, lc[u0], r2, verId);
        }
      }
      return go(prevRoot, 0, n - 1, null);
    }
    function query(root, ql, qr) {
      var res = op.id;
      E.line = 8;
      function go(u, nl, nr) {
        if (ql <= nl && nr <= qr) { E.e('enter', { t: ref('tree', u), note: '覆盖 ' + rng(nl, nr) + '，取 ' + val[u] }); res = op.comb(res, val[u]); return; }
        E.e('read', { t: ref('tree', u), note: '访问 ' + rng(nl, nr) });
        var m = (nl + nr) >> 1;
        if (ql <= m) go(lc[u], nl, m);
        if (qr > m) go(rc[u], m + 1, nr);
      }
      go(root, 0, n - 1);
      return res;
    }

    ops.forEach(function (o, oi) {
      if (o.kind === 'point') {
        E.mark('update');
        E.e('note', { note: '单点改 → 生成新版本 v' + (ver + 1) + '（旧版本一个节点都不动）', opd: true });
        ver++;
        E.e('chain', { v: ver, from: ver - 1, note: '开新链：旧版本节点原地不动，新节点并排落在同一条路径上' });
        roots[ver] = update(roots[ver - 1], o.l - 1, o.x, ver);
        E.e('ver', { v: ver, note: '切到版本 v' + ver + '，新节点只有 log n 个' });
      } else if (o.kind === 'query' && o.k == null) {
        E.mark('query');
        if (o.k != null) { E.e('note', { note: '第 ' + o.k + ' 小要按值域建树，这棵按位置建的可持久化线段树答不了；切到「主席树」' }); return; }
        var qv = o.ver == null ? ver : o.ver;
        if (roots[qv] == null) { E.e('note', { note: '版本 v' + qv + ' 还不存在，这条查询先跳过' }); return; }
        E.e('note', { note: '查询 ' + rng(o.l - 1, o.r - 1) + '（在版本 v' + qv + ' 上' + (qv === ver ? '，最新版本' : '，翻的旧版本') + '）', opd: true });
        var a = query(roots[qv], o.l - 1, o.r - 1);
        E.e('answer', { v: a, note: '答案 = ' + a });
      }
    });
    return { base: base, frames: E.frames };
  }

  /* ---------- 主席树（值域 · 区间第 k 小） ---------- */
  function chairRun(data, ops, lv) {
    var E = new Emit();
    var vals = data.slice().sort(function (a, b) { return a - b; });
    var uniq = [];
    vals.forEach(function (v) { if (!uniq.length || uniq[uniq.length - 1] !== v) uniq.push(v); });
    var m = uniq.length;
    E.dom(0, m - 1);
    function rank(x) { var lo = 0, hi = m - 1; while (lo < hi) { var mid = (lo + hi) >> 1; if (uniq[mid] < x) lo = mid + 1; else hi = mid; } return lo; }
    var lc = [], rc = [], cntArr = [], cnt = 0, roots = [];

    E.mark('build');
    function mkNode(u, l, r, c, p, L, R, b) {
      lc[u] = L; rc[u] = R; cntArr[u] = c; E.line = 1;
      E.e('create', { t: ref('tree', u), l: l, r: r, v: c, p: p, lc: L, rc: R, ver: b, note: '值域节点 ' + rng(l, r) + '，计数 ' + c });
      return u;
    }
    function build0(l, r, p) {
      var u = cnt++;
      if (l === r) return mkNode(u, l, r, 0, p, -1, -1, 1);
      var mid2 = (l + r) >> 1;
      var L0 = build0(l, mid2, u), R0 = build0(mid2 + 1, r, u);
      return mkNode(u, l, r, 0, p, L0, R0, 1);
    }
    roots[1] = build0(0, m - 1, null);
    /* 逐个插入，每个数生成一个新版本 */
    /* 简化：用递归版重新实现插入，保证父节点正确 */
    function ins(prev, pos, ver) {
      E.line = 3;
      function go(u0, nl, nr, p) {
        var u = cnt++;
        if (nl === nr) return mkNode(u, nl, nr, cntArr[u0] + 1, p, -1, -1, ver);
        var mid = (nl + nr) >> 1;
        if (pos <= mid) { var l2 = go(lc[u0], nl, mid, u); return mkNode(u, nl, nr, cntArr[u0] + 1, p, l2, rc[u0], ver); }
        var r2 = go(rc[u0], mid + 1, nr, u); return mkNode(u, nl, nr, cntArr[u0] + 1, p, lc[u0], r2, ver);
      }
      return go(prev, 0, m - 1, null);
    }
    for (var i = 1; i <= data.length; i++) {
      E.e('chain', { v: i + 1, from: i, note: '插入一个数就开一条新链：只有 log m 个节点是新的，其余共享' });
      roots[i + 1] = ins(roots[i], rank(data[i - 1]), i + 1);
      E.e('ver', { v: i + 1, note: '插入 a[' + i + '] = ' + data[i - 1] + ' → 前缀版本 v' + (i + 1) });
    }
    var base = emptyModel(uniq);
    base.tree.vers = 1;
    base.tree.roots[1] = roots[1];
    base.axis = 'value';
    base.tree.active = 1;   /* 预处理阶段以 v1 为当前版本：节点一个个出生都能看见 */

    E.mark('query');
    function kth(l, r, k) {
      var a = roots[l], b = roots[r + 1], nl = 0, nr = m - 1;   /* 版本 x = 前 x−1 个数 */
      E.line = 6;
      E.e('ver', { v: r + 1, note: '看前缀版本 v' + (r + 1) + ' 与前缀版本 v' + l + ' 的差' });
      while (nl < nr) {
        var mid = (nl + nr) >> 1;
        E.line = 7;
        var leftCnt = cntArr[lc[b]] - cntArr[lc[a]];
        E.e('read', { t: ref('tree', lc[b]), note: '左半边计数 ' + cntArr[lc[b]] + ' − ' + cntArr[lc[a]] + ' = ' + leftCnt + '，与 k=' + k + ' 比较' });
        if (k <= leftCnt) { E.line = 8; b = lc[b]; a = lc[a]; nr = mid; E.e('read', { t: ref('tree', b), note: 'k 落在左子树', m: 'query' }); }
        else { E.line = 9; k -= leftCnt; b = rc[b]; a = rc[a]; nl = mid + 1; E.e('read', { t: ref('tree', b), note: '砍掉左边 ' + leftCnt + ' 个，去右子树找第 ' + k + ' 小' }); }
      }
      return uniq[nl];
    }
    ops.forEach(function (o, oi) {
      E.cur = oi;
      if (o.kind !== 'query') { E.e('note', { note: '主席树这一版是静态前缀版本链，单点修改请切到「可持久化线段树」' }); return; }
      if (o.kind === 'query') {
        if (o.k == null) { E.e('note', { note: '区间最大值不是主席树的事——它按值域建树，只回答「第 k 小」' }); return; }
        if (o.k != null) {
          E.e('note', { note: '区间 [' + o.l + ',' + o.r + '] 第 ' + o.k + ' 小', opd: true, m: 'query' });
          E.e('chain', { v: null });
          var a = kth(o.l, o.r, o.k);
          E.e('answer', { v: a, note: '答案 = ' + a });
        }
      }
    });
    return { base: base, frames: E.frames };
  }

  /* ---------- 暴力 ---------- */
  function brute(data, ops, lv) {
    var E = new Emit();
    ops.forEach(function (o, oi) {
      if (o.kind !== 'query') return;
      var best = lv.opKey === 'sum' ? 0 : -Infinity;
      E.mark('query'); E.line = 1;
      var vname = lv.opKey === 'sum' ? 'sum' : 'max';
      E.e('note', { note: '答案就是从左到右扫一遍 ' + rng(o.l - 1, o.r - 1), opd: true });
      E.e('var', { name: vname, v: lv.opKey === 'sum' ? 0 : '−∞', note: '先放一个空答案' });
      for (var i = o.l - 1; i <= o.r - 1; i++) {
        best = lv.opKey === 'sum' ? best + data[i] : Math.max(best, data[i]);
        E.e('read', { t: ref('array', i), note: '看 a[' + (i + 1) + '] = ' + data[i] + '，' + vname + ' 变成 ' + best });
        E.e('var', { name: vname, v: best });
      }
      E.e('answer', { v: best, note: '答案 = ' + best + '（代价 O(n)）' });
    });
    return { base: emptyModel(data), frames: E.frames };
  }

  /* ---------- ST 表 ---------- */
  function stRun(data, ops, lv) {
    var E = new Emit();
    var n = data.length, K = Math.floor(Math.log2(n)) + 1;
    var tab = [];
    for (var k = 0; k < K; k++) {
      tab[k] = [];
      for (var i = 0; i + (1 << k) - 1 < n; i++) tab[k][i] = k === 0 ? data[i] : (lv.opKey === 'max' ? Math.max(tab[k - 1][i], tab[k - 1][i + (1 << (k - 1))]) : tab[k - 1][i] + tab[k - 1][i + (1 << (k - 1))]);
    }
    var base = emptyModel(data);
    /* 建表前表里是空的：格子显示「—」，靠建表帧一格一格填进去 */
    var blank = [];
    for (var b0 = 0; b0 < K; b0++) { var row0 = []; for (var w0 = 0; w0 + (1 << b0) - 1 < n; w0++) row0.push(null); blank.push(row0); }
    base.st = { tab: blank, K: K };
    base.rows.items = [];
    for (var q = 0; q < K; q++) { var cells = []; for (var z = 0; z < n; z++) cells.push(null); base.rows.items.push({ label: 'len=' + (1 << q), cells: cells }); }

    E.mark('build');
    for (var bk = 0; bk < K; bk++) {
      E.e('note', { note: '第 ' + bk + ' 行：每个位置起、长 ' + (1 << bk) + ' 的段的' + (lv.opKey === 'max' ? '最大值' : '和') + '，格子宽度就是它管的范围' });
      for (var bz = 0; bz + (1 << bk) - 1 < n; bz++) {
        var fcz = { l: bz + 1, r: bz + (1 << bk) };
        E.e('write', {
          t: ref('st', bk, bz), from: null, to: tab[bk][bz], focus: fcz,
          note: '高亮原数组 [' + fcz.l + ',' + fcz.r + ']：这一段的' + (lv.opKey === 'max' ? '最大值' : '和') + ' = ' + tab[bk][bz] + '，填进 st[' + bk + '][' + (bz + 1) + ']'
        });
      }
    }

    E.mark('query');
    function query(l, r) {
      if (lv.opKey === 'max') {
        var k = Math.floor(Math.log2(r - l + 1));
        E.line = 3;
        E.e('read', { t: ref('st', k, l), note: '前 2^' + k + ' 个数' });
        E.e('read', { t: ref('st', k, r - (1 << k) + 1), note: '后 2^' + k + ' 个数（重叠也没关系，max 是幂等的）' });
        return Math.max(tab[k][l], tab[k][r - (1 << k) + 1]);
      }
      var res = 0, i = l;
      E.line = 5;
      E.e('var', { name: 'sum', v: 0, note: '当前和从 0 开始：和不能重叠，只能一段一段拼' });
      while (i <= r) {
        var kk = Math.floor(Math.log2(r - i + 1));
        E.e('read', { t: ref('st', kk, i), note: '和不能重叠，只能挑一段正好装进去：取 len=' + (1 << kk) + ' 的值 ' + tab[kk][i] });
        res += tab[kk][i]; i += (1 << kk);
        E.e('var', { name: 'sum', v: res, note: '目前和 = ' + res });
      }
      return res;
    }
    ops.forEach(function (o, oi) {
      if (o.kind !== 'query') return;
      E.e('note', { note: '查询 ' + rng(o.l - 1, o.r - 1), opd: true });
      var a = query(o.l - 1, o.r - 1);
      E.e('answer', { v: a, note: '答案 = ' + a + (lv.opKey === 'max' ? '（两段就够）' : '（拼了好几段）') });
    });
    return { base: base, frames: E.frames };
  }

  /* ---------- 普通莫队 ---------- */
  function moRun(data, ops, lv) {
    var E = new Emit();
    var n = data.length;
    var qs = [];
    ops.forEach(function (o, oi) { if (o.kind === 'query') qs.push({ l: o.l, r: o.r, oi: oi }); });
    var skipped = ops.filter(function (o) { return o.kind === 'point' || o.kind === 'add'; }).length;
    if (!qs.length) { var base0 = emptyModel(data); E.mark('build'); E.e('note', { note: '这一关还没有任何询问，莫队无事可做——先加一条「查询区间」' }); return { base: base0, frames: E.frames }; }
    E.e('note', { note: '离线：先把 ' + qs.length + ' 条询问按 (⌊l/√n⌋, r) 排好序，再按这个顺序滑动窗口回答问题——这一步只是重排队列，不碰数组' });
    var B = Math.max(1, Math.round(Math.sqrt(n)));
    qs = qs.map(function (q) { return { l: q.l - 1, r: q.r - 1, oi: q.oi }; }).sort(function (a, b) {
      var ba = Math.floor(a.l / B), bb = Math.floor(b.l / B);
      return ba !== bb ? ba - bb : (ba % 2 ? b.r - a.r : a.r - b.r);
    });
    /* 最大值不像 sum 那样能直接减：删掉的正好是当前最大值时，得靠一张值域计数表找回次大值。
       cnt[v] 记每个值出现几次，blkCnt[b] 记每个值域块里有多少个数；取最大值从最高非空块往下扫，O(√V)。 */
    var vmin = Infinity, vmax = -Infinity;
    data.forEach(function (x) { if (x < vmin) vmin = x; if (x > vmax) vmax = x; });
    var V = Math.max(1, vmax - vmin + 1), VB = Math.max(1, Math.ceil(Math.sqrt(V))), NB = Math.ceil(V / VB);
    function vi(x) { return x - vmin; }
    var cntv = new Array(V).fill(0), blkCnt = new Array(NB).fill(0);
    var base = emptyModel(data);
    base.mob = { B: B, vmin: vmin, V: V, VB: VB, NB: NB };
    /* 值域计数按「值」存：cells 以 (v - vmin) 为键，值是窗口里这个数出现了几次 */
    if (lv.opKey === 'max') base.rows.items = [{ label: '值域计数', cells: {} }];
    var L = 0, R = -1, best = -Infinity, sum = 0;
    var vn = lv.opKey === 'max' ? 'max' : 'sum';
    /* 每动一个数就把「当前维护的最值」发出去，数组上方的芯片始终是活的 */
    function pv(note) { E.e('var', { name: vn, v: vn === 'max' ? (best === -Infinity ? '−∞' : best) : sum, note: note || '' }); }
    if (skipped) { E.mark('build'); E.e('note', { note: '莫队只搬动窗口、不支持修改，' + skipped + ' 条修改被跳过；要看修改请切到「带修莫队」' }); }

    var work = 0;
    function add(i) {
      var v = data[i];
      work++;
      E.e('read', { t: ref('array', i), note: '窗口扩张，加入 a[' + (i + 1) + '] = ' + v });
      if (lv.opKey === 'max') {
        var b = Math.floor(vi(v) / VB);
        cntv[vi(v)]++; blkCnt[b]++;
        E.e('write', { t: ref('rows', 0, vi(v)), from: cntv[vi(v)] - 1, to: cntv[vi(v)], note: '值 ' + v + ' 现在有 ' + cntv[vi(v)] + ' 个' + (cntv[vi(v)] === 1 ? '（新加一个节点）' : '') });
        if (v > best) best = v;
      } else { sum += v; }
      pv('加入 a[' + (i + 1) + ']，当前最值 = ' + (vn === 'max' ? best : sum));
    }
    function del(i) {
      var v = data[i];
      work++;
      E.e('read', { t: ref('array', i), note: '窗口收缩，移除 a[' + (i + 1) + '] = ' + v });
      if (lv.opKey === 'max') {
        var b = Math.floor(vi(v) / VB);
        cntv[vi(v)]--; blkCnt[b]--;
        E.e('write', { t: ref('rows', 0, vi(v)), from: cntv[vi(v)] + 1, to: cntv[vi(v)], note: cntv[vi(v)] ? '值 ' + v + ' 还剩 ' + cntv[vi(v)] + ' 个' : '值 ' + v + ' 计数归零，这个节点移除' });
        if (v === best) {
          best = -Infinity;
          for (var bb = NB - 1; bb >= 0; bb--) {
            if (!blkCnt[bb]) continue;
            for (var t2 = Math.min(V - 1, bb * VB + VB - 1); t2 >= bb * VB; t2--) { if (cntv[t2]) { best = vmin + t2; break; } }
            break;
          }
          if (best === -Infinity) E.e('note', { note: '删掉的正好是当前最大值，窗口里已经没有数了' });
          else E.e('read', { t: ref('rows', 0, vi(best)), note: '删掉的正好是当前最大值：从高往低找第一个还有数的值，O(√V) 得到新的 max = ' + best + '（普通莫队只维护一个变量就卡在这）' });
        }
      } else { sum -= v; }
      pv('移除 a[' + (i + 1) + ']，当前最值 = ' + (vn === 'max' ? (best === -Infinity ? '−∞' : best) : sum));
    }

    E.mark('build');
    E.e('note', { note: '离线：先按 √n 分块排序询问，再让 L / R 只朝一个方向走' });
    E.e('ptr', { ptr: 'LR', L: 0, R: 0 });
    pv('窗口还是空的，先看初始值');

    var ansBy = {};
    qs.forEach(function (q, qi) {
      E.line = 2;
      work = 0;
      E.cur = q.oi;
      E.e('note', { note: '询问 ' + (qi + 1) + '：' + rng(q.l, q.r), opd: true, m: 'query' });
      while (L > q.l) { L--; add(L); E.e('ptr', { ptr: 'LR', L: L, R: R }); }
      while (R < q.r) { R++; add(R); E.e('ptr', { ptr: 'LR', L: L, R: R }); }
      while (L < q.l) { del(L); L++; E.e('ptr', { ptr: 'LR', L: L, R: R }); }
      while (R > q.r) { del(R); R--; E.e('ptr', { ptr: 'LR', L: L, R: R }); }
      var a = lv.opKey === 'max' ? best : sum;
      ansBy[q.oi] = a;
      E.e('answer', { v: a, note: '第 ' + (q.oi + 1) + ' 条询问的答案 = ' + a + '（按排序顺序回答）' });
      if (!work) E.e('note', { note: '窗口没动——这条询问正好落在当前窗口上，莫队的代价是摊还的' });
      pv('第 ' + (q.oi + 1) + ' 条询问的答案就是当前维护的最值');
    });
    return { base: base, frames: E.frames };
  }

  ALGS['a1.brute'] = { run: brute };
  ALGS['a1.st'] = { run: stRun };
  ALGS['a1.seg'] = { run: segPoint };
  ALGS['a1.block'] = { run: blockRun };
  ALGS['a1.mo'] = { run: moRun };
  ALGS['a2.seg'] = { run: segPoint };
  ALGS['a2.block'] = { run: blockRun };
  ALGS['a2.mo'] = { run: moRun };
  ALGS['a3.lazy'] = { run: segLazy };
  ALGS['a3.block'] = { run: blockRun };
  ALGS['a4.persist'] = { run: persistRun };
  ALGS['a4.chair'] = { run: chairRun };
  window.__A = { Emit: Emit, emptyModel: emptyModel, ref: ref, OPS: OPS, segPoint: segPoint, segLazy: segLazy, blockRun: blockRun, brute: brute, stRun: stRun, moRun: moRun, persistRun: persistRun, chairRun: chairRun };
})();

/* ---------- 带修莫队（单点修改 + 区间询问），三指针 L / R / T ---------- */
(function () {
  var A = window.__A, Emit = A.Emit, emptyModel = A.emptyModel, ref = A.ref, ALGS = window.ALGS;
  function moMod(data, ops, lv) {
    var E = new Emit(), n = data.length, isMax = lv.opKey === 'max';
    var mods = [], qs = [], cur = data.slice(), sim = data.slice();
    ops.forEach(function (o, oi) {
      if (o.kind === 'point') {
        var pos = o.l - 1;
        mods.push({ pos: pos, from: sim[pos], to: o.x, oi: oi });
        sim[pos] = o.x;
      } else if (o.kind === 'query') {
        qs.push({ l: o.l - 1, r: o.r - 1, t: mods.length, oi: oi });
      }
    });
    if (!qs.length) { var base1 = emptyModel(data); E.mark('build'); E.e('note', { note: '这一关只给了修改、没有询问，带修莫队无事可做' }); return { base: base1, frames: E.frames }; }
    E.e('note', { note: '离线：先把 ' + qs.length + ' 条询问按三指针 (⌊l/√n⌋, ⌊r/√n⌋, 时间) 排好序，再按这个顺序回答——这一步只是重排队列' });
    var V = 0, vmin = Infinity, vmax = -Infinity;
    data.forEach(function (v) { vmin = Math.min(vmin, v); vmax = Math.max(vmax, v); });
    mods.forEach(function (m) { vmin = Math.min(vmin, m.from, m.to); vmax = Math.max(vmax, m.from, m.to); });
    V = vmax - vmin + 1;
    var VB = Math.max(1, Math.ceil(Math.sqrt(V))), NB = Math.ceil(V / VB);
    var cntv = new Array(V).fill(0), blkCnt = new Array(NB).fill(0);
    var B = Math.max(1, Math.round(Math.pow(n, 2 / 3)));
    qs.sort(function (a, b) {
      var ba = Math.floor(a.l / B), bb = Math.floor(b.l / B);
      if (ba !== bb) return ba - bb;
      var ra = Math.floor(a.r / B), rb = Math.floor(b.r / B);
      if (ra !== rb) return (ba % 2 ? rb - ra : ra - rb);
      return ba % 2 ? b.t - a.t : a.t - b.t;
    });
    var base = emptyModel(data);
    base.mob = { B: B, vmin: vmin, V: V, VB: VB, NB: NB };
    if (isMax) base.rows.items = [{ label: '值域计数', cells: {} }];
    var L = 0, R = -1, T = 0, best = -Infinity, sum = 0;
    var vn = isMax ? 'max' : 'sum';
    function pv(note) { E.e('var', { name: vn, v: vn === 'max' ? (best === -Infinity ? '−∞' : best) : sum, note: note || '' }); }

    function add(i) {
      var v = cur[i];
      E.line = 4;
      work++;
      E.e('read', { t: ref('array', i), note: '窗口扩张，加入 a[' + (i + 1) + '] = ' + v });
      if (isMax) {
        var b = Math.floor((v - vmin) / VB);
        cntv[v - vmin]++; blkCnt[b]++;
        E.e('write', { t: ref('rows', 0, v - vmin), from: cntv[v - vmin] - 1, to: cntv[v - vmin], note: '值 ' + v + ' 现在有 ' + cntv[v - vmin] + ' 个' + (cntv[v - vmin] === 1 ? '（新加一个节点）' : '') });
        if (v > best) best = v;
      } else sum += v;
      pv('加入 a[' + (i + 1) + ']，当前最值 = ' + (vn === 'max' ? best : sum));
    }
    function del(i) {
      var v = cur[i];
      E.line = 5;
      work++;
      E.e('read', { t: ref('array', i), note: '窗口收缩，移除 a[' + (i + 1) + '] = ' + v });
      if (isMax) {
        var b = Math.floor((v - vmin) / VB);
        cntv[v - vmin]--; blkCnt[b]--;
        E.e('write', { t: ref('rows', 0, v - vmin), from: cntv[v - vmin] + 1, to: cntv[v - vmin], note: cntv[v - vmin] ? '值 ' + v + ' 还剩 ' + cntv[v - vmin] + ' 个' : '值 ' + v + ' 计数归零，这个节点移除' });
        if (v === best) {
          best = -Infinity;
          for (var bb = NB - 1; bb >= 0; bb--) {
            if (!blkCnt[bb]) continue;
            for (var t = Math.min(V - 1, bb * VB + VB - 1); t >= bb * VB; t--) { if (cntv[t]) { best = t + vmin; break; } }
            if (best !== -Infinity) break;
          }
          if (best === -Infinity) E.e('note', { note: '删掉的正是当前最大值，窗口已经空了' });
          else E.e('read', { t: ref('rows', 0, best - vmin), note: '删掉的正是当前最大值：从高往低找第一个还有数的值，O(√V) 得到新的 max = ' + best });
        }
      } else sum -= v;
      pv('移除 a[' + (i + 1) + ']，当前最值 = ' + (vn === 'max' ? (best === -Infinity ? '−∞' : best) : sum));
    }
    function moveTo(nt) {
      while (T < nt) {
        var m = mods[T];
        var old = cur[m.pos];
        if (m.pos >= L && m.pos <= R) { del(m.pos); cur[m.pos] = m.to; add(m.pos); }
        else cur[m.pos] = m.to;
        E.e('write', { t: ref('array', m.pos), from: old, to: m.to, note: '第 ' + (T + 1) + ' 次修改落地：a[' + (m.pos + 1) + '] = ' + m.to });
        T++; E.e('ptr', { ptr: 'T', to: T, note: '时间指针 T 前进到第 ' + T + ' 次修改' });
        E.e('ptr', { ptr: 'LR', L: L, R: R });
      }
      while (T > nt) {
        T--;
        var m2 = mods[T], old2 = cur[m2.pos];
        if (m2.pos >= L && m2.pos <= R) { del(m2.pos); cur[m2.pos] = m2.from; add(m2.pos); }
        else cur[m2.pos] = m2.from;
        E.e('write', { t: ref('array', m2.pos), from: old2, to: m2.from, note: '撤回第 ' + (T + 1) + ' 次修改：a[' + (m2.pos + 1) + '] = ' + m2.from });
        E.e('ptr', { ptr: 'T', to: T });
        E.e('ptr', { ptr: 'LR', L: L, R: R });
      }
    }

    E.mark('build');
    E.e('note', { note: '离线：询问按 (l/⌘, r/⌘, 修改次数) 三维排序，三个指针一起走' });
    E.e('ptr', { ptr: 'T', to: 0 });
    E.e('ptr', { ptr: 'LR', L: 0, R: 0 });
    pv('窗口还是空的，先看初始值');
    var ansBy = {}, work = 0;
    qs.forEach(function (q, qi) {
      work = 0;
      E.cur = q.oi;
      E.e('note', { note: '询问 ' + (qi + 1) + '：区间 [' + (q.l + 1) + ',' + (q.r + 1) + ']，时刻 t=' + q.t, opd: qi === 0, m: 'query' });
      moveTo(q.t);
      while (L > q.l) { L--; add(L); E.e('ptr', { ptr: 'LR', L: L, R: R }); }
      while (R < q.r) { R++; add(R); E.e('ptr', { ptr: 'LR', L: L, R: R }); }
      while (L < q.l) { del(L); L++; E.e('ptr', { ptr: 'LR', L: L, R: R }); }
      while (R > q.r) { del(R); R--; E.e('ptr', { ptr: 'LR', L: L, R: R }); }
      var a = isMax ? best : sum;
      ansBy[q.oi] = a;
      E.e('answer', { v: a, note: '第 ' + (qi + 1) + ' 个询问的答案 = ' + a + '（按排序顺序回答）' });
      if (!work) E.e('note', { note: '三指针都没动——这条询问直接命中当前窗口，莫队的代价是摊还的' });
      pv('第 ' + (qi + 1) + ' 个询问的答案就是当前维护的最值');
    });
    var lastO = -1;
    qs.forEach(function (q) { if (q.oi > lastO) lastO = q.oi; });
    E.cur = null;
    if (qs.length > 1 && ansBy[lastO] != null) {
      E.cur = lastO;
      E.e('answer', { v: ansBy[lastO], note: '收尾：把答案归位到最后一条询问 = ' + ansBy[lastO] });
      E.cur = null;
    }
    return { base: base, frames: E.frames };
  }
  ALGS['a2.mo'] = { run: moMod };
  window.__A.moMod = moMod;
})();
