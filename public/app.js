/* 旧邮票展 · 整版对位器 —— 单一脚本，无依赖 */
'use strict';
var ROWS = 32, COLS = 17;

/* 空齿位随翻转移动：由底层格位决定，不依赖票名或四角长相 */
function isEmpty(r, c) {
  // 散布的空齿位（约十三分之一），公式刻意避开四角：
  // 四角同为实体票且公开展示时都只显示“票”字，长相相同，无法凭票名辨认
  return (r * 7 + c * 3 + 5) % 13 === 0;
}
function tid(r, c) { return r * COLS + c + 1; }            // 行主序票号 1..544

/* 三个基本动作（对底层/中间格位作用），d=[r,c,h,w] */
function H(d) { return [d[0], d[3] - 1 - d[1], d[2], d[3]]; }                 // 先左右翻面
function V(d) { return [d[2] - 1 - d[0], d[1], d[2], d[3]]; }                 // 上下翻面（推演器可用）
function CW(d) { return [d[1], d[2] - 1 - d[0], d[3], d[2]]; }               // 顺时针四分之一圈
function CCW(d) { return [d[3] - 1 - d[1], d[0], d[3], d[2]]; }

var OIDS = ['H0R0', 'H0R1', 'H0R2', 'H0R3', 'H1R0', 'H1R1', 'H1R2', 'H1R3'];
var LABELS = {
  H0R0: '正面 · 0°', H0R1: '正面 · 顺时针90°', H0R2: '正面 · 180°', H0R3: '正面 · 顺时针270°',
  H1R0: '翻面 · 0°', H1R1: '翻面 · 顺时针90°', H1R2: '翻面 · 180°', H1R3: '翻面 · 顺时针270°'
};

/* 正向：摆法 oid 下，底层 (r,c) 落到展示格 (vr,vc)，展示版尺寸 [vh,vw] */
function forward(oid, r, c) {
  var m = /^H(\d)R(\d)$/.exec(oid), d = [r, c, ROWS, COLS], i;
  if (m[1] === '1') d = H(d);
  for (i = 0; i < +m[2]; i++) d = CW(d);
  return { vr: d[0], vc: d[1], vh: d[2], vw: d[3] };
}

/* 固定陈列：布展时把八种摆法逐张排成可直接取用的格表 */
function buildTables() {
  var t = {}, k, r, c, f;
  for (k = 0; k < 8; k++) {
    t[OIDS[k]] = [];
    for (r = 0; r < ROWS; r++) for (c = 0; c < COLS; c++) {
      f = forward(OIDS[k], r, c);
      t[OIDS[k]][f.vr * f.vw + f.vc] = { r: r, c: c, t: tid(r, c), e: isEmpty(r, c) };
    }
  }
  return t;
}

/* 流动展：只留印版底稿，选票那一刻才把展示格反查回底层票号 */
function inverse(oid, vr, vc) {
  var m = /^H(\d)R(\d)$/.exec(oid), d = [vr, vc, 0, 0], i;
  // 展示版高宽随转角变化
  var dims = (+m[2] % 2 === 0) ? [ROWS, COLS] : [COLS, ROWS];
  d = [vr, vc, dims[0], dims[1]];
  for (i = 0; i < +m[2]; i++) d = CCW(d);          // 先撤销转角
  if (m[1] === '1') d = H(d);                      // 再撤销翻面
  return { r: d[0], c: d[1], t: tid(d[0], d[1]), e: isEmpty(d[0], d[1]) };
}

/* ---- 戳册：另管哪些整版已经封册；条目固化盖章时的票号与位置 ---- */
var LS = 'stamp_books_v1';
function loadBooks() {
  try { return JSON.parse(localStorage.getItem(LS)) || initBooks(); }
  catch (e) { return initBooks(); }
}
function initBooks() {
  return [
    { id: 'A', name: '纪念戳册 A', sealed: false, items: [] },
    { id: 'B', name: '邻册 B', sealed: false, items: [] }
  ];
}
function saveBooks(b) { localStorage.setItem(LS, JSON.stringify(b)); }

var state = {
  oid: 'H0R0', mode: 'fixed', showNo: true, book: 'A',
  tables: null, books: loadBooks(),
  seq: { pick: 1, a: 1, b: 1 }   // 推演器：选票与两条动作序列各自步数
};

