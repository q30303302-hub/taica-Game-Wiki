// 在獨立暫存目錄測試匯入，不修改專案資料。
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const assert = require('node:assert/strict');
const {spawnSync} = require('node:child_process');
const root = path.resolve(__dirname, '..');
const temp = fs.mkdtempSync(path.join(os.tmpdir(), 'game-wiki-test-'));
try {
  for (const file of ['scripts/guides.js', 'data/games.json', 'data/articles.json', 'js/data-fallback.js']) {
    const dest = path.join(temp, file);
    fs.mkdirSync(path.dirname(dest), {recursive: true});
    fs.copyFileSync(path.join(root, file), dest);
  }
  const run = (command, json) => spawnSync(process.execPath, [path.join(temp, 'scripts/guides.js'), command], {
    encoding: 'utf8', env: {...process.env, GUIDE_JSON: json || ''}
  });
  const articles = JSON.parse(fs.readFileSync(path.join(temp, 'data/articles.json'), 'utf8'));
  const fixture = {...articles[0], id: 'test-guide-import', status: 'draft'};
  assert.equal(run('import', JSON.stringify(fixture)).status, 0);
  assert.equal(run('check').status, 0);
  assert.equal(run('import', JSON.stringify(fixture)).status, 0);
  assert.equal(run('import', JSON.stringify({...fixture, title: '不同內容'})).status, 1);
  assert.equal(run('import', JSON.stringify({...fixture, id: 'bad-game-test', gameId: 'missing'})).status, 1);
  assert.equal(run('import', JSON.stringify({...fixture, id: 'bad-status-test', status: 'published'})).status, 1);
  console.log('匯入、重複 ID、無效遊戲與草稿狀態測試通過。');
} finally {
  fs.rmSync(temp, {recursive: true, force: true});
}
