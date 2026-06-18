/**
 * 小红书捕捉 · 本地保存服务
 *
 * 浏览器里的书签把抓到的帖子数据 POST 到这里，本服务负责：
 *   1. 在 ../小红书收藏/<标题-noteId>/ 建文件夹
 *   2. 带 Referer 下载所有图片到 images/（绕过小红书防盗链）
 *   3. 写 content.md（图片用本地相对路径，方便 Claude 直接读图）
 *
 * 启动：node server.mjs   （或双击 启动.command）
 * 访问：浏览器点书签即可，无需手动调用
 */

import http from 'node:http';
import { mkdir, writeFile } from 'node:fs/promises';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = dirname(fileURLToPath(import.meta.url));
const PORT = 8766;
// 收藏落在工作目录根：my-claude-project/小红书收藏/
const SAVE_ROOT = join(__dirname, '..', '小红书收藏');

// ──────── 工具 ────────

function safeName(s, fallback) {
  const b = String(s || '')
    .replace(/[\\/:*?"<>|\n\r\t]/g, '')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 40);
  return b || fallback || 'note';
}

// CORS + Private Network Access：让 https 的小红书页面能 POST 到本机服务
function setCors(res) {
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'POST, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type');
  res.setHeader('Access-Control-Allow-Private-Network', 'true');
}

function extFromType(ct, url) {
  ct = ct || '';
  if (ct.includes('png')) return 'png';
  if (ct.includes('webp')) return 'webp';
  if (ct.includes('gif')) return 'gif';
  if (ct.includes('jpeg') || ct.includes('jpg')) return 'jpg';
  const m = (url || '').match(/\.(png|webp|gif|jpe?g)(\?|$)/i);
  return m ? m[1].toLowerCase().replace('jpeg', 'jpg') : 'jpg';
}

async function downloadImage(url, dir, idx) {
  const res = await fetch(url, {
    headers: {
      'Referer': 'https://www.xiaohongshu.com/',
      'User-Agent': 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36',
    },
  });
  if (!res.ok) throw new Error('HTTP ' + res.status);
  const ext = extFromType(res.headers.get('content-type'), url);
  const buf = Buffer.from(await res.arrayBuffer());
  const name = `${idx + 1}.${ext}`;
  await writeFile(join(dir, 'images', name), buf);
  return name;
}

// ──────── 组装 Markdown（图片用本地路径） ────────

function buildMarkdown(d, localImgs) {
  const has = v => v !== '' && v != null;
  const L = [];
  L.push('---');
  L.push('title: ' + JSON.stringify(d.title || '(无标题)'));
  L.push('author: ' + JSON.stringify(d.author || ''));
  if (d.authorUrl) L.push('author_url: ' + d.authorUrl);
  if (d.url) L.push('url: ' + d.url);
  if (has(d.likes)) L.push('likes: ' + d.likes);
  if (has(d.collects)) L.push('collects: ' + d.collects);
  if (has(d.commentCount)) L.push('comments: ' + d.commentCount);
  if (d.date) L.push('date: ' + JSON.stringify(d.date));
  if (d.location) L.push('location: ' + JSON.stringify(d.location));
  if (d.tags && d.tags.length) L.push('tags: [' + d.tags.map(t => JSON.stringify(t)).join(', ') + ']');
  L.push('---');
  L.push('');
  L.push('# ' + (d.title || '(无标题)'));
  L.push('');
  const m = [];
  if (d.author) m.push(d.authorUrl ? `作者：[${d.author}](${d.authorUrl})` : '作者：' + d.author);
  if (has(d.likes)) m.push('👍 ' + d.likes);
  if (has(d.collects)) m.push('⭐ ' + d.collects);
  if (has(d.commentCount)) m.push('💬 ' + d.commentCount);
  if (m.length) L.push('> ' + m.join('  ｜  '));
  const m2 = [];
  if (d.date) m2.push('发布：' + d.date);
  if (d.location) m2.push('📍 ' + d.location);
  if (m2.length) L.push('> ' + m2.join('  ｜  '));
  if (d.url) L.push('> 原文：' + d.url);
  L.push('');
  if (d.desc) { L.push(d.desc); L.push(''); }
  if (d.tags && d.tags.length) { L.push('**话题标签**：' + d.tags.map(t => '#' + t).join(' ')); L.push(''); }
  if (localImgs.length) {
    L.push(`## 图片（${localImgs.length}）`);
    L.push('');
    localImgs.forEach((n, i) => L.push(`![图${i + 1}](images/${n})`));
    L.push('');
  }
  if (d.isVideo) { L.push('## 视频'); L.push(d.video || '_（未能提取到视频直链）_'); L.push(''); }
  if (d.comments && d.comments.length) {
    L.push(`## 评论（已抓取 ${d.comments.length} 条）`);
    L.push('');
    d.comments.forEach(c => {
      L.push(`- **${c.user}**${c.like ? '（👍' + c.like + '）' : ''}：${c.content}`);
      (c.replies || []).forEach(r => L.push(`  - **${r.user}**${r.like ? '（👍' + r.like + '）' : ''}：${r.content}`));
    });
    L.push('');
  }
  return L.join('\n');
}

async function save(d) {
  const folder = safeName(d.title, d.noteId) + '-' + (d.noteId || 'x');
  const dir = join(SAVE_ROOT, folder);
  await mkdir(join(dir, 'images'), { recursive: true });

  const imgs = Array.isArray(d.images) ? d.images : [];
  const localImgs = [];
  for (let i = 0; i < imgs.length; i++) {
    try { localImgs.push(await downloadImage(imgs[i], dir, i)); }
    catch (e) { console.log(`  · 图片 ${i + 1} 下载失败: ${e.message}`); }
  }

  await writeFile(join(dir, 'content.md'), buildMarkdown(d, localImgs), 'utf8');
  return { folder, dir, images: localImgs.length, total: imgs.length };
}

// ──────── HTTP 服务 ────────

const server = http.createServer((req, res) => {
  setCors(res);
  if (req.method === 'OPTIONS') { res.writeHead(204); res.end(); return; }

  if (req.method === 'POST' && req.url === '/save') {
    let body = '';
    req.on('data', c => (body += c));
    req.on('end', async () => {
      try {
        const d = JSON.parse(body || '{}');
        const r = await save(d);
        console.log(`✅ 已保存: ${r.folder}  (图片 ${r.images}/${r.total})`);
        res.writeHead(200, { 'Content-Type': 'application/json; charset=utf-8' });
        res.end(JSON.stringify({ ok: true, ...r }));
      } catch (e) {
        console.log('❌ 保存失败:', e.message);
        res.writeHead(200, { 'Content-Type': 'application/json; charset=utf-8' });
        res.end(JSON.stringify({ ok: false, error: e.message }));
      }
    });
    return;
  }

  res.writeHead(404); res.end('not found');
});

server.listen(PORT, '127.0.0.1', () => {
  console.log('\n  小红书捕捉 · 本地保存服务已启动');
  console.log('  保存目录: ' + SAVE_ROOT);
  console.log('  用法: 去小红书帖子页点书签即可，内容会自动存到上面的目录。');
  console.log('  关闭: 按 Ctrl+C 或直接关掉这个窗口。\n');
});
