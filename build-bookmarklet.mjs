// 把 xhs-capture.bookmarklet.src.js 转成可直接粘进浏览器书签的 javascript: 一行版。
// 用法：node build-bookmarklet.mjs   →   生成 xhs-capture.bookmarklet.txt
import { readFile, writeFile } from 'node:fs/promises';

const srcPath = new URL('./xhs-capture.bookmarklet.src.js', import.meta.url);
const outPath = new URL('./xhs-capture.bookmarklet.txt', import.meta.url);

const src = await readFile(srcPath, 'utf8');

// 换行(及其后的缩进)压成单空格——源码刻意不含 // 注释和多行模板，所以这样压安全。
// 字符串内部的空格不在“换行后”位置，不受影响。
const oneLine = src.replace(/\r?\n\s*/g, ' ').trim();

// encodeURIComponent 把空格/中文/#/& 等编码掉，浏览器点击书签时会自动解码再执行，
// 从而避免这些字符在书签 URL 里被截断或误解析。
const bookmarklet = 'javascript:' + encodeURIComponent(oneLine);

await writeFile(outPath, bookmarklet, 'utf8');
console.log('已生成 xhs-capture.bookmarklet.txt，长度', bookmarklet.length, '字符');
