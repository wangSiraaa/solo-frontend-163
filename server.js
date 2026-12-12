/* 静态展厅：协商缓存，重访命中 304 时不传送正文 */
'use strict';
const http = require('http');
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');

const ROOT = path.join(__dirname, 'public');
const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css' };
const cache = new Map();

function asset(rel) {
  if (cache.has(rel)) return cache.get(rel);
  const fp = path.join(ROOT, rel);
  if (!fp.startsWith(ROOT)) return null;
  let body;
  try { body = fs.readFileSync(fp); } catch (e) { return null; }
  const a = {
    body,
    etag: '"' + crypto.createHash('sha1').update(body).digest('hex') + '"',
    type: TYPES[path.extname(fp)] || 'application/octet-stream'
  };
  cache.set(rel, a);
  return a;
}

const server = http.createServer((req, res) => {
  const url = decodeURIComponent(req.url.split('?')[0]);
  const rel = url === '/' ? 'index.html' : url.replace(/^\/+/, '');
  const a = asset(rel);
  if (!a) { res.writeHead(404); res.end('not found'); return; }
  res.setHeader('Content-Type', a.type);
  res.setHeader('Cache-Control', 'no-cache');          // 每次须带 ETag 回展厅核验
  res.setHeader('ETag', a.etag);
  if (req.headers['if-none-match'] === a.etag) {
    res.writeHead(304);                                // 重访免传正文
    res.end();
    return;
  }
  res.writeHead(200, { 'Content-Length': a.body.length });
  res.end(a.body);
});

if (require.main === module) {
  const port = process.env.PORT || 8080;
  server.listen(port, () => console.log('展厅开放于 http://127.0.0.1:' + port));
}
module.exports = server;