function $(s) { return document.querySelector(s); }
function esc(s) { return String(s).replace(/[&<>"]/g, function (q) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[q]; }); }
var toastTimer;
function toast(msg) {
  var el = $('#toast');
  el.textContent = msg;
  el.classList.add('on');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(function () { el.classList.remove('on'); }, 2200);
}
function dimsOf(oid) { return (+oid[3] % 2 === 0) ? [ROWS, COLS] : [COLS, ROWS]; }

/* ================= 目录页：导航进入即可操作 ================= */
function viewCatalog() {
  $('#crumb').textContent = '· 目录';
  var h = '<h2>展馆目录</h2><p class="muted">空缓存进展厅，由导航进入目录；戳册封册状态与旧章保存在本机。</p>';
  h += '<p><a class="btn" href="#/plate">进入票版（32 行 × 17 列）</a></p>';
  state.books.forEach(function (b) {
    h += '<div class="book"><b>' + esc(b.name) + '</b> ' +
      (b.sealed ? '<span class="muted">已封册</span>' : '<span class="muted">开放中</span>') +
      ' · 共 ' + b.items.length + ' 条章<details><summary>展开旧章（含盖章时的票号与位置）</summary>' +
      (b.items.length ? '<table class="data"><tr><th>序</th><th>动作</th><th>票号</th><th>底层格位</th><th>展示位置</th><th>当时摆法</th></tr>' +
        b.items.map(function (it, i) {
          return '<tr><td>' + (i + 1) + '</td><td>' + (it.act === 'in' ? '入册' : '闭册退件') +
            '</td><td>#' + it.t + '</td><td>(' + it.r + ',' + it.c + ')</td><td>(' + it.vr + ',' + it.vc +
            ')</td><td>' + LABELS[it.oid] + '</td></tr>';
        }).join('') + '</table>' : '<p class="muted">暂无章。</p>') + '</details></div>';
  });
  $('#app').innerHTML = h;
}

/* ================= 票版页 ================= */
function cellAt(vr, vc) {
  if (state.mode === 'fixed') {
    if (!state.tables) state.tables = buildTables();
    var dm = dimsOf(state.oid);
    return state.tables[state.oid][vr * dm[1] + vc];
  }
  return inverse(state.oid, vr, vc);   // 流动展：点击那一刻才换算
}
function viewPlate() {
  $('#crumb').textContent = '· 票版';
  var dm = dimsOf(state.oid), vh = dm[0], vw = dm[1], r, c, cell, h;
  h = '<h2>整版票版（底层 ' + ROWS + ' 行 × ' + COLS + ' 列）</h2>';
  h += '<div class="row"><b>摆法：</b>' + OIDS.map(function (o) {
    return '<button data-act="ori" data-o="' + o + '"' + (o === state.oid ? ' class="on"' : '') + '>' + LABELS[o] + '</button>';
  }).join('') + '</div>';
  h += '<div class="row"><b>陈列策略：</b>' +
    '<button data-act="mode" data-m="fixed"' + (state.mode === 'fixed' ? ' class="on"' : '') + '>固定陈列（预排格表）</button>' +
    '<button data-act="mode" data-m="mobile"' + (state.mode === 'mobile' ? ' class="on"' : '') + '>流动展（底稿现算）</button>' +
    '<button data-act="showno">' + (state.showNo ? '公开展示：隐藏票号' : '布展视图：显示票号') + '</button></div>';
  h += '<p class="muted">当前展示版 ' + vh + ' 行 × ' + vw + ' 列。斜纹为空齿位，随翻面移动但不可盖戳；四角长相相同，请按格位对位。</p>';
  h += '<div class="row"><b>盖入戳册：</b>' + state.books.map(function (b) {
    return '<button data-act="pickbook" data-b="' + b.id + '"' + (state.book === b.id ? ' class="on"' : '') + '>选票入：' + esc(b.name) +
      (b.sealed ? '（已封）' : '') + '</button><button data-act="seal" data-b="' + b.id + '"' +
      (b.sealed ? ' disabled' : '') + '>封册</button>';
  }).join('') + '</div>';
  h += '<table class="grid">';
  for (r = 0; r < vh; r++) {
    h += '<tr>';
    for (c = 0; c < vw; c++) {
      cell = cellAt(r, c);
      h += '<td data-r="' + r + '" data-c="' + c + '"' + (cell.e ? ' class="empty"' : '') +
        ' title="展示(' + (r + 1) + ',' + (c + 1) + ')' + (cell.e ? ' 空齿位' : ' 票号#' + cell.t) + '">' +
        (cell.e ? '·' : (state.showNo ? cell.t : '票')) + '</td>';
    }
    h += '</tr>';
  }
  h += '</table>' + verifierHtml();
  $('#app').innerHTML = h;
}

/* 盖戳：参观者看到的位置决定戳册收到的票号 */
function stamp(vr, vc) {
  var cell = cellAt(vr, vc);
  if (cell.e) { toast('空齿位随版翻转，却不能盖戳。'); return; }
  var b = state.books.find(function (x) { return x.id === state.book; });
  var open = b && !b.sealed;
  if (!b) { toast('请先选取一本戳册。'); return; }
  b.items.push({
    act: open ? 'in' : 'back', t: cell.t, r: cell.r + 1, c: cell.c + 1,
    vr: vr + 1, vc: vc + 1, oid: state.oid
  });
  saveBooks(state.books);
  toast((open ? '入册' : '闭册退件') + '：' + b.name + (open ? ' 收到' : ' 已封，退回') +
    '票号 #' + cell.t + '（展示位置 ' + (vr + 1) + ',' + (vc + 1) + '）；邻册仍可下印。');
  viewPlate();
}

/* ================= 动作次序推演器：逐格验对 ================= */
function runSeq(steps, pick) {
  // steps: 由 H/CW/V/CCW 组成的动作名序列；pick 为底层票号
  var r0 = Math.floor((pick - 1) / COLS), c0 = (pick - 1) % COLS;
  var d = [r0, c0, ROWS, COLS], path = [{ r: d[0], c: d[1], h: d[2], w: d[3] }], i;
  for (i = 0; i < steps.length; i++) {
    d = ({ H: H, V: V, CW: CW, CCW: CCW })[steps[i]](d);
    path.push({ r: d[0], c: d[1], h: d[2], w: d[3] });
  }
  return path;
}
function seqA(n) { var s = ['H'], i; for (i = 0; i < n; i++) s.push('CW'); return s; }   // 先翻面再转
function seqB(n) { var s = [], i; for (i = 0; i < n; i++) s.push('CW'); s.push('H'); return s; } // 先转再翻面

function verifierHtml() {
  var pick = state.seq.pick, n1 = state.seq.a, n2 = state.seq.b;
  var pa = runSeq(seqA(n1), pick), pb = runSeq(seqB(n2), pick);
  var ea = pa[pa.length - 1], eb = pb[pb.length - 1];
  var same = ea.r === eb.r && ea.c === eb.c && ea.h === eb.h;
  function rows(p) {
    return p.map(function (s, i) {
      return '<tr><td>' + i + '</td><td>(' + (s.r + 1) + ',' + (s.c + 1) + ')</td><td>' + s.h + '×' + s.w + '</td></tr>';
    }).join('');
  }
  return '<h2>动作次序推演器（逐格验对）</h2>' +
    '<div class="row"><label>选底层票号 <input type="number" min="1" max="' + (ROWS * COLS) + '" value="' + pick + '" data-act="pick"></label>' +
    ' <button data-act="step" data-k="a" data-d="1">序列A 加一步</button> A=' + seqA(n1).join('→') +
    ' <button data-act="step" data-k="b" data-d="1">序列B 加一步</button> B=' + seqB(n2).join('→') +
    ' <button data-act="reset">归零</button></div>' +
    '<div class="row"><table class="data"><tr><th>步</th><th>格位(行,列)</th><th>版面</th></tr>' + rows(pa) + '</table>' +
    '<table class="data"><tr><th>步</th><th>格位(行,列)</th><th>版面</th></tr>' + rows(pb) + '</table></div>' +
    '<p class="muted">终格：A=(' + (ea.r + 1) + ',' + (ea.c + 1) + ')，B=(' + (eb.r + 1) + ',' + (eb.c + 1) + ')；' +
    (same ? '两序列此票终位相同。' : '<b>终位不同——调换动作次序会改变落点，须逐格验对。</b>') + '</p>' +
    '<p class="muted">范例：先左右翻面再顺时针四分之一圈（A，两步），原左上角第 1 号票应落在右下角。</p>';
}

/* ================= 事件委托与路由 ================= */
document.addEventListener('click', function (ev) {
  var el = ev.target.closest('[data-act]');
  if (!el) return;
  var act = el.dataset.act;
  if (act === 'ori') { state.oid = el.dataset.o; viewPlate(); }
  else if (act === 'mode') {
    state.mode = el.dataset.m;
    if (state.mode === 'mobile') state.tables = null;  // 流动展只保留底稿
    viewPlate();
  }
  else if (act === 'showno') { state.showNo = !state.showNo; viewPlate(); }
  else if (act === 'pickbook') { state.book = el.dataset.b; viewPlate(); }
  else if (act === 'seal') {
    var b = state.books.find(function (x) { return x.id === el.dataset.b; });
    if (b && !b.sealed) { b.sealed = true; saveBooks(state.books); toast(b.name + ' 已封册；同枚再盖将作闭册退件，邻册仍可下印。'); viewPlate(); }
  }
  else if (act === 'step') { state.seq[el.dataset.k] += +el.dataset.d; viewPlate(); }
  else if (act === 'reset') { state.seq = { pick: state.seq.pick, a: 1, b: 1 }; viewPlate(); }
});
document.addEventListener('change', function (ev) {
  var el = ev.target;
  if (el.dataset.act === 'pick') {
    var v = Math.max(1, Math.min(ROWS * COLS, +el.value || 1));
    state.seq.pick = v;
    viewPlate();
  }
});
document.addEventListener('click', function (ev) {
  var td = ev.target.closest('td[data-r]');
  if (td && location.hash.indexOf('/plate') === 1) stamp(+td.dataset.r, +td.dataset.c);
});
function route() {
  if (location.hash.indexOf('/plate') === 1) viewPlate();
  else viewCatalog();
}
window.addEventListener('hashchange', function () {
  if (location.hash.indexOf('/plate') < 0) state.tables = null;  // 目录回收格表堆
  route();
});

/* 供自检脚本读取的纯函数与句柄 */
window.PLATE = {
  ROWS: ROWS, COLS: COLS, OIDS: OIDS, LABELS: LABELS,
  isEmpty: isEmpty, tid: tid, H: H, CW: CW, CCW: CCW, V: V,
  forward: forward, inverse: inverse, buildTables: buildTables,
  runSeq: runSeq, seqA: seqA, seqB: seqB,
  state: state, stamp: stamp, route: route,
  get books() { return state.books; }
};
route();
