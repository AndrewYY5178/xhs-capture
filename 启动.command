#!/bin/bash
# 双击本文件即可启动「小红书捕捉」本地保存服务。
# 第一次双击如果被 macOS 拦截，右键本文件 → 打开 → 打开。
cd "$(dirname "$0")"
echo "正在启动 小红书捕捉 · 本地保存服务……"
echo "（保持这个窗口开着即可；用完按 Ctrl+C 或直接关窗口）"
echo
node server.mjs
