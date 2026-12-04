/* B 树算法：区间和；其余直接复用 A 树的实现（换 opKey 即可） */
(function () {
  'use strict';
  var ALGS = window.ALGS = window.ALGS || {};
  var A = window.__A;
  var Emit = A.Emit, emptyModel = A.emptyModel, ref = A.ref;

  /* ---------- 前缀和 ---------- */
  function prefixRun(data, ops, lv) {
    var E = new Emit();
    var n = data.length;
    var s = [0];
    for (var i = 0; i < n; i++) s.push(s[i] + data[i]);
    var base = emptyModel(data);
    /* 一开始 s[] 还没算出来：格子留空，预处理那条才看得见「一格一格填」 */
    var blankS = [];
    for (var z = 0; z <= n; z++) blankS.push(null);
    base.rows.items = [{ label: '前缀和 s', cells: blankS, span: true }];
    E.mark('build');
    for (var k = 0; k <= n; k++) E.e('write', { t: ref('rows', 0, k), from: k ? 0 : null, to: s[k], note: k ? 's[' + k + '] = s[' + (k - 1) + '] + a[' + k + '] = ' + s[k] : 's[0] = 0' });

    E.mark('query');
    ops.forEach(function (o, oi) {
      if (o.kind !== 'query') return;
      E.line = 2;
      E.e('note', { note: '查询 ' + '[' + o.l + ',' + o.r + ']：两行前缀和相减', opd: true });
      E.e('var', { name: 'sum', v: 0, note: '当前和从 0 开始：先取 s[r]' });
      E.e('read', { t: ref('rows', 0, o.r), note: 's[' + o.r + '] = ' + s[o.r] + '，管的是 1..' + o.r });
      E.e('var', { name: 'sum', v: s[o.r], note: '目前和 = s[' + o.r + '] = ' + s[o.r] });
      E.e('read', { t: ref('rows', 0, o.l - 1), note: 's[' + (o.l - 1) + '] = ' + s[o.l - 1] + '，管的是 1..' + (o.l - 1) });
      var a = s[o.r] - s[o.l - 1];
      E.e('var', { name: 'sum', v: a, note: '减去多余的 s[' + (o.l - 1) + '] = ' + s[o.l - 1] + '，目前和 = ' + a });
      E.e('answer', { v: a, note: '答案 = ' + s[o.r] + ' − ' + s[o.l - 1] + ' = ' + a + '（O(1)）' });
    });
    return { base: base, frames: E.frames };
  }

  /* ---------- 树状数组 ---------- */
  function bitRun(data, ops, lv) {
    var E = new Emit();
    var n = data.length;
    var bit = new Array(n + 1).fill(0);
    var base = emptyModel(data);
    base.bit.arr = bit.slice(1);
    function upd(i, x) {
      while (i <= n) {
        var nb = bit[i] + x;
        E.line = 6;
        E.e('write', { t: ref('bit', i - 1), from: bit[i], to: nb, note: 'b[' + i + '] += ' + x + ' → ' + nb + '，接着跳 i+lowbit(i)' });
        bit[i] = nb; i += i & -i;
      }
    }
    function pre(i, base, sign) {
      var s = 0;
      while (i > 0) {
        E.line = 10;
        E.e('read', { t: ref('bit', i - 1), note: 'b[' + i + '] = ' + bit[i] + '，管辖的是 ' + (i - (i & -i) + 1) + '..' + i });
        s += bit[i]; i -= i & -i;
        E.e('var', { name: 'sum', v: base + sign * s, note: '目前和 = ' + (base + sign * s) });
      }
      return s;
    }
    E.mark('build');
    E.e('note', { note: '建树：每个 a[i] 往上加到它能影响的所有 b 里' });
    for (var i = 1; i <= n; i++) upd(i, data[i - 1]);

    E.mark('query');
    ops.forEach(function (o, oi) {
      if (o.kind === 'query') {
        E.e('note', { note: '查询 [' + o.l + ',' + o.r + '] = prefix(' + o.r + ') − prefix(' + (o.l - 1) + ')', opd: true });
        E.e('var', { name: 'sum', v: 0, note: '先算 prefix(r)：从 0 开始加' });
        var sr = pre(o.r, 0, 1);
        E.e('var', { name: 'sum', v: sr, note: 'prefix(' + o.r + ') = ' + sr + '，接着减掉 prefix(l-1)' });
        var sl = pre(o.l - 1, sr, -1);
        var a = sr - sl;
        E.e('var', { name: 'sum', v: a, note: '减去 prefix(' + (o.l - 1) + ') = ' + sl + '，目前和 = ' + a });
        E.e('answer', { v: a, note: '答案 = ' + sr + ' − ' + sl + ' = ' + a });
      } else if (o.kind === 'point') {
        E.e('note', { note: '单点改 a[' + o.l + '] = ' + o.x + '：只有 lowbit 链上的 b 会变', opd: true });
        var delta = o.x - data[o.l - 1];
        E.e('write', { t: ref('array', o.l - 1), from: data[o.l - 1], to: o.x, note: '先改数组本身' });
        data[o.l - 1] = o.x;
        upd(o.l, delta);
      }
    });
    return { base: base, frames: E.frames };
  }

  /* ---------- 差分 + 双 BIT（区间加 + 区间和） ---------- */
  function doubleBit(data, ops, lv) {
    var E = new Emit();
    var n = data.length;
    var d = [], b1 = new Array(n + 1).fill(0), b2 = new Array(n + 1).fill(0);
    for (var i = 0; i <= n; i++) d.push(0);
    for (var j = 1; j <= n; j++) d[j] = data[j - 1] - (j >= 2 ? data[j - 2] : 0);
    var base = emptyModel(data);
    base.rows.items = [
      { label: '差分 d', cells: d.slice(1) },
      { label: 'BIT1·Σd', cells: b1.slice(1) },
      { label: 'BIT2·Σi·d', cells: b2.slice(1) }
    ];
    function add(bit, i, x, rid, name) {
      while (i <= n) {
        var nb = bit[i] + x;
        E.e('write', { t: ref('rows', rid, i - 1), from: bit[i], to: nb, note: name + '[' + i + '] += ' + x + ' → ' + nb });
        bit[i] = nb; i += i & -i;
      }
    }
    function pre(bit, i, rid, name) {
      var s = 0;
      while (i > 0) {
        E.e('read', { t: ref('rows', rid, i - 1), note: name + '[' + i + '] = ' + bit[i] });
        s += bit[i]; i -= i & -i;
      }
      return s;
    }
    function sumTo(x, base, sign) {
      if (x <= 0) return 0;
      var p1 = pre(b1, x, 1, 'BIT1'), p2 = pre(b2, x, 2, 'BIT2');
      var v = (x + 1) * p1 - p2;
      E.line = 14;
      E.e('note', { note: 'sum(1..' + x + ') = (' + x + '+1)·' + p1 + ' − ' + p2 + ' = ' + v });
      E.e('var', { name: 'sum', v: base + sign * v, note: '目前和 = ' + (base + sign * v) });
      return v;
    }
    E.mark('build');
    for (var q = 1; q <= n; q++) {
      add(b1, q, d[q], 1, 'BIT1');
      if (d[q]) add(b2, q, q * d[q], 2, 'BIT2');
    }

    E.mark('update');
    function rangeAdd(l, r, x) {
      E.e('write', { t: ref('rows', 0, l - 1), from: d[l], to: d[l] + x, note: 'd[' + l + '] += ' + x + '（区间加只用改两个位置）' });
      d[l] += x; add(b1, l, x, 1, 'BIT1'); add(b2, l, l * x, 2, 'BIT2');
      if (r + 1 <= n) {
        E.e('write', { t: ref('rows', 0, r), from: d[r + 1], to: d[r + 1] - x, note: 'd[' + (r + 1) + '] -= ' + x + '，把影响截断' });
        d[r + 1] -= x; add(b1, r + 1, -x, 1, 'BIT1'); add(b2, r + 1, -(r + 1) * x, 2, 'BIT2');
      }
    }

    E.mark('query');
    ops.forEach(function (o, oi) {
      if (o.kind === 'add') {
        E.e('note', { note: '区间加 a[' + o.l + '..' + o.r + '] += ' + o.x, opd: true });
        rangeAdd(o.l, o.r, o.x);
      } else if (o.kind === 'query') {
        E.e('note', { note: '查询 [' + o.l + ',' + o.r + ']', opd: true });
        E.e('var', { name: 'sum', v: 0, note: '当前和从 0 开始：先算 sum(1..r)' });
        var R = sumTo(o.r, 0, 1);
        E.e('var', { name: 'sum', v: R, note: 'sum(1..' + o.r + ') = ' + R + '，再减掉 sum(1..l-1)' });
        var L = sumTo(o.l - 1, R, -1);
        var a = R - L;
        E.e('answer', { v: a, note: '答案 = ' + R + ' − ' + L + ' = ' + a });
      }
    });
    return { base: base, frames: E.frames };
  }

  ALGS['b1.prefix'] = { run: prefixRun };
  ALGS['b1.st'] = { run: A.stRun };
  ALGS['b1.seg'] = { run: A.segPoint };
  ALGS['b1.block'] = { run: A.blockRun };
  ALGS['b1.mo'] = { run: A.moRun };
  ALGS['b2.bit'] = { run: bitRun };
  ALGS['b2.seg'] = { run: A.segPoint };
  ALGS['b2.block'] = { run: A.blockRun };
  ALGS['b2.mo'] = { run: A.moMod };
  ALGS['b3.lazy'] = { run: A.segLazy };
  ALGS['b3.block'] = { run: A.blockRun };
  ALGS['b3.dbit'] = { run: doubleBit };

  /* ---------- 普通莫队放在区间加的关卡里：专门用来看它为什么会失效 ---------- */
  function moStale(data, ops, lv) {
    var r = A.moRun(data, ops, lv);
    r.frames.unshift({
      k: 'note', line: 0, note: '莫队的 add / del 假设「进出窗口只改一个数」。区间加一来，窗口里每个数同时变了，这个假设就崩了——它只能把数组当成不动的静态问题，算出来的和是加之前的。'
    });
    return r;
  }
  ALGS['b3.mo'] = { run: moStale };
  ALGS['b4.persist'] = { run: A.persistRun };
})();
