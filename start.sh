#!/usr/bin/env bash
# OpusMC 启动脚本（Git Bash / macOS / Linux）
# 用法: ./start.sh [端口] [--no-browser] [--proxy http://127.0.0.1:7890]
set -u
cd "$(dirname "$0")" || exit 1

if command -v python3 >/dev/null 2>&1; then
    PY=python3
elif command -v python >/dev/null 2>&1; then
    PY=python
else
    echo "未找到 Python 3，请先安装：https://www.python.org/downloads/" >&2
    exit 1
fi

exec "$PY" start.py "$@"
