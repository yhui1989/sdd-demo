#!/usr/bin/env python3
"""
清理误传到 GitHub main 分支的文件（node_modules / dist / .DS_Store）。

背景：push-via-api.sh 早期版本用 find 收集文件（未排除 node_modules），
首次全量同步时把依赖、构建产物、macOS 系统文件也 PUT 到了远端。这些路径
本地 .gitignore 已忽略、不在 git ls-files 中，新版同步脚本不会覆盖，需用
GitHub Git Data API 一次性删除，只产生一个提交，不逐文件刷屏。

清理规则（命中任意一条即删除）：
  1) 路径含 node_modules/    —— npm 依赖
  2) 路径以 dist/ 开头或含 /dist/ —— 构建产物
  3) 文件名为 .DS_Store      —— macOS 系统文件

用法（先 export GITHUB_TOKEN=xxx，本次终端会话只需设置一次）：
  python3 scripts/cleanup-node-modules.py           # dry-run：只列清单，不删
  python3 scripts/cleanup-node-modules.py --apply   # 真正删除
"""

import json
import os
import sys
import urllib.error
import urllib.request

OWNER = "yhui1989"
REPO = "sdd-demo"
BRANCH = "main"
API = f"https://api.github.com/repos/{OWNER}/{REPO}"

token = os.environ.get("GITHUB_TOKEN", "").strip()
if not token:
    print("✗ 请先设置 GITHUB_TOKEN 环境变量")
    print("  GITHUB_TOKEN=github_pat_xxx python3 scripts/cleanup-node-modules.py")
    sys.exit(1)

apply = "--apply" in sys.argv[1:]


def api(method, path, data=None, timeout=90):
    """调用 GitHub API，返回解析后的 JSON。"""
    url = API + path
    body = json.dumps(data).encode("utf-8") if data is not None else None
    req = urllib.request.Request(url, data=body, method=method)
    req.add_header("Authorization", f"Bearer {token}")
    req.add_header("Accept", "application/vnd.github+json")
    req.add_header("X-GitHub-Api-Version", "2022-11-28")
    if body is not None:
        req.add_header("Content-Type", "application/json")
    try:
        with urllib.request.urlopen(req, timeout=timeout) as resp:
            raw = resp.read().decode("utf-8")
            return json.loads(raw) if raw.strip() else {}
    except urllib.error.HTTPError as e:
        detail = e.read().decode("utf-8", errors="replace")
        print(f"✗ HTTP {e.code} @ {method} {path}")
        print(detail[:800])
        sys.exit(1)
    except urllib.error.URLError as e:
        print(f"✗ 网络错误: {e.reason}")
        sys.exit(1)


def main():
    print("→ 读取 main 分支当前提交...")
    ref = api("GET", f"/git/ref/heads/{BRANCH}")
    commit_sha = ref["object"]["sha"]
    commit = api("GET", f"/git/commits/{commit_sha}")
    base_tree = commit["tree"]["sha"]

    print("→ 读取文件树（recursive）...")
    tree = api("GET", f"/git/trees/{base_tree}?recursive=1")
    if tree.get("truncated"):
        print("⚠ 文件树被 GitHub 截断，清单可能不完整（仓库过大时会出现）")

    def is_junk(path):
        if path.startswith("node_modules/") or "/node_modules/" in path:
            return True
        if path.startswith("dist/") or "/dist/" in path:
            return True
        if path == ".DS_Store" or path.endswith("/.DS_Store"):
            return True
        return False

    victims = [
        item for item in tree.get("tree", [])
        if item.get("type") == "blob" and is_junk(item["path"])
    ]

    # 按类别统计，便于确认
    stats = {"node_modules": 0, "dist": 0, ".DS_Store": 0}
    for item in victims:
        p = item["path"]
        if "node_modules/" in p:
            stats["node_modules"] += 1
        elif p.startswith("dist/") or "/dist/" in p:
            stats["dist"] += 1
        else:
            stats[".DS_Store"] += 1
    print(f"\n找到 {len(victims)} 个误传文件："
          f"node_modules {stats['node_modules']} / "
          f"dist {stats['dist']} / .DS_Store {stats['.DS_Store']}")
    for item in victims[:40]:
        print(f"  {item['path']}")
    if len(victims) > 40:
        print(f"  ...（还有 {len(victims) - 40} 个）")

    if not victims:
        print("\n✓ 远端没有误传文件，无需清理。")
        return

    if not apply:
        print("\n[dry-run] 未删除任何文件。确认清单后加 --apply 执行。")
        return

    # Git Data API 约定：tree 条目 sha=null 表示删除该路径
    delete_entries = [
        {"path": it["path"], "mode": it["mode"], "type": "blob", "sha": None}
        for it in victims
    ]

    print("\n→ 创建删除树...")
    new_tree = api("POST", "/git/trees", {
        "base_tree": base_tree,
        "tree": delete_entries,
    })
    print(f"  ✓ tree {new_tree['sha'][:10]}")

    print("→ 创建提交...")
    new_commit = api("POST", "/git/commits", {
        "message": "chore: remove accidentally synced build artifacts and system files",
        "tree": new_tree["sha"],
        "parents": [commit_sha],
    })
    print(f"  ✓ commit {new_commit['sha'][:10]}")

    print(f"→ 更新 {BRANCH} 引用...")
    api("PATCH", f"/git/refs/heads/{BRANCH}", {
        "sha": new_commit["sha"],
        "force": False,
    })
    print(
        f"\n===== 完成：已删除 {len(victims)} 个误传文件，"
        f"main 更新到 {new_commit['sha'][:10]} ====="
    )


if __name__ == "__main__":
    main()
