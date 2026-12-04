/* 全局进度条：把八关的所有算法按主线顺序排成一条，点一段就跳到那一站的演示页。
   两行：上面 26 段（走过的深、当前的实心），下面 8 关各自的「问题」；
   右侧常驻当前站的「问题 + 算法」，鼠标停在别的段上会临时预览那一站。 */
(function () {
  'use strict';

  var ORDER = ['a1', 'a2', 'a3', 'a4', 'b1', 'b2', 'b3', 'b4'];
  var L = window.LEVELS || {};

  function el(tag, cls, txt) {
    var e = document.createElement(tag);
    if (cls) e.className = cls;
    if (txt != null) e.textContent = txt;
    return e;
  }
  function qs(name) {
    var m = new RegExp('[?&]' + name + '=([^&]*)').exec(location.search);
    return m ? decodeURIComponent(m[1].replace(/\+/g, ' ')) : '';
  }
  function curLevelId() {
    var id = qs('l');
    if (!id) {
      var m = /(?:^|\/)([ab][1-4])\.html$/.exec(location.pathname);
      if (m) id = m[1];
    }
    return L[id] ? id : '';
  }
  function stations() {
    var out = [];
    ORDER.forEach(function (id) {
      var lv = L[id];
      if (!lv) return;
      (lv.algos || []).forEach(function (a, i) {
        out.push({ l: id, a: i, name: a.name, lv: lv });
      });
    });
    return out;
  }
  function labelOf(s, idx, total) {
    if (!s) return '全程 ' + total + ' 站 · ' + ORDER.length + ' 关 · ' + total + ' 个算法';
    return '第 ' + (idx + 1) + ' / ' + total + ' 站 · 问题：' + (s.lv.short || s.lv.title) + ' · 算法：' + s.name;
  }

  function mount() {
    if (document.getElementById('gbar')) return;
    var C = stations();
    if (!C.length) return;

    var cl = curLevelId();
    var ai = parseInt(qs('a') || '0', 10);
    if (isNaN(ai) || ai < 0) ai = 0;
    if (cl && ai > L[cl].algos.length - 1) ai = L[cl].algos.length - 1;
    var pos = -1;
    for (var i = 0; i < C.length; i++) if (C[i].l === cl && C[i].a === ai) { pos = i; break; }

    var bar = el('div', 'gbar');
    bar.id = 'gbar';
    bar.appendChild(el('span', 'gbar-l', '全程'));
    var body = el('div', 'gbar-body');
    var track = el('div', 'gbar-track');
    var caps = el('div', 'gbar-caps');
    var capOf = {}, grpOf = {};
    var n = 0;
    ORDER.forEach(function (id) {
      var lv = L[id];
      if (!lv) return;
      var grp = el('div', 'ggrp');
      grp.setAttribute('data-l', id);
      grp.style.flexGrow = String((lv.algos || []).length || 1);
      grpOf[id] = grp;
      (lv.algos || []).forEach(function (ac, j) {
        var idx = n++;
        var a = el('a', 'gst');
        a.href = 'demo.html?l=' + id + '&a=' + j;
        a.setAttribute('data-i', String(idx));
        a.title = '第 ' + (idx + 1) + ' / ' + C.length + ' 站 · ' + lv.tree + ' 树 · 第 ' + lv.no + ' 关\n'
          + '问题：' + lv.short + '（' + lv.title + '）\n'
          + '算法：' + ac.name + '\n点击看本站演示';
        a.setAttribute('aria-label', labelOf(C[idx], idx, C.length));
        if (idx < pos) a.className = 'gst past';
        else if (idx === pos) { a.className = 'gst on'; a.setAttribute('aria-current', 'true'); }
        a.appendChild(el('i'));
        grp.appendChild(a);
      });
      track.appendChild(grp);
      var cap = el('span', 'gcap', lv.short || ('第 ' + lv.no + ' 关'));
      cap.style.flexGrow = String((lv.algos || []).length || 1);
      cap.title = lv.short + '——' + lv.title;
      if (pos >= 0 && C[pos].l === id) cap.className = 'gcap on';
      capOf[id] = cap;
      caps.appendChild(cap);
    });
    body.appendChild(track);
    body.appendChild(caps);
    bar.appendChild(body);

    var r = el('span', 'gbar-r', labelOf(pos >= 0 ? C[pos] : null, pos, C.length));
    r.title = r.textContent;
    bar.appendChild(r);

    var top = document.getElementById('topbar');
    if (top && top.parentNode) top.parentNode.insertBefore(bar, top.nextSibling);
    else document.body.insertBefore(bar, document.body.firstChild);
    document.body.classList.add('has-gbar');
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', mount);
  else mount();
  window.LabProgress = { mount: mount, stations: stations };
})();
