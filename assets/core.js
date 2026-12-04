(function () {
  'use strict';
  var LEVELS = window.LEVELS || {};
  var ALGS = window.ALGS || {};
  var NS = 'http://www.w3.org/2000/svg';

  /* ---------------- helpers ---------------- */
  function h(tag, cls, text) { var e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; }
  function s(tag, attrs) { var e = document.createElementNS(NS, tag); for (var k in attrs) e.setAttribute(k, attrs[k]); return e; }
  function clear(n) { while (n.firstChild) n.removeChild(n.firstChild); }
  function clone(o) { return JSON.parse(JSON.stringify(o)); }
  function $(sel) { return document.querySelector(sel); }
  function fmt(v) { return (v === -Infinity) ? '-inf' : (v === Infinity ? '+inf' : String(v)); }

  /* 前缀和方块阶梯：方块高、行距、顶部给 s0 徽章留的空 */
  var PREF_H = 20, PREF_PITCH = 24, PREF_BADGE = 22;
  var BIT_PITCH = 34, BIT_BOT = 62;
  /* 差分 + 双 BIT：数组上面先留一条「差分 d」，再往上才是两棵树 */
  var DBIT_DIFF = 36, DBIT_GAP = 34;

  /* ---------------- state ---------------- */
  var S = {
    lv: null, ai: 0, base: null, frames: [], cur: 0,
    live: { data: [], ops: [] }, draft: { data: [], ops: [] },
    playing: false, timer: null, speed: 1, compare: false, dirty: false
  };

  /* ---------------- step machine ---------------- */
  function setRef(M, t, v) {
    if (!t) return;
    switch (t.view) {
      case 'array': M.arr[t.id] = v; break;
      case 'tree': if (M.tree.nodes[t.id]) M.tree.nodes[t.id].v = v; break;
      case 'block': if (M.block.blocks[t.id]) M.block.blocks[t.id].v = v; break;
      case 'bit': M.bit.arr[t.id] = v; break;
      case 'bit2': if (M.bit.arr2) M.bit.arr2[t.id] = v; break;
      case 'rows': if (M.rows.items[t.id]) M.rows.items[t.id].cells[t.c] = v; break;
      case 'st': if (M.st && M.st.tab[t.id]) M.st.tab[t.id][t.c] = v; break;
      case 'ptr': break;
    }
  }
  function setTag(M, t, v) {
    if (!t) return;
    switch (t.view) {
      case 'tree': if (M.tree.nodes[t.id]) M.tree.nodes[t.id].tag = v; break;
      case 'block': if (M.block.blocks[t.id]) M.block.blocks[t.id].tag = v; break;
      case 'array': M.delta[t.id] = v; break;
    }
  }
  function applyFrame(M, f) {
    var t = f.t;
    switch (f.k) {
      case 'write': setRef(M, t, f.to); break;
      case 'tag': setTag(M, t, f.to); break;
      case 'create':
        M.tree.nodes[t.id] = {
          id: t.id, l: f.l, r: f.r, v: f.v, tag: f.tag || 0,
          lc: f.lc == null ? -1 : f.lc, rc: f.rc == null ? -1 : f.rc,
          p: f.p == null ? null : f.p, born: f.ver || 0
        };
        if (f.dom) M.tree.dom = f.dom;
        if (f.p == null) {
          M.tree.root = t.id;
          M.tree.roots[f.ver || 0] = t.id;
        }
        M.tree.total = (M.tree.total || 0) + 1;
        break;
      case 'ver':
        M.tree.active = f.v;
        if (M.tree.roots[f.v] != null) M.tree.root = M.tree.roots[f.v];
        break;
      case 'ptr':
        if (f.ptr === 'LR') { M.ptr.L = f.L; M.ptr.R = f.R; }
        else M.ptr[f.ptr] = f.to;
        break;
      case 'chain': M.chain = (f.v == null) ? null : { v: f.v, from: f.from == null ? f.v - 1 : f.from }; break;
      case 'answer': M.answer = f.v; break;
      case 'var': if (!M.vars) M.vars = {}; M.vars[f.name] = f.v; break;
      case 'note': break;
    }
  }
  function stateAt(idx, src) {
    src = src || S;
    var M = clone(src.base);
    for (var i = 0; i <= idx && i < src.frames.length; i++) applyFrame(M, src.frames[i]);
    return M;
  }

  /* ---------------- layout ---------------- */
  function layout(M) {
    var box = document.getElementById('canvas');
    var W = box.clientWidth, H = box.clientHeight;
    var n = M.arr.length;
    var padX = 12;
    var arrH = 44;
    var ac0 = S.lv && S.lv.algos && S.lv.algos[S.ai];
    var st0 = (ac0 && ac0.struct) || (S.lv && S.lv.struct) || 'array';
    /* 树页右边留一栏给「最值」模块：树的可用宽度让出这一栏，整棵树往左靠，模块才真的贴在树旁边 */
    var hudW = st0 === 'tree' ? 118 : 0;
    var cw = Math.min(Math.max((W - padX * 2 - hudW) / n, 34), 78);
    /* n 大了以后单格已经压到 34px 的下限，再让出右栏就得横向滚动，这时候放弃右栏、退回角落的答案 chip */
    if (cw * n > W - padX * 2 - hudW) { hudW = 0; cw = Math.min(Math.max((W - padX * 2) / n, 34), 78); }
    var total = cw * n;
    var x0 = total <= W - padX * 2 - hudW ? Math.round((W - hudW - total) / 2) : padX;
    var run0 = S.demo || S, hasVar = false;
    if (run0 && run0.frames) {
      for (var fv = 0; fv < run0.frames.length; fv++) if (run0.frames[fv].k === 'var') { hasVar = true; break; }
    }
    /* 整个「结构 + 数组」作为一个整体垂直居中 */
    var arrLike = st0 === 'array' || st0 === 'moblk';
    var gap0 = arrLike ? 0 : 26;
    var info = structBox(st0, n, M, H, arrH, gap0);
    var gap = info.gap != null ? info.gap : gap0;
    var hasPtr = !!(S.lv && (S.lv.ptr || (ac0 && ac0.ptr)));
    /* 莫队的分块条紧贴数组上方，指针徽章和变量芯片依次上移，三层不打架 */
    var varLift = st0 === 'moblk' ? 142 : 92;
    var ptrLift = 30;
    /* 变量芯片（当前最大值 / 当前和）要留一条空：数组类贴数组上方，结构类放在结构顶上 */
    var sh = info.h + (arrLike && hasVar ? varLift : (hasVar ? 48 : 0)) + (arrLike && hasPtr ? ptrLift : 0);
    var arrY = Math.round((H - (sh + gap + arrH)) / 2) + sh + gap;
    var lo = sh + gap + 6, hi = H - arrH - 8;
    arrY = Math.max(lo, Math.min(arrY, Math.max(lo, hi)));
    var stTop0 = Math.max(6, arrY - gap - info.h);
    return {
      W: W, H: H, n: n, cw: cw, x0: x0, arrH: arrH, arrY: arrY, hudW: hudW,
      top: 12, bottom: arrY - 14, st: st0, gap: gap, varLift: varLift, ptrLift: ptrLift,
      stTop: stTop0, chipY: Math.max(6, stTop0 - 46), rowH: info.rowH || 46
    };
  }

  /* 结构区高度：树高随层数与画布高度自适应，表格按行数，块/树状数组固定 */
  function structBox(st, n, M, H, arrH, gap) {
    if (st === 'tree') {
      var d = Math.max(1, Math.ceil(Math.log2(Math.max(2, n))));
      var avail = H - 24 - arrH - gap - 34;
      var rh = Math.min(58, Math.max(46, avail / d));
      if (d * rh + 34 + gap + arrH > H - 8) rh = Math.max(26, (H - 8 - 34 - gap - arrH) / d);
      return { h: d * rh + 34, rowH: rh };
    }
    if (st === 'blocks') return { h: 46, gap: 0 };
    if (st === 'bit') return { h: 62 + (bitLevels(n) - 1) * BIT_PITCH, gap: 0 };
    if (st === 'dbit') {
      var LB = bitLevels(n) - 1;
      return { h: BIT_BOT + DBIT_DIFF + LB * BIT_PITCH + DBIT_GAP + 26 + LB * BIT_PITCH, gap: 0 };
    }
    if (st === 'rows') {
      var k = (M && M.rows && M.rows.items && M.rows.items.length) || 2;
      var it0 = M && M.rows && M.rows.items && M.rows.items[0];
      if (it0 && it0.span) {
        /* 方块阶梯：顶上 s0 徽章、下面每 24px 一块，最矮那块贴着数组 */
        var cnt0 = Math.ceil(n / prefStep(n));
        return { h: PREF_BADGE + (cnt0 - 1) * PREF_PITCH + PREF_H, span: true };
      }
      return { h: k * 32 };
    }
    if (st === 'st') {
      var K = (M && M.st && M.st.K) || (Math.floor(Math.log2(Math.max(2, n))) + 1);
      return { h: K * 40, rowH: 40 };
    }
    return { h: 0 };
  }

  /* ---------------- renderers ---------------- */
  function renderArray(M, L, frame, pm) {
    var wrap = h('div', 'arraywrap');
    var hl = hlMap(frame);
    for (var i = 0; i < L.n; i++) {
      var c = h('div', 'cell');
      c.style.left = (L.x0 + i * L.cw + 2) + 'px';
      c.style.width = Math.max(10, L.cw - 4) + 'px';
      c.style.top = L.arrY + 'px';
      c.style.height = L.arrH + 'px';
      var ix = h('span', 'ix', String(i + 1));
      var val = h('span', 'val', fmt(M.arr[i]));
      c.appendChild(ix); c.appendChild(val);
      if (M.delta && M.delta[i]) c.appendChild(h('span', 'dl', (M.delta[i] > 0 ? '+' : '') + M.delta[i]));
      var k = hl['array:' + i];
      if (pm && pm['array:' + i]) c.classList.add('path');
      if (k) c.classList.add(k);
      var fc = frame && frame.focus;
      if (fc && i + 1 >= fc.l && i + 1 <= fc.r) c.classList.add('focus');
      if (k === 'write') c.appendChild(h('div', 'pulse'));
      wrap.appendChild(c);
    }
    return wrap;
  }

  /* 莫队的两条带子：贴着数组的是「位置块」（L / R 各落在哪一块），上面那条是「值域计数」 */
  function renderMoblk(M, L, frame, layer, pm) {
    var n = L.n;
    var B = (M.mob && M.mob.B) || Math.max(1, Math.round(Math.sqrt(n)));
    var nb = Math.ceil(n / B);
    var y = L.arrY - 52;
    var onL = M.ptr ? M.ptr.L : null, onR = M.ptr ? M.ptr.R : null;
    for (var b = 0; b < nb; b++) {
      var l = b * B, r = Math.min(n - 1, l + B - 1);
      var seg = h('div', 'mbseg');
      seg.style.left = (L.x0 + l * L.cw + 1) + 'px';
      seg.style.width = Math.max(14, (r - l + 1) * L.cw - 3) + 'px';
      seg.style.top = y + 'px';
      seg.appendChild(h('span', 'mblab', String(b)));
      if (onL != null && onR != null && l >= onL && r <= onR) seg.classList.add('inwin');
      if ((onL != null && onL >= l && onL <= r) || (onR != null && onR >= l && onR <= r)) seg.classList.add('on');
      layer.appendChild(seg);
    }
    /* 值域计数：按「值」画节点——上面是数本身，下面是它在窗口里出现了几次。
       计数归零的那个节点直接消失，0 → 1 时冒出一个新节点。 */
    var mob = M.mob, items = M.rows && M.rows.items && M.rows.items[0];
    if (!mob || !items) return;
    var cells = items.cells || {}, hl = hlMap(frame);
    var list = Object.keys(cells).map(Number).filter(function (ix) { return cells[ix] > 0; }).sort(function (x, y) { return x - y; });
    if (!list.length) return;
    var total = L.cw * n, k = list.length;
    var spacing = total / k;
    var nw = Math.max(26, Math.min(56, spacing - 6));
    var ny = L.arrY - 92, nh = 32;
    for (var i2 = 0; i2 < k; i2++) {
      var ix = list[i2], cnt = cells[ix], val = (mob.vmin || 0) + ix;
      var box = h('div', 'vdnode' + (cnt > 1 ? ' multi' : ''));
      box.style.left = Math.round(L.x0 + spacing * (i2 + 0.5) - nw / 2) + 'px';
      box.style.width = Math.round(nw) + 'px';
      box.style.top = ny + 'px';
      box.appendChild(h('span', 'vdv', String(val)));
      box.appendChild(h('span', 'vdc', '×' + cnt));
      var key = 'rows:0:' + ix;
      if (pm && pm[key]) box.classList.add('path');
      var kk = hl[key]; if (kk) box.classList.add(kk);
      layer.appendChild(box);
    }
  }

  function keyOf(t) {
    if (!t) return '';
    return t.view + ':' + t.id + (t.c == null ? '' : ':' + t.c);
  }

  var VISIT_KINDS = { read: 1, write: 1, enter: 1, leave: 1, tag: 1, create: 1, share: 1 };
  function isVisit(f) { return !!(f && f.t && VISIT_KINDS[f.k]); }
  function visitStats(frames, cur) {
    var total = 0, done = 0;
    for (var i = 0; i < frames.length; i++) {
      if (!isVisit(frames[i])) continue;
      total++;
      if (i <= cur) done++;
    }
    return { done: done, total: total };
  }
  /* 只数「当前这一条指令」（或预处理段）的访问次数：换一条指令就从 0 重新计 */
  function opBounds(frames) {
    var out = [], map = {}, i, f;
    for (i = 0; i < frames.length; i++) {
      f = frames[i];
      if (f.oi == null) continue;
      if (!map[f.oi]) { map[f.oi] = { oi: f.oi, start: i, end: i, tagged: true }; out.push(map[f.oi]); }
      else map[f.oi].end = i;
    }
    if (out.length) return out;
    var cur = null;
    for (i = 0; i < frames.length; i++) {
      f = frames[i];
      if (f.opd) { cur = { oi: out.length, start: i, end: i, tagged: false }; out.push(cur); }
      else if (cur) cur.end = i;
    }
    return out;
  }

  function buildBounds(frames) {
    var ops = opBounds(frames);
    var e = ops.length ? ops[0].start - 1 : frames.length - 1;
    return e < 0 ? null : { start: 0, end: e };
  }

  function countVisits(frames, r, upto) {
    var done = 0, total = 0;
    for (var i = r.start; i <= r.end && i < frames.length; i++) {
      var f = frames[i];
      if (r.tagged && f.oi !== r.oi) continue;
      if (!isVisit(f)) continue;
      total++;
      if (upto == null || i <= upto) done++;
    }
    return { done: done, total: total };
  }

  function scopeStats(frames, cur) {
    var c2 = Math.min(cur, frames.length - 1);
    var ops = opBounds(frames), pick = null, kind = 'build', i;
    for (i = 0; i < ops.length; i++) if (ops[i].start <= c2 && c2 <= ops[i].end) { pick = ops[i]; kind = 'op'; break; }
    for (i = 0; !pick && i < ops.length; i++) if (ops[i].start <= c2) { pick = ops[i]; kind = 'op'; }
    if (!pick) {
      var bb = buildBounds(frames);
      if (bb && bb.end >= bb.start) pick = bb;
      else if (ops.length) { pick = ops[0]; kind = 'op'; }
      else return { done: 0, total: 0, oi: null, kind: 'none' };
    }
    var r = countVisits(frames, pick, c2);
    return { done: r.done, total: r.total, oi: kind === 'op' ? pick.oi : null, kind: kind };
  }

  function visitCount(frames, from) {
    var c = 0;
    for (var i = from || 0; i < frames.length; i++) if (isVisit(frames[i])) c++;
    return c;
  }
  /* 有的算法（莫队）按排序顺序批量作答，一条指令的帧不落在尾部。
     这类算法在帧上打 oi（所属指令下标），下面三个函数按 oi 归位。 */
  function taggedRun(frames) {
    for (var i = 0; i < frames.length; i++) if (frames[i].oi != null) return true;
    return false;
  }
  function taggedStart(frames, oi) {
    for (var i = 0; i < frames.length; i++) if (frames[i].oi === oi) return i;
    return -1;
  }
  function opVisits(frames, oi) {
    var c = 0;
    for (var i = 0; i < frames.length; i++) if (frames[i].oi === oi && isVisit(frames[i])) c++;
    return c;
  }

  function pathMap(run) {
    var m = {}, fr = run.frames, cur = run.cur, start = 0;
    for (var i = 0; i <= cur && i < fr.length; i++) if (fr[i].opd) start = i;
    var K = { read: 1, enter: 1, leave: 1, write: 1, tag: 1, share: 1, create: 1 };
    for (var j = start; j <= cur && j < fr.length; j++) {
      var f = fr[j];
      if (!K[f.k]) continue;
      if (f.m === 'build') continue;
      if (f.k === 'create' && start === 0) continue;
      if (f.t) m[keyOf(f.t)] = 1;
      if (f.t2) m[keyOf(f.t2)] = 1;
    }
    return m;
  }

  function hlMap(frame) {
    var m = {};
    if (!frame || !frame.t) return m;
    var t = frame.t, key = keyOf(t);
    var cls = ({ read: 'read', enter: 'hit', leave: 'hit', write: 'write', tag: 'tagged', create: 'write', share: 'read' })[frame.k];
    if (cls) m[key] = cls;
    if (frame.t2) m[keyOf(frame.t2)] = 'hit';
    return m;
  }

  /* 建树还没建到根时，用区间在整棵树里的位置反推层号：[0,n-1] 一路二分下去，
     第几次才切出这个区间，它就是第几层。 */
  function nodeDepth(dom, l, r) {
    if (!dom) return 0;
    var a = dom[0], b = dom[1], d = 0, guard = 0;
    while (guard++ < 64) {
      if (a === l && b === r) return d;
      if (a >= b) return 0;
      var m = (a + b) >> 1;
      if (r <= m) b = m; else if (l > m) a = m + 1; else return 0;
      d++;
    }
    return d;
  }

  /* 「当前最大值」盒子贴着树放，但树形一变它就离得远：允许按住拖到顺手的位置，
     位置按「关卡.算法」记在 S.hudPos 上，换算法自动复位；双击复位 */
  function hudKey() { var ac = curAlgo(); return (S.lv ? S.lv.id : '') + '.' + (ac ? ac.key : ''); }

  function bindHudDrag(hud, L) {
    var ac = curAlgo();
    hud.title = '按住拖动，把它摆到顺手的位置（双击复位）';
    hud.addEventListener('pointerdown', function (ev) {
      if (ev.button !== 0) return;
      ev.preventDefault();
      var zx = (S.zoom && S.zoom > 0) ? S.zoom : 1;
      var sx = ev.clientX, sy = ev.clientY;
      var l0 = parseFloat(hud.style.left) || 0, t0 = parseFloat(hud.style.top) || 0;
      hud.classList.add('dragging');
      function mv(e) {
        var nl = l0 + (e.clientX - sx) / zx, nt = t0 + (e.clientY - sy) / zx;
        nl = Math.max(-24, Math.min(L.W - 34, nl));
        nt = Math.max(-14, Math.min(L.H - 34, nt));
        hud.style.left = nl + 'px'; hud.style.top = nt + 'px';
        S.hudPos = { key: hudKey(), left: nl, top: nt };
      }
      function up() {
        window.removeEventListener('pointermove', mv);
        window.removeEventListener('pointerup', up);
        hud.classList.remove('dragging');
      }
      window.addEventListener('pointermove', mv);
      window.addEventListener('pointerup', up);
    });
    hud.addEventListener('dblclick', function (e) {
      e.preventDefault();
      S.hudPos = null;
      render();
    });
  }

  function renderTree(M, L, frame, layer, pm) {
    S.hudShown = false;
    var T = M.tree, act = T.active || 0, root = T.root;
    /* 正在开新链时同时摆两棵树：旧版本（左）与新节点（右），同区间并排，一眼看出「复制了哪条链」 */
    var ch = (M.chain && T.roots[M.chain.from] != null) ? M.chain : null;
    var depthMax = 0, ids = [], role = {};
    function take(id, d, r) {
      if (role[id] != null) return;
      role[id] = r; ids.push([id, d]);
      if (d > depthMax) depthMax = d;
    }
    function walkFrom(rid, r) {
      if (rid == null) return;
      var st = [[rid, 0]];
      while (st.length) {
        var it = st.pop(), nd = T.nodes[it[0]];
        if (!nd) continue;
        take(it[0], it[1], r);
        if (nd.l < nd.r) { st.push([childOf(T, nd, 0), it[1] + 1]); st.push([childOf(T, nd, 1), it[1] + 1]); }
      }
    }
    if (root == null) {
      /* 根节点是递归最后才出生的。之前不能整棵都不画，
         每建好一个节点就先把它摆到自己的层上，它的两个子节点已经在了，边一起连出来。 */
      for (var nk in T.nodes) {
        var pn = T.nodes[nk];
        if (!pn || (pn.born || 0) !== act) continue;
        take(+nk, nodeDepth(T.dom, pn.l, pn.r), 'cur');
      }
      if (!ids.length) return;
    } else if (ch) {
      walkFrom(T.roots[ch.from], 'old');
      for (var nk2 in T.nodes) {
        var qn = T.nodes[nk2];
        if (!qn || (qn.born || 0) !== ch.v) continue;
        take(+nk2, nodeDepth(T.dom, qn.l, qn.r), 'new');
      }
    } else {
      walkFrom(root, 'cur');
    }
    var top = L.stTop + 17, levelH = L.rowH || 46;
    /* 并排就要求一个位置塞两个盒子：对比模式下节点减半宽，旧的在左、新的在右 */
    var cmp = !!(ch && ids.some(function (pr) { return role[pr[0]] === 'new'; }));
    var nodeW = Math.min(L.cw * 0.9, 84);
    if (cmp) {
      nodeW = Math.min(Math.max(L.cw * 0.45, 14), 50);
      /* 一个位置要塞两个盒子：窄到放不下时按 cw 均分，宁可小也不许压到邻格 */
      if (nodeW * 2 + 6 > L.cw) nodeW = Math.max(12, (L.cw - 6) / 2);
    }
    var nodeH = 38;
    var half = nodeW / 2 + 3;
    var pos = {}, hl = hlMap(frame);

    ids.forEach(function (pair) {
      var id = pair[0], d = pair[1], nd = T.nodes[id];
      if (!nd) return;
      var cx = L.x0 + ((nd.l + nd.r + 1) / 2) * L.cw;
      pos[id] = { x: cmp ? cx + (role[id] === 'new' ? half : -half) : cx, y: top + d * levelH };
    });

    /* 边必须画在 <svg> 里才可见：直接 append 到 div 上的 path 不参与渲染，一条线也不会出现 */
    var esvg = s('svg', { 'class': 'edges' });
    layer.appendChild(esvg);
    ids.forEach(function (pair) {
      var id = pair[0], nd = T.nodes[id];
      if (!nd || nd.l >= nd.r) return;
      [0, 1].forEach(function (side) {
        var cid = childOf(T, nd, side), cd = T.nodes[cid];
        if (!cd || !pos[cid]) return;
        var cls = 'edge';
        if (cmp) {
          /* 新链上的连线换颜色；新节点指向旧版本节点的边改用虚线，表示「直接共享」 */
          if (role[id] === 'new') cls += role[cid] === 'new' ? ' chain' : ' chain jump';
        } else if (cd.born < act) cls += ' share';
        /* 直接连两个圆心：节点盒子画在 svg 之上且背景不透明，多出来的那段会被盖住，不会因为节点高度变化留下缝 */
        var p = s('path', { d: 'M' + pos[id].x + ' ' + pos[id].y + 'L' + pos[cid].x + ' ' + pos[cid].y, 'class': cls });
        esvg.appendChild(p);
      });
    });

    ids.forEach(function (pair) {
      var id = pair[0], nd = T.nodes[id];
      if (!nd) return;
      var el = h('div', 'node');
      if (cmp) el.classList.add('cmp');
      if (nodeW < 46) el.classList.add('narrow');
      if (nodeW < 30) el.classList.add('micro');
      el.style.left = pos[id].x + 'px'; el.style.top = pos[id].y + 'px';
      el.style.width = nodeW + 'px';
      el.appendChild(h('div', 'v', fmt(nd.v)));
      el.appendChild(h('div', 'rg', '[' + (nd.l + 1) + ',' + (nd.r + 1) + ']'));
      if (nd.tag) el.appendChild(h('span', 'tag', (nd.tag > 0 ? '+' : '') + nd.tag));
      /* 版本号的锚点就是根：旧版本与新版本各一个，挂在节点头上 */
      if (nd.p == null && T.vers) el.appendChild(h('span', 'vtag', 'v' + (nd.born || 0)));
      var k = hl['tree:' + id];
      if (pm && pm['tree:' + id]) el.classList.add('path');
      if (k) el.classList.add(k);
      /* 本版本新造的节点是「活的」，不能和「指向旧版本的共享节点」同色；
         以前两者都加 .shared，切到新版本后整棵树一起变虚，看着像全废了 */
      if (cmp) { if (role[id] === 'new') el.classList.add('chainnew'); }
      else {
        if (nd.born === act && act > 0) el.classList.add('fresh');
        if (nd.born < act) el.classList.add('shared');
      }
      if (frame && frame.k === 'create' && frame.t && frame.t.view === 'tree' && String(frame.t.id) === String(id)) el.classList.add('born');
      layer.appendChild(el);
    });
    /* 最值模块：贴在树的右边一栏里，和树一起看。
       以前这个数字只在画布右上角一个 chip 上，离树很远，改一个数也看不出它怎么变。 */
    if (L.hudW) {
      S.hudShown = true;
      var hudLab = { max: '当前最大值', min: '当前最小值', sum: '当前和', best: '当前最优' }[(S.lv && S.lv.opKey) || 'max'] || '当前值';
      var hud = h('div', 'treehud');
      var hp = (S.hudPos && S.hudPos.key === hudKey()) ? S.hudPos : null;
      hud.style.left = (hp ? hp.left : (L.W - L.hudW - 2)) + 'px';
      hud.style.top = (hp ? hp.top : Math.max(L.stTop - 8, 6)) + 'px';
      hud.style.width = (L.hudW - 18) + 'px';
      var hk = (S.lv && S.lv.opKey) || 'max';
      var hlive = (M.vars && M.vars[hk] != null) ? M.vars[hk] : null;
      var hval = hlive != null ? hlive : M.answer;
      hud.appendChild(h('div', 'hud-k', hudLab));
      hud.appendChild(h('div', 'hud-v', hval == null ? '—' : fmt(hval)));
      hud.appendChild(h('div', 'hud-s', hlive != null ? '正在累加' : (M.answer == null ? '查询结束才填上' : ('已算出的' + (S.lv.op2 || '答案')))));
      layer.appendChild(hud);
      bindHudDrag(hud, L);
    }
  }

  function childOf(T, nd, side) { return side === 0 ? nd.lc : nd.rc; }

  function renderBlocks(M, L, frame, layer, pm) {
    var B = M.block; if (!B) return;
    var hl = hlMap(frame);
    var arrTop = L.arrY;
    B.blocks.forEach(function (b, bi) {
      var left = L.x0 + b.l * L.cw + 2, w = (b.r - b.l + 1) * L.cw - 4;
      var box = h('div', 'blockbox');
      box.style.left = left + 'px'; box.style.width = w + 'px';
      box.style.top = (arrTop - 24) + 'px'; box.style.height = '24px';
      var k = hl['block:' + bi];
      if (pm && pm['block:' + bi]) box.classList.add('path');
      if (k) box.classList.add(k);
      layer.appendChild(box);
      var lab = h('div', 'blocklabel');
      lab.style.left = (left + w / 2) + 'px';
      lab.style.top = (arrTop - 58) + 'px';
      lab.appendChild(h('div', null, 'B' + (bi + 1) + ' [' + (b.l + 1) + ',' + (b.r + 1) + ']'));
      var line = h('div', 'bval');
      line.appendChild(h('b', null, b.v == null ? '—' : fmt(b.v)));
      if (b.tag) {
        var tg = h('span', 'btag', '（' + (b.tag > 0 ? '+' : '') + b.tag + '）');
        tg.title = '这一整块还挂着 ' + (b.tag > 0 ? '+' : '') + b.tag + ' 的懒标记，查询时把标记累加进去';
        line.appendChild(tg);
      }
      lab.appendChild(line);
      layer.appendChild(lab);
    });
  }

  /* 树状数组：b[i] 管 (i - lowbit(i), i] 那一段，所以方块宽度 = lowbit(i) 格，
     按 lowbit 分层（lowbit = 1 的一层贴着数组，往上依次 2 / 4 / 8…），
     再从每个子节点拉一条线到它的父节点 i + lowbit(i)，树形一眼看得出来 */
  function bitLevels(n) { return Math.max(1, Math.floor(Math.log(Math.max(1, n)) / Math.LN2) + 1); }
  function bitLow(i) { return i & -i; }
  function bitRow(k, L) { return L.arrY - BIT_BOT - k * BIT_PITCH; }

  function renderBit(M, L, frame, layer, pm) {
    var B = M.bit; if (!B) return;
    var n = B.arr.length, hl = hlMap(frame);
    var svg = s('svg', { 'class': 'edges' });
    /* 每个 b[i] 都往原数组伸一根竖线：它管的那一段的最后一个元素正下方就是 a[i]，
       中间那几层不会挡住这根线（比它低层的方块都盖不到 i 这一格） */
    for (var bi = 0; bi < n; bi++) {
      var lb = bitLow(bi + 1), lk = Math.floor(Math.log(lb) / Math.LN2);
      var bx = L.x0 + (bi + 0.5) * L.cw, by = bitRow(lk, L) + 26;
      if (L.arrY - by > 2) {
        svg.appendChild(s('path', {
          d: 'M' + bx + ' ' + L.arrY + 'L' + bx + ' ' + by,
          'class': 'edge bitlink' + ((hl['array:' + bi] || hl['bit:' + bi]) ? ' live' : '')
        }));
      }
    }
    for (var i = 0; i < n; i++) {
      var j = i + bitLow(i + 1);                /* 0 基下标：b[i+1] 的父节点是 b[i+1+lowbit] */
      if (j < i || j >= n || j === i) continue;
      var kb = Math.floor(Math.log(bitLow(i + 1)) / Math.LN2);
      var kp = Math.floor(Math.log(bitLow(j + 1)) / Math.LN2);   /* 父节点可能隔好几层（b3 → b4 跳两层） */
      var low = bitLow(i + 1);
      var x1 = L.x0 + (i + 1 - low + low / 2) * L.cw;            /* 子方块顶边中点 */
      var x2 = L.x0 + (j + 1 - bitLow(j + 1) + bitLow(j + 1) / 2) * L.cw;
      var y1 = bitRow(kb, L), y2 = bitRow(kp, L) + 26;
      var my = (y1 + y2) / 2;
      svg.appendChild(s('path', {
        d: 'M' + x1 + ' ' + y1 + 'C' + x1 + ' ' + my + ' ' + x2 + ' ' + my + ' ' + x2 + ' ' + y2,
        'class': 'edge' + (hl['bit:' + i] ? ' live' : '')
      }));
    }
    layer.appendChild(svg);
    for (var q = 0; q < n; q++) {
      var low = bitLow(q + 1), k = Math.floor(Math.log(low) / Math.LN2);
      var w = Math.max(10, low * L.cw - 4);
      var cell = h('div', 'cell bitc');
      cell.style.left = (L.x0 + (q + 1 - low) * L.cw + 2) + 'px';
      cell.style.width = w + 'px';
      cell.style.top = bitRow(k, L) + 'px';
      cell.style.height = '26px';
      cell.title = 'b' + (q + 1) + ' 管 a[' + (q + 2 - low) + '..' + (q + 1) + ']';
      var ix = h('span', 'ix', 'b' + (q + 1)); ix.style.fontSize = '8px';
      var vv = h('span', 'val', fmt(B.arr[q])); vv.style.fontSize = '11.5px';
      if (w < 40) { ix.style.display = 'none'; }
      cell.appendChild(ix); cell.appendChild(vv);
      if (pm && pm['bit:' + q]) cell.classList.add('path');
      var kk = hl['bit:' + q]; if (kk) cell.classList.add(kk);
      layer.appendChild(cell);
    }
  }

  /* 差分 + 双 BIT：数组 → 差分 d 一条 → BIT1（Σd）→ BIT2（Σi·d），两棵树都按 lowbit 分层摆 */
  function renderDbit(M, L, frame, layer, pm) {
    var B = M.bit;
    if (!B || !B.arr2) { renderBit(M, L, frame, layer, pm); return; }
    var n = B.arr.length, hl = hlMap(frame);
    var LB = bitLevels(n) - 1;
    function row1(k) { return L.arrY - BIT_BOT - DBIT_DIFF - k * BIT_PITCH; }
    var top1 = row1(LB);
    function row2(k) { return top1 - DBIT_GAP - 26 - k * BIT_PITCH; }
    var diffY = L.arrY - DBIT_DIFF + 8;       /* 差分条顶边，高 20 */
    var svg = s('svg', { 'class': 'edges' });
    var i, low, k, x1, x2, y1, y2, j, my;

    /* 数组 → 差分条：一根短竖线 */
    for (i = 0; i < n; i++) {
      x1 = L.x0 + (i + 0.5) * L.cw;
      svg.appendChild(s('path', {
        d: 'M' + x1 + ' ' + L.arrY + 'L' + x1 + ' ' + (diffY + 20),
        'class': 'edge bitlink' + ((hl['array:' + i] || hl['rows:0:' + i]) ? ' live' : '')
      }));
    }
    /* 差分条 → BIT1 的每个 b[i]（同样只连自己那一格，中间层挡不住） */
    for (i = 0; i < n; i++) {
      low = bitLow(i + 1); k = Math.floor(Math.log(low) / Math.LN2);
      x1 = L.x0 + (i + 0.5) * L.cw;
      y1 = row1(k) + 26;
      if (diffY - y1 > 2) {
        svg.appendChild(s('path', {
          d: 'M' + x1 + ' ' + diffY + 'L' + x1 + ' ' + y1,
          'class': 'edge bitlink' + ((hl['rows:0:' + i] || hl['bit:' + i]) ? ' live' : '')
        }));
      }
    }
    /* 两棵树的父子连线：父节点可能隔好几层，层号按父节点自己的 lowbit 算 */
    function treeEdges(arr, rowFn, view) {
      for (var q = 0; q < n; q++) {
        var jj = q + bitLow(q + 1);
        if (jj >= n || jj === q) continue;
        var lb = bitLow(q + 1), lk = Math.floor(Math.log(lb) / Math.LN2);
        var lp = bitLow(jj + 1), pk = Math.floor(Math.log(lp) / Math.LN2);
        var sx = L.x0 + (q + 1 - lb + lb / 2) * L.cw;
        var ex = L.x0 + (jj + 1 - lp + lp / 2) * L.cw;
        var sy = rowFn(lk), ey = rowFn(pk) + 26, mm = (sy + ey) / 2;
        svg.appendChild(s('path', {
          d: 'M' + sx + ' ' + sy + 'C' + sx + ' ' + mm + ' ' + ex + ' ' + mm + ' ' + ex + ' ' + ey,
          'class': 'edge' + (hl[view + ':' + q] ? ' live' : '')
        }));
      }
    }
    treeEdges(B.arr, row1, 'bit');
    treeEdges(B.arr2, row2, 'bit2');
    layer.appendChild(svg);

    /* 差分条：小格子，从数组直接看出来 d[i] = a[i] − a[i-1] */
    var D = (M.rows && M.rows.items && M.rows.items[0] && M.rows.items[0].cells) || [];
    for (i = 0; i < n; i++) {
      var dc = h('div', 'cell dcell');
      dc.style.left = (L.x0 + i * L.cw + 2) + 'px';
      dc.style.width = Math.max(10, L.cw - 4) + 'px';
      dc.style.top = diffY + 'px';
      dc.style.height = '20px';
      dc.title = 'd' + (i + 1) + ' = a[' + (i + 1) + ']' + (i ? ' − a[' + i + ']' : '') + ' = ' + fmt(D[i]);
      var dix = h('span', 'ix', 'd' + (i + 1)); dix.style.fontSize = '8px';
      var dvv = h('span', 'val', D[i] == null ? '' : fmt(D[i])); dvv.style.fontSize = '11px';
      if (L.cw < 40) dix.style.display = 'none';
      dc.appendChild(dix); dc.appendChild(dvv);
      var dk = hl['rows:0:' + i]; if (dk) dc.classList.add(dk);
      if (pm && pm['rows:0:' + i]) dc.classList.add('path');
      layer.appendChild(dc);
    }
    /* 两棵树的方块 + 左上角贴个名字，免得两排方块分不清谁是谁 */
    function squares(arr, rowFn, view, cls, lab) {
      for (var q = 0; q < n; q++) {
        var lb = bitLow(q + 1), kk = Math.floor(Math.log(lb) / Math.LN2);
        var w = Math.max(10, lb * L.cw - 4);
        var cell = h('div', 'cell bitc' + (cls ? ' ' + cls : ''));
        cell.style.left = (L.x0 + (q + 1 - lb) * L.cw + 2) + 'px';
        cell.style.width = w + 'px';
        cell.style.top = rowFn(kk) + 'px';
        cell.style.height = '26px';
        cell.title = lab + (q + 1) + ' 管 a[' + (q + 2 - lb) + '..' + (q + 1) + ']';
        var ix = h('span', 'ix', lab + (q + 1)); ix.style.fontSize = '8px';
        var vv = h('span', 'val', fmt(arr[q])); vv.style.fontSize = '11.5px';
        if (w < 40) ix.style.display = 'none';
        cell.appendChild(ix); cell.appendChild(vv);
        if (pm && pm[view + ':' + q]) cell.classList.add('path');
        var kk2 = hl[view + ':' + q]; if (kk2) cell.classList.add(kk2);
        layer.appendChild(cell);
      }
    }
    squares(B.arr, row1, 'bit', '', 'b');
    squares(B.arr2, row2, 'bit2', 'alt', 'c');
    var tag = h('div', 'treetag', 'BIT2 · Σ i·d[i]');
    tag.style.top = (row2(LB) - 16) + 'px';
    tag.style.left = L.x0 + 'px';
    layer.appendChild(tag);
    var tag1 = h('div', 'treetag', 'BIT1 · Σ d[i]');
    tag1.style.top = (row1(LB) - 16) + 'px';
    tag1.style.left = L.x0 + 'px';
    layer.appendChild(tag1);
  }

  /* 前缀和的 s[i] 管 a[1..i]：条带宽 i 格，n 大了抽稀只画一部分，高亮的那几格一定画 */
  function prefStep(n) { return n <= 8 ? 1 : (n <= 16 ? 2 : Math.ceil(n / 8)); }

  function renderRows(M, L, frame, layer, pm) {
    var R = M.rows; if (!R) return;
    /* 前缀和：不是格子行，而是「宽度 = 管几个数」的方块阶梯 */
    if (R.items[0] && R.items[0].span) { renderPrefix(M, L, frame, layer, pm); return; }
    var hl = hlMap(frame);
    var box = h('div', 'rows');
    box.style.top = (L.stTop + 2) + 'px';
    R.items.forEach(function (item, ri) {
      var row = h('div', 'r');
      row.appendChild(h('div', 'rl', item.label));
      var cs = h('div', 'rc');
      var w = (L.W - 28 - 62) / item.cells.length;
      item.cells.forEach(function (val, ci) {
        var c = h('div', 'c', val == null ? '' : fmt(val));
        c.style.width = Math.max(8, w - 4) + 'px';
        if (val == null) c.classList.add('empty');
        if (pm && (pm['rows:' + ri + ':' + ci] || pm['rows:' + ri])) c.classList.add('path');
        var k = hl['rows:' + ri + ':' + ci] || hl['rows:' + ri]; if (k) c.classList.add(k);
        cs.appendChild(c);
      });
      row.appendChild(cs);
      box.appendChild(row);
    });
    layer.appendChild(box);
  }

  /* 前缀和：s[i] 方块的宽度 = 它管几个数组格（i 格），左端全部对齐数组左端，
     短的在下、长的在上，逐行叠成楼梯——和 ST 表一样，一眼能看出它管多长 */
  function renderPrefix(M, L, frame, layer, pm) {
    var it = M.rows.items[0], hl = hlMap(frame);
    var step = prefStep(L.n), marks = {};
    for (var mi = 1; mi <= L.n; mi += step) marks[mi] = true;
    for (var mj = 0; mj < it.cells.length; mj++) if (hl['rows:0:' + mj] || hl['rows:0']) marks[mj] = true;
    var ids = Object.keys(marks).map(Number).filter(function (x) { return x > 0; }).sort(function (a, b) { return a - b; });
    /* 底边贴着数组上方，长的往上长；高度由 structBox 预留，这里只负责排 */
    ids.forEach(function (i, ord) {
      var val = it.cells[i];
      var w = Math.max(26, i * L.cw - 4);
      var el = h('div', 'pnode' + (val == null ? ' empty' : ''));
      el.style.left = (L.x0 + 2) + 'px';
      el.style.top = (L.stTop + PREF_BADGE + (ids.length - 1 - ord) * PREF_PITCH) + 'px';
      el.style.width = w + 'px';
      el.appendChild(h('b', null, val == null ? '—' : fmt(val)));
      if (w >= 56) el.appendChild(h('span', 'prg', '1..' + i));
      if (pm && (pm['rows:0:' + i] || pm['rows:0'])) el.classList.add('path');
      var k = hl['rows:0:' + i] || hl['rows:0']; if (k) el.classList.add(k);
      layer.appendChild(el);
    });
    /* s0 = 0 不管任何元素：单独一枚小徽章放在最上面，被读到时会亮 */
    var bg = h('div', 'pbadge', 's0 = 0 · 空前缀，不管元素');
    bg.style.left = (L.x0 + 2) + 'px';
    bg.style.top = (L.stTop + 2) + 'px';
    if (pm && (pm['rows:0:0'] || pm['rows:0'])) bg.classList.add('path');
    var bhk = hl['rows:0:0'] || hl['rows:0']; if (bhk) bg.classList.add(bhk);
    layer.appendChild(bg);
  }

  /* ST 表：第 k 行的每一格管 2^k 个数，格子宽度就是它管的范围宽度，直接压在原数组上方 */
  function renderSt(M, L, frame, layer, pm) {
    var T = M.st; if (!T || !T.tab) return;
    var hl = hlMap(frame), K = T.K;
    for (var k = 0; k < K && k < 10; k++) {
      var bandTop = L.stTop + (K - 1 - k) * 40;
      var lab = h('div', 'stlab', '长度 ' + (1 << k));
      lab.style.left = (L.x0 + 2) + 'px';
      lab.style.top = bandTop + 'px';
      layer.appendChild(lab);
      var cnt = 0;
      for (var i = 0; i + (1 << k) - 1 < L.n; i++) cnt++;
      for (var i2 = 0; i2 < cnt; i2++) {
        var v = T.tab[k][i2];
        var w = Math.max(10, L.cw * (1 << k) - 4);
        var c = h('div', 'stc' + (v == null ? ' empty' : ''));
        c.style.left = (L.x0 + i2 * L.cw + 2) + 'px';
        c.style.width = w + 'px';
        c.style.top = (bandTop + 13) + 'px';
        c.style.height = '26px';
        c.style.zIndex = String(i2 + 1);
        c.appendChild(h('span', 'stv', v == null ? '—' : fmt(v)));
        var key = 'st:' + k + ':' + i2;
        if (pm && pm[key]) c.classList.add('path');
        var kk = hl[key]; if (kk) c.classList.add(kk);
        layer.appendChild(c);
        /* 右边界单独一根竖线：压在所有格子之上，保证每一格的左右两边都看得见 */
        var ln = h('div', 'stln' + (v == null ? ' empty' : ''));
        ln.style.left = Math.round(L.x0 + i2 * L.cw + w) + 'px';
        ln.style.top = (bandTop + 13) + 'px';
        ln.style.height = '26px';
        ln.style.zIndex = String(300 + i2);
        layer.appendChild(ln);
      }
    }
  }

  function opText(o) {
    if (!o || o.err) return '';
    if (o.kind === 'query') return '查询 ' + (o.ver != null ? 'v' + o.ver + ' ' : '') + '[' + o.l + ',' + o.r + ']' + (o.k != null ? ' · 第 ' + o.k + ' 小' : '');
    if (o.kind === 'point') return '单点改 a[' + o.l + '] = ' + o.x;
    return '区间加 [' + o.l + ',' + o.r + '] ' + (o.x >= 0 ? '+' : '') + o.x;
  }

  function opRange(o) {
    if (!o || o.err) return null;
    return { l: o.l, r: o.r, one: o.kind === 'point' };
  }

  function demoOpIndex(D, cur) {
    if (!D || !D.opAt) return null;
    var idx = 0;
    for (var i = 0; i < D.opAt.length; i++) if (D.opAt[i] <= cur) idx = i;
    return idx;
  }

  function renderOpMarks(M, L, run) {
    var D = S.demo; if (!D || !D.ops || !D.ops.length) return;
    var oi = demoOpIndex(D, run.cur);
    var o = D.ops[oi == null ? 0 : oi];
    var rg = opRange(o); if (!rg) return;
    var layer = h('div', 'opmarks');
    layer.style.cssText = 'position:absolute;inset:0;pointer-events:none;z-index:7';
    var top = L.arrY + L.arrH + 8;
    [['l', rg.l], ['r', rg.r]].forEach(function (p, idx) {
      if (rg.one && idx === 1) return;
      var d = h('div', 'opmk');
      d.style.left = (L.x0 + (p[1] - 1 + 0.5) * L.cw) + 'px';
      d.style.top = top + 'px';
      d.appendChild(h('span', 'k', rg.one ? 'i' : p[0]));
      d.appendChild(h('b', null, String(p[1])));
      layer.appendChild(d);
    });
    $('#canvas').appendChild(layer);
  }

  function updateDemoOpsBar(run) {
    var box = document.getElementById('dp-ops'); if (!box) return;
    var D = S.demo; if (!D) { clear(box); return; }
    var chips0 = box.querySelectorAll('.opchip');
    if (chips0.length !== D.ops.length) {
      clear(box);
      box.appendChild(h('span', 'lb', '演示操作'));
      D.ops.forEach(function (o, i) {
        var chip = h('div', 'opchip');
        chip.appendChild(h('i', null, String(i + 1)));
        chip.appendChild(h('span', 't', opText(o)));
        box.appendChild(chip);
      });
    }
    var oi = demoOpIndex(D, run.cur);
    var chips = box.querySelectorAll('.opchip');
    for (var i = 0; i < chips.length; i++) if (oi != null) chips[i].classList.toggle('on', i === oi);
  }

  function renderPtrs(M, L, layer) {
    var pa = S.lv.algos[S.ai];
    if (!M.ptr || !(S.lv.ptr || (pa && pa.ptr))) return;
    ['L', 'R', 'T'].forEach(function (k) {
      if (M.ptr[k] == null) return;
      var p = h('div', 'ptr ' + k.toLowerCase());
      p.style.left = (L.x0 + (M.ptr[k] + 0.5) * L.cw) + 'px';
      p.style.top = (L.arrY - (L.ptrLift || 30)) + 'px';
      p.appendChild(h('div', 'flag', k));
      p.appendChild(h('div', 'stem'));
      layer.appendChild(p);
    });
  }

  /* 变量芯片的横向落点：数组（可能比视口宽）当前可见段的中心，横向夹紧到视口内 */
  function varCX(L) {
    var cv = document.getElementById('canvas');
    var sc = (S.zoom && S.zoom !== 1) ? S.zoom : 1;
    var zx = sc === 1 ? 0 : (S.zoom > 1 ? 0 : Math.round(cv.clientWidth * (1 - sc) / 2));
    var vw = cv.clientWidth || L.W;
    var vl = ((cv.scrollLeft || 0) - zx) / sc;
    var vr = vl + vw / sc;
    var al = L.x0, ar = L.x0 + L.cw * L.n;
    var c = (al + ar) / 2;
    if (ar > vl && al < vr) c = (Math.max(al, vl) + Math.min(ar, vr)) / 2;
    return { c: c, vl: vl, vr: vr };
  }

  function placeVars(box, L) {
    if (!box || !L) return;
    var r = varCX(L);
    var w = box.offsetWidth || 120;
    var half = w / 2;
    var c = r.c;
    if (r.vr - r.vl <= w) c = (r.vl + r.vr) / 2;
    else c = Math.max(r.vl + half, Math.min(c, r.vr - half));
    box.style.left = Math.round(c) + 'px';
  }

  function varsKey() { return hudKey(); }

  /* 变量芯片（当前和 / 当前最大值）也能拖：位置按「关卡.算法」记，双击复位 */
  function placeOrPin(box, L) {
    var vp = (S.varsPos && S.varsPos.key === varsKey()) ? S.varsPos : null;
    if (vp) { box.style.left = vp.left + 'px'; box.style.top = vp.top + 'px'; }
    else placeVars(box, L);
    bindVarsDrag(box, L);
  }

  function bindVarsDrag(box, L) {
    box.title = '按住拖动，放到顺手的位置（双击复位）';
    box.addEventListener('pointerdown', function (ev) {
      if (ev.button !== 0) return;
      ev.preventDefault();
      var zx = (S.zoom && S.zoom > 0) ? S.zoom : 1;
      var sx = ev.clientX, sy = ev.clientY;
      var l0 = parseFloat(box.style.left) || 0, t0 = parseFloat(box.style.top) || 0;
      box.classList.add('dragging');
      function mv(e) {
        var nl = l0 + (e.clientX - sx) / zx, nt = t0 + (e.clientY - sy) / zx;
        nl = Math.max(24, Math.min(L.W - 24, nl));
        nt = Math.max(-10, Math.min(L.H - 26, nt));
        box.style.left = nl + 'px'; box.style.top = nt + 'px';
        S.varsPos = { key: varsKey(), left: nl, top: nt };
      }
      function up() {
        window.removeEventListener('pointermove', mv);
        window.removeEventListener('pointerup', up);
        box.classList.remove('dragging');
      }
      window.addEventListener('pointermove', mv);
      window.addEventListener('pointerup', up);
    });
    box.addEventListener('dblclick', function (e) {
      e.preventDefault();
      S.varsPos = null;
      render();
    });
  }

  function varsTop(L) {
    var arrLike = L.st === 'array' || L.st === 'moblk';
    if (!arrLike) return L.chipY != null ? L.chipY : Math.max(6, L.stTop - 46);
    return Math.max(L.top + 6, L.arrY - (L.varLift || 92));
  }

  function renderVars(M) {
    S.varsShown = false;
    /* 树页右边已经有「当前和 / 当前最大值」读数盒，再挂一枚芯片就是同一个数显示两遍 */
    if (S.hudShown) return;
    var ks = Object.keys(M.vars || {});
    if (!ks.length) {
      /* 建表 / 起始帧还没产生变量时也占位，保证数组不乱跳 */
      var run0 = S.demo || S;
      (run0.frames || []).some(function (f) { if (f.k === 'var' && f.name) { ks = [f.name]; return true; } return false; });
      if (!ks.length) return;
      var L0 = layout(M);
      var box0 = h('div', 'vars');
      box0.style.top = varsTop(L0) + 'px';
      var LAB0 = { max: '当前最大值', min: '当前最小值', sum: '当前和', best: '当前最优', ans: '答案' };
      var chip0 = h('div', 'vchip idle');
      chip0.appendChild(h('span', 'vk', LAB0[ks[0]] || ks[0]));
      chip0.appendChild(h('b', null, '—'));
      box0.appendChild(chip0);
      $('#canvas').appendChild(box0);
      placeOrPin(box0, L0);
      S.varBox = box0; S.varL = L0; S.varsShown = true;
      return;
    }
    var L = layout(M);
    var box = h('div', 'vars');
    box.style.top = varsTop(L) + 'px';
    var LAB = { max: '当前最大值', min: '当前最小值', sum: '当前和', best: '当前最优', ans: '答案' };
    ks.forEach(function (k) {
      var chip = h('div', 'vchip');
      chip.appendChild(h('span', 'vk', LAB[k] || k));
      chip.appendChild(h('b', null, String(M.vars[k])));
      box.appendChild(chip);
    });
    if (M.answer != null) {
      var aci = h('div', 'vchip ans');
      aci.appendChild(h('span', 'vk', '答案'));
      aci.appendChild(h('b', null, fmt(M.answer)));
      box.appendChild(aci);
    }
    $('#canvas').appendChild(box);
    placeOrPin(box, L);
    S.varBox = box; S.varL = L; S.varsShown = true;
  }

  function renderAnswer(M) {
    var old = $('.answerchip'); if (old) old.remove();
    if (M.answer == null) return;
    /* 有变量芯片行时答案已经并到数组上方，右上角不再重复 */
    if (S.varsShown) return;
    /* 树页的答案已经放进树右边的「最值」模块 */
    if (S.hudShown) return;
    var c = h('div', 'answerchip', '答案 ' + fmt(M.answer));
    c.style.cssText = 'position:absolute;right:14px;top:14px;font-family:var(--mono);font-size:13px;font-weight:700;color:#0b7a45;background:#e6f6ec;border:1px solid #b7e4c9;border-radius:9px;padding:4px 11px;box-shadow:0 2px 10px rgba(15,157,88,.12);z-index:5';
    $('#canvas').appendChild(c);
  }

  function render() {
    var run = S.demo || S;
    var M = stateAt(run.cur, run);
    var L = layout(M);
    var frame = run.frames[run.cur];
    var pm = pathMap(run);
    var canvas = $('#canvas');
    /* clear 会让滚动内容瞬间塌陷、滚动位置被夹回 0，所以先存后还原，执行时视野不跳 */
    var scL = canvas.scrollLeft, scT = canvas.scrollTop;
    if (!canvas.__varsScroll) {
      canvas.__varsScroll = true;
      canvas.addEventListener('scroll', function () {
        if (S.varBox && S.varL && !(S.varsPos && S.varsPos.key === varsKey())) placeVars(S.varBox, S.varL);
      }, { passive: true });
    }
    clear(canvas);
    var layer = h('div', 'canvas-inner');
    layer.style.padding = '0';
    canvas.appendChild(layer);
    canvas.appendChild(renderArray(M, L, frame, pm));
    var struct = h('div', 'struct');
    struct.style.cssText = 'position:absolute;inset:0;pointer-events:none';
    var cur1 = S.lv.algos[S.ai];
    var st = (cur1 && cur1.struct) || S.lv.struct || 'array';
    if (st === 'tree') renderTree(M, L, frame, struct, pm);
    else if (st === 'blocks') renderBlocks(M, L, frame, struct, pm);
    else if (st === 'bit') renderBit(M, L, frame, struct, pm);
    else if (st === 'dbit') renderDbit(M, L, frame, struct, pm);
    else if (st === 'rows') renderRows(M, L, frame, struct, pm);
    else if (st === 'st') renderSt(M, L, frame, struct, pm);
    else if (st === 'moblk') renderMoblk(M, L, frame, struct, pm);
    renderPtrs(M, L, struct);
    canvas.appendChild(struct);
    renderVars(M);
    renderAnswer(M);
    if (S.demo) { renderOpMarks(M, L, run); updateDemoOpsBar(run); }
    if (S.lv.axis === 'value' && M.axis) { /* handled by array labels */ }
    updateNote(frame, run);
    highlightCode(frame);
    /* 缩放层最后包：所有子节点（含 l/r 徽章层）一起缩放，避免错位。
       用 transform 而不是 zoom：transform 的溢出会算进 scrollWidth / scrollHeight，放大后才能真的滚到数组 */
    if (S.zoom && S.zoom !== 1) {
      var zl = h('div', 'cvz');
      var zw = canvas.clientWidth, zh = canvas.clientHeight;
      var zx = S.zoom > 1 ? 0 : Math.round(zw * (1 - S.zoom) / 2);
      var zy = S.zoom > 1 ? 0 : Math.round(zh * (1 - S.zoom) / 2);
      zl.style.cssText = 'position:absolute;left:' + zx + 'px;top:' + zy + 'px;width:' + zw + 'px;height:' + zh + 'px;transform:scale(' + S.zoom + ');transform-origin:0 0';
      var kids = [].slice.call(canvas.children);
      canvas.appendChild(zl);
      kids.forEach(function (k) { zl.appendChild(k); });
    }
    if (!S.demo) renderQueue();
    if (canvas.scrollLeft !== scL) canvas.scrollLeft = scL;
    if (canvas.scrollTop !== scT) canvas.scrollTop = scT;
    /* clear 期间滚动被夹回 0，变量芯片是照夹回去之后的位置摆的，这里补一次 */
    if (S.varBox && S.varL && !(S.varsPos && S.varsPos.key === varsKey())) placeVars(S.varBox, S.varL);
  }


  /* ---------------- guide ---------------- */
  S.result = null;
  S.dotEls = null;

  function curAlgo() { return S.lv.algos[S.ai]; }

  function buildGuide(lv) {
    var g = $('#guide'); var sc = g.scrollTop; clear(g);
    var ac = curAlgo();

    g.appendChild(h('span', 'lvtag', (lv.tree === 'A' ? 'A 树' : 'B 树') + ' · 第 ' + lv.no + ' 关'));
    g.appendChild(h('h1', null, lv.title));
    g.appendChild(h('p', 'lede', lv.lede));

    var q = h('div', 'sec');
    q.appendChild(h('div', 'sec-h', '问题'));
    var card = h('div', 'qcard');
    [['操作', lv.question.op], ['输入', lv.question.input], ['输出', lv.question.output]].forEach(function (r) {
      var row = h('div', 'row');
      row.appendChild(h('span', 'k', r[0]));
      var v = h('span', 'v', r[1]);
      row.appendChild(v); card.appendChild(row);
    });
    q.appendChild(card); g.appendChild(q);

    var ca = h('div', 'sec');
    ca.appendChild(h('div', 'sec-h', '当前算法 · 第 ' + (S.ai + 1) + ' / ' + lv.algos.length + ' 个'));
    var now = h('div', 'nowalgo');
    now.appendChild(h('b', null, ac.name));
    if (ac.note) now.appendChild(h('p', 'nownote', ac.note));
    ca.appendChild(now);
    g.appendChild(ca);

    var dm = demoSpec(ac);
    var ex = h('div', 'sec');
    ex.appendChild(h('div', 'sec-h', '讲解'));
    (dm.s || []).forEach(function (p2, i2) {
      var b = h('button', 'demo');
      b.appendChild(h('span', 'pin', String(i2 + 1)));
      b.appendChild(h('span', null, p2[1]));
      b.addEventListener('click', function () { if (!S.demo) jumpMark(p2[0]); });
      ex.appendChild(b);
    });
    g.appendChild(ex);

    var code = ac.code || lv.code || [];
    var cd = h('div', 'sec');
    cd.appendChild(h('div', 'sec-h', '伪代码 · ' + ac.name));
    var box = h('div', 'codebox'); box.id = 'codebox';
    code.forEach(function (ln, i3) {
      var d = h('div', 'ln'); d.setAttribute('data-line', i3);
      d.appendChild(h('span', 'no', String(i3 + 1)));
      d.appendChild(h('span', null, ln));
      box.appendChild(d);
    });
    cd.appendChild(box); g.appendChild(cd);

    var cx = ac.cx || lv.cx;
    if (cx) {
      var cw = h('div', 'sec');
      cw.appendChild(h('div', 'sec-h', '复杂度'));
      var tb = h('table', 'cx');
      if (ac.cx) {
        var hr = h('tr');
        ['预处理', '单次操作'].forEach(function (t) { hr.appendChild(h('th', null, t)); });
        tb.appendChild(hr);
        var tr2 = h('tr');
        ac.cx.forEach(function (c2) { tr2.appendChild(h('td', null, c2)); });
        tb.appendChild(tr2);
      } else {
        cx.forEach(function (r) {
          var tr = h('tr');
          r.forEach(function (c2) { tr.appendChild(h('td', null, c2)); });
          tb.appendChild(tr);
        });
      }
      cw.appendChild(tb); g.appendChild(cw);
    }

    g.scrollTop = sc;
  }

  function highlightCode(frame) {
    var box = document.getElementById('codebox'); if (!box) return;
    var ln = frame && frame.line != null ? frame.line : -1;
    Array.prototype.forEach.call(box.children, function (n, i) {
      n.classList.toggle('on', i === ln);
    });
  }

  /* ---------------- stage head：算法逐个展开 ---------------- */
  function switchAlgo(i) {
    var lv = S.lv;
    if (!lv || i < 0 || i >= lv.algos.length) return;
    if (document.body.classList.contains('demo-body')) {
      location.href = 'demo.html?l=' + lv.id + '&a=' + i;
      return;
    }
    if (i === S.ai) return;
    pause();
    S.ai = i;
    S.result = null; S.pending = null;
    buildStage(lv); buildGuide(lv); buildOps(lv); buildTimeline();
    renderFmt(lv);
    resetRun(S.live.data, S.live.ops);
    renderData(); checkData(); renderOut();
    if (S.compare) drawCompare();
  }

  /* ---------------- demo：每个算法的演示页 ---------------- */
  function demoSpec(ac) {
    if (ac.demo) return ac.demo;
    return { d: [4, 9, 2, 7, 5, 1], ops: ['q 2,5'], s: [['build', '先看一遍这个算法跑起来的样子。'], ['answer', '演示结束，点「开始操作」自己上手。']] };
  }

  function slideStart(frames, mark, idx, total) {
    if (mark === 'end') return frames.length - 1;
    for (var i = 0; i < frames.length; i++) if (frames[i].m === mark || frames[i].k === mark) return i;
    return Math.min(frames.length - 1, Math.floor(frames.length * idx / Math.max(1, total)));
  }

  function buildDemoRun(ac) {
    var dm = demoSpec(ac);
    var data = (dm.d || [4, 9, 2, 7, 5, 1]).slice();
    var rawList = dm.ops || [dm.op || ('q 1,' + data.length)];
    var ops = [];
    rawList.forEach(function (r) {
      var q = parseCmd(r, data.length, ['query', 'point', 'add', 'kth']);
      if (q && !q.err) ops.push(q);
    });
    var res = ALGS[ac.key].run(data, ops, S.lv);
    var frames = res.frames;
    var raw = (dm.s && dm.s.length ? dm.s : [['build', '看一遍这个算法的做法。'], ['answer', '演示结束。']]);
    var slides = raw.map(function (it, idx) {
      return { at: it[0], text: it[1], start: slideStart(frames, it[0], idx, raw.length) };
    });
    var last = 0;
    slides.forEach(function (sl) { if (sl.start < last) sl.start = last; last = sl.start; });
    slides.forEach(function (sl, idx) {
      sl.end = idx + 1 < slides.length ? slides[idx + 1].start - 1 : frames.length - 1;
      if (sl.end < sl.start) sl.end = sl.start;
    });
    var opAt = null;
    if (ops.length === 1) opAt = [0];
    else if (ops.length > 1) {
      var segs = [], lastM = null;
      for (var fi = 0; fi < frames.length; fi++) {
        var mk = frames[fi].m || null;
        if (mk && mk !== lastM) { segs.push({ m: mk, at: fi }); lastM = mk; }
      }
      var sub = segs.filter(function (s) { return s.m !== 'build'; });
      var want = function (o) { return o.kind === 'query' ? 'query' : 'update'; };
      var got = [], oi = 0;
      sub.forEach(function (s) {
        if (oi < ops.length && s.m === want(ops[oi])) { got[oi] = s.at; oi++; }
      });
      opAt = oi === ops.length ? got : null;
    }
    return { base: res.base, frames: frames, cur: 0, slides: slides, si: 0, timer: null, data: data, ops: ops, opAt: opAt };
  }

  function enterDemo(i) {
    var lv = S.lv; if (!lv) return;
    if (S.demo && S.demo.timer) clearTimeout(S.demo.timer);
    pause();
    S.ai = i;
    S.result = null; S.pending = null;
    var D = buildDemoRun(lv.algos[i]);
    D.cur = D.slides[0].start;
    S.demo = D;
    buildStage(lv); buildGuide(lv); buildOps(lv); buildTimeline();
    playDemo();
  }

  function exitDemo() {
    if (!S.demo) return;
    if (S.demo.timer) clearTimeout(S.demo.timer);
    var lv = S.lv;
    S.demo = null;
    if (document.body.classList.contains('demo-body')) {
      location.href = lv.id + '.html?lab=1&a=' + S.ai;
      return;
    }
    buildStage(lv); buildGuide(lv); buildOps(lv); buildTimeline();
    renderFmt(lv);
    resetRun(S.live.data, S.live.ops);
    renderData(); checkData(); renderOut();
  }

  function demoSlide(d) {
    var D = S.demo; if (!D) return;
    if (D.timer) clearTimeout(D.timer);
    D.si = Math.max(0, Math.min(D.slides.length - 1, D.si + d));
    playDemo();
  }

  function playDemo() {
    var D = S.demo; if (!D) return;
    if (D.timer) clearTimeout(D.timer);
    var sl = D.slides[D.si];
    D.cur = sl.start;
    render(); updateDemoUI();
    var tickD = function () {
      if (S.demo !== D) return;
      if (D.cur < sl.end) { D.cur++; render(); updateDemoUI(); D.timer = setTimeout(tickD, 200); }
    };
    D.timer = setTimeout(tickD, 150);
  }

  function updateDemoUI() {
    var D = S.demo; if (!D) return;
    var sl = D.slides[D.si];
    var t = document.getElementById('dtext'); if (t) t.textContent = sl.text;
    var n = document.getElementById('dstep'); if (n) n.textContent = '第 ' + (D.si + 1) + ' / ' + D.slides.length + ' 段';
    var dots = document.getElementById('ddots');
    if (dots) {
      clear(dots);
      D.slides.forEach(function (x, i) { dots.appendChild(h('i', i === D.si ? 'on' : (i < D.si ? 'past' : ''))); });
    }
    var b1 = document.getElementById('dprev'); if (b1) b1.disabled = D.si === 0;
    var b2 = document.getElementById('dnext'); if (b2) b2.disabled = D.si >= D.slides.length - 1;
    var b3 = document.getElementById('dgo'); if (b3) b3.classList.toggle('on', D.si >= D.slides.length - 1);
    var f = document.getElementById('dmfill');
    if (f) f.style.width = Math.round(100 * (D.cur + 1) / Math.max(1, D.frames.length)) + '%';
  }

  function buildDemoOps(lv) {
    var ops = $('#ops'); clear(ops);
    var ac = lv.algos[S.ai];
    var g = h('div', 'grp demo-grp');
    var gh = h('div', 'grp-h', '演示 · ' + ac.name);
    gh.appendChild(h('span', 'hint', '先看再做'));
    g.appendChild(gh);
    g.appendChild(h('p', 'demo-lede', (ac.note ? ac.note + '。' : '') + '先看一遍它在小数据上怎么走。'));

    var card = h('div', 'demosheet');
    var top = h('div', 'ds-top');
    var st = h('span', 'ds-step'); st.id = 'dstep';
    top.appendChild(st);
    var dots = h('div', 'ds-dots'); dots.id = 'ddots';
    top.appendChild(dots);
    card.appendChild(top);
    var txt = h('p', 'ds-text'); txt.id = 'dtext';
    card.appendChild(txt);

    var row = h('div', 'ds-acts');
    var rep = h('button', 'btn ghost drep', '↻ 重播'); rep.id = 'drep';
    rep.title = '从头重看这段演示';
    rep.addEventListener('click', function () { S.demo.si = 0; playDemo(); updateDemoUI(); });
    var prev = h('button', 'btn ghost', '上一步'); prev.id = 'dprev';
    prev.addEventListener('click', function () { demoSlide(-1); });
    var next = h('button', 'btn ghost', '下一步'); next.id = 'dnext';
    next.addEventListener('click', function () { demoSlide(1); });
    var go = h('button', 'btn primary dgo', '开始操作 →'); go.id = 'dgo';
    go.addEventListener('click', exitDemo);
    row.appendChild(rep); row.appendChild(prev); row.appendChild(next); row.appendChild(go);
    card.appendChild(row);
    g.appendChild(card);
    ops.appendChild(g);
    ops.appendChild(h('div', 'tiny demo-tip', '演示用的是固定的 6 个数，只为看清做法；动手时换成你自己的数据。'));
  }

  function buildDemoTimeline() {
    var tl = $('#timeline'); clear(tl);
    var bar = h('div', 'tl-demo');
    bar.appendChild(h('span', 'dm-tag', '演示'));
    bar.appendChild(h('span', 'dm-hint', '跟着右边的说明看动画，看完点「开始操作 →」进入操作页'));
    var track = h('div', 'dm-track');
    var fill = h('div', 'dm-fill'); fill.id = 'dmfill';
    track.appendChild(fill);
    bar.appendChild(track);
    tl.appendChild(bar);
  }

  function buildStage(lv) {
    var head = $('#stage-head'); clear(head);
    var ac = lv.algos[S.ai];

    var wrap = h('div', 'stp');
    var mid = h('div', 'stp-mid');
    var l1 = h('div', 'stp-line');
    l1.appendChild(h('span', 'stp-idx', '第 ' + (S.ai + 1) + ' / ' + lv.algos.length + ' 个'));
    l1.appendChild(h('span', 'stp-name', ac.name));
    var dm = h('button', 'stp-demo', '看演示');
    dm.title = '重新看一遍这个算法的演示';
    dm.addEventListener('click', function () {
      location.href = 'demo.html?l=' + lv.id + '&a=' + S.ai;
    });
    l1.appendChild(dm);
    mid.appendChild(l1);
    mid.appendChild(h('div', 'stp-note', ac.note || ''));
    wrap.appendChild(mid);
    head.appendChild(wrap);

    var dots = h('div', 'stp-dots');
    lv.algos.forEach(function (a, i) {
      var d = h('button', 'sd' + (i === S.ai ? ' on' : '') + (i < S.ai ? ' done' : ''));
      d.title = (i + 1) + '. ' + a.name;
      d.addEventListener('click', function () { switchAlgo(i); });
      dots.appendChild(d);
    });
    head.appendChild(dots);

    var lg = h('div', 'legend');
    [['var(--read)', '读'], ['var(--write)', '写'], ['var(--tag)', '标记'], ['var(--hit)', '命中'], ['var(--dim)', '未触及'], ['var(--share)', '共享'], ['#b9c3f8', '经过']].forEach(function (it) {
      var sp = h('span');
      var i2 = h('i'); i2.style.background = it[0];
      sp.appendChild(i2); sp.appendChild(document.createTextNode(it[1]));
      lg.appendChild(sp);
    });
    head.appendChild(lg);
  }

  /* ---------------- ops ---------------- */
  function buildOps(lv) {
    if (S.demo) { buildDemoOps(lv); return; }
    var ops = $('#ops'); clear(ops);

    var g1 = h('div', 'grp');
    var gh = h('div', 'grp-h', '初始数组');
    gh.appendChild(h('span', 'hint', '直接改这一行'));
    g1.appendChild(gh);
    var ta = h('textarea', 'dataline');
    ta.id = 'dataline'; ta.rows = 3; ta.spellcheck = false;
    ta.placeholder = '例如：3 1 4 1 5 9 2 6';
    g1.appendChild(ta);
    var lenRow = h('div', 'lenrow');
    lenRow.appendChild(h('span', 'lenlab', 'n ='));
    var nInp = h('input', 'ninput');
    nInp.id = 'ninput'; nInp.type = 'number'; nInp.min = '4'; nInp.max = '64'; nInp.step = '1';
    nInp.value = String(lv.data ? lv.data.length : lv.n);
    function regen() {
      var n = Math.max(4, Math.min(64, parseInt(nInp.value, 10) || 8));
      nInp.value = String(n);
      ta.value = randomArr(n).join(' ');
      checkData();
    }
    nInp.addEventListener('change', regen);
    nInp.addEventListener('keydown', function (e) { if (e.key === 'Enter') { regen(); e.preventDefault(); } });
    lenRow.appendChild(nInp);
    lenRow.appendChild(h('span', 'lenhint', '改完回车 · 随机生成'));
    g1.appendChild(lenRow);
    var rr = h('div', 'rowflex');
    var bRand = h('button', 'btn', '随机');
    bRand.addEventListener('click', function () { ta.value = randomArr(curLen()).join(' '); checkData(); });
    var bInc = h('button', 'btn', '递增');
    bInc.addEventListener('click', function () { ta.value = incArr(curLen()).join(' '); checkData(); });
    var bSame = h('button', 'btn', '全同');
    bSame.addEventListener('click', function () { var n = curLen(); var a = []; for (var i = 0; i < n; i++) a.push(7); ta.value = a.join(' '); checkData(); });
    rr.appendChild(bRand); rr.appendChild(bInc); rr.appendChild(bSame);
    g1.appendChild(rr);
    var applyBtn = h('button', 'btn primary');
    applyBtn.id = 'apply';
    applyBtn.addEventListener('click', applyAll);
    g1.appendChild(applyBtn);
    var preNote = h('div', 'tiny', '应用 = 改数组；建表 / 建树在队列的「预处理」那一格里跑');
    g1.appendChild(preNote);
    var note = h('div', 'tiny'); note.id = 'datanote';
    g1.appendChild(note);
    ops.appendChild(g1);

    var g2 = h('div', 'grp');
    var gh2 = h('div', 'grp-h', '操作队列');
    gh2.appendChild(h('span', 'hint', '一行一条'));
    g2.appendChild(gh2);
    var qta = h('textarea', 'opsline');
    qta.id = 'opsline'; qta.rows = 5; qta.spellcheck = false;
    qta.placeholder = 'q 2,8\nq 1,8\nm 3,9\nm 2,5,3';
    g2.appendChild(qta);
    var fmtBox = h('div', 'fmt'); fmtBox.id = 'fmt';
    g2.appendChild(fmtBox);
    var qrow = h('div', 'qrow');
    var bPrev = h('button', 'btn', '上一步'); bPrev.id = 'qprev';
    bPrev.addEventListener('click', function () { qSelTo(S.qsel - 1); });
    var bRun = h('button', 'btn primary', '执行'); bRun.id = 'runq';
    bRun.addEventListener('click', runQueue);
    var bNext = h('button', 'btn', '下一步'); bNext.id = 'qnext';
    bNext.addEventListener('click', function () { qSelTo(S.qsel + 1); });
    qrow.appendChild(bPrev); qrow.appendChild(bRun); qrow.appendChild(bNext);
    g2.appendChild(qrow);
    g2.appendChild(h('div', 'tiny', '第一次点「执行」= 把这几行载入画布；之后点「执行」= 跑选中的那一格（Ctrl+Enter 同样）'));
    var out = h('div', 'out'); out.id = 'out';
    g2.appendChild(out);
    ops.appendChild(g2);

    var g3 = h('div', 'grp');
    var gh3 = h('div', 'grp-h', '对比');
    gh3.appendChild(h('span', 'hint', '看过的算法'));
    var tb = h('button', 'btn', '访问次数对比');
    tb.id = 'cmp';
    tb.addEventListener('click', function () { S.compare = !S.compare; tb.classList.toggle('on', S.compare); drawCompare(); });
    gh3.appendChild(tb);
    g3.appendChild(gh3);
    var bars = h('div', 'bars'); bars.id = 'bars';
    g3.appendChild(bars);
    ops.appendChild(g3);

    ta.addEventListener('input', function () { checkData(); });
    ta.addEventListener('blur', function () { normalizeData(); });
    qta.value = S.queueText != null ? S.queueText : opsToText(S.live.ops);
    qta.addEventListener('input', function () { S.queueText = qta.value; S.queueDirty = true; qta.classList.remove('bad'); });
    qta.addEventListener('keydown', function (e) {
      if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) { e.preventDefault(); runQueue(); }
    });
    renderFmt(lv);
    renderData();
    checkData();
  }

  function curLen() {
    var ta = document.getElementById('dataline');
    var a = parseData(ta ? ta.value : '');
    return a.ok ? a.data.length : S.live.data.length;
  }

  var EXAMPLES = { query: 'q l r', point: 'm x y', add: 'm l r x', kth: 'q l r k' };

  function parseCmd(raw, n, allowed, vers) {
    var t = String(raw).trim().replace(/，/g, ',').replace(/\s+/g, ' ');
    if (!t) return null;
    var m = t.match(/^([^\s,]+)[\s,]+(.*)$/);
    var head = m ? m[1] : t, rest = m ? m[2] : '';
    var nums = rest.split(/[\s,]+/).filter(function (x) { return x !== ''; }).map(Number);
    var H = head.toLowerCase();
    var isQ = /^(q|query|查|查询|查询区间|询问|ask)$/.test(H);
    var isM = /^(m|mod|modify|改|修改|单点修改|设|set|点改|point|p|加|区间加法|add|a)$/.test(H);
    if (!isQ && !isM) return { err: '无法识别指令「' + head + '」——查询用 q l r，修改用 m x y 或 m l r x' };
    /* 有版本的树（可持久化）：三参数查询 = 版本 + 区间 */
    if (isQ && vers && nums.length === 3) {
      for (var z0 = 0; z0 < 3; z0++) if (!isFinite(nums[z0])) return { err: '参数必须是整数' };
      var qv0 = nums[0], vl0 = nums[1], vr0 = nums[2];
      if (!(qv0 >= 1)) return { err: '版本号从 1 开始：q x l r，x 是第几个版本' };
      if (!(vl0 >= 1 && vr0 <= n && vl0 <= vr0)) return { err: '区间应为 1 ≤ l ≤ r ≤ ' + n };
      if (allowed.indexOf('query') < 0) return { err: '当前算法不支持查询（q x l r）' };
      return { kind: 'query', ver: qv0, l: vl0, r: vr0 };
    }
    if (!nums.length) return { err: (isQ ? '查询' : '修改') + '后面要跟参数：' + (isQ ? 'q l r' : 'm x y / m l r x') };
    for (var z = 0; z < nums.length; z++) if (!isFinite(nums[z])) return { err: '参数必须是整数' };
    if (isQ && nums.length > 3) return { err: '参数太多：查询是 q l r，带版本是 q x l r，第 k 小是 q l r k' };
    if (isM && nums.length > 3) return { err: '参数太多：修改是 m x y 或 m l r x' };
    if (isQ && nums.length < 2) return { err: '参数不足：查询写成 q l r' + (vers ? '，带版本是 q x l r' : '') };

    var kind = isQ ? (nums.length >= 3 ? 'kth' : 'query') : (nums.length >= 3 ? 'add' : 'point');

    if (allowed.indexOf(kind) < 0) {
      return { err: '本关不支持 ' + CMD_NAME[kind] + '（' + EXAMPLES[kind] + '），只支持 ' + allowed.map(function (k) { return CMD_NAME[k] + ' ' + EXAMPLES[k]; }).join(' / ') };
    }

    if (kind === 'kth') {
      var kl = nums[0], kr = nums[1], kk = nums[2];
      if (!(kl >= 1 && kr <= n && kl <= kr)) return { err: '区间应为 1 ≤ l ≤ r ≤ ' + n };
      if (!(kk >= 1 && kk <= kr - kl + 1)) return { err: 'k 应在 1..' + (kr - kl + 1) + '（区间长度）' };
      return { kind: 'query', l: kl, r: kr, k: kk };
    }
    if (kind === 'query') {
      var l = nums[0], r = nums[1];
      if (!(l >= 1 && r <= n && l <= r)) return { err: '区间应为 1 ≤ l ≤ r ≤ ' + n };
      return { kind: 'query', l: l, r: r };
    }
    if (kind === 'add') {
      var al = nums[0], ar = nums[1], ax = nums[2];
      if (!(al >= 1 && ar <= n && al <= ar)) return { err: '区间应为 1 ≤ l ≤ r ≤ ' + n };
      return { kind: 'add', l: al, r: ar, x: ax };
    }
    var x = nums[0];
    if (!(x >= 1 && x <= n)) return { err: '下标应在 1..' + n };
    if (nums.length < 2) return { err: '单点修改要写成 m x y' };
    return { kind: 'point', l: x, r: x, x: nums[1] };
  }

  var CMD_NAME = { query: '查询', point: '单点修改', add: '区间加法', kth: '第k小' };

  function cmdText(o) {
    if (o.kind === 'query' && o.k != null) return 'q ' + o.l + ',' + o.r + ',' + o.k;
    if (o.kind === 'query') return 'q ' + o.l + ',' + o.r;
    if (o.kind === 'point') return 'm ' + o.l + ',' + o.x;
    return 'm ' + o.l + ',' + o.r + ',' + o.x;
  }

  function insertLine(txt) {
    var ta = document.getElementById('opsline'); if (!ta) return;
    var v = ta.value.replace(/\s+$/, '');
    ta.value = (v ? v + '\n' : '') + txt;
    S.queueText = ta.value; S.queueDirty = true; ta.classList.remove('bad');
    ta.focus();
  }

  function renderFmt(lv) {
    var box = document.getElementById('fmt'); if (!box) return; clear(box);
    var allowed = curAlgo().cmds || lv.cmds || ['query'];
    var narrow = !!curAlgo().cmds;
    var vers = !!curAlgo().vers;
    var defs = [
      { k: 'query', sample: vers ? 'q 1,2,8' : 'q 2,8', desc: vers ? '在版本 1 上求 a[l..r] 的' + (lv.op2 || '答案') : '求 a[l..r] 的' + (lv.op2 || '答案') },
      { k: 'point', sample: 'm 4,7', desc: '把 a[4] 改成 7' },
      { k: 'add', sample: 'm 2,5,3', desc: '把 a[2..5] 每项加 3' },
      { k: 'kth', sample: 'q 2,8,3', desc: '区间内第 3 小的数' }
    ];
    defs.forEach(function (d) {
      var ok = allowed.indexOf(d.k) >= 0;
      var line = h('div', ok ? '' : 'off');
      var a = h('span', 'l', d.sample);
      if (ok) a.addEventListener('click', function () { insertLine(d.sample); });
      line.appendChild(a);
      line.appendChild(document.createTextNode('  ' + d.desc + (ok ? '' : (narrow ? '（这个算法不支持）' : '（本关不支持）'))));
      box.appendChild(line);
    });
    var tip = h('div', 'tiny', vers
      ? 'q x l r = 在版本 x 上问 a[l..r]；版本 1 是最初那棵树，每写一条 m 就多一个版本。只写 q l r 就是问最新版本。m x y 是单点改，下标 1 起、含两端'
      : 'q = 查询，m = 修改；参数 2 个是区间/单点，3 个是第 k 小/区间加；下标 1 起、含两端。可以写多行，一行一条');
    box.appendChild(tip);
  }

  function parseData(text) {
    var raw = String(text).replace(/[，、]/g, ',').split(/[\s,]+/).filter(function (x) { return x !== ''; });
    if (!raw.length) return { ok: false, err: '至少写一个数' };
    if (raw.length > 40) return { ok: false, err: '最多 40 个数' };
    var out = [];
    for (var i = 0; i < raw.length; i++) {
      if (!/^-?\d+$/.test(raw[i])) return { ok: false, err: '第 ' + (i + 1) + ' 个不是整数：' + raw[i] };
      var v = parseInt(raw[i], 10);
      if (v < -999 || v > 9999) return { ok: false, err: '数值请控制在 -999 ~ 9999' };
      out.push(v);
    }
    return { ok: true, data: out };
  }

  function renderData() {
    var ta = document.getElementById('dataline'); if (!ta) return;
    if (document.activeElement !== ta) ta.value = S.live.data.join(' ');
  }

  function normalizeData() {
    var ta = document.getElementById('dataline'); if (!ta) return;
    var r = parseData(ta.value);
    if (r.ok) ta.value = r.data.join(' ');
  }

  function checkData() {
    var ta = document.getElementById('dataline'); if (!ta) return;
    var r = parseData(ta.value);
    var note = document.getElementById('datanote');
    if (!r.ok) {
      ta.classList.add('bad');
      if (note) note.textContent = '✕ ' + r.err;
      updateApply(false);
      return;
    }
    ta.classList.remove('bad');
    var diff = r.data.join() !== S.live.data.join();
    if (note) note.textContent = '共 ' + r.data.length + ' 个数' + (diff ? ' · 有改动未应用' : ' · 与画布一致');
    updateApply(diff);
  }

  function updateApply(diff) {
    var b = document.getElementById('apply'); if (!b) return;
    clear(b);
    b.appendChild(document.createTextNode(diff ? '应用数组' : '已应用'));
    if (diff) b.appendChild(h('span', 'badge', '未应用'));
    b.disabled = !diff;
  }

  function applyAll() {
    var ta = document.getElementById('dataline'); if (!ta) return;
    pause();
    var r = parseData(ta.value);
    if (!r.ok) { checkData(); return; }
    S.live.data = r.data.slice();
    S.result = null;
    var q = readQueue();
    if (!q.ok) {
      S.live.ops = [];
      if (q.el) { q.el.classList.add('bad'); q.el.value = ''; }
      S.queueText = '';
      resetRun(S.live.data, S.live.ops);
      renderOut({ err: q.err + ' —— 队列已清空' });
    } else {
      if (q.el) q.el.classList.remove('bad');
      S.live.ops = q.ops;
      S.queueDirty = false;
      resetRun(S.live.data, S.live.ops);
      renderOut();
    }
    renderData(); checkData();
    if (S.compare) drawCompare();
  }

  /* ---------------- 操作队列 ---------------- */
  var OFFLINE = { 'a1.mo': 1, 'a2.mo': 1, 'b1.mo': 1, 'b2.mo': 1 };

  function isOffline() { var ac = curAlgo(); return !!(ac && OFFLINE[ac.key]); }

  function opCmd(o) {
    if (!o) return '';
    if (o.kind === 'query') return 'q ' + (o.ver != null ? o.ver + ' ' : '') + o.l + ' ' + o.r + (o.k != null ? ' ' + o.k : '');
    if (o.kind === 'point') return 'm ' + o.l + ' ' + o.x;
    return 'm ' + o.l + ' ' + o.r + ' ' + o.x;
  }

  function opsToText(list) {
    return (list || []).map(opCmd).filter(function (t) { return t; }).join('\n');
  }

  /* 把帧序列切成「预处理 + 一条条操作」的段 */
  function buildSegs() {
    var list = [];
    var bb = buildBounds(S.frames);
    if (bb) {
      var visits = countVisits(S.frames, bb, null).total;
      var off = isOffline();
      if (visits > 0 || off) list.push({ kind: 'pre', oi: null, start: bb.start, end: bb.end, visits: visits });
    }
    opBounds(S.frames).slice().sort(function (x, y) { return x.start - y.start; }).forEach(function (r) {
      list.push({ kind: 'op', oi: r.oi, start: r.start, end: r.end, tagged: r.tagged });
    });
    return list;
  }

  /* 离线算法预处理前按输入顺序摆，预处理后按真正的执行顺序摆 */
  function orderQueue() {
    var pre = null, ops = [];
    (S.segs || []).forEach(function (sg) { if (sg.kind === 'pre') pre = sg; else ops.push(sg); });
    if (!S.moReordered) ops.sort(function (x, y) { return x.oi - y.oi; });
    S.qlist = (pre ? [pre] : []).concat(ops);
  }

  function rebuildQueue() {
    S.segs = buildSegs();
    S.qans = {};
    S.preDone = false;
    S.moReordered = false;
    orderQueue();
    S.qsel = 0;
    setTL(S.qlist[0]);
  }

  function setTL(seg) {
    if (!seg) S.tl = { s: 0, e: Math.max(0, S.frames.length - 1) };
    else S.tl = { s: seg.start, e: Math.max(seg.start, seg.end) };
    buildDots(); updateTimeline();
  }

  function previewAt(i) {
    var seg = S.qlist && S.qlist[i];
    if (!seg) return S.frames.length ? S.frames.length - 1 : 0;
    return seg.start - 1;
  }

  function previewTo(i) {
    S.cur = Math.max(-1, Math.min(S.frames.length - 1, i));
    render(); updateTimeline();
  }

  function segSteps(seg) {
    var c = 0;
    for (var i = seg.start; i <= seg.end; i++) if (isVisit(S.frames[i])) c++;
    return c;
  }

  function qSelTo(i) {
    if (!S.qlist || !S.qlist.length) return;
    i = Math.max(0, Math.min(S.qlist.length - 1, i));
    pause();
    var seg = S.qlist[i];
    for (var k = i; k < S.qlist.length; k++) {
      var s2 = S.qlist[k];
      if (s2.kind === 'op') delete S.qans[s2.oi];
    }
    if (seg.kind === 'pre') {
      S.preDone = false;
      if (S.moReordered) { S.moReordered = false; orderQueue(); i = 0; seg = S.qlist[0]; }
    }
    S.qsel = i;
    S.result = null;
    previewTo(previewAt(i));
    setTL(S.qlist[i]);
    renderOut();
    renderQueue();
    if (S.compare) { S.cmpScope = seg.kind === 'pre' ? { build: true } : { oi: seg.oi }; drawCompare(); }
  }

  function readQueue() {
    var ta = document.getElementById('opsline');
    var n = S.live.data.length;
    var ac = curAlgo();
    var allowed = ac.cmds || S.lv.cmds || ['query'];
    var vers = !!ac.vers;
    var lines = (ta ? ta.value : '').split(/\r?\n/);
    var ops = [], errs = [], vcnt = 1;
    lines.forEach(function (line, i) {
      var raw = line.trim(); if (!raw) return;
      var r = parseCmd(raw, n, allowed, vers);
      if (r && !r.err) {
        if (r.ver != null && (r.ver < 1 || r.ver > vcnt)) {
          r = { err: '版本 v' + r.ver + ' 还不存在：这一行之前只到 v' + vcnt + '（版本 1 是建好的那棵树，每写一条 m 多一个版本）' };
        } else if (r.kind === 'point') vcnt++;
      }
      if (r && r.err) errs.push('第 ' + (i + 1) + ' 行「' + raw + '」：' + r.err.replace('本关不支持', ac.cmds ? '当前算法不支持' : '本关不支持'));
      else if (r) ops.push(r);
    });
    if (errs.length) return { ok: false, ops: [], err: errs[0] + (errs.length > 1 ? '（另有 ' + (errs.length - 1) + ' 处错误）' : ''), el: ta };
    return { ok: true, ops: ops, el: ta };
  }

  function loadQueue() {
    var ta = document.getElementById('opsline'); if (!ta) return;
    var r = readQueue();
    if (!r.ok) { ta.classList.add('bad'); renderOut({ err: r.err }); return; }
    ta.classList.remove('bad');
    S.live.ops = r.ops;
    S.queueDirty = false;
    S.result = null;
    resetRun(S.live.data, S.live.ops);
    renderOut();
    if (S.compare) drawCompare();
  }

  function runQueue() {
    if (!S.qlist || S.queueDirty) { loadQueue(); return; }
    execSelected();
  }

  function execSelected() {
    if (!S.qlist || !S.qlist.length) return;
    var seg = S.qlist[S.qsel]; if (!seg) return;
    if (seg.kind === 'op' && isOffline() && !S.preDone) {
      renderOut({ err: '先执行「预处理」——' + curAlgo().name + ' 是离线算法，要先把询问排好序' });
      return;
    }
    pause();
    S.cmpScope = seg.kind === 'pre' ? { build: true } : { oi: seg.oi };
    S.result = null;
    if (seg.kind === 'op') delete S.qans[seg.oi];
    setTL(seg);
    previewTo(previewAt(S.qsel));
    if (seg.start >= seg.end) { S.onUntil = null; afterSeg(seg); return; }
    S.onUntil = function () { afterSeg(seg); };
    playUntil(seg.end);
    renderQueue();
  }

  function afterSeg(seg) {
    S.onUntil = null;
    pause();
    var v = null, at = -1;
    for (var i = seg.start; i <= seg.end; i++) {
      var f = S.frames[i];
      if (f && f.k === 'answer') { v = f.v; at = i; }
    }
    var steps = segSteps(seg);
    if (seg.kind === 'pre') {
      S.preDone = true;
      if (isOffline()) { S.moReordered = true; orderQueue(); }
      renderOut({ pre: true, steps: steps });
    } else {
      var o = S.live.ops[seg.oi];
      if (v == null) {
        S.qans[seg.oi] = null;
        if (o && o.kind === 'query') {
          var hint = '';
          for (var j = seg.end; j >= seg.start; j--) if (S.frames[j].k === 'note' && S.frames[j].note) { hint = S.frames[j].note; break; }
          if (hint.length > 46) hint = hint.slice(0, 46) + '…';
          renderOut({ noans: opText(o) + ' —— 这个算法不回答' + (hint ? '：' + hint : '') });
        } else {
          renderOut({ done: opText(o) });
        }
      }
      else {
        S.qans[seg.oi] = v;
        S.result = { cmd: opText(o), value: v, steps: steps, algo: curAlgo().name };
        renderOut();
      }
    }
    if (at >= 0) { S.cur = at; render(); updateTimeline(); }
    var next = S.qsel + 1;
    if (next < S.qlist.length) S.qsel = next;
    renderQueue();
    if (S.compare) drawCompare();
  }

  /* 画布右上角的操作方框：一条操作一格，询问旁边留一个答案小格 */
  function renderQueue() {
    if (S.demo) return;
    if (document.body && document.body.classList.contains('demo-body')) return;
    var cv = document.getElementById('canvas'); if (!cv) return;
    var old = document.getElementById('opq'); if (old && old.parentNode) old.parentNode.removeChild(old);
    if (!S.qlist || !S.qlist.length) return;
    var box = h('div', 'opq'); box.id = 'opq';
    /* 挂在画布外面（.stage 上），画布缩放 / 滚动时方框不动 */
    box.style.top = Math.max(10, cv.offsetTop + 10) + 'px';
    box.appendChild(h('div', 'opq-h', '操作队列'));
    S.qlist.forEach(function (seg, i) {
      var b = h('div', 'opbox' + (seg.kind === 'pre' ? ' pre' : ''));
      if (i === S.qsel) b.classList.add('on');
      var done = seg.kind === 'pre' ? S.preDone : (S.qans[seg.oi] !== undefined);
      if (done) b.classList.add('done');
      b.appendChild(h('span', 'ono', String(i + 1)));
      b.appendChild(h('span', 'otxt', seg.kind === 'pre' ? '预处理' : opText(S.live.ops[seg.oi])));
      var o = seg.kind === 'op' ? S.live.ops[seg.oi] : null;
      if (o && o.kind === 'query') {
        var v = S.qans[seg.oi];
        b.appendChild(h('div', 'ansbox' + (v == null ? ' empty' : ''), v == null ? '' : fmt(v)));
      }
      b.addEventListener('click', function () {
        var wasSel = (S.qsel === i);
        var ranPre = seg.kind === 'pre' && S.preDone;
        qSelTo(i);
        /* 已经选中的预处理格再点一次就直接执行：它永远是第一格，点它不该毫无反应。
           查询格不这样跑：前面没跑完就跳过去，preDone 会和画面状态对不上。 */
        if (wasSel && !ranPre && seg.kind === 'pre') execSelected();
      });
      box.appendChild(b);
    });
    var host = cv.parentNode || cv;
    host.appendChild(box);
  }

  function renderOut(o) {
    var box = document.getElementById('out'); if (!box) return; clear(box);
    box.className = 'out';
    if (o && o.err) { box.classList.add('err'); box.appendChild(h('div', 'oe', '✕ ' + o.err)); return; }
    if (o && o.wait) { box.classList.add('wait'); box.appendChild(h('div', 'ow', '演示中… 读帧后会给出结果')); return; }
    if (o && o.done) {
      box.classList.add('done');
      box.appendChild(h('div', 'od', '✓ ' + o.done + ' —— 已写进数组'));
      box.appendChild(h('div', 'oi2', '接着点「执行」跑队列里的下一条'));
      return;
    }
    if (o && o.noans) { box.classList.add('err'); box.appendChild(h('div', 'oe', '✕ ' + o.noans)); return; }
    if (o && o.pre) {
      box.classList.add('done');
      box.appendChild(h('div', 'od', '✓ 预处理完成 · ' + o.steps + ' 步'));
      box.appendChild(h('div', 'oi2', '接着执行队列里的下一条操作'));
      return;
    }
    if (!S.result) { box.classList.add('idle'); box.appendChild(h('div', 'oi', '点「执行」跑队列里选中的那一格，结果显示在这里')); return; }
    var r = S.result;
    box.appendChild(h('div', 'oh', '输出'));
    var row = h('div', 'orow');
    row.appendChild(h('div', 'ov', fmt(r.value)));
    var meta = h('div', 'ometa');
    meta.appendChild(h('div', 'oc', r.cmd));
    meta.appendChild(h('div', 'os', r.steps + ' 步' + (r.steps ? '' : '（没访问节点）') + ' · ' + r.algo));
    row.appendChild(meta);
    box.appendChild(row);
  }

  /* ---------------- compare ---------------- */
  function drawCompare() {
    var bars = document.getElementById('bars'); if (!bars) return; clear(bars);
    if (!S.compare) return;
    var lv = S.lv;
    var scope = S.cmpScope || { build: true };
    var oi = scope.build ? null : scope.oi;
    var ops = scope.build ? [] : S.live.ops.slice(0, oi + 1);
    var label = scope.build ? '预处理（建表 / 建树）' : ('本次：' + (opText(S.live.ops[oi]) || '操作'));
    var rows = [];
    for (var k = 0; k <= S.ai; k++) {
      var a = lv.algos[k];
      var cnt = 0;
      try {
        var r = ALGS[a.key].run(S.live.data.slice(), clone(ops), lv);
        var rb = null;
        if (scope.build) rb = buildBounds(r.frames);
        else {
          var rs = opBounds(r.frames);
          for (var q = 0; q < rs.length; q++) if (rs[q].oi === oi) { rb = rs[q]; break; }
        }
        if (rb) cnt = countVisits(r.frames, rb, null).total;
      } catch (e) { cnt = 0; }
      rows.push({ name: a.name, reads: cnt, cur: k === S.ai });
    }
    bars.appendChild(h('div', 'tiny cap', label + ' · 访问节点的次数，越少越好'));
    var max = Math.max.apply(null, rows.map(function (r) { return r.reads; }).concat([1]));
    rows.forEach(function (r) {
      var b = h('div', 'bar' + (r.cur ? ' cur' : ''));
      b.appendChild(h('span', 'nm', r.name));
      var tr = h('div', 'tr'), fi = h('div', 'fi');
      fi.style.width = Math.max(2, Math.round(r.reads / max * 100)) + '%';
      tr.appendChild(fi); b.appendChild(tr);
      b.appendChild(h('span', 'nu', String(r.reads)));
      bars.appendChild(b);
    });
  }

  /* ---------------- timeline ---------------- */
  function buildTimeline() {
    if (S.demo) { buildDemoTimeline(); return; }
    var tl = $('#timeline'); clear(tl);

    var ctl = h('div', 'tl-ctl');
    ctl.appendChild(iconBtn('⏮', function () { var t = S.tl || { s: 0 }; goto(t.s); })).title = '回到这一段开头';
    ctl.appendChild(iconBtn('‹', function () { step(-1); })).title = '上一步（←）';
    var bPlay = iconBtn('▶', togglePlay); bPlay.classList.add('play');
    ctl.appendChild(bPlay);
    ctl.appendChild(iconBtn('›', function () { step(1); })).title = '下一步（→）';
    ctl.appendChild(iconBtn('⏭', function () { var t = S.tl || { e: S.frames.length - 1 }; goto(t.e); })).title = '跳到这一段结尾';
    tl.appendChild(ctl);

    var body = h('div', 'tl-body');
    var track = h('div', 'track'); track.id = 'track';
    var dots = h('div', 'dots'); dots.id = 'dots';
    track.appendChild(dots);
    track.appendChild(h('div', 'rail'));
    var fill = h('div', 'fill'); fill.id = 'fill';
    track.appendChild(fill);
    var knob = h('div', 'knob'); knob.id = 'knob';
    track.appendChild(knob);
    body.appendChild(track);
    var note = h('div', 'tl-note'); note.id = 'tl-note';
    body.appendChild(note);
    tl.appendChild(body);

    var sp = h('div', 'tl-speed');
    sp.appendChild(h('span', 'sl', '慢'));
    var rg = h('input'); rg.type = 'range'; rg.min = '25'; rg.max = '400'; rg.step = '25';
    rg.value = String(Math.round(S.speed * 100)); rg.id = 'spd';
    var lab = h('b', 'spdv', S.speed.toFixed(1) + '×');
    rg.addEventListener('input', function () {
      S.speed = (+rg.value) / 100;
      lab.textContent = S.speed.toFixed(1) + '×';
      if (S.playing) { clearTimeout(S.timer); tick(); }
    });
    sp.appendChild(rg); sp.appendChild(lab); sp.appendChild(h('span', 'sl', '快'));
    tl.appendChild(sp);

    var dragging = false;
    function seekTo(clientX) {
      var r = track.getBoundingClientRect();
      var p = Math.max(0, Math.min(1, (clientX - r.left) / r.width));
      var t = S.tl || { s: 0, e: S.frames.length - 1 };
      goto(Math.round(t.s + p * (t.e - t.s)));
    }
    track.addEventListener('pointerdown', function (e) {
      dragging = true; pause();
      if (track.setPointerCapture) track.setPointerCapture(e.pointerId);
      seekTo(e.clientX);
    });
    track.addEventListener('pointermove', function (e) { if (dragging) seekTo(e.clientX); });
    track.addEventListener('pointerup', function () { dragging = false; });
    track.addEventListener('pointercancel', function () { dragging = false; });

    document.addEventListener('keydown', function (e) {
      var t = e.target;
      if (t && (t.tagName === 'INPUT' || t.tagName === 'TEXTAREA')) return;
      if (e.key === 'ArrowLeft') { e.preventDefault(); step(-1); }
      else if (e.key === 'ArrowRight') { e.preventDefault(); step(1); }
      else if (e.key === ' ') { e.preventDefault(); togglePlay(); }
    });
  }

  function step(d) {
    pause(); S.until = null;
    var t = S.tl || { s: 0, e: S.frames.length - 1 };
    goto(Math.max(t.s, Math.min(t.e, S.cur + d)));
  }

  function iconBtn(txt, fn) { var b = h('button', null, txt); b.addEventListener('click', fn); return b; }

  function buildDots() {
    var box = document.getElementById('dots'); if (!box) return;
    clear(box); S.dotEls = [];
    var n = S.frames.length;
    if (!n) return;
    var t = S.tl || { s: 0, e: n - 1 };
    var s0 = Math.max(0, Math.min(n - 1, t.s)), e0 = Math.max(s0, Math.min(n - 1, t.e));
    var span = Math.max(1, e0 - s0);
    var list = [];
    for (var i = s0; i <= e0; i++) if (isVisit(S.frames[i])) list.push(i);
    var stride = list.length > 600 ? Math.ceil(list.length / 600) : 1;
    for (var k = 0; k < list.length; k += stride) {
      var idx = list[k];
      var d = h('i', 'dot');
      d.setAttribute('data-i', String(idx));
      d.style.left = (Math.round((idx - s0) / span * 10000) / 100) + '%';
      box.appendChild(d);
      S.dotEls.push(d);
    }
  }

  function paintDots() {
    if (!S.dotEls) return;
    for (var k = 0; k < S.dotEls.length; k++) {
      var i = +S.dotEls[k].getAttribute('data-i');
      var cls = 'dot' + (i === S.cur ? ' on' : (i < S.cur ? ' past' : ''));
      if (S.dotEls[k].className !== cls) S.dotEls[k].className = cls;
    }
  }

  function updateTimeline() {
    var n = S.frames.length;
    var t = S.tl || { s: 0, e: n - 1 };
    var span = Math.max(1, t.e - t.s);
    var p = Math.max(0, Math.min(1, (S.cur - t.s) / span));
    var fill = document.getElementById('fill'), knob = document.getElementById('knob');
    if (!fill) return;
    fill.style.width = (p * 100) + '%';
    knob.style.left = (p * 100) + '%';
    paintDots();
  }

  function updateNote(frame, run) {
    run = run || S;
    var msg = frame && frame.note ? frame.note : '';
    var note = document.getElementById('tl-note');
    if (note) {
      clear(note);
      var vst = scopeStats(run.frames, run.cur);
      note.appendChild(h('span', 'st', vst.done + ' / ' + vst.total + ' 步'));
      note.appendChild(h('span', 'msg', msg));
    }
    var dn = document.getElementById('dp-note');
    if (dn) {
      clear(dn);
      var vst2 = scopeStats(run.frames, run.cur);
      dn.appendChild(h('span', 'st', vst2.done + ' / ' + vst2.total + ' 步'));
      dn.appendChild(h('span', 'msg', msg));
    }
  }

  function goto(i) {
    var run = S.demo || S;
    run.cur = Math.max(0, Math.min(run.frames.length - 1, i));
    if (S.demo) {
      for (var z = 0; z < S.demo.slides.length; z++) if (S.demo.slides[z].start <= S.demo.cur) S.demo.si = z;
      render(); updateDemoUI();
      return;
    }
    render(); updateTimeline();
  }

  function jumpMark(m) {
    for (var i = 0; i < S.frames.length; i++) if (m && S.frames[i].m === m) { pause(); goto(i); return; }
    for (var j = 0; j < S.frames.length; j++) if (S.frames[j].opd || S.frames[j].m === 'build') { pause(); goto(j); return; }
  }

  function togglePlay() { if (S.playing) pause(); else play(); }

  function play() { var t = S.tl || { e: S.frames.length - 1 }; playUntil(t.e); }

  function playUntil(end) {
    if (S.playing) return;
    if (S.cur >= end) S.cur = 0;
    S.until = end;
    S.playing = true;
    var btn = document.querySelector('.tl-ctl .play'); if (btn) btn.textContent = '❚❚';
    tick();
  }

  function tick() {
    if (!S.playing) return;
    var end = S.until != null ? S.until : S.frames.length - 1;
    S.timer = setTimeout(function () {
      if (S.cur < end) { goto(S.cur + 1); tick(); }
      else {
        pause();
        var cb = S.onUntil; S.onUntil = null;
        if (cb) cb();
      }
    }, 240 / S.speed);
  }

  function pause() {
    S.playing = false; clearTimeout(S.timer);
    var btn = document.querySelector('.tl-ctl .play'); if (btn) btn.textContent = '▶';
  }

  /* ---------------- boot ---------------- */
  function randomArr(n) {
    var a = [];
    for (var i = 0; i < n; i++) a.push(Math.floor(Math.random() * 90) + 5);
    return a;
  }
  function incArr(n) { var a = []; for (var i = 0; i < n; i++) a.push((i + 1) * 3); return a; }

  function resetRun(data, ops) {
    var algo = S.lv.algos[S.ai];
    var res = ALGS[algo.key].run(data.slice(), clone(ops), S.lv);
    S.base = res.base; S.frames = res.frames;
    if (!S.frames.length) S.frames.push({ k: 'note', line: 0, note: '还没有指令 —— 在右边的「操作队列」里写几行，例如 ' + (EXAMPLES[curAlgo().cmds ? curAlgo().cmds[0] : 'query'] || 'q l r') });
    rebuildQueue();
    S.cur = previewAt(0);
    buildDots();
    render(); updateTimeline(); renderQueue();
  }

  var INTRO_KEY = 'interval-lab.intro.v2';

  function showIntro() {
    var old = document.getElementById('intro-mask');
    if (old) old.parentNode.removeChild(old);

    var mask = h('div', 'intro-mask'); mask.id = 'intro-mask';
    var card = h('div', 'intro-card');
    mask.appendChild(card);

    var x = h('button', 'intro-x', '✕');
    x.title = '关闭';
    card.appendChild(x);

    var head = h('div', 'intro-h');
    head.appendChild(h('b', null, '页面说明'));
    head.appendChild(h('span', null, '左边看思路 · 中间看过程 · 右边自己动手'));
    card.appendChild(head);

    var grid = h('div', 'intro-grid');
    var cols = [
      ['left', '左侧', '算法讲解', '这一关要解决什么问题、当前这个算法怎么做、伪代码与复杂度。点讲解里的任意一段，画布会跳到对应的那一步。'],
      ['mid', '中间', '数据可视化', '上面是结构（树 / 块 / 表），下面是数组，同一列对应同一下标。走过的节点会留下淡蓝色，当前这一步再叠上读 / 写 / 标记的颜色。'],
      ['right', '右侧', '改数据、排操作', '上面改初始数组；下面把要做的操作一行一条写进「操作队列」，点执行先把它摆成画布右上角的一排方框，再一格一格执行——询问的答案会填进方框右边的小格。底部的进度条只显示当前这一格。']
    ];
    cols.forEach(function (c) {
      var box = h('div', 'ic ic-' + c[0]);
      box.appendChild(h('div', 'ic-tag', c[1]));
      box.appendChild(h('div', 'ic-h', c[2]));
      box.appendChild(h('p', null, c[3]));
      grid.appendChild(box);
    });
    card.appendChild(grid);

    var foot = h('div', 'intro-foot');
    foot.appendChild(h('span', 'if-tip', '关掉后不再自动弹出；想再看一眼，点右上角的 ? 。'));
    var ok = h('button', 'btn primary', '知道了');
    foot.appendChild(ok);
    card.appendChild(foot);

    function close() {
      try { localStorage.setItem(INTRO_KEY, '1'); } catch (e) {}
      if (mask.parentNode) mask.parentNode.removeChild(mask);
      document.removeEventListener('keydown', onKey);
    }
    function onKey(e) { if (e.key === 'Escape') close(); }
    x.addEventListener('click', close);
    ok.addEventListener('click', close);
    mask.addEventListener('click', function (e) { if (e.target === mask) close(); });
    document.addEventListener('keydown', onKey);

    document.body.appendChild(mask);
    requestAnimationFrame(function () { mask.classList.add('on'); });
    ok.focus();
  }

  function maybeIntro() {
    var seen = null;
    try { seen = localStorage.getItem(INTRO_KEY); } catch (e) {}
    if (seen === '1') return;
    showIntro();
  }

  /* 全站一条主线：按关卡顺序，把每关的算法一个接一个串起来 */
  var CHAIN_ORDER = ['a1', 'a2', 'a3', 'a4', 'b1', 'b2', 'b3', 'b4'];
  /* 两关之间插一页「问题变了」：挂在源关卡上——看完它的最后一个算法往下翻先看这一页，从下一关的首个算法也能翻回来 */
  var SCENE_GAP = {
    a1: { href: 'scene-dyn.html', short: '问题变了', title: '静态 → 动态' },
    a2: { href: 'scene-add.html', short: '改成整段加', title: '改一个点 → 改一整段' },
    a3: { href: 'scene-persist.html', short: '要回看历史', title: '只看当前 → 要能回看版本' },
    a4: { href: 'scene-sum.html', short: '换成区间和', title: '最大值 → 区间和' },
    b1: { href: 'scene-bit.html', short: '要能改一个数', title: '数组不动 → 允许单点修改' },
    b2: { href: 'scene-range-add.html', short: '改成区间加', title: '单点改 → 整段加' },
    b3: { href: 'scene-persist-b.html', short: '换合并函数', title: '区间加 → 版本' }
  };
  /* 同一关内换问题时也插一页：at = 插在这一关第 at 个算法之前（a4 的第二个算法是主席树） */
  var SCENE_MID = {
    a4: { at: 1, href: 'scene-kth.html', short: '问第 k 小', title: '最大值 → 第 k 小' }
  };
  function chainList() {
    var out = [];
    CHAIN_ORDER.forEach(function (id) {
      var L = LEVELS[id];
      if (!L) return;
      (L.algos || []).forEach(function (a, i) { out.push({ l: id, a: i, name: a.name, lv: L }); });
    });
    return out;
  }
  function chainPos(lv) {
    var C = chainList();
    for (var i = 0; i < C.length; i++) if (C[i].l === lv.id && C[i].a === S.ai) return i;
    return 0;
  }

  function buildTop(lv) {
    var top = $('#topbar'); clear(top);
    var a = h('a', 'brand'); a.href = 'index.html';
    a.appendChild(h('span', 'dot')); a.appendChild(document.createTextNode('区间操作实验室'));
    top.appendChild(a);

    var pg = h('div', 'pager');
    var C = chainList(), pos = chainPos(lv);
    var prev = pos > 0 ? C[pos - 1] : null, next = pos < C.length - 1 ? C[pos + 1] : null;
    var mid = SCENE_MID[lv.id];
    var fwdGap = (next && next.l !== lv.id) ? (SCENE_GAP[lv.id] || null) : null;
    if (!fwdGap && mid && next && next.l === lv.id && next.a === mid.at) fwdGap = mid;
    var backGap = (prev && prev.l !== lv.id) ? (SCENE_GAP[prev.l] || null) : null;
    if (!backGap && mid && S.ai === mid.at) backGap = mid;
    var pa = h('a', 'prev', prev ? '← 上一页' : '← 返回首页');
    pa.href = backGap ? backGap.href : (prev ? 'demo.html?l=' + prev.l + '&a=' + prev.a : 'index.html');
    pa.title = backGap ? ('上一页：问题变了（' + backGap.title + '）') : (prev ? ('上一个：' + prev.lv.short + ' · ' + prev.name) : '回到首页');
    var na = h('a', 'primary', next ? ('下一页 · ' + (fwdGap ? fwdGap.short : next.name) + ' →') : '回到首页 →');
    na.href = fwdGap ? fwdGap.href : (next ? 'demo.html?l=' + next.l + '&a=' + next.a : 'index.html');
    na.title = fwdGap ? ('下一页：问题变了（' + fwdGap.title + '）') : (next ? ('下一个：' + next.lv.short + ' · ' + next.name + '（全程第 ' + (pos + 2) + ' / ' + C.length + ' 个）') : ('全程 ' + C.length + ' 个算法看完了，回到首页'));
    pg.appendChild(pa); pg.appendChild(na);
    top.appendChild(pg);

    var tr = h('div', 'topright');
    var hb = h('button', 'helpbtn', '?');
    hb.title = '页面说明';
    hb.addEventListener('click', function () { showIntro(); });
    tr.appendChild(hb);
    tr.appendChild(h('div', 'crumb', (lv.tree === 'A' ? 'A 树 · 区间最大' : 'B 树 · 区间和') + ' · ' + lv.short));
    top.appendChild(tr);
  }

  function getQ() {
    var s = location.search.replace(/^\?/, '');
    var q = {};
    s.split('&').forEach(function (p2) {
      if (!p2) return;
      var kv = p2.split('=');
      q[decodeURIComponent(kv[0])] = decodeURIComponent(kv[1] || '');
    });
    return q;
  }

  function boot(id) {
    var lv = LEVELS[id];
    if (!lv) { document.body.appendChild(h('div', 'wrap', '未找到关卡 ' + id)); return; }
    var q = getQ();
    if (!q.lab) { location.replace('demo.html?l=' + id); return; }
    S.lv = lv;
    S.ai = Math.max(0, Math.min(lv.algos.length - 1, parseInt(q.a || '0', 10) || 0));
    window.__S = S;
    var rz = null;
    window.addEventListener('resize', function () {
      if (rz) clearTimeout(rz);
      rz = setTimeout(function () { render(); }, 120);
    });
    buildTop(lv);
    buildGuide(lv);
    buildStage(lv);
    buildOps(lv);
    buildTimeline();
    var data = lv.data ? lv.data.slice() : randomArr(lv.n);
    state_init(data, lv.preset || []);
    mountZoom(document.querySelector('.stage'));
    maybeIntro();
  }

  function buildDemoHead(lv) {
    var box = document.getElementById('dp-head'); if (!box) return;
    clear(box);
    var ac = lv.algos[S.ai];
    box.appendChild(h('span', 'dp-kicker', (lv.tree === 'A' ? 'A 树 · 区间最大' : 'B 树 · 区间和') + ' · 第 ' + lv.no + ' 关 · 第 ' + (S.ai + 1) + ' / ' + lv.algos.length + ' 个'));
    box.appendChild(h('h1', null, ac.name));
    var pend = h('p', 'dp-lede');
    pend.appendChild(document.createTextNode((ac.note ? ac.note + '。' : '') + '变化很慢，先看清楚它在 ' + 6 + ' 个小数上是怎么走的。'));
    box.appendChild(pend);
    var skip = h('a', 'dp-skip', '跳过演示，直接进操作页 →');
    skip.href = lv.id + '.html?lab=1&a=' + S.ai;
    box.appendChild(skip);
  }

  function bootDemo(id) {
    var lv = LEVELS[id];
    if (!lv) { document.body.appendChild(h('div', 'wrap', '未找到关卡 ' + id)); return; }
    var q = getQ();
    S.lv = lv;
    S.ai = Math.max(0, Math.min(lv.algos.length - 1, parseInt(q.a || '0', 10) || 0));
    window.__S = S;
    var rz = null;
    window.addEventListener('resize', function () {
      if (rz) clearTimeout(rz);
      rz = setTimeout(function () { buildDemoHead(S.lv); render(); }, 120);
    });
    buildTop(lv);
    buildGuide(lv);
    buildStage(lv);
    buildTimeline();
    var data = lv.data ? lv.data.slice() : randomArr(lv.n);
    state_init(data, lv.preset || []);
    enterDemo(S.ai);
    buildDemoHead(lv);
    mountZoom(document.querySelector('.dp-stage'));
  }

  /* 缩放后把「数组这一行」滚到画布正中：放大时结构可能跑到视口外，但数字始终在眼前 */
  function centerOnArray() {
    var cv = document.getElementById('canvas'); if (!cv) return;
    var els = cv.querySelectorAll('.arraywrap .cell');
    if (!els.length) els = cv.querySelectorAll('.struct > *');
    if (!els.length) return;
    var cb = cv.getBoundingClientRect();
    var minx = 1e9, maxx = -1e9, miny = 1e9, maxy = -1e9;
    for (var i = 0; i < els.length; i++) {
      var r = els[i].getBoundingClientRect();
      if (!r.width && !r.height) continue;
      if (r.left < minx) minx = r.left;
      if (r.right > maxx) maxx = r.right;
      if (r.top < miny) miny = r.top;
      if (r.bottom > maxy) maxy = r.bottom;
    }
    if (minx > maxx) return;
    var cx = (minx + maxx) / 2 - cb.left + cv.scrollLeft;
    var cy = (miny + maxy) / 2 - cb.top + cv.scrollTop;
    cv.scrollLeft = Math.max(0, cx - cv.clientWidth / 2);
    cv.scrollTop = Math.max(0, cy - cv.clientHeight / 2);
  }

  function mountZoom(host) {
    if (!host) return;
    var bar = host.querySelector('.dp-zoom');
    if (!bar) {
      bar = h('div', 'dp-zoom');
      var bo = h('button', null, '−'); bo.type = 'button'; bo.title = '缩小'; bo.id = 'zout';
      var rng = document.createElement('input');
      rng.type = 'range'; rng.id = 'zoom'; rng.min = '50'; rng.max = '200'; rng.step = '10';
      rng.value = String(Math.round((S.zoom || 1) * 100)); rng.setAttribute('aria-label', '缩放');
      var bi = h('button', null, '+'); bi.type = 'button'; bi.title = '放大'; bi.id = 'zin';
      var lb = h('b', null, rng.value + '%'); lb.id = 'zoomv';
      bar.appendChild(bo); bar.appendChild(rng); bar.appendChild(bi); bar.appendChild(lb);
      host.appendChild(bar);
    }
    var zr = bar.querySelector('#zoom'), zv = bar.querySelector('#zoomv');
    function setZoom(v, anchor) {
      v = Math.max(50, Math.min(200, Math.round(v)));
      var changed = (v / 100) !== S.zoom;
      S.zoom = v / 100;
      zr.value = String(v);
      if (zv) zv.textContent = v + '%';
      if (!changed) return;
      render();
      centerOnArray();
      /* 滚轮缩放：把光标底下那一点钉住，不要让它跑掉 */
      if (anchor) {
        var cv0 = document.getElementById('canvas');
        if (cv0) {
          cv0.scrollLeft = anchor.rx * cv0.scrollWidth - anchor.dx;
          cv0.scrollTop = anchor.ry * cv0.scrollHeight - anchor.dy;
        }
      }
    }
    zr.addEventListener('input', function () { setZoom(+zr.value); });
    var zi = bar.querySelector('#zin'), zo = bar.querySelector('#zout');
    if (zi) zi.addEventListener('click', function () { setZoom((+zr.value) + 10); });
    if (zo) zo.addEventListener('click', function () { setZoom((+zr.value) - 10); });
    /* 鼠标在画布上滚轮即缩放（以光标为中心），触控板双指捏合也走这里 */
    var cvz = document.getElementById('canvas');
    if (cvz && !cvz.__wheelZoom) {
      cvz.__wheelZoom = true;
      cvz.addEventListener('wheel', function (e) {
        if (!e.deltaY) return;
        e.preventDefault();
        var rc = cvz.getBoundingClientRect();
        var dx = e.clientX - rc.left, dy = e.clientY - rc.top;
        var a = {
          rx: (cvz.scrollLeft + dx) / Math.max(1, cvz.scrollWidth),
          ry: (cvz.scrollTop + dy) / Math.max(1, cvz.scrollHeight),
          dx: dx, dy: dy
        };
        setZoom((+zr.value) + (e.deltaY < 0 ? 10 : -10), a);
      }, { passive: false });
    }
  }

  function state_init(data, ops) {
    /* 预设操作也要过一遍指令集：当前算法不支持的先丢掉，免得队列里混进跑不动的行 */
    var allowed0 = curAlgo().cmds || S.lv.cmds || ['query'];
    ops = clone(ops).filter(function (o) {
      var kind = o.kind === 'query' ? (o.k != null ? 'kth' : 'query') : o.kind;
      if (o.ver != null && !curAlgo().vers) return false;
      return allowed0.indexOf(kind) >= 0;
    });
    S.live = { data: data.slice(), ops: ops };
    S.queueText = opsToText(S.live.ops);
    S.queueDirty = false;
    var ta = document.getElementById('opsline');
    if (ta) ta.value = S.queueText;
    resetRun(S.live.data, S.live.ops);
    renderData(); checkData(); renderOut();
  }

  window.Lab = { boot: boot, bootDemo: bootDemo, goto: goto, icons: iconBtn };
})();
