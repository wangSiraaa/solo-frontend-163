'use strict';
/* 端到端：导航、304 协商缓存、盖戳/封册、八摆法性能、二十趟堆增长 */
const test = require('node:test');
const assert = require('node:assert');
const { chromium } = require('playwright');
const server = require('../server');

let browser, page, base;

test.before(async () => {
  await new Promise(r => server.listen(0, '127.0.0.1', r));
  base = 'http://127.0.0.1:' + server.address().port;
  browser = await chromium.launch({ args: ['--js-flags=--expose-gc'] });
});
test.after(async () => { await browser.close(); server.close(); });

test.beforeEach(async () => {
  page = await browser.newPage();
  await page.addInitScript(() => localStorage.clear());
});
test.afterEach(async () => { await page.close(); });

test('空缓存进展厅：导航起于目录，目录可操作并能进入票版', async () => {
  await page.goto(base + '/');
  assert.match(await page.textContent('#crumb'), /目录/);
  await page.click('a[href="#/plate"]');
  await page.waitForSelector('table.grid');
  assert.equal(await page.locator('table.grid tr').count(), 32);
  assert.equal(await page.locator('table.grid td').count(), 32 * 17);
});

test('重访协商缓存：首访 200 带 ETag，再访 304 免传正文', async () => {
  const seen = [];
  page.on('response', res => { if (res.url().endsWith('/app.js')) seen.push({ status: res.status(), etag: res.headers()['etag'] }); });
  await page.goto(base + '/');
  await page.reload();
  assert.equal(seen[0].status, 200);
  assert.ok(seen[0].etag);
  assert.equal(seen[1].status, 304);
  assert.ok(seen[1].etag);
});

test('八种摆法 × 两种陈列策略：切换均在 1 秒内，且两策略同格同票', async () => {
  await page.goto(base + '/#/plate');
  const oids = await page.evaluate(() => window.PLATE.OIDS);
  for (const mode of ['fixed', 'mobile']) {
    await page.click(`[data-act="mode"][data-m="${mode}"]`);
    for (const oid of oids) {
      const t0 = Date.now();
      await page.click(`[data-act="ori"][data-o="${oid}"]`);
      const ms = Date.now() - t0;
      assert.ok(ms < 1000, `${mode}/${oid} 切换耗时 ${ms}ms`);
      const n = await page.locator('table.grid td').count();
      assert.equal(n, 32 * 17);
    }
  }
  // 两策略逐格票号一致
  const same = await page.evaluate(() => {
    const P = window.PLATE;
    const tables = P.buildTables();
    return P.OIDS.every(oid => {
      const f0 = P.forward(oid, 0, 0);
      for (let vr = 0; vr < f0.vh; vr++) for (let vc = 0; vc < f0.vw; vc++) {
        if (tables[oid][vr * f0.vw + vc].t !== P.inverse(oid, vr, vc).t) return false;
      }
      return true;
    });
  });
  assert.ok(same);
});

test('展签范例：翻面后顺时针90°，原左上角第1号在展示版右下角', async () => {
  await page.goto(base + '/#/plate');
  await page.click('[data-act="ori"][data-o="H1R1"]');
  const last = page.locator('table.grid tr').last().locator('td').last();
  assert.match(await last.getAttribute('title'), /票号#1$/);
});

test('空齿位不能盖戳；封册前后同枚分别入册与闭册退件；邻册仍可下印', async () => {
  await page.goto(base + '/#/plate');
  // 找一个非空格与一个空格
  const target = await page.evaluate(() => {
    const P = window.PLATE;
    const good = []; let empty = null;
    for (let r = 0; r < P.ROWS && !empty; r++) for (let c = 0; c < P.COLS; c++) {
      if (P.isEmpty(r, c)) { empty = [r, c]; break; }
    }
    for (let r = 0; r < P.ROWS; r++) for (let c = 0; c < P.COLS; c++) {
      if (!P.isEmpty(r, c)) { good.push([r, c]); if (good.length === 1) break; }
      if (good.length === 1) break;
    }
    return { good: good[0], empty };
  });
  await page.locator(`td[data-r="${target.empty[0]}"][data-c="${target.empty[1]}"]`).click();
  assert.match(await page.textContent('#toast'), /不能盖戳/);
  const before = await page.evaluate(() => window.PLATE.books[0].items.length);

  const td = page.locator(`td[data-r="${target.good[0]}"][data-c="${target.good[1]}"]`);
  await td.click();                                  // 入册 A
  let items = await page.evaluate(() => window.PLATE.books[0].items);
  assert.equal(items.at(-1).act, 'in');
  const stamped = items.at(-1);

  await page.click('[data-act="seal"][data-b="A"]'); // 封册 A
  await td.click();                                  // 同枚再盖 → 闭册退件
  items = await page.evaluate(() => window.PLATE.books[0].items);
  assert.equal(items.at(-1).act, 'back');
  assert.equal(items.at(-1).t, stamped.t);

  await page.click('[data-act="pickbook"][data-b="B"]');
  await td.click();                                  // 邻册 B 仍可下印
  const bItems = await page.evaluate(() => window.PLATE.books[1].items);
  assert.equal(bItems.at(-1).act, 'in');
  assert.equal(bItems.at(-1).t, stamped.t);
  assert.equal(await page.evaluate(() => window.PLATE.books[0].items.length), before + 2);
});

test('旧章固化盖章时的票号、位置与摆法：换摆法后记录不变', async () => {
  await page.goto(base + '/#/plate');
  await page.evaluate(() => { window.PLATE.state.oid = 'H1R2'; window.PLATE.route(); });
  await page.locator('table.grid td:not(.empty)').first().click();
  const snap = await page.evaluate(() => ({ ...window.PLATE.books[0].items[0] }));
  await page.click('[data-act="ori"][data-o="H0R3"]');   // 展台此后换摆法
  await page.evaluate(() => { location.hash = '#/'; });   // 哈希导航，不重置本机存储
  const row = await page.locator('table.data tr').nth(1).textContent();
  assert.match(row, new RegExp('#' + snap.t));
  assert.match(row, /翻面 · 180°/);
  assert.match(row, new RegExp('\\(' + snap.vr + ',' + snap.vc + '\\)'));
});

test('二十趟进出票版并在目录清理后复测：堆增长少于四百万字节', async () => {
  await page.goto(base + '/');
  const heap = async () => page.evaluate(() => new Promise(res => {
    window.gc(); setTimeout(() => { window.gc(); setTimeout(() => res(performance.memory.usedJSHeapSize), 50); }, 50);
  }));
  const base0 = await heap();   // 开票版前，目录回收后的堆读数
  for (let i = 0; i < 20; i++) {
    await page.goto(base + '/#/plate');
    await page.click('[data-act="ori"][data-o="H1R3"]');
    await page.locator('table.grid td').count();
    await page.goto(base + '/');   // 看票版又退回目录
  }
  const after = await heap();     // 目录清理后复测
  console.log('堆读数 初值/复测/增量(字节):', base0, after, after - base0);
  assert.ok(after - base0 < 4_000_000, `堆增长 ${after - base0} 字节`);
});
