// 連結可達性檢查。封鎖或暫時連線失敗需人工確認，404/410 會讓檢查失敗。
const fs = require('node:fs');
const path = require('node:path');
const net = require('node:net');
const articles = JSON.parse(fs.readFileSync(path.join(__dirname, '../data/articles.json'), 'utf8'));
function allowed(value) {
  const url = new URL(value);
  const host = url.hostname.toLowerCase();
  if (url.protocol !== 'https:' || url.username || url.password || net.isIP(host) || host.includes(':') || !host.includes('.') || /(^|\.)(localhost|local|internal|test)$/.test(host)) throw new Error('來源網址不允許');
  return url;
}
async function inspect(value) {
  let url = allowed(value);
  for (let count = 0; count < 5; count++) {
    const response = await fetch(url, {method: 'GET', redirect: 'manual', signal: AbortSignal.timeout(12000)});
    await response.body?.cancel();
    if (response.status >= 300 && response.status < 400 && response.headers.get('location')) {
      url = allowed(new URL(response.headers.get('location'), url).href);
      continue;
    }
    return response.status;
  }
  throw new Error('重新導向次數過多');
}
(async () => {
  const urls = [...new Set(articles.flatMap(a => a.sources.map(s => s.url)))];
  for (const url of urls) {
    try {
      const status = await inspect(url);
      if (status === 404 || status === 410) { console.error('來源失效', status, url); process.exitCode = 1; }
      else if (status >= 400) console.warn('需人工確認', status, url);
      else console.log('來源可連線', status, url);
    } catch (error) { console.warn('需人工確認', url, error.message); }
  }
})().catch(error => { console.error(error); process.exitCode = 1; });
