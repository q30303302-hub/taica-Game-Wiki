// 使用 Node.js 內建模組檢查資料、同步本機備援及匯入待審草稿。
const fs = require('node:fs');
const path = require('node:path');
const root = path.resolve(__dirname, '..');
const read = file => JSON.parse(fs.readFileSync(path.join(root, file), 'utf8'));
const write = (file, data) => fs.writeFileSync(path.join(root, file), JSON.stringify(data, null, 2) + '\n');
const fail = message => { throw new Error(message); };
const games = read('data/games.json');
const articles = read('data/articles.json');
const fallbackPath = path.join(root, 'js/data-fallback.js');
const fallbackText = () => '// 本機 file:// 預覽用資料備援。正式資料以 data/*.json 為準。\nwindow.GAME_WIKI_FALLBACK = ' + JSON.stringify({'data/games.json': games, 'data/articles.json': articles}, null, 2) + ';\n';
const nonempty = value => typeof value === 'string' && value.trim().length > 0;
const stringList = value => Array.isArray(value) && value.every(nonempty);
function uniqueIds(items, label) {
  if (!Array.isArray(items)) fail(label + ' 必須是陣列');
  const ids = new Set();
  for (const item of items) {
    if (!item || !/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(item.id) || ids.has(item.id)) fail(label + ' ID 格式錯誤或重複：' + item?.id);
    ids.add(item.id);
  }
  return ids;
}
function validate() {
  const gameIds = uniqueIds(games, '遊戲');
  uniqueIds(articles, '文章');
  for (const game of games) {
    if (!nonempty(game.name) || !nonempty(game.summary) || !nonempty(game.description) || !stringList(game.genres) || !game.genres.length || typeof game.featured !== 'boolean') fail('遊戲欄位錯誤：' + game.id);
  }
  for (const a of articles) {
    if (!gameIds.has(a.gameId)) fail('遊戲 ID 不存在：' + a.id);
    for (const key of ['title', 'category', 'audience', 'version', 'summary']) if (!nonempty(a[key])) fail(a.id + ' 缺少 ' + key);
    if (!['draft', 'reviewed', 'published'].includes(a.status)) fail('狀態錯誤：' + a.id);
    if (!/^\d{4}-\d{2}-\d{2}$/.test(a.checkedAt) || Number.isNaN(Date.parse(a.checkedAt)) || new Date(a.checkedAt).toISOString().slice(0, 10) !== a.checkedAt) fail('日期錯誤：' + a.id);
    if (!stringList(a.tags) || !a.tags.length || !Array.isArray(a.sections) || !a.sections.length) fail('標籤或正文錯誤：' + a.id);
    for (const s of a.sections) {
      if (!nonempty(s.heading) || !stringList(s.paragraphs) || !stringList(s.steps) || (!s.paragraphs.length && !s.steps.length && !(s.bullets || []).length) || (s.bullets !== undefined && !stringList(s.bullets))) fail('章節錯誤：' + a.id);
    }
    if (!Array.isArray(a.sources) || !a.sources.length) fail('缺少來源：' + a.id);
    for (const s of a.sources) {
      let url;
      try { url = new URL(s.url); } catch { fail('來源網址錯誤：' + a.id); }
      if (url.protocol !== 'https:' || url.username || url.password || !nonempty(s.name) || !nonempty(s.type)) fail('來源格式錯誤：' + a.id);
    }
  }
}
const command = process.argv[2] || 'check';
if (!['check', 'sync', 'import'].includes(command)) fail('請使用 check、sync 或 import');
let added = 0;
if (command === 'import') {
  const dir = path.join(root, 'drafts');
  const incoming = fs.existsSync(dir) ? fs.readdirSync(dir).filter(f => f.endsWith('.json')).sort().map(file => read('drafts/' + file)) : [];
  if (process.env.GUIDE_JSON?.trim()) incoming.push(JSON.parse(process.env.GUIDE_JSON));
  for (const draft of incoming) {
    if (draft.status !== 'draft') fail('待匯入文章必須為 draft');
    const existing = articles.find(a => a.id === draft.id);
    if (existing) {
      // 自動審查可能已將相同草稿標記為 reviewed。
      if (JSON.stringify({...existing, status: 'draft'}) !== JSON.stringify(draft)) fail('文章 ID 已存在且內容不同：' + draft.id);
      continue;
    }
    articles.push(draft);
    added++;
  }
}
validate();
if (command === 'import' && added) write('data/articles.json', articles);
if (command === 'sync' || command === 'import') fs.writeFileSync(fallbackPath, fallbackText());
if (command === 'check' && fs.readFileSync(fallbackPath, 'utf8').replace(/\r\n/g, '\n') !== fallbackText()) fail('備援資料不同步，請執行 node scripts/guides.js sync');
console.log(`檢查通過，${games.length} 款遊戲、${articles.length} 篇文章，本次匯入 ${added} 篇。`);
