# 小红书帖子捕捉与凝练 (xhs-capture)

一套个人工具：在浏览器里**一键抓取**某篇小红书帖子的全部内容（正文 + 图片 + 评论 + 元数据），自动存到本地，再用 AI（Claude Code 或其他模型）**凝练成结构化学习笔记**。

## 组成

| 文件 | 作用 |
|---|---|
| `xhs-capture.bookmarklet.txt` | **书签本体**——浏览器收藏夹里的一个书签，点一下抓取当前帖子并上传到本地服务 |
| `xhs-capture.bookmarklet.src.js` | 书签的可读源码（改这里后用下面的脚本重新生成） |
| `build-bookmarklet.mjs` | 把源码打包成 `javascript:` 书签（`node build-bookmarklet.mjs`） |
| `server.mjs` | **本地保存服务**——接收书签上传的数据，下载图片、写 `content.md` 到 `小红书收藏/` |
| `启动.command` | 双击启动本地服务（macOS） |

配套（本仓库已包含）：
- `skill/SKILL.md` —— 凝练 skill。用时复制到你项目的 `.claude/skills/xhs-digest/SKILL.md`，在 Claude Code 里说「处理最新这篇」即触发。
- `小红书凝练提示词.md` —— 给其他模型（ChatGPT / Gemini / Kimi 等）用的提示词。

## 为什么是「书签 + 本地服务」而不是浏览器扩展 / 油猴脚本

小红书页面有严格的 CSP（内容安全策略），会拦截 Tampermonkey / 扩展往页面注入脚本，导致脚本根本不运行（实测验证过）。书签（bookmarklet）由用户点击触发、在页面上下文执行，能绕过这个限制——这是选定此方案的原因。

## 安装（一次性）

### 1. 装书签
- 浏览器显示收藏夹栏（Edge / Chrome：`⌘ / Ctrl + Shift + B`）。
- 新建一个收藏 → 右键它 → 编辑 → 名称随意（如「📋抓小红书」）→ **网址**粘贴 `xhs-capture.bookmarklet.txt` 的全部内容。
- 注意：粘贴后确认开头是 `javascript:`，若被浏览器自动删掉就手动补上。

### 2. 准备服务
双击 `启动.command`（首次被 macOS 拦截就右键 → 打开）。看到「服务已启动」即可，用完关掉窗口。

## 日常使用

1. 双击 `启动.command` 启动服务（保持窗口开着）；
2. 浏览器打开小红书帖子详情页 → 点书签 → 提示「已存到本地」；
   - 想抓全评论：点之前先在帖子页往下多滚几屏。
3. 内容存到 `../小红书收藏/<标题-noteId>/`（`content.md` + `images/`）；
4. 让 AI 凝练：
   - Claude Code 里说「处理最新这篇」；
   - 或把 `小红书凝练提示词.md` 配着内容发给其他模型。

> 服务没开时点书签会回退到「下载面板」（可手动复制 / 下载 md），不会失败。

## 工作原理（维护用）

- **抓取**：书签读页面内嵌的 `window.__INITIAL_STATE__`（比爬 DOM class 名稳），解析出 note 对象；评论和视频用 DOM 兜底。改字段映射看 `xhs-capture.bookmarklet.src.js` 里的 `parse()` / `pim()` / `pv()` / `ecm()`。
- **保存**：`server.mjs` 监听 `127.0.0.1:8766`，处理 CORS + Private Network Access 预检；带 Referer 下载图片（绕小红书防盗链），生成图片用本地相对路径的 `content.md`。
- **凝练**：图片多为 webp，skill 会先用 `sips` 转 png 再识图，存档后自动清理临时 png。

## 已知限制

- 评论是滚动加载的，想抓全先多滚几屏再点。
- 视频可能有防盗链，拿不到直链会标注。
- 页面改版可能导致字段路径变；某块没抓到时看浏览器控制台，或反馈后调 `parse()` 的映射即可。
