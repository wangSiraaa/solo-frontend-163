'use strict';
/* 量化复核：八摆法两种策略的逐格选票耗时、格表堆占用 */
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const sandbox = {
  document: { addEventListener() {}, querySelector() { return { classList: { add() {}, remove() {} }, textContent: '', innerHTML: '' }; } },
  window: { addEventListener() {} }, location: { hash: '#/' },
  localStorage: { getItem() { return null; }, setItem() {}, removeItem() {} },
  setTimeout, clearTimeout, console
};
sandbox.window = Object.assign(sandbox.window, sandbox);
vm.createContext(sandbox);
vm.runInContext(fs.readFileSync(path.join(__dirname, '..', 'public', 'app.js'), 'utf8'), sandbox);
const P = sandbox.window.PLATE;

// 流动展：每展示格一次逆映射（点击选票那一刻的成本）
for (const mode of ['mobile', 'fixed']) {
  let worst = 0;
  for (const oid of P.OIDS) {
    const t0 = process.hrtime.bigint();
    const f0 = P.forward(oid, 0, 0);
    if (mode === 'mobile') {
      for (let vr = 0; vr < f0.vh; vr++) for (let vc = 0; vc < f0.vw; vc++) P.inverse(oid, vr, vc);
    } else {
      const tables = P.buildTables();
      for (let vr = 0; vr < f0.vh; vr++) for (let vc = 0; vc < f0.vw; vc++) tables[oid][vr * f0.vw + vc];
    }
    const ms = Number(process.hrtime.bigint() - t0) / 1e6;
    worst = Math.max(worst, ms);
  }
  console.log(mode, '单摆法全版 544 格最慢耗时(ms):', worst.toFixed(3));
}

// 固定陈列格表堆占用（八张表）
const before = process.memoryUsage().heapUsed;
const tables = P.buildTables();
if (!global.gc) console.log('（加 --expose-gc 可测堆；此处仅看结构规模）');
console.log('八张格表条目数:', P.OIDS.reduce((n, o) => n + tables[o].length, 0));
console.log('JSON 化八表字节:', Buffer.byteLength(JSON.stringify(tables)));
if (global.gc) {
  gc(); const a = process.memoryUsage().heapUsed;
  const t2 = P.buildTables();
  const b = process.memoryUsage().heapUsed;
  gc(); const c = process.memoryUsage().heapUsed;
  console.log('建八表净堆增长(ms 级近似, 字节):', b - a, ' 回收后:', c - a);
  void t2;
}
