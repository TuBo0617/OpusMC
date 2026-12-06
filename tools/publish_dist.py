#!/usr/bin/env python3
"""把 payload.bin 推到 dist 分支，供 jsDelivr 直接当静态文件读。

jsDelivr 的 /gh/<用户>/<仓库>@<分支>/<路径> 会去 GitHub 上取文件并缓存，国内实测比
GitHub Pages 快几十倍。这里只放一个按内容哈希命名的 payload，每次构建强制覆盖 dist 分支
（孤儿提交），仓库历史不会越来越胖。

用法：
    python3 tools/publish_dist.py                 # 需要本机 git 凭据
    python3 tools/publish_dist.py --dry-run       # 只打印将要推送的内容
环境变量：
    GITHUB_TOKEN   在 CI 里用 token 拼 https 地址
    OPUSMC_DIST_REPO / OPUSMC_DIST_BRANCH  覆盖默认仓库与分支
"""
import argparse
import hashlib
import os
import shutil
import subprocess
import sys
import tempfile

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
PAYLOAD = os.path.join(ROOT, "payload.bin")
DIST_REPO = os.environ.get("OPUSMC_DIST_REPO", "TuBo0617/OpusMC")
DIST_BRANCH = os.environ.get("OPUSMC_DIST_BRANCH", "dist")
DIST_SHA_FILE = ".dist-sha"


def run(cmd, cwd, env=None):
    r = subprocess.run(cmd, cwd=cwd, env=env, capture_output=True, text=True)
    if r.returncode != 0:
        sys.exit("失败：%s\n%s%s" % (" ".join(cmd), r.stdout, r.stderr))
    return r.stdout


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--dry-run", action="store_true")
    ap.add_argument("--remote", default=None, help="覆盖推送地址（默认用 token 拼 https）")
    args = ap.parse_args()

    if not os.path.isfile(PAYLOAD):
        sys.exit("没有 payload.bin，先跑 tools/rebuild_from_release.py")
    raw = open(PAYLOAD, "rb").read()
    if raw[:2] != b"\x1f\x8b":
        sys.exit("payload.bin 不是 gzip")
    ver = hashlib.sha256(raw).hexdigest()[:8]
    name = "payload.%s.bin" % ver
    print("payload %s  %.2f MB" % (name, len(raw) / 1048576))

    if args.dry_run:
        print("（dry-run）会推到 %s 分支 %s" % (DIST_BRANCH, DIST_REPO))
        return

    token = os.environ.get("GITHUB_TOKEN")
    remote = args.remote or (
        "https://x-access-token:%s@github.com/%s.git" % (token, DIST_REPO) if token
        else "https://github.com/%s.git" % DIST_REPO
    )

    work = tempfile.mkdtemp(prefix="opusmc-dist-")
    try:
        shutil.copyfile(PAYLOAD, os.path.join(work, name))
        with open(os.path.join(work, "version.txt"), "w", encoding="utf-8") as f:
            f.write(ver + "\n")
        run(["git", "init", "-q", "-b", DIST_BRANCH], work)
        run(["git", "remote", "add", "origin", remote], work)
        run(["git", "add", "-A"], work)
        run(["git", "-c", "user.name=OpusMC Bot",
             "-c", "user.email=opusmc-bot@users.noreply.github.com",
             "commit", "-q", "-m", "dist: payload %s" % ver], work)
        env = dict(os.environ, GIT_TERMINAL_PROMPT="0")
        run(["git", "push", "-f", "origin", DIST_BRANCH], work, env=env)
        sha = run(["git", "rev-parse", "HEAD"], work).strip()
        # 供 pack_for_toy.py 生成地址用：分支名会被 jsDelivr 缓存住（旧分支名指向旧提交，
        # 新文件一律 404），所以地址里必须带不可变的提交 SHA。
        with open(os.path.join(ROOT, DIST_SHA_FILE), "w", encoding="utf-8") as f:
            f.write(sha + "\n")
        print("已推送到 %s 的 %s 分支（%s）" % (DIST_REPO, DIST_BRANCH, sha[:10]))
        print("提交 SHA 写入 %s" % DIST_SHA_FILE)
        print("CDN 地址（冷缓存时第一次会慢，之后很快）：")
        for host in ("https://fastly.jsdelivr.net", "https://cdn.jsdelivr.net"):
            print("  %s/gh/%s@%s/%s" % (host, DIST_REPO, sha, name))
    finally:
        shutil.rmtree(work, ignore_errors=True)


if __name__ == "__main__":
    main()
