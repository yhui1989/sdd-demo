#!/usr/bin/env bash
# 用 GitHub Contents API 逐文件上传，绕开 git push（本机 git push 被 SIGKILL）
# 用法：在 macOS 系统终端（非 WorkBuddy 内置终端）运行：
#   export GITHUB_TOKEN=github_pat_xxx                  # 本次终端会话只需设置一次
#   bash scripts/push-via-api.sh                       # 全量同步
#   bash scripts/push-via-api.sh path/a.md path/b.md   # 只同步指定文件
# PAT 不会写进任何文件；首次运行后建议: git config --global credential.helper osxkeychain

set -uo pipefail

OWNER="yhui1989"
REPO="sdd-demo"
BRANCH="main"
API="https://api.github.com/repos/${OWNER}/${REPO}/contents"
ROOT="$(cd "$(dirname "$0")/.." && pwd)"

if [ -z "${GITHUB_TOKEN:-}" ]; then
  echo "✗ 请先设置 GITHUB_TOKEN 环境变量："
  echo "  GITHUB_TOKEN=github_pat_xxx bash scripts/push-via-api.sh"
  exit 1
fi

echo "→ 检查仓库可达性..."
code=$(curl -sS -o /dev/null -w "%{http_code}" --max-time 15 \
  -H "Authorization: Bearer $GITHUB_TOKEN" \
  -H "Accept: application/vnd.github+json" \
  "https://api.github.com/repos/${OWNER}/${REPO}")
if [ "$code" != "200" ]; then
  echo "✗ 仓库访问失败 HTTP $code（检查 PAT 权限：Contents read+write）"
  exit 1
fi
echo "✓ 仓库可达"

# 收集要上传的文件（用 git ls-files：只列已跟踪文件，自动遵守 .gitignore，
# 排除 node_modules/dist/test-results 等；本脚本自身也在跟踪列表内，clone 后可再同步）
# 前提：待同步文件须先 git add + commit，否则不会出现在 ls-files 中
# 传了文件路径参数则只同步这些文件，避免全量重跑产生大量无意义提交
if [[ $# -gt 0 ]]; then
  files=$(printf '%s\n' "$@")
else
  files=$(cd "$ROOT" && git ls-files | sort)
fi

for f in $files; do
  if [[ ! -f "$ROOT/$f" ]]; then
    echo "✗ 文件不存在: $f"
    exit 1
  fi
done

count=0; ok=0; fail=0
while IFS= read -r f; do
  [ -z "$f" ] && continue
  count=$((count+1))
  # base64 编码内容
  b64=$(base64 < "$ROOT/$f" | tr -d '\n')
  # 如果文件已存在，需要先取 sha
  sha=$(curl -sS --max-time 15 \
    -H "Authorization: Bearer $GITHUB_TOKEN" \
    -H "Accept: application/vnd.github+json" \
    "$API/$f?ref=$BRANCH" 2>/dev/null | python3 -c "import json,sys; print(json.load(sys.stdin).get('sha',''))" 2>/dev/null)
  if [ -n "$sha" ]; then
    payload=$(python3 -c "import json,sys; print(json.dumps({'message':'chore: sync $f','content':sys.argv[1],'sha':sys.argv[2],'branch':'$BRANCH'}))" "$b64" "$sha")
  else
    payload=$(python3 -c "import json,sys; print(json.dumps({'message':'chore: sync $f','content':sys.argv[1],'branch':'$BRANCH'}))" "$b64")
  fi
  code=$(curl -sS -o /dev/null -w "%{http_code}" --max-time 20 \
    -X PUT \
    -H "Authorization: Bearer $GITHUB_TOKEN" \
    -H "Accept: application/vnd.github+json" \
    -H "Content-Type: application/json" \
    -d "$payload" \
    "$API/$f")
  if [ "$code" = "200" ] || [ "$code" = "201" ]; then
    ok=$((ok+1)); printf "  ✓ %-60s %s\n" "$f" "$code"
  else
    fail=$((fail+1)); printf "  ✗ %-60s %s\n" "$f" "$code"
  fi
done <<< "$files"

echo ""
echo "===== 完成 ====="
echo "总计 ${count} 个文件: 成功 ${ok}, 失败 ${fail}"
echo "验证：https://github.com/${OWNER}/${REPO}"