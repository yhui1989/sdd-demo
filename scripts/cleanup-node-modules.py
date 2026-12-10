#!/usr/bin/env python3
"""
清理误传到 GitHub main 分支的 node_modules 文件。

背景：push-via-api.sh 早期版本用 find 收集文件（未排除 node_modules），
首次全量同步时把 node_modules 下的依赖文件也 PUT 到了远端。本脚本用
GitHub Git Data API 一次性删除这些路径，只产生一个提交，不逐文件刷屏。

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

    victims = [
        item for item in tree.get("tree", [])
        if item.get("type") == "blob"
        and (item["path"].startswith("node_modules/")
             or "/node_modules/" in item["path"])
    ]

    print(f"\n找到 {len(victims)} 个误传文件：")
    for item in victims[:30]:
        print(f"  {item['path']}")
    if len(victims) > 30:
        print(f"  ...（还有 {len(victims) - 30} 个）")

    if not victims:
        print("\n✓ 远端没有误传的 node_modules 文件，无需清理。")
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
        "message": "chore: remove accidentally synced node_modules files",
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
