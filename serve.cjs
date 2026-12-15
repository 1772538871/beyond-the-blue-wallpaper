// 本地预览服务器：在项目根目录运行  node serve.cjs  即可在浏览器里打开
const http = require('http');
const fs = require('fs');
const path = require('path');
const { exec } = require('child_process');

const root = __dirname;
const types = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.webp': 'image/webp',
  '.svg': 'image/svg+xml',
  '.bin': 'application/octet-stream',
  '.mp4': 'video/mp4',
  '.ogg': 'audio/ogg',
  '.mp3': 'audio/mpeg',
  '.wav': 'audio/wav',
};

const server = http.createServer((req, res) => {
  let requestPath = decodeURIComponent((req.url || '/').split('?')[0]);
  if (requestPath === '/') requestPath = '/index.html';
  const filePath = path.join(root, requestPath);
  const resolvedRoot = path.resolve(root);
  if (!path.resolve(filePath).startsWith(resolvedRoot)) {
    res.writeHead(403); res.end('403'); return;
  }
  fs.readFile(filePath, (err, data) => {
    if (err) { res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' }); res.end('404 没找到：' + requestPath); return; }
    res.writeHead(200, {
      'Content-Type': types[path.extname(filePath).toLowerCase()] || 'application/octet-stream',
      'Cache-Control': 'no-store',
    });
    res.end(data);
  });
});

let port = 8000;
function listen() {
  server.once('error', (err) => {
    if (err.code === 'EADDRINUSE' && port < 8100) { port++; listen(); }
    else { console.error('无法启动本地服务器：', err.message); process.exit(1); }
  });
  server.listen(port, '127.0.0.1', () => {
    const url = 'http://127.0.0.1:' + port + '/';
    console.log('');
    console.log('  海上列车 本地预览已启动：');
    console.log('  ' + url);
    console.log('  壁纸模式：' + url + '?wallpaper=1&time=live');
    console.log('');
    console.log('  浏览器没自动打开的话，把上面地址复制到浏览器地址栏。');
    console.log('  关掉这个黑色窗口就停止本地服务。');
    if (process.platform === 'win32') {
      try { exec('start "" "' + url + '"', () => {}); } catch {}
    }
  });
}
listen();
