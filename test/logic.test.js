'use strict';
/* 纯逻辑自检：变换、逆映射、空齿位、动作次序、字节预算 */
const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

// 以浏览器环境桩件加载 app.js，取 window.PLATE
const sandbox = {
  document: {
    addEventListener() {}, querySelector() { return { classList: { add() {}, remove() {} }, textContent: '', innerHTML: '' }; }
  },
  window: { addEventListener() {} },
  location: { hash: '#/' },
  localStorage: { getItem() { return null; }, setItem() {}, removeItem() {} },
  setTimeout, clearTimeout, console
};
sandbox.window = Object.assign(sandbox.window, sandbox);
vm.createContext(sandbox);
vm.runInContext(fs.readFileSync(path.join(__dirname, '..', 'public', 'app.js'), 'utf8'), sandbox);
const P = sandbox.window.PLATE;
const N = P.ROWS * P.COLS;

test('字节预算：解压后脚本正文总量 <= 24000 字节', () => {
  const total = fs.readdirSync(path.join(__dirname, '..', 'public'))
    .filter(f => f.endsWith('.js'))
    .reduce((n, f) => n + fs.statSync(path.join(__dirname, '..', 'public', f)).size, 0);
  assert.ok(total <= 24000, `脚本正文 ${total} 字节，超出 24000`);
});

test('范例：先左右翻面再顺时针四分之一圈，左上角第1号落到右下角', () => {
  const f = P.forward('H1R1', 0, 0);
  assert.deepEqual([f.vr, f.vc], [f.vh - 1, f.vw - 1]);
  assert.equal(f.vh, P.COLS);   // 转一次后展示版为 17 行 32 列
  assert.equal(f.vw, P.ROWS);
});

test('调换动作次序：H→CW 与 CW→H 终位不同，可逐格验对', () => {
  const a = P.runSeq(P.seqA(1), 1).at(-1);
  const b = P.runSeq(P.seqB(1), 1).at(-1);
  assert.notDeepEqual([a.r, a.c], [b.r, b.c]);
  assert.deepEqual([a.r + 1, a.c + 1], [P.COLS, P.ROWS]); // A 的右下角
});

test('八种摆法：正向与逆向互逆，且空位判定一致', () => {
  for (const oid of P.OIDS) {
    for (let r = 0; r < P.ROWS; r++) for (let c = 0; c < P.COLS; c++) {
      const f = P.forward(oid, r, c);
      const g = P.inverse(oid, f.vr, f.vc);
      assert.equal(g.r, r, `${oid} 逆映射行 (${r},${c})`);
      assert.equal(g.c, c, `${oid} 逆映射列 (${r},${c})`);
      assert.equal(g.t, P.tid(r, c));
      assert.equal(g.e, P.isEmpty(r, c));
    }
  }
});

test('每种摆法是整版格位的双射：展示格无重复、无遗漏，空位与非空位均覆盖', () => {
  let emptyCount = 0;
  for (let r = 0; r < P.ROWS; r++) for (let c = 0; c < P.COLS; c++) if (P.isEmpty(r, c)) emptyCount++;
  assert.ok(emptyCount > 0 && emptyCount < N);
  for (const oid of P.OIDS) {
    const seen = new Set();
    let seenEmpty = 0;
    for (let r = 0; r < P.ROWS; r++) for (let c = 0; c < P.COLS; c++) {
      const f = P.forward(oid, r, c);
      const key = f.vr + ',' + f.vc;
      assert.ok(!seen.has(key), oid + ' 出现重复展示格 ' + key);
      seen.add(key);
      if (P.isEmpty(r, c)) {
        seenEmpty++;
        assert.ok(P.inverse(oid, f.vr, f.vc).e);
      }
    }
    assert.equal(seen.size, N);
    assert.equal(seenEmpty, emptyCount, oid + ' 空齿位数量在翻转后保持');
  }
});

test('四角长相相同：四角空位状态一致且不可凭票名区分', () => {
  const corners = [[0, 0], [0, P.COLS - 1], [P.ROWS - 1, 0], [P.ROWS - 1, P.COLS - 1]];
  const flags = corners.map(([r, c]) => P.isEmpty(r, c));
  assert.ok(flags.every(x => x === flags[0]));
});

test('固定陈列格表与流动展现算在所有摆法、所有展示格上结果相同', () => {
  const tables = P.buildTables();
  for (const oid of P.OIDS) {
    const f0 = P.forward(oid, 0, 0);
    for (let vr = 0; vr < f0.vh; vr++) for (let vc = 0; vc < f0.vw; vc++) {
      const a = tables[oid][vr * f0.vw + vc];
      const b = P.inverse(oid, vr, vc);
      assert.equal(a.t, b.t, oid + ` 展示格(${vr},${vc})`);
      assert.equal(a.e, b.e);
    }
  }
});

test('推演器：H 后 CW×4，整圈转回翻面后的原位与原版面', () => {
  const p = P.runSeq(P.seqA(4), 237);
  const end = p.at(-1);
  const start = p[0];
  assert.equal(end.r, start.r);                 // H 不动行
  assert.equal(end.c, P.COLS - 1 - start.c);   // 转满四分之一圈 ×4 回到 H 后的列
  assert.equal(end.h, P.ROWS);
  assert.equal(end.w, P.COLS);
});
